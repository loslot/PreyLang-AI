"""Email + password accounts. /register creates USER accounts only; the role is always set here."""

import re
from datetime import timedelta
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ROLE_MANAGER, ROLE_USER, PasswordReset, User
from app.security import (
    CSRF_COOKIE,
    LIMIT_AUTH,
    LOCK_MINUTES,
    LOGIN_ERROR,
    MAX_FAILED_LOGINS,
    MIN_PASSWORD_LEN,
    aware,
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

router = APIRouter(prefix="/api/v1/auth", tags=["accounts"])

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")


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

    _email = field_validator("email")(_check_email)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Enter your name.")
        return v


class LoginIn(_Strict):
    email: str = Field(max_length=254)
    password: str = Field(max_length=256)


class ChangePasswordIn(_Strict):
    current_password: str = Field(max_length=256)
    new_password: str = Field(min_length=MIN_PASSWORD_LEN, max_length=256)


class DeleteAccountIn(_Strict):
    password: str = Field(max_length=256)


class ResetIn(_Strict):
    token: str = Field(min_length=10, max_length=200)
    new_password: str = Field(min_length=MIN_PASSWORD_LEN, max_length=256)


class ProfileIn(_Strict):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    language: Optional[Literal["km", "en"]] = None
    onboarded: Optional[bool] = None


class MeOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    role_label: str
    language: str
    onboarded: bool
    home: str


def me_out(u: User) -> MeOut:
    return MeOut(id=u.id, name=u.name, email=u.email, role=u.role, role_label=role_label(u.role),
                 language=u.language, onboarded=u.onboarded,
                 home="/admin" if u.role == ROLE_MANAGER else "/dashboard")


@router.get("/csrf")
def csrf(request: Request, response: Response) -> dict:
    """Make sure the browser has a CSRF cookie before its first POST."""
    value = request.cookies.get(CSRF_COOKIE) or set_csrf_cookie(response)
    return {"csrf": value}


@router.post("/register", response_model=MeOut, status_code=201)
@limiter.limit(LIMIT_AUTH)
def register(request: Request, response: Response, body: RegisterIn, db: Session = Depends(get_db)) -> MeOut:
    if db.query(User.id).filter(User.email == body.email).first() is not None:
        raise HTTPException(status_code=409, detail="This email cannot be used. Log in or use another email.")
    user = User(email=body.email, name=body.name, password_hash=hash_password(body.password),
                role=ROLE_USER, language=body.language)  # role is never taken from the request
    db.add(user)
    db.flush()
    start_session(db, user, response)
    user.last_login_at = utcnow()
    db.commit()
    return me_out(user)


@router.post("/login", response_model=MeOut)
@limiter.limit(LIMIT_AUTH)
def login(request: Request, response: Response, body: LoginIn, db: Session = Depends(get_db)) -> MeOut:
    """Same error for unknown email, wrong password, locked or blocked account."""
    fail = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=LOGIN_ERROR)
    user = db.query(User).filter(User.email == normalize_email(body.email)).first()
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
    user.failed_logins = 0
    user.locked_until = None
    user.last_login_at = now
    start_session(db, user, response)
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
    if body.language is not None:
        user.language = body.language
    if body.onboarded is not None:
        user.onboarded = body.onboarded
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


@router.post("/reset-password", status_code=204)
@limiter.limit(LIMIT_AUTH)
def reset_password(request: Request, body: ResetIn, db: Session = Depends(get_db)) -> Response:
    """Use a one-time link made by scripts/reset_link.py."""
    row = db.query(PasswordReset).filter(PasswordReset.token_hash == token_hash(body.token)).first()
    if row is None or row.used_at is not None or aware(row.expires_at) <= utcnow():  # type: ignore[operator]
        raise HTTPException(status_code=400, detail="This reset link is invalid or expired. Ask an admin for a new one.")
    user = db.get(User, row.user_id)
    if user is None:
        raise HTTPException(status_code=400, detail="This reset link is invalid or expired. Ask an admin for a new one.")
    user.password_hash = hash_password(body.new_password)
    user.failed_logins = 0
    user.locked_until = None
    row.used_at = utcnow()
    end_all_sessions(db, user.id)
    db.commit()
    return Response(status_code=204)
