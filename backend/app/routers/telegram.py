"""Telegram Bot webhook (public, verified by X-Telegram-Bot-Api-Secret-Token) and admin bot telemetry."""

import hmac
from typing import Any, Dict

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import TelegramQuestionLog, TelegramSubscriber
from app.security import require_admin
from app.services.telegram_bot_service import dispatch_telegram_action, handle_update

router = APIRouter(tags=["telegram"])


@router.post("/api/v1/telegram/webhook")
async def telegram_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: str = Header(default=""),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Receive Telegram Bot API updates. Verifies the secret token when configured."""
    settings = get_settings()
    expected = settings.telegram_webhook_secret.strip()
    if not expected:
        raise HTTPException(status_code=503, detail="Telegram webhook secret is not configured.")
    if not hmac.compare_digest(x_telegram_bot_api_secret_token, expected):
        raise HTTPException(status_code=403, detail="Invalid Telegram webhook secret.")

    update = await request.json()
    action = await handle_update(db, update)
    if action:
        await dispatch_telegram_action(action)
    return {"ok": True}


@router.get("/api/v1/admin/telegram/status", dependencies=[Depends(require_admin)])
def admin_telegram_status(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Subscriber count, configuration status, recent anonymous questions, and failed replies."""
    settings = get_settings()
    sub_count = db.query(func.count(TelegramSubscriber.id)).scalar() or 0
    recent = (
        db.query(TelegramQuestionLog)
        .order_by(TelegramQuestionLog.id.desc())
        .limit(25)
        .all()
    )
    failed = (
        db.query(TelegramQuestionLog)
        .filter(TelegramQuestionLog.status.in_(("failed", "fallback")))
        .order_by(TelegramQuestionLog.id.desc())
        .limit(25)
        .all()
    )

    def _row(q: TelegramQuestionLog) -> Dict[str, Any]:
        return {
            "id": q.id,
            "created_at": q.created_at,
            "language": q.language,
            "kind": q.kind,
            "question_text": q.question_text,
            "writer": q.writer,
            "status": q.status,
            "error_reason": q.error_reason,
        }

    return {
        "bot_token_configured": bool(settings.telegram_bot_token.strip()),
        "channel_id_configured": bool(settings.effective_telegram_channel_id),
        "alert_group_override_configured": bool(settings.telegram_alert_chat_id.strip()),
        "webhook_secret_configured": bool(settings.telegram_webhook_secret.strip()),
        "bot_username": settings.telegram_bot_username.strip() or None,
        "bot_url": settings.telegram_bot_url or None,
        "channel_url": settings.telegram_public_url.strip() or None,
        "subscriber_count": int(sub_count),
        "recent_questions": [_row(r) for r in recent],
        "failed_replies": [_row(f) for f in failed],
    }
