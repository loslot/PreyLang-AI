"""Telegram Bot webhook (public, verified by X-Telegram-Bot-Api-Secret-Token) and admin bot telemetry."""

import hmac
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import AuditEvent, Incident, TelegramQuestionLog, TelegramSubscriber, Team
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


@router.get("/api/v1/admin/telegram/tracking", dependencies=[Depends(require_admin)])
def admin_telegram_tracking(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Track bot subscribers (counts only, no IDs) and ranger Telegram groups."""
    now = datetime.now(timezone.utc)
    subs = db.query(TelegramSubscriber.language, TelegramSubscriber.subscriptions, TelegramSubscriber.created_at).all()

    def _aware(dt: datetime) -> datetime:
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)

    by_lang: Counter = Counter()
    areas: Counter = Counter()
    per_day: Counter = Counter()
    new_7 = new_30 = with_areas = 0
    start = (now - timedelta(days=29)).date()
    for lang, subscriptions, created in subs:
        by_lang[lang or "km"] += 1
        names = [str(a) for a in (subscriptions or []) if str(a).strip()]
        if names:
            with_areas += 1
        areas.update(names)
        created = _aware(created)
        if created >= now - timedelta(days=7):
            new_7 += 1
        if created >= now - timedelta(days=30):
            new_30 += 1
        if created.date() >= start:
            per_day[created.date()] += 1

    base = len(subs) - sum(per_day.values())
    growth = []
    running = base
    for i in range(30):
        d = start + timedelta(days=i)
        running += per_day.get(d, 0)
        growth.append({"date": d.isoformat(), "new": per_day.get(d, 0), "total": running})

    open_counts = dict(db.query(Incident.team_id, func.count(Incident.id))
                       .filter(Incident.team_id.isnot(None), Incident.status != "closed")
                       .group_by(Incident.team_id).all())
    last_tasks: Dict[str, Any] = {}
    task_counts: Counter = Counter()
    for detail, at in (db.query(AuditEvent.detail, AuditEvent.at)
                       .filter(AuditEvent.kind == "team_task_sent")
                       .order_by(AuditEvent.at.desc()).all()):
        if detail:
            task_counts[detail] += 1
            last_tasks.setdefault(detail, at)
    teams = db.query(Team).order_by(Team.active.desc(), Team.name).all()
    groups = [{
        "id": t.id,
        "name": t.name,
        "base_area": t.base_area,
        "leader": t.leader,
        "active": t.active,
        "telegram_linked": bool((t.telegram_chat_id or "").strip()),
        "open_incidents": int(open_counts.get(t.id, 0)),
        "tasks_sent": int(task_counts.get(t.name, 0)),
        "last_task_at": last_tasks.get(t.name),
    } for t in teams]

    return {
        "subscribers": {
            "total": len(subs),
            "new_7d": new_7,
            "new_30d": new_30,
            "with_area_subscriptions": with_areas,
            "by_language": dict(by_lang),
            "top_areas": [{"area": a, "count": c} for a, c in areas.most_common(10)],
            "growth_30d": growth,
        },
        "ranger_groups": {
            "total": len(teams),
            "active": sum(1 for t in teams if t.active),
            "telegram_linked": sum(1 for g in groups if g["telegram_linked"]),
            "active_unlinked": sum(1 for g in groups if g["active"] and not g["telegram_linked"]),
            "groups": groups,
        },
    }
