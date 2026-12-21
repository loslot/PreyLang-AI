"""Accounts: password hashing, session cookies, CSRF, role checks, rate limiting.

- Passwords: Argon2id (argon2-cffi defaults).
- Session: random token in an HttpOnly, SameSite=Lax cookie (Secure when COOKIE_SECURE=true).
  Only its SHA-256 is stored in user_sessions.
- CSRF: double-submit. The server sets a readable role-specific CSRF cookie; every POST/PUT/PATCH/DELETE
  that carries a session cookie, and every /auth/ call, must send the same value in X-CSRF-Token.
- Roles are checked here on the server for every protected route:
  no/invalid session -> 401, wrong role -> 403.
"""

import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request, Response, status
from slowapi import Limiter
from sqlalchemy.orm import Session
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.config import get_settings
from app.database import get_db
from app.models import ROLE_MANAGER, ROLE_USER, User, UserSession

_logger = logging.getLogger("preylang.security")
_proxy_logged = False


def client_ip(request: Request) -> str:
    """The caller's IP, for rate limits.

    Behind proxies the connecting address is the proxy's, so every visitor would share one limit.
    TRUSTED_PROXY_HOPS says how many proxies in front of the API append to X-Forwarded-For
    (Vercel rewrite + Render = 2); the client is that many entries from the right.
    0 (the default, for local use) ignores the header, which a client could otherwise forge.
    """
    global _proxy_logged
    peer = request.client.host if request.client else ""
    hops = get_settings().trusted_proxy_hops
    if hops <= 0:
        return peer
    chain = [part.strip() for part in request.headers.get("x-forwarded-for", "").split(",") if part.strip()]
    ip = chain[-hops] if len(chain) >= hops else peer
    if not _proxy_logged:
        _proxy_logged = True
        _logger.info("Rate limits key on %s (X-Forwarded-For has %d entries, TRUSTED_PROXY_HOPS=%d, peer %s).",
                     ip, len(chain), hops, peer)
    return ip or peer


limiter = Limiter(
    key_func=client_ip,
    default_limits=["300/minute"],
    enabled=get_settings().rate_limit_enabled,
)

# Per-route limits
LIMIT_PREDICT = "60/minute"  # the simulator updates live (debounced) while sliders move
LIMIT_ADMIN = "20/minute"
LIMIT_IMPORT = "6/minute"
LIMIT_AUTH = "10/minute"

SESSION_COOKIES = {"admin": "pl_admin_session", "user": "pl_user_session"}
CSRF_COOKIES = {"admin": "pl_admin_csrf", "user": "pl_user_csrf"}
CSRF_HEADER = "X-CSRF-Token"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# Routes that never use the session cookie (secret ranger link, Telegram's own signature/secret),
# so a cookie the browser also holds must not make them demand a CSRF token.
CSRF_EXEMPT_PREFIXES = ("/api/v1/ranger/", "/api/v1/telegram/webhook", "/api/v1/mini/")

MAX_FAILED_LOGINS = 5
LOCK_MINUTES = 15
MIN_PASSWORD_LEN = 10
LOGIN_ERROR = "Wrong email or password."

_hasher = PasswordHasher()
# Verified against when the email is unknown, so timing does not reveal which emails exist.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def aware(dt: Optional[datetime]) -> Optional[datetime]:
    """SQLite returns naive datetimes; treat them as UTC."""
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: Optional[str], password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def normalize_email(email: str) -> str:
    return email.strip().lower()


# --------------------------------------------------------------------------- cookies


def _cookie_kwargs() -> dict:
    s = get_settings()
    return {"secure": s.cookie_secure, "samesite": "lax", "path": "/"}


def auth_scope(request: Request) -> str:
    """Choose a role-specific browser session; defaults to the user area."""
    explicit = request.headers.get("X-Auth-Scope") or request.query_params.get("scope")
    if explicit in ("admin", "user"):
        return explicit
    # Report photos are admin-only and opened as plain <img>/<a> links, which cannot send X-Auth-Scope.
    return "admin" if request.url.path.startswith(("/api/v1/admin", "/api/v1/hotspots", "/api/v1/reports/")) else "user"


def set_csrf_cookie(response: Response, scope: str = "user", value: Optional[str] = None) -> str:
    value = value or secrets.token_urlsafe(32)
    response.set_cookie(CSRF_COOKIES[scope], value, httponly=False, max_age=60 * 60 * 24 * 30, **_cookie_kwargs())
    return value


def start_session(db: Session, user: User, response: Response, scope: str) -> None:
    """Create a session row and set the cookies. Rotates the CSRF token."""
    token = secrets.token_urlsafe(32)
    hours = get_settings().session_hours
    db.add(UserSession(token_hash=token_hash(token), user_id=user.id, expires_at=utcnow() + timedelta(hours=hours)))
    response.set_cookie(SESSION_COOKIES[scope], token, httponly=True, max_age=hours * 3600, **_cookie_kwargs())
    set_csrf_cookie(response, scope)


def end_session(db: Session, request: Request, response: Response) -> None:
    scope = auth_scope(request)
    token = request.cookies.get(SESSION_COOKIES[scope])
    if token:
        db.query(UserSession).filter(UserSession.token_hash == token_hash(token)).delete()
    response.delete_cookie(SESSION_COOKIES[scope], path="/")
    set_csrf_cookie(response, scope)


def end_all_sessions(db: Session, user_id: int, keep_request: Optional[Request] = None) -> None:
    q = db.query(UserSession).filter(UserSession.user_id == user_id)
    if keep_request is not None:
        token = keep_request.cookies.get(SESSION_COOKIES[auth_scope(keep_request)])
        if token:
            q = q.filter(UserSession.token_hash != token_hash(token))
    q.delete(synchronize_session=False)


# --------------------------------------------------------------------------- CSRF middleware


class CSRFMiddleware(BaseHTTPMiddleware):
    """Reject unsafe requests without a matching X-CSRF-Token (double-submit cookie)."""

    async def dispatch(self, request, call_next):
        if request.method not in SAFE_METHODS and not request.url.path.startswith(CSRF_EXEMPT_PREFIXES):
            path = request.url.path
            scope = auth_scope(request)
            session_cookie = SESSION_COOKIES[scope]
            needs = session_cookie in request.cookies or path.startswith("/api/v1/auth/")
            if needs:
                cookie = request.cookies.get(CSRF_COOKIES[scope], "")
                header = request.headers.get(CSRF_HEADER, "")
                if not cookie or not header or not hmac.compare_digest(cookie, header):
                    return JSONResponse({"detail": "CSRF check failed. Reload the page and try again."}, status_code=403)
        return await call_next(request)


# --------------------------------------------------------------------------- response headers

# Account and private data must never be kept by browsers or shared caches.
_NO_STORE_PREFIXES = ("/api/v1/auth", "/api/v1/me", "/api/v1/admin", "/api/v1/ranger", "/api/v1/mini",
                      "/api/v1/reports", "/api/v1/hotspots", "/api/v1/incidents")


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Headers for API responses, including when the API is reached directly rather than through the web app."""

    async def dispatch(self, request, call_next):
        response = await call_next(request)
        h = response.headers
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("X-Frame-Options", "DENY")
        h.setdefault("Referrer-Policy", "no-referrer")
        h.setdefault("Cross-Origin-Resource-Policy", "same-site")
        media = h.get("content-type", "").startswith(("image/", "video/", "audio/"))
        if not media and not request.url.path.startswith(("/docs", "/redoc")):
            # JSON and files need no scripts, styles or frames; this blocks them if a response is ever rendered.
            h.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; sandbox")
        if get_settings().is_production:
            h.setdefault("Strict-Transport-Security", "max-age=31536000")
        if request.url.path.startswith(_NO_STORE_PREFIXES):
            h.setdefault("Cache-Control", "private, no-store")
        return response


# --------------------------------------------------------------------------- dependencies


def optional_user(request: Request, db: Session = Depends(get_db)) -> Optional[User]:
    token = request.cookies.get(SESSION_COOKIES[auth_scope(request)])
    if not token:
        return None
    sess = db.query(UserSession).filter(UserSession.token_hash == token_hash(token)).first()
    if sess is None:
        return None
    if aware(sess.expires_at) <= utcnow():  # type: ignore[operator]
        db.delete(sess)
        db.commit()
        return None
    user = sess.user
    if user is None or user.is_blocked:
        return None
    return user


def current_user(user: Optional[User] = Depends(optional_user)) -> User:
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Please log in.")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    """Admin (DB role MANAGER) only. Visitor -> 401, User -> 403."""
    if user.role != ROLE_MANAGER:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admins only.")
    return user


def require_user(user: User = Depends(current_user)) -> User:
    """Logged-in User (role USER) only. Admins use /admin."""
    if user.role != ROLE_USER:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This page is for user accounts.")
    return user


def role_label(role: str) -> str:
    return "Admin" if role == ROLE_MANAGER else "User"
