"""Admin endpoints. Every route requires a logged-in Admin (DB role MANAGER): visitor 401, User 403."""

from datetime import datetime, timezone
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.models import Alert, FieldReport, ImportRun, Incident, User, WildfireHotspot
from app.routers.incidents import _weather_for, report_out
from app.schemas import AlertOut, FieldReportOut, ImportRunOut
from app.security import LIMIT_ADMIN, LIMIT_IMPORT, limiter, require_admin
from app.services import alert_service
from app.services.audit import log_event
from app.services.import_service import run_import, run_live_import, run_replay_import
from app.services.incident_service import rebuild_incidents
from app.services.report_service import photo_path, video_path
from app.services.scoring_service import real_detections, score_cells
from app.services.weather_service import prefetch_weather

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], dependencies=[Depends(require_admin)])


def _import_summary(result) -> Dict[str, object]:
    return {
        "run_id": result.run_id,
        "source": result.source,
        "rows_read": result.parsed.total_rows,
        "cambodia_rows": len(result.parsed.records),
        "outside_cambodia_rows": result.parsed.outside_cambodia_rows,
        "invalid_rows": result.parsed.invalid_rows,
        "inserted": result.inserted,
        "duplicates_updated": result.updated,
        "score_status_counts": dict(result.status_counts),
        "weather_cells_ok": result.weather_cells_ok,
        "weather_cells_missing": result.weather_cells_missing,
        "incidents": result.incidents,
        "dates": [d.isoformat() for d in result.dates],
        "message": result.message,
    }


@router.get("/check")
def check_admin() -> Dict[str, bool]:
    """Returns ok if the caller is a logged-in admin."""
    return {"ok": True}


@router.post("/import/live")
@limiter.limit(LIMIT_IMPORT)
async def import_live(request: Request, db: Session = Depends(get_db)) -> Dict[str, object]:
    """Download the NASA FIRMS 7-day VIIRS file now (same as the 3-hour schedule)."""
    try:
        return _import_summary(await run_live_import(db, trigger="admin"))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Live import failed: {exc}") from exc


@router.post("/import/replay")
@limiter.limit(LIMIT_IMPORT)
async def import_replay(request: Request, db: Session = Depends(get_db)) -> Dict[str, object]:
    """Load the bundled real NASA snapshot (works offline using the bundled weather snapshot)."""
    try:
        return _import_summary(await run_replay_import(db))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/import/csv")
@limiter.limit(LIMIT_IMPORT)
async def import_csv(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)) -> Dict[str, object]:
    """Upload a NASA FIRMS VIIRS CSV."""
    settings = get_settings()
    name = file.filename or "upload.csv"
    if not name.lower().endswith(".csv"):
        raise HTTPException(status_code=415, detail="Only .csv files are accepted.")
    max_bytes = settings.max_upload_mb * 1024 * 1024
    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File larger than {settings.max_upload_mb} MB.")
    try:
        result = await run_import(db, content, f"upload: {name[:200]}", "upload")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    db.commit()
    return _import_summary(result)


@router.get("/import/runs", response_model=List[ImportRunOut])
def import_runs(limit: int = Query(default=20, ge=1, le=200), db: Session = Depends(get_db)) -> List[ImportRunOut]:
    return [ImportRunOut.model_validate(r) for r in db.query(ImportRun).order_by(ImportRun.id.desc()).limit(limit)]


@router.post("/rescore")
@limiter.limit(LIMIT_IMPORT)
async def rescore_all(request: Request, db: Session = Depends(get_db)) -> Dict[str, object]:
    """Re-score every stored detection with the current model and rebuild incidents."""
    keys = {
        (d, la, lo)
        for d, la, lo in real_detections(db)
        .with_entities(WildfireHotspot.acq_date, WildfireHotspot.lat_grid, WildfireHotspot.lon_grid)
        .distinct()
    }
    # Rescore must refresh missing/incomplete observations first. Imports already prefetch in
    # batches; without this, rescore used cache-only weather and left NOAA-20 rows unscored.
    scoreable_keys = {
        (d, la, lo)
        for d, la, lo in real_detections(db)
        .filter(WildfireHotspot.satellite == "N20")
        .with_entities(WildfireHotspot.acq_date, WildfireHotspot.lat_grid, WildfireHotspot.lon_grid)
        .distinct()
    }
    weather_stats = await prefetch_weather(db, scoreable_keys)
    counts, _ = await score_cells(db, keys, allow_fetch=False)
    rebuild_incidents(db, {k[0] for k in keys})
    db.commit()
    return {"cells": len(keys), "score_status_counts": dict(counts), "weather": weather_stats}


# --------------------------------------------------------------------------- alerts


@router.get("/alerts", response_model=List[AlertOut])
def list_alerts(
    status: Optional[Literal["draft", "approved", "sent", "failed", "discarded"]] = None,
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
) -> List[AlertOut]:
    q = db.query(Alert)
    if status:
        q = q.filter(Alert.status == status)
    return [AlertOut.model_validate(a) for a in q.order_by(Alert.id.desc()).limit(limit)]


@router.post("/incidents/{incident_id}/alerts", response_model=AlertOut, status_code=201)
@limiter.limit(LIMIT_ADMIN)
async def draft_alert(request: Request, incident_id: int, db: Session = Depends(get_db),
                      actor: User = Depends(require_admin)) -> AlertOut:
    """Create an alert draft for preview. Nothing is sent."""
    inc = db.query(Incident).options(selectinload(Incident.alerts)).filter(Incident.id == incident_id).first()
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found.")
    alert = await alert_service.create_draft(inc, _weather_for(db, inc))
    db.add(alert)
    log_event(db, actor, "alert_drafted", inc.id)
    db.commit()
    db.refresh(alert)
    return AlertOut.model_validate(alert)


def _get_alert(db: Session, alert_id: int) -> Alert:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found.")
    return alert


@router.get("/early-warning")
def early_warning_status(db: Session = Depends(get_db)) -> Dict[str, object]:
    """Automatic early-warning settings and today's preview (nothing is sent)."""
    s = get_settings()
    facts = alert_service.build_early_warning_facts(db, exclude_areas=alert_service.early_warning_areas_sent_today(db))
    return {
        "enabled": s.auto_early_warning_enabled,
        "min_score_pct": round(s.auto_early_warning_min_score * 100),
        "destination_configured": bool(s.telegram_bot_token.strip() and s.effective_telegram_alert_chat_id),
        "pending_areas": [a["name"] for a in (facts or {}).get("areas", [])],
        "message_text": alert_service.compose_early_warning(facts)[2] if facts else None,
    }


@router.post("/early-warning/send")
@limiter.limit(LIMIT_ADMIN)
async def send_early_warning_now(request: Request, db: Session = Depends(get_db),
                                 actor: User = Depends(require_admin)) -> Dict[str, object]:
    """Run the automatic early warning now (same rules as the schedule: each area once per day)."""
    result = await alert_service.run_early_warning(db)
    if result.get("alert_id"):
        log_event(db, actor, "early_warning_manual_run", None, ", ".join(result.get("areas", [])))
        db.commit()
    if result.get("error"):
        raise HTTPException(status_code=502, detail=f"Early warning not delivered: {result['error']}")
    return result


@router.post("/alerts/daily", response_model=AlertOut, status_code=201)
@limiter.limit(LIMIT_ADMIN)
def draft_daily_bulletin(request: Request, db: Session = Depends(get_db),
                         actor: User = Depends(require_admin)) -> AlertOut:
    """Create a 07:00-style daily news bulletin draft for preview. Nothing is sent."""
    alert = alert_service.create_daily_bulletin_draft(db)
    db.add(alert)
    log_event(db, actor, "daily_bulletin_drafted", None)
    db.commit()
    db.refresh(alert)
    return AlertOut.model_validate(alert)


@router.post("/alerts/urgent/{incident_id}", response_model=AlertOut, status_code=201)
@limiter.limit(LIMIT_ADMIN)
def draft_urgent_bulletin(request: Request, incident_id: int, db: Session = Depends(get_db),
                          actor: User = Depends(require_admin)) -> AlertOut:
    """Create an urgent news bulletin draft for a critical incident. Nothing is sent."""
    inc = db.get(Incident, incident_id)
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found.")
    alert = alert_service.create_urgent_bulletin_draft(inc, _weather_for(db, inc))
    db.add(alert)
    log_event(db, actor, "urgent_bulletin_drafted", inc.id)
    db.commit()
    db.refresh(alert)
    return AlertOut.model_validate(alert)


@router.post("/alerts/{alert_id}/approve", response_model=AlertOut)
def approve_alert(alert_id: int, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> AlertOut:
    alert = _get_alert(db, alert_id)
    if alert.status not in ("draft", "failed"):
        raise HTTPException(status_code=409, detail=f"Alert is {alert.status}; only drafts can be approved.")
    alert.status = "approved"
    alert.approved_at = datetime.now(timezone.utc)
    log_event(db, actor, "alert_approved", alert.incident_id)
    if alert.kind == "incident" and alert.incident is not None and alert.incident.risk_level == "CRITICAL":
        has_urgent = (
            db.query(Alert.id)
            .filter(Alert.incident_id == alert.incident_id, Alert.kind == "urgent", Alert.status != "discarded")
            .first()
        )
        if not has_urgent:
            db.add(alert_service.create_urgent_bulletin_draft(alert.incident, _weather_for(db, alert.incident)))
    db.commit()
    return AlertOut.model_validate(alert)


@router.post("/alerts/{alert_id}/send", response_model=AlertOut)
@limiter.limit(LIMIT_ADMIN)
async def send_alert(request: Request, alert_id: int, db: Session = Depends(get_db),
                     actor: User = Depends(require_admin)) -> AlertOut:
    """Send an approved alert to the Telegram channel (and matching bot subscribers for bulletins)."""
    alert = _get_alert(db, alert_id)
    if alert.status != "approved":
        raise HTTPException(status_code=409, detail="Approve the alert before sending it.")
    try:
        settings = get_settings()
        text, buttons = alert_service.links_to_buttons(alert.message_text)
        alert.telegram_message_id = await alert_service.send_telegram(
            text, chat_id=settings.effective_telegram_alert_chat_id, html_mode=True, buttons=buttons,
            sticker=alert_service.STICKERS.get(alert.kind or "", alert_service.STICKERS["incident"]),
        )
        alert.status = "sent"
        alert.sent_at = datetime.now(timezone.utc)
        alert.error = None
        if alert.incident is not None and alert.incident.status in ("new", "assigned"):
            alert.incident.status = "alerted"
        if alert.kind in ("daily", "urgent"):
            await alert_service.notify_subscribers_for_broadcast(db, alert)
        log_event(db, actor, "alert_sent", alert.incident_id)
    except Exception as exc:  # noqa: BLE001
        alert.status = "failed"
        alert.error = str(exc)[:500]
    db.commit()
    if alert.status == "failed":
        raise HTTPException(status_code=502, detail=alert.error)
    return AlertOut.model_validate(alert)


@router.post("/alerts/{alert_id}/discard", response_model=AlertOut)
def discard_alert(alert_id: int, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> AlertOut:
    alert = _get_alert(db, alert_id)
    if alert.status == "sent":
        raise HTTPException(status_code=409, detail="A sent alert cannot be discarded.")
    alert.status = "discarded"
    log_event(db, actor, "alert_discarded", alert.incident_id)
    db.commit()
    return AlertOut.model_validate(alert)


@router.put("/alerts/{alert_id}/message", response_model=AlertOut)
def edit_alert_message(alert_id: int, body: Dict[str, str], db: Session = Depends(get_db),
                       actor: User = Depends(require_admin)) -> AlertOut:
    """Edit the Telegram text before sending. Saving sets the alert back to draft so it is approved again."""
    alert = _get_alert(db, alert_id)
    if alert.status not in ("draft", "approved", "failed"):
        raise HTTPException(status_code=409, detail="Only alerts that are not sent or discarded can be edited.")
    text = (body.get("text") or "").strip()
    if not text:
        raise HTTPException(status_code=422, detail="The message cannot be empty.")
    if len(text) > 3800:
        raise HTTPException(status_code=422, detail="The message is too long for Telegram (max 3800 characters).")
    if "/r/" in text:
        # Ranger report links are private; channel posts must never carry them.
        raise HTTPException(status_code=422, detail="Remove the ranger report link (/r/...): it must not go to the public channel.")
    alert.message_text = alert_service.editable_to_html(text)
    alert.status = "draft"
    alert.error = None
    if "edited" not in (alert.writer or ""):
        alert.writer = f"{alert.writer or 'template'} + edited by admin"[:64]
    log_event(db, actor, "alert_edited", alert.incident_id, f"alert {alert.id}")
    db.commit()
    return AlertOut.model_validate(alert)


@router.get("/notifications/stream")
async def admin_notifications_stream(request: Request):
    """Real-time version of /notifications for the admin bell (Server-Sent Events, ?scope=admin)."""
    from app.services.sse import stream

    return stream(request, admin_notifications, every_s=3)


@router.get("/notifications")
def admin_notifications(db: Session = Depends(get_db)) -> Dict[str, object]:
    """For the admin bell: new reports from subscribers (to check) and from ranger teams (to read)."""
    from app.models import MiniObservation, MiniUser

    users = (db.query(MiniObservation, MiniUser.name).join(MiniUser, MiniUser.id == MiniObservation.user_id)
             .filter(MiniObservation.status.in_(("unverified", "in_review")))
             .order_by(MiniObservation.id.desc()).limit(20).all())
    rangers = (db.query(FieldReport).filter(FieldReport.reviewed_at.is_(None))
               .order_by(FieldReport.id.desc()).limit(20).all())
    items = [{"type": "user_report", "id": o.id, "at": o.created_at, "title": f"{o.place}, {o.province}",
              "who": name, "kind": o.kind, "severity": o.severity, "checked": o.ai_checked_at is not None,
              "href": "/admin/mini-app"} for o, name in users]
    items += [{"type": "ranger_report", "id": r.id, "at": r.created_at, "title": f"#{r.incident_id}" if r.incident_id else "",
               "who": r.reporter, "kind": r.kind, "severity": None, "checked": False,
               "href": "/admin/reports"} for r in rangers]
    items.sort(key=lambda x: x["at"], reverse=True)
    return {"user_reports": len(users), "ranger_reports": len(rangers), "items": items[:25]}


# --------------------------------------------------------------------------- field reports


@router.get("/reports", response_model=List[FieldReportOut])
def list_reports(
    unreviewed: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> List[FieldReportOut]:
    q = db.query(FieldReport)
    if unreviewed:
        q = q.filter(FieldReport.reviewed_at.is_(None))
    return [report_out(r) for r in q.order_by(FieldReport.id.desc()).limit(limit)]


@router.post("/reports/{report_id}/review", response_model=FieldReportOut)
def review_report(report_id: int, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> FieldReportOut:
    """Mark a field report as read by an admin."""
    report = db.get(FieldReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    if report.reviewed_at is None:
        report.reviewed_at = datetime.now(timezone.utc)
        report.reviewed_by = actor.id
        log_event(db, actor, "report_reviewed", report.incident_id, f"report {report.id} ({report.kind})")
        db.commit()
    return report_out(report)


@router.delete("/reports/{report_id}", status_code=204)
def delete_report(report_id: int, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> None:
    report = db.get(FieldReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    if report.photo_filename:
        try:
            photo_path(report.photo_filename).unlink()
        except FileNotFoundError:
            pass
    if report.video_filename:
        try:
            video_path(report.video_filename).unlink()
        except FileNotFoundError:
            pass
    log_event(db, actor, "report_deleted", report.incident_id, f"report {report.id}")
    db.delete(report)
    db.commit()
