"""Email + password accounts. /register creates USER accounts only; the role is always set here."""

import html
import logging
import re
import secrets
import smtplib
import ssl

import httpx
from email.message import EmailMessage
from email.utils import parseaddr
from datetime import timedelta
from typing import Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Request, Response, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import ROLE_MANAGER, ROLE_USER, PasswordReset, User, UserPhoto
from app.services import geography_service
from app.security import (
    LIMIT_AUTH,
    LOCK_MINUTES,
    LOGIN_ERROR,
    MAX_FAILED_LOGINS,
    MIN_PASSWORD_LEN,
    aware,
    auth_scope,
    current_user,
    end_all_sessions,
    end_session,
    hash_password,
    limiter,
    normalize_email,
    role_label,
    set_csrf_cookie,
    start_session,
    token_hash,
    utcnow,
    verify_password,
)
from app.services.audit import log_event
from app.services.report_service import PhotoError, clean_avatar

router = APIRouter(prefix="/api/v1/auth", tags=["accounts"])

logger = logging.getLogger("preylang.auth")

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")


def _smtp_configured() -> bool:
    settings = get_settings()
    return bool((settings.smtp_host and settings.smtp_from) or (settings.mail_relay_url and settings.mail_relay_secret))


def _reset_link(token: str) -> str:
    return f"{get_settings().public_web_url.rstrip('/')}/reset-password?token={token}"


def _send_reset_email(recipient: str, token: str) -> None:
    settings = get_settings()
    link = _reset_link(token)
    minutes = settings.reset_link_minutes
    message = EmailMessage()
    message["Subject"] = "Reset your PreyLang-AI password"
    message["From"] = settings.smtp_from
    message["To"] = recipient
    message.set_content(
        "Someone asked to reset the password for your PreyLang-AI account.\n\n"
        f"Open this link to choose a new password (valid for {minutes} minutes, one use only):\n{link}\n\n"
        "If you did not ask for this, ignore this email. Your password will not change."
    )
    safe = html.escape(link, quote=True)
    message.add_alternative(f"""<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:12px;padding:32px">
<tr><td style="font-size:18px;font-weight:bold;padding-bottom:16px">PreyLang-AI</td></tr>
<tr><td style="font-size:22px;font-weight:bold;padding-bottom:12px">Reset your password</td></tr>
<tr><td style="font-size:15px;line-height:22px;padding-bottom:24px">Someone asked to reset the password for your account. Click the button below to choose a new one. The link works once and expires in {minutes} minutes.</td></tr>
<tr><td align="center" style="padding-bottom:24px"><a href="{safe}" style="display:inline-block;background:#07090C;color:#fff;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 28px;border-radius:999px">Reset password</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#555">If the button does not work, copy this link into your browser:<br><a href="{safe}" style="color:#0369A1;word-break:break-all">{safe}</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#555;padding-top:24px;border-top:1px solid #eee;margin-top:24px">If you did not ask for this, ignore this email. Your password will not change.</td></tr>
</table></td></tr></table></body></html>""", subtype="html")
    if settings.mail_relay_url and settings.mail_relay_secret:
        _send_with_relay(message, recipient)
        return
    try:
        tls = ssl.create_default_context()
        if settings.smtp_port == 465:
            with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=15, context=tls) as smtp:
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
                smtp.starttls(context=tls)
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
        logger.info("Password reset email sent")
    except (OSError, smtplib.SMTPException) as exc:
        # The requester never learns the delivery status; the operator sees it in the server log.
        logger.error("Password reset email could not be sent: %s: %s", type(exc).__name__, exc)


def _send_with_relay(message: EmailMessage, recipient: str) -> None:
    """Send the same email through the Gmail Apps Script relay over HTTPS (scripts/gmail_relay.gs)."""
    settings = get_settings()
    text = message.get_body(("plain",))
    page = message.get_body(("html",))
    payload = {
        "secret": settings.mail_relay_secret,
        "to": recipient,
        "subject": message["Subject"],
        "text": text.get_content() if text else "",
        "html": page.get_content() if page else "",
        "name": parseaddr(settings.smtp_from)[0] or "PreyLang-AI",
    }
    try:
        # Apps Script answers with a redirect to the result; follow it.
        r = httpx.post(settings.mail_relay_url, json=payload, timeout=20, follow_redirects=True)
        r.raise_for_status()
        if r.json().get("ok") is not True:
            raise ValueError(str(r.json().get("error", "relay refused"))[:80])
        logger.info("Password reset email sent (Gmail relay)")
    except (httpx.HTTPError, ValueError) as exc:
        status = getattr(getattr(exc, "response", None), "status_code", None)
        logger.error("Password reset email could not be sent (Gmail relay): %s %s %s", type(exc).__name__, status or "", exc if isinstance(exc, ValueError) else "")


class _Strict(BaseModel):
    # Unknown fields (e.g. "role") are ignored, never used.
    model_config = ConfigDict(extra="ignore")


def _check_email(v: str) -> str:
    v = normalize_email(v)
    if len(v) > 254 or not EMAIL_RE.match(v):
        raise ValueError("Enter a valid email address.")
    return v


class RegisterIn(_Strict):
    name: str = Field(min_length=1, max_length=100)
    email: str
    password: str = Field(min_length=MIN_PASSWORD_LEN, max_length=256)
    language: Literal["km", "en"] = "km"
    village: str = Field(min_length=1, max_length=100)
    commune: str = Field(min_length=1, max_length=100)
    district: str = Field(min_length=1, max_length=100)
    province: str = Field(min_length=1, max_length=100)

    _email = field_validator("email")(_check_email)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Enter your name.")
        return v

    @field_validator("village", "commune", "district", "province")
    @classmethod
    def _location(cls, v: str) -> str:
        value = " ".join(v.split())
        if not value:
            raise ValueError("Complete all location fields.")
        return value


class LoginIn(_Strict):
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=256)

    @field_validator("email", "password")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Email and password are required.")
        return v


class ChangePasswordIn(_Strict):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=MIN_PASSWORD_LEN, max_length=256)

    @model_validator(mode="after")
    def _different(self) -> "ChangePasswordIn":
        if self.new_password == self.current_password:
            raise ValueError("The new password must be different from the current password.")
        return self


class SetPasswordIn(_Strict):
    new_password: str = Field(min_length=MIN_PASSWORD_LEN, max_length=256)
    # Needed only while the account has no location (email registration asks for it, Google does not give it).
    village: str = Field(default="", max_length=100)
    commune: str = Field(default="", max_length=100)
    district: str = Field(default="", max_length=100)
    province: str = Field(default="", max_length=100)


class DeleteAccountIn(_Strict):
    password: str = Field(min_length=1, max_length=256)


class ResetIn(_Strict):
    token: str = Field(min_length=10, max_length=200)
    new_password: str = Field(min_length=MIN_PASSWORD_LEN, max_length=256)


class ResetRequestIn(_Strict):
    email: str = Field(max_length=254)

    _email = field_validator("email")(_check_email)


class ProfileIn(_Strict):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[str] = None
    current_password: Optional[str] = Field(default=None, max_length=256)
    language: Optional[Literal["km", "en"]] = None
    onboarded: Optional[bool] = None
    village: Optional[str] = Field(default=None, max_length=100)
    commune: Optional[str] = Field(default=None, max_length=100)
    district: Optional[str] = Field(default=None, max_length=100)
    province: Optional[str] = Field(default=None, max_length=100)

    @field_validator("email")
    @classmethod
    def _email(cls, v: Optional[str]) -> Optional[str]:
        return _check_email(v) if v is not None else None

    @field_validator("village", "commune", "district", "province")
    @classmethod
    def _optional_location(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        value = " ".join(v.split())
        if not value:
            raise ValueError("Location fields cannot be blank.")
        return value


class MeOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    role_label: str
    language: str
    onboarded: bool
    village: Optional[str] = None
    commune: Optional[str] = None
    district: Optional[str] = None
    province: Optional[str] = None
    home: str
    # Same-origin path of the profile photo (changes when the photo changes); null = no photo.
    photo_url: Optional[str] = None
    # False = made by Google sign-in and no password created yet; the website asks for one first.
    password_set: bool = True


def _photo_url(u: User) -> Optional[str]:
    stamp = aware(u.photo_updated_at)
    return f"/api/v1/auth/me/photo?v={int(stamp.timestamp() * 1000)}" if stamp else None


def me_out(u: User) -> MeOut:
    return MeOut(photo_url=_photo_url(u), id=u.id, name=u.name, email=u.email, role=u.role, role_label=role_label(u.role),
                 language=u.language, onboarded=u.onboarded,
                 village=u.village, commune=u.commune, district=u.district, province=u.province,
                 home="/admin" if u.role == ROLE_MANAGER else "/dashboard", password_set=u.password_set)


@router.get("/csrf")
def csrf(request: Request, response: Response) -> dict:
    """Make sure the browser has a CSRF cookie before its first POST."""
    scope = auth_scope(request)
    cookie = "pl_admin_csrf" if scope == "admin" else "pl_user_csrf"
    value = request.cookies.get(cookie) or set_csrf_cookie(response, scope)
    return {"csrf": value}


def _checked_location(province: str, district: str, commune: str, village: str) -> tuple:
    """English names of a real province > district > commune > village chain from the official list (dropdowns)."""
    found = geography_service.canonical(province, district, commune, village)
    if found is None:
        raise HTTPException(status_code=422, detail="Choose your location from the lists.")
    return found


@router.post("/register", response_model=MeOut, status_code=201)
@limiter.limit(LIMIT_AUTH)
def register(request: Request, response: Response, body: RegisterIn, db: Session = Depends(get_db)) -> MeOut:
    if db.query(User.id).filter(User.email == body.email).first() is not None:
        raise HTTPException(status_code=409, detail="This email cannot be used. Log in or use another email.")
    province, district, commune, village = _checked_location(body.province, body.district, body.commune, body.village)
    user = User(email=body.email, name=body.name, password_hash=hash_password(body.password),
                role=ROLE_USER, language=body.language, village=village, commune=commune,
                district=district, province=province)  # role is never taken from the request
    db.add(user)
    db.flush()
    start_session(db, user, response, "user")
    user.last_login_at = utcnow()
    db.commit()
    return me_out(user)


@router.post("/login", response_model=MeOut)
@limiter.limit(LIMIT_AUTH)
def login(request: Request, response: Response, body: LoginIn, db: Session = Depends(get_db)) -> MeOut:
    """Same error for unknown email, wrong password, locked or blocked account."""
    fail = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=LOGIN_ERROR)
    user = db.query(User).filter(User.email == normalize_email(body.email)).first()
    scope = auth_scope(request)
    now = utcnow()
    if user is None:
        verify_password(None, body.password)  # same work as a real check
        raise fail
    locked = user.locked_until is not None and aware(user.locked_until) > now  # type: ignore[operator]
    ok = verify_password(user.password_hash, body.password)
    if locked or user.is_blocked:
        raise fail
    if not ok:
        user.failed_logins += 1
        if user.failed_logins >= MAX_FAILED_LOGINS:
            user.locked_until = now + timedelta(minutes=LOCK_MINUTES)
            user.failed_logins = 0
            log_event(db, None, "account_locked", detail=f"user {user.id}")
        db.commit()
        raise fail
    if scope == "admin" and user.role != ROLE_MANAGER:
        raise fail  # a user account never gets into the admin area
    if scope == "user" and user.role == ROLE_MANAGER:
        scope = "admin"  # an admin signing in on the user page gets an admin session; the page sends them to /admin
    elif scope == "user" and user.role != ROLE_USER:
        raise fail
    user.failed_logins = 0
    user.locked_until = None
    user.last_login_at = now
    start_session(db, user, response, scope)
    db.commit()
    return me_out(user)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> Response:
    end_session(db, request, response)
    db.commit()
    response.status_code = 204
    return response


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(current_user)) -> MeOut:
    return me_out(user)


@router.patch("/me", response_model=MeOut)
def update_me(body: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> MeOut:
    if body.name is not None:
        name = " ".join(body.name.split())
        if not name:
            raise HTTPException(status_code=422, detail="Enter your name.")
        user.name = name
    if body.email is not None and body.email != user.email:
        if not body.current_password or not verify_password(user.password_hash, body.current_password):
            raise HTTPException(status_code=400, detail="Enter your current password to change your email.")
        if db.query(User.id).filter(User.email == body.email, User.id != user.id).first() is not None:
            raise HTTPException(status_code=409, detail="This email cannot be used.")
        user.email = body.email
    if body.language is not None:
        user.language = body.language
    if body.onboarded is not None:
        user.onboarded = body.onboarded
    location = (body.province, body.district, body.commune, body.village)
    if any(v is not None for v in location):
        if any(v is None for v in location):
            raise HTTPException(status_code=422, detail="Choose your province, district, commune and village.")
        user.province, user.district, user.commune, user.village = _checked_location(*location)  # type: ignore[arg-type]
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This email cannot be used.")
    return me_out(user)


# --------------------------------------------------------------------------- profile photo

LIMIT_PHOTO = "20/minute"


@router.get("/me/photo")
def my_photo(user: User = Depends(current_user)) -> Response:
    """The signed-in account's own photo. Images are opened as <img>, so the scope comes from ?scope=."""
    if user.photo is None:
        raise HTTPException(status_code=404, detail="No profile photo.")
    return Response(user.photo.data, media_type="image/jpeg")


@router.put("/me/photo", response_model=MeOut)
@limiter.limit(LIMIT_PHOTO)
async def upload_my_photo(request: Request, file: UploadFile = File(...), user: User = Depends(current_user),
                          db: Session = Depends(get_db)) -> MeOut:
    """Add or replace the profile photo: JPEG, PNG or WebP, stored as a 512x512 JPEG without metadata."""
    limit = get_settings().max_photo_mb * 1024 * 1024
    raw = await file.read(limit + 1)
    try:
        jpeg = clean_avatar(raw)  # rejects files over the limit, non-images and decompression bombs
    except PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    now = utcnow()
    if user.photo is None:
        user.photo = UserPhoto(data=jpeg, updated_at=now)
    else:
        user.photo.data, user.photo.updated_at = jpeg, now
    user.photo_updated_at = now
    db.commit()
    return me_out(user)


@router.delete("/me/photo", response_model=MeOut)
@limiter.limit(LIMIT_PHOTO)
def delete_my_photo(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)) -> MeOut:
    user.photo = None
    user.photo_updated_at = None
    db.commit()
    return me_out(user)


@router.post("/change-password", status_code=204)
@limiter.limit(LIMIT_AUTH)
def change_password(request: Request, body: ChangePasswordIn, user: User = Depends(current_user),
                    db: Session = Depends(get_db)) -> Response:
    if not verify_password(user.password_hash, body.current_password):
        raise HTTPException(status_code=400, detail="Current password is wrong.")
    user.password_hash = hash_password(body.new_password)
    end_all_sessions(db, user.id, keep_request=request)  # sign out other devices
    db.commit()
    return Response(status_code=204)


@router.post("/set-password", status_code=204)
@limiter.limit(LIMIT_AUTH)
def set_password(request: Request, body: SetPasswordIn, user: User = Depends(current_user),
                 db: Session = Depends(get_db)) -> Response:
    """First password (and location, if missing) of an account made by Google sign-in. Works once; later changes need the current password."""
    if user.password_set:
        raise HTTPException(status_code=409, detail="This account already has a password.")
    if not all((user.province, user.district, user.commune, user.village)):
        user.province, user.district, user.commune, user.village = _checked_location(
            body.province, body.district, body.commune, body.village)
    user.password_hash = hash_password(body.new_password)
    user.password_set = True
    end_all_sessions(db, user.id, keep_request=request)
    db.commit()
    return Response(status_code=204)


@router.post("/delete-account", status_code=204)
@limiter.limit(LIMIT_AUTH)
def delete_account(request: Request, response: Response, body: DeleteAccountIn,
                   user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    if not verify_password(user.password_hash, body.password):
        raise HTTPException(status_code=400, detail="Password is wrong.")
    if user.role == ROLE_MANAGER:
        admins = db.query(User).filter(User.role == ROLE_MANAGER, User.is_blocked.is_(False)).count()
        if admins <= 1:
            raise HTTPException(status_code=409, detail="You are the only admin. Create another admin first.")
    log_event(db, None, "account_deleted", detail=f"{role_label(user.role)} account {user.id} deleted itself")
    end_session(db, request, response)
    db.delete(user)
    db.commit()
    response.status_code = 204
    return response


@router.post("/request-password-reset", status_code=202)
@limiter.limit(LIMIT_AUTH)
def request_password_reset(request: Request, background_tasks: BackgroundTasks, body: ResetRequestIn,
                           db: Session = Depends(get_db)) -> dict:
    """Email a one-time reset link without revealing whether an account exists."""
    email = normalize_email(body.email)
    settings = get_settings()
    dev_console = not _smtp_configured()
    if dev_console and settings.environment.lower() == "production":
        raise HTTPException(status_code=503, detail="Password reset email is not configured. Contact your administrator.")
    user = db.query(User).filter(User.email == email, User.role == ROLE_USER).first()
    if user is not None:
        now = utcnow()
        db.query(PasswordReset).filter(PasswordReset.user_id == user.id, PasswordReset.used_at.is_(None)).update(
            {PasswordReset.used_at: now}, synchronize_session=False
        )
        token = secrets.token_urlsafe(32)
        db.add(PasswordReset(user_id=user.id, token_hash=token_hash(token),
                             expires_at=now + timedelta(minutes=settings.reset_link_minutes)))
        db.commit()
        if dev_console:
            # Local development without SMTP: print the link to the backend log instead of emailing it.
            logger.warning("SMTP not configured. Password reset link (dev only): %s", _reset_link(token))
        else:
            background_tasks.add_task(_send_reset_email, user.email, token)
    return {"detail": "If a user account matches that email, a reset link will be sent."}


@router.post("/reset-password", status_code=204)
@limiter.limit(LIMIT_AUTH)
def reset_password(request: Request, body: ResetIn, db: Session = Depends(get_db)) -> Response:
    """Use a one-time link from the reset email (or scripts/reset_link.py)."""
    row = db.query(PasswordReset).filter(PasswordReset.token_hash == token_hash(body.token)).first()
    if row is None or row.used_at is not None or aware(row.expires_at) <= utcnow():  # type: ignore[operator]
        raise HTTPException(status_code=400, detail="This reset link is invalid or expired. Request a new one.")
    user = db.get(User, row.user_id)
    if user is None:
        raise HTTPException(status_code=400, detail="This reset link is invalid or expired. Request a new one.")
    user.password_hash = hash_password(body.new_password)
    user.password_set = True
    user.failed_logins = 0
    user.locked_until = None
    row.used_at = utcnow()
    end_all_sessions(db, user.id)
    db.commit()
    return Response(status_code=204)
