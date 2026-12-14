"""User-only Google and Facebook OAuth sign-in with one-time state cookies."""

import hmac
import re
import secrets
from typing import Optional
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import OAuthIdentity, ROLE_USER, User
from app.security import LIMIT_AUTH, hash_password, limiter, normalize_email, start_session, utcnow

router = APIRouter(prefix="/api/v1/auth/oauth", tags=["OAuth login"])
_EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")


def _provider_settings(provider: str) -> tuple[str, str]:
    settings = get_settings()
    if provider == "google":
        return settings.google_client_id, settings.google_client_secret
    return settings.facebook_client_id, settings.facebook_client_secret


def _redirect_uri(provider: str) -> str:
    return f"{get_settings().public_web_url.rstrip('/')}/api/v1/auth/oauth/{provider}/callback"


def _finish(url: str, provider: str) -> RedirectResponse:
    response = RedirectResponse(url, status_code=303)
    response.delete_cookie(f"pl_oauth_state_{provider}", path="/")
    return response


@router.get("/{provider}/start")
@limiter.limit(LIMIT_AUTH)
def oauth_start(request: Request, provider: str) -> Response:
    if provider not in ("google", "facebook"):
        return RedirectResponse(f"{get_settings().public_web_url.rstrip('/')}/login?oauth=unavailable", status_code=303)
    client_id, secret = _provider_settings(provider)
    if not client_id or not secret:
        return RedirectResponse(f"{get_settings().public_web_url.rstrip('/')}/login?oauth=unavailable", status_code=303)
    state = secrets.token_urlsafe(32)
    callback = _redirect_uri(provider)
    if provider == "google":
        target = "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
            "client_id": client_id, "redirect_uri": callback, "response_type": "code",
            "scope": "openid email profile", "state": state, "prompt": "select_account",
        })
    else:
        version = get_settings().facebook_graph_api_version
        target = f"https://www.facebook.com/{version}/dialog/oauth?" + urlencode({
            "client_id": client_id, "redirect_uri": callback, "response_type": "code",
            "scope": "email,public_profile", "state": state, "display": "page",
        })
    redirect = RedirectResponse(target, status_code=303)
    secure = get_settings().cookie_secure
    redirect.set_cookie(f"pl_oauth_state_{provider}", state, httponly=True, secure=secure,
                        samesite="lax", path="/", max_age=600)
    return redirect


@router.get("/{provider}/callback")
@limiter.limit(LIMIT_AUTH)
def oauth_callback(
    request: Request,
    provider: str,
    code: Optional[str] = Query(default=None, min_length=1, max_length=4096),
    state: Optional[str] = Query(default=None, min_length=1, max_length=256),
    error: Optional[str] = Query(default=None, max_length=128),
    db: Session = Depends(get_db),
) -> Response:
    settings = get_settings()
    client_id, client_secret = _provider_settings(provider)
    cookie = request.cookies.get(f"pl_oauth_state_{provider}", "")
    if provider not in ("google", "facebook") or not client_id or not client_secret or not cookie or not state or not hmac.compare_digest(cookie, state) or error or not code:
        return _finish(f"{settings.public_web_url.rstrip('/')}/login?oauth=failed", provider)

    try:
        callback = _redirect_uri(provider)
        with httpx.Client(timeout=10.0, follow_redirects=False) as client:
            version = settings.facebook_graph_api_version
            token_url = "https://oauth2.googleapis.com/token" if provider == "google" else f"https://graph.facebook.com/{version}/oauth/access_token"
            token_response = client.post(token_url, data={
                "client_id": client_id, "client_secret": client_secret, "code": code,
                "redirect_uri": callback, "grant_type": "authorization_code",
            })
            token_response.raise_for_status()
            access_token = token_response.json().get("access_token")
            if not isinstance(access_token, str) or not access_token:
                raise ValueError("No access token")
            if provider == "google":
                profile_response = client.get("https://openidconnect.googleapis.com/v1/userinfo",
                                              headers={"Authorization": f"Bearer {access_token}"})
                profile_response.raise_for_status()
                profile = profile_response.json()
                if profile.get("email_verified") is not True:
                    raise ValueError("Provider email is not verified")
            else:
                profile_response = client.get(f"https://graph.facebook.com/{version}/me", params={
                    "fields": "id,name,email", "access_token": access_token,
                })
                profile_response.raise_for_status()
                profile = profile_response.json()
        subject = profile.get("sub") if provider == "google" else profile.get("id")
        email = normalize_email(str(profile.get("email", "")))
        name = " ".join(str(profile.get("name", "")).split())[:100]
        if not isinstance(subject, str) or not subject or not _EMAIL_RE.match(email):
            raise ValueError("Provider did not return a usable identity")
    except (httpx.HTTPError, ValueError, TypeError):
        return _finish(f"{settings.public_web_url.rstrip('/')}/login?oauth=failed", provider)

    identity = db.query(OAuthIdentity).filter_by(provider=provider, subject=subject).first()
    if identity is not None:
        user = identity.user
    else:
        existing = db.query(User).filter(User.email == email).first()
        if existing is not None:
            # Link automatically only to ordinary user accounts. The provider has proven the
            # email (Google: email_verified; Facebook only returns confirmed emails). Staff
            # accounts are never reachable through social sign-in.
            if existing.role != ROLE_USER or existing.is_blocked:
                return _finish(f"{settings.public_web_url.rstrip('/')}/login?oauth=failed", provider)
            user = existing
        else:
            user = User(email=email, name=name or email.split("@")[0],
                        password_hash=hash_password(secrets.token_urlsafe(48)), role=ROLE_USER)
            db.add(user)
            db.flush()
        db.add(OAuthIdentity(provider=provider, subject=subject, user_id=user.id))
    if user is None or user.role != ROLE_USER or user.is_blocked:
        return _finish(f"{settings.public_web_url.rstrip('/')}/login?oauth=failed", provider)

    response = RedirectResponse(f"{settings.public_web_url.rstrip('/')}/dashboard", status_code=303)
    response.delete_cookie(f"pl_oauth_state_{provider}", path="/")
    start_session(db, user, response, "user")
    user.last_login_at = utcnow()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return _finish(f"{settings.public_web_url.rstrip('/')}/login?oauth=failed", provider)
    return response
