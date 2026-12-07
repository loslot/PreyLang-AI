from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.config import BASE_DIR, get_settings
from app.database import get_db
from app.models import FieldReport, ImportRun, Incident, WeatherObservation, WildfireHotspot
from app.schemas import (
    AlertOut,
    AreaSummaryResponse,
    DateCount,
    DetectionBrief,
    FieldReportOut,
    ImportRunOut,
    IncidentDetail,
    IncidentListResponse,
    IncidentOut,
    PriorityOut,
    ScoreExplanation,
    StatusResponse,
    WeatherObservationOut,
)
from app.security import limiter
from app.services.alert_service import KH_TZ
from app.services.area_service import area_summary, latest_data_date
from app.services.firms_service import border_filter_status, snap_to_grid
from app.services.ml_service import SCORE_MEANING, ml_service
from app.services.report_service import REPORT_KINDS, PhotoError, clean_photo, photo_path, save_photo

router = APIRouter(prefix="/api/v1", tags=["incidents"])

LIMIT_REPORT = "10/minute"


def _local_time(day: date, hhmm: str) -> str:
    if not hhmm or len(hhmm) != 4:
        return day.isoformat()
    t = datetime(day.year, day.month, day.day, int(hhmm[:2]), int(hhmm[2:]), tzinfo=timezone.utc)
    return t.astimezone(KH_TZ).strftime("%Y-%m-%d %H:%M")


def _weather_for(db: Session, inc: Incident) -> Optional[WeatherObservation]:
    return (
        db.query(WeatherObservation)
        .filter(WeatherObservation.obs_date == inc.incident_date,
                WeatherObservation.lat_grid == snap_to_grid(inc.latitude),
                WeatherObservation.lon_grid == snap_to_grid(inc.longitude))
        .first()
    )


def incident_out(db: Session, inc: Incident, cls=IncidentOut, **extra) -> Any:
    top = db.get(WildfireHotspot, inc.top_detection_id) if inc.top_detection_id else None
    explanation = None
    if top is not None and top.score_explanation:
        try:
            explanation = ScoreExplanation.model_validate(top.score_explanation)
        except Exception:  # noqa: BLE001
            explanation = None
    weather = _weather_for(db, inc)
    wind_toward = (
        round((weather.wind_direction_deg + 180.0) % 360.0, 1)
        if weather is not None and weather.wind_direction_deg is not None
        else None
    )
    latest_alert = inc.alerts[0] if inc.alerts else None
    latest_report = inc.reports[0] if inc.reports else None
    return cls(
        id=inc.id,
        incident_date=inc.incident_date,
        latitude=inc.latitude,
        longitude=inc.longitude,
        radius_km=inc.radius_km,
        detection_count=inc.detection_count,
        max_frp=inc.max_frp,
        total_frp=inc.total_frp,
        max_score=inc.max_score,
        risk_level=inc.risk_level,
        score_status=top.score_status if top is not None else "pending",
        protected_area_name=inc.protected_area_name,
        satellites=inc.satellites,
        first_time_utc=inc.first_time_utc,
        last_time_utc=inc.last_time_utc,
        local_time=_local_time(inc.incident_date, inc.last_time_utc),
        priority_score=inc.priority_score,
        priority_rank=inc.priority_rank,
        priority=PriorityOut.model_validate(inc.priority_parts) if inc.priority_parts else None,
        weather=WeatherObservationOut.model_validate(weather) if weather else None,
        wind_toward_deg=wind_toward,
        explanation=explanation,
        alert_status=latest_alert.status if latest_alert else None,
        reports_count=len(inc.reports),
        latest_report_kind=latest_report.kind if latest_report else None,
        **extra,
    )


def report_out(r: FieldReport) -> FieldReportOut:
    return FieldReportOut(id=r.id, incident_id=r.incident_id, kind=r.kind, note=r.note,  # type: ignore[arg-type]
                          reporter=r.reporter, has_photo=bool(r.photo_filename), created_at=r.created_at)


@router.get("/incidents/dates", response_model=List[DateCount])
def incident_dates(days: int = Query(default=14, ge=1, le=120), db: Session = Depends(get_db)) -> List[DateCount]:
    """Dates that have data (most recent first), for the time slider."""
    latest = latest_data_date(db)
    if latest is None:
        return []
    start = latest - timedelta(days=days - 1)
    inc = dict(
        db.query(Incident.incident_date, func.count(Incident.id))
        .filter(Incident.incident_date >= start).group_by(Incident.incident_date).all()
    )
    det = dict(
        db.query(WildfireHotspot.acq_date, func.count(WildfireHotspot.id))
        .filter(WildfireHotspot.acq_date >= start, WildfireHotspot.confidence != "simulated")
        .group_by(WildfireHotspot.acq_date).all()
    )
    out = [DateCount(date=d, incidents=int(inc.get(d, 0)), detections=int(det.get(d, 0)))
           for d in sorted(set(inc) | set(det), reverse=True)]
    return out


@router.get("/incidents", response_model=IncidentListResponse)
def list_incidents(
    day: Optional[date] = Query(default=None, alias="date", description="Default: latest date with data"),
    protected_area: Optional[str] = Query(default=None, max_length=255),
    limit: int = Query(default=200, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> IncidentListResponse:
    """Incidents for one day, ranked by patrol priority (rank 1 = go here first)."""
    latest = latest_data_date(db)
    target = day or latest
    if target is None:
        return IncidentListResponse(date=None, latest_date=None, total=0, items=[])
    q = (db.query(Incident).options(selectinload(Incident.alerts), selectinload(Incident.reports))
         .filter(Incident.incident_date == target))
    if protected_area:
        q = q.filter(Incident.protected_area_name == protected_area)
    rows = q.order_by(Incident.priority_rank.asc()).limit(limit).all()
    return IncidentListResponse(date=target, latest_date=latest, total=len(rows),
                                items=[incident_out(db, i) for i in rows])


@router.get("/incidents/{incident_id}", response_model=IncidentDetail)
def get_incident(incident_id: int, db: Session = Depends(get_db)) -> IncidentDetail:
    inc = (db.query(Incident).options(selectinload(Incident.alerts), selectinload(Incident.reports))
           .filter(Incident.id == incident_id).first())
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found.")
    detections = (db.query(WildfireHotspot).filter(WildfireHotspot.incident_id == inc.id)
                  .order_by(WildfireHotspot.frp.desc()).all())
    return incident_out(
        db, inc, cls=IncidentDetail,
        detections=[DetectionBrief(id=d.id, latitude=d.latitude, longitude=d.longitude, acq_time=d.acq_time,
                                   frp=d.frp, satellite=d.satellite, confidence=d.confidence,
                                   risk_score=d.risk_score, score_status=d.score_status) for d in detections],
        alerts=[AlertOut.model_validate(a) for a in inc.alerts if a.status != "discarded"],
        reports=[report_out(r) for r in inc.reports],
    )


@router.post("/incidents/{incident_id}/reports", response_model=FieldReportOut, status_code=201)
@limiter.limit(LIMIT_REPORT)
async def create_report(
    request: Request,
    incident_id: int,
    kind: str = Form(...),
    note: Optional[str] = Form(default=None, max_length=1000),
    reporter: Optional[str] = Form(default=None, max_length=100),
    photo: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
) -> FieldReportOut:
    """Field report from a ranger or community member. Photos are cleaned of GPS/metadata."""
    if kind not in REPORT_KINDS:
        raise HTTPException(status_code=422, detail=f"kind must be one of {', '.join(REPORT_KINDS)}")
    if db.get(Incident, incident_id) is None:
        raise HTTPException(status_code=404, detail="Incident not found.")
    filename = None
    if photo is not None and photo.filename:
        raw = await photo.read(get_settings().max_photo_mb * 1024 * 1024 + 1)
        try:
            filename = save_photo(clean_photo(raw))
        except PhotoError as exc:
            raise HTTPException(status_code=415, detail=str(exc)) from exc
    report = FieldReport(incident_id=incident_id, kind=kind,
                         note=(note or "").strip() or None, reporter=(reporter or "").strip() or None,
                         photo_filename=filename)
    db.add(report)
    db.commit()
    db.refresh(report)
    return report_out(report)


@router.get("/reports/{report_id}/photo")
def report_photo(report_id: int, db: Session = Depends(get_db)) -> FileResponse:
    report = db.get(FieldReport, report_id)
    if report is None or not report.photo_filename:
        raise HTTPException(status_code=404, detail="No photo.")
    try:
        return FileResponse(photo_path(report.photo_filename), media_type="image/jpeg")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="No photo.") from exc


@router.get("/areas/summary", response_model=AreaSummaryResponse)
def areas_summary(day: Optional[date] = Query(default=None, alias="date"),
                  db: Session = Depends(get_db)) -> AreaSummaryResponse:
    """Per protected area: incidents on the day, 7-day trend, same dates in past years."""
    target = day or latest_data_date(db) or date.today()
    return AreaSummaryResponse.model_validate(area_summary(db, target))


@router.get("/model/metrics")
def model_metrics() -> Dict[str, Any]:
    """The model's own test results (metrics.json), shown on the trust page."""
    return {
        "metrics": ml_service.metrics or None,
        "status": ml_service.status.status,
        "detail": ml_service.status.detail,
        "estimator": ml_service.status.estimator,
        "explanation_method": ml_service.status.explanation_method,
        "score_meaning": SCORE_MEANING,
    }


def _run_out(run: Optional[ImportRun]) -> Optional[ImportRunOut]:
    return ImportRunOut.model_validate(run) if run else None


@router.get("/status", response_model=StatusResponse)
def status(db: Session = Depends(get_db)) -> StatusResponse:
    settings = get_settings()
    last_ok = db.query(ImportRun).filter(ImportRun.status == "ok").order_by(ImportRun.id.desc()).first()
    last = db.query(ImportRun).order_by(ImportRun.id.desc()).first()
    latest = latest_data_date(db)
    latest_time = None
    if latest:
        t = (db.query(func.max(WildfireHotspot.acq_time))
             .filter(WildfireHotspot.acq_date == latest, WildfireHotspot.confidence != "simulated").scalar())
        latest_time = f"{latest.isoformat()} {t[:2]}:{t[2:]} UTC" if t else latest.isoformat()
    stale = True
    if last_ok and last_ok.finished_at:
        finished = last_ok.finished_at if last_ok.finished_at.tzinfo else last_ok.finished_at.replace(tzinfo=timezone.utc)
        stale = datetime.now(timezone.utc) - finished > timedelta(hours=settings.live_import_interval_hours * 2)

    replay_path = Path(settings.replay_csv_path)
    replay_path = replay_path if replay_path.is_absolute() else BASE_DIR / replay_path
    busiest = (
        db.query(Incident.incident_date, func.count(Incident.id)).group_by(Incident.incident_date)
        .order_by(func.count(Incident.id).desc(), Incident.incident_date.desc()).first()
    )
    return StatusResponse(
        latest_data_date=latest,
        latest_detection_utc=latest_time,
        last_successful_import=_run_out(last_ok),
        last_import=_run_out(last),
        stale=stale,
        live_import_enabled=settings.live_import_enabled,
        live_import_interval_hours=settings.live_import_interval_hours,
        model_loaded=ml_service.is_model_loaded,
        model_status=ml_service.status.status,
        score_meaning=SCORE_MEANING,
        border_filter=border_filter_status()["mode"],
        telegram_configured=bool(settings.telegram_bot_token.strip() and settings.telegram_chat_id.strip()),
        gemini_configured=bool(settings.gemini_api_key.strip()),
        replay_available=replay_path.exists(),
        replay_busiest_day=busiest[0] if busiest else None,
        totals={
            "detections": db.query(func.count(WildfireHotspot.id)).filter(WildfireHotspot.confidence != "simulated").scalar() or 0,
            "incidents": db.query(func.count(Incident.id)).scalar() or 0,
            "field_reports": db.query(func.count(FieldReport.id)).scalar() or 0,
        },
    )

