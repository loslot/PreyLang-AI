"""Telegram Mini App identity.

The app sends Telegram's signed `initData` with every request (Authorization: tma <initData>).
We check the signature with the bot token here, so no password, cookie or session is needed and the
user ID can not be faked. https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
"""

import hashlib
import hmac
import json
import time
from typing import Any, Dict, Optional
from urllib.parse import parse_qsl

from fastapi import Depends, HTTPException, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import MiniUser
from app.security import aware, utcnow


class InitDataError(ValueError):
    pass


def validate_init_data(init_data: str, bot_token: str, max_age_s: int) -> Dict[str, Any]:
    """Return the Telegram user, or raise InitDataError."""
    if not init_data or len(init_data) > 8192:
        raise InitDataError("missing")
    if not bot_token:
        raise InitDataError("bot token not configured")
    pairs = parse_qsl(init_data, keep_blank_values=True)
    data = dict(pairs)
    if len(data) != len(pairs):
        raise InitDataError("repeated field")
    got = data.pop("hash", "")
    check = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    secret = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    want = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(want.encode(), got.encode()):
        raise InitDataError("bad signature")
    try:
        age = time.time() - int(data["auth_date"])
        user = json.loads(data["user"])
        int(user["id"])
    except (KeyError, ValueError, TypeError) as exc:
        raise InitDataError("incomplete") from exc
    if age > max_age_s or age < -300:
        raise InitDataError("expired")
    return user


def _telegram_user(request: Request) -> Optional[Dict[str, Any]]:
    """None = guest (no Telegram data sent). Bad or expired data is always an error, never a guest."""
    settings = get_settings()
    scheme, _, value = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "tma":
        return None
    if value == "dev" and settings.mini_dev_login_allowed:
        return {"id": 1, "first_name": "Local", "last_name": "Tester", "language_code": "km"}
    try:
        return validate_init_data(value, settings.telegram_bot_token.strip(), settings.mini_auth_max_age_hours * 3600)
    except InitDataError as exc:
        raise HTTPException(status_code=401, detail=f"Telegram sign-in failed ({exc}). Close and open the app again.") from exc


def mini_user_optional(request: Request, db: Session = Depends(get_db)) -> Optional[MiniUser]:
    tg = _telegram_user(request)
    if tg is None:
        return None
    tid = str(int(tg["id"]))
    name = " ".join(f"{tg.get('first_name') or ''} {tg.get('last_name') or ''}".split())[:160]
    photo = str(tg.get("photo_url") or "")
    photo = photo if photo.startswith("https://") and len(photo) <= 500 else None
    user = db.query(MiniUser).filter(MiniUser.telegram_id == tid).first()
    if user is None:
        user = MiniUser(telegram_id=tid, name=name, photo_url=photo, language="km")
        db.add(user)
        try:
            db.commit()
        except IntegrityError:  # two first requests at the same moment
            db.rollback()
            user = db.query(MiniUser).filter(MiniUser.telegram_id == tid).one()
    elif user.name != name or user.photo_url != photo or (utcnow() - aware(user.last_seen_at)).total_seconds() > 600:
        user.name, user.photo_url, user.last_seen_at = name, photo, utcnow()
        db.commit()
    return user


def mini_user(user: Optional[MiniUser] = Depends(mini_user_optional)) -> MiniUser:
    if user is None:
        raise HTTPException(status_code=401, detail="Open this app inside Telegram to use this service.")
    return user
