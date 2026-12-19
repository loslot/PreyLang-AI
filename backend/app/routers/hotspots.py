from collections import Counter
from datetime import date
from pathlib import Path
from typing import Dict, List, Literal, Optional, Tuple

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy import and_, desc, func, select
from sqlalchemy.orm import Session, joinedload

from app.config import BASE_DIR, get_settings
from app.database import get_db
from app.models import AIAdvisory, WeatherObservation, WildfireHotspot
from app.schemas import (
    AIAdvisoryOut,
    HotspotListResponse,
    HotspotOut,
    IngestSummaryResponse,
    ScoreExplanation,
    WeatherObservationOut,
)
from app.security import LIMIT_ADMIN, LIMIT_IMPORT, limiter, require_admin
from app.services.firms_service import border_filter_status, find_management_zone
from app.services.gemini_service import generate_khmer_advisory
from app.services.import_service import run_import
from app.services.scoring_service import real_detections
from app.services.weather_service import fetch_weather_for_grid

router = APIRouter(prefix="/api/v1", tags=["hotspots & advisories"])

RISK_LEVELS = ("LOW", "MEDIUM", "HIGH", "CRITICAL")


def _build_hotspot_out(
    hotspot: WildfireHotspot,
    weather_map: Dict[Tuple[date, float, float], Optional[WeatherObservation]],
) -> HotspotOut:
    weather_obs = weather_map.get((hotspot.acq_date, hotspot.lat_grid, hotspot.lon_grid))
    latest_adv = hotspot.advisories[0] if hotspot.advisories else None
    zone = find_management_zone(hotspot.latitude, hotspot.longitude)
    explanation = None
    if hotspot.score_explanation:
        try:
            explanation = ScoreExplanation.model_validate(hotspot.score_explanation)
        except Exception:  # noqa: BLE001  stored explanation unreadable -> unavailable
            explanation = None
    return HotspotOut(
        id=hotspot.id,
        acq_date=hotspot.acq_date,
        acq_time=hotspot.acq_time,
        latitude=hotspot.latitude,
        longitude=hotspot.longitude,
        lat_grid=hotspot.lat_grid,
        lon_grid=hotspot.lon_grid,
        bright_ti4=hotspot.bright_ti4,
        bright_ti5=hotspot.bright_ti5,
        frp=hotspot.frp,
        confidence=hotspot.confidence,
        daynight=hotspot.daynight,
        satellite=hotspot.satellite,
        protected_area_name=hotspot.protected_area_name,
        management_zone_name=zone.get("name") if zone else None,
        management_zone_category=zone.get("category") if zone else None,
        risk_score=hotspot.risk_score,
        risk_level=hotspot.risk_level,  # type: ignore[arg-type]
        score_status=hotspot.score_status,
        score_explanation=explanation,
        model_version=hotspot.model_version,
        created_at=hotspot.created_at,
        weather=WeatherObservationOut.model_validate(weather_obs) if weather_obs else None,
        latest_advisory=AIAdvisoryOut.model_validate(latest_adv) if latest_adv else None,
    )


def _fetch_weather_lookup(
    db: Session,
    hotspots: List[WildfireHotspot],
) -> Dict[Tuple[date, float, float], Optional[WeatherObservation]]:
    if not hotspots:
        return {}
    dates = {h.acq_date for h in hotspots}
    rows = db.query(WeatherObservation).filter(WeatherObservation.obs_date.in_(dates)).all()
    return {(w.obs_date, w.lat_grid, w.lon_grid): w for w in rows}


@router.post(
    "/ingest/firms-csv",
    response_model=IngestSummaryResponse,
    dependencies=[Depends(require_admin)],
)
@limiter.limit(LIMIT_IMPORT)
async def ingest_firms_csv(
    request: Request,
    file: Optional[UploadFile] = File(default=None),
    use_sample: bool = Query(default=False, description="Load the bundled real NASA FIRMS replay snapshot"),
    generate_advisories: bool = Query(default=False, description="Legacy; alerts are now created per incident"),
    db: Session = Depends(get_db),
) -> IngestSummaryResponse:
    """Admin: import a NASA FIRMS VIIRS CSV, keep Cambodia detections, add weather, scores, incidents.

    Importing the same data twice does not create duplicates.
    """
    settings = get_settings()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    use_snapshot = False

    if file is not None:
        filename = file.filename or "upload.csv"
        if not filename.lower().endswith(".csv"):
            raise HTTPException(status_code=415, detail="Only .csv files are accepted.")
        if file.content_type not in (None, "", "text/csv", "application/vnd.ms-excel",
                                     "application/octet-stream", "text/plain"):
            raise HTTPException(status_code=415, detail=f"Unsupported content type {file.content_type}.")
        csv_bytes = await file.read(max_bytes + 1)
        if len(csv_bytes) > max_bytes:
            raise HTTPException(status_code=413, detail=f"File larger than {settings.max_upload_mb} MB.")
        source_name, trigger = f"upload: {Path(filename).name[:200]}", "upload"
    elif use_sample:
        sample_path = Path(settings.replay_csv_path)
        if not sample_path.is_absolute():
            sample_path = BASE_DIR / sample_path
        if not sample_path.exists():
            raise HTTPException(status_code=404, detail="Replay snapshot not found.")
        csv_bytes = sample_path.read_bytes()
        source_name, trigger, use_snapshot = f"replay: {sample_path.name}", "replay", True
    else:
        raise HTTPException(status_code=400, detail="Upload a CSV file or set use_sample=true.")

    try:
        result = await run_import(db, csv_bytes, source_name, trigger, use_snapshot=use_snapshot)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    db.commit()

    hydrated = (
        db.query(WildfireHotspot)
        .options(joinedload(WildfireHotspot.advisories))
        .filter(WildfireHotspot.id.in_(result.ids))
        .order_by(desc(WildfireHotspot.risk_score).nullslast())
        .all()
        if result.ids
        else []
    )
    weather_map = _fetch_weather_lookup(db, hydrated)
    risk_breakdown = Counter(h.risk_level for h in hydrated if h.risk_level)
    return IngestSummaryResponse(
        source=source_name,
        total_rows_read=result.parsed.total_rows,
        cambodia_rows_matched=len(result.parsed.records),
        filtered_out_rows=result.parsed.total_rows - len(result.parsed.records),
        invalid_rows=result.parsed.invalid_rows,
        outside_cambodia_rows=result.parsed.outside_cambodia_rows,
        inserted=result.inserted,
        duplicates_updated=result.updated,
        weather_grid_cells_used=result.weather_cells_ok,
        weather_unavailable_cells=result.weather_cells_missing,
        risk_breakdown={lvl: risk_breakdown.get(lvl, 0) for lvl in RISK_LEVELS},
        score_status_counts=dict(result.status_counts),
        border_filter=border_filter_status()["mode"],
        advisories_generated=0,
        hotspots=[_build_hotspot_out(h, weather_map) for h in hydrated],
    )


@router.get("/hotspots", response_model=HotspotListResponse, dependencies=[Depends(require_admin)])
def list_hotspots(
    risk_level: Optional[Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    protected_area: Optional[str] = Query(default=None, max_length=255),
    limit: int = Query(default=250, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> HotspotListResponse:
    """Real NASA detections in Cambodia with optional filters and summary numbers."""
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=422, detail="start_date must be on or before end_date.")

    filters = []
    if risk_level:
        filters.append(WildfireHotspot.risk_level == risk_level)
    if start_date:
        filters.append(WildfireHotspot.acq_date >= start_date)
    if end_date:
        filters.append(WildfireHotspot.acq_date <= end_date)
    if protected_area:
        escaped = protected_area.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        filters.append(WildfireHotspot.protected_area_name.ilike(f"%{escaped}%", escape="\\"))

    base = real_detections(db)
    if filters:
        base = base.filter(and_(*filters))

    hotspots = (
        base.options(joinedload(WildfireHotspot.advisories))
        .order_by(desc(WildfireHotspot.acq_date), desc(WildfireHotspot.risk_score).nullslast())
        .limit(limit)
        .all()
    )
    weather_map = _fetch_weather_lookup(db, hotspots)
    items = [_build_hotspot_out(h, weather_map) for h in hotspots]

    # Summary numbers cover ALL matching detections, not just the returned page.
    ids = base.with_entities(WildfireHotspot.id).subquery()
    total = db.query(func.count()).select_from(ids).scalar() or 0
    level_counts = dict(
        db.query(WildfireHotspot.risk_level, func.count(WildfireHotspot.id))
        .filter(WildfireHotspot.id.in_(select(ids.c.id)))
        .group_by(WildfireHotspot.risk_level)
        .all()
    )
    avg_temp, avg_wind = (
        db.query(func.avg(WeatherObservation.temp_max_c), func.avg(WeatherObservation.wind_speed_kmh))
        .select_from(WildfireHotspot)
        .join(WeatherObservation, and_(
            WeatherObservation.obs_date == WildfireHotspot.acq_date,
            WeatherObservation.lat_grid == WildfireHotspot.lat_grid,
            WeatherObservation.lon_grid == WildfireHotspot.lon_grid,
        ))
        .filter(WildfireHotspot.id.in_(select(ids.c.id)))
        .one()
    )
    alerts = (
        db.query(func.count(func.distinct(AIAdvisory.hotspot_id)))
        .filter(AIAdvisory.hotspot_id.in_(select(ids.c.id)))
        .scalar() or 0
    )

    return HotspotListResponse(
        total=total,
        returned=len(items),
        limit=limit,
        risk_counts={lvl: int(level_counts.get(lvl, 0)) for lvl in RISK_LEVELS},
        unscored_count=int(level_counts.get(None, 0)),
        avg_temp_max_c=round(float(avg_temp), 1) if avg_temp is not None else None,
        avg_wind_speed_kmh=round(float(avg_wind), 1) if avg_wind is not None else None,
        active_alerts_count=int(alerts),
        items=items,
    )


async def _create_advisory(
    hotspot: WildfireHotspot, weather: Optional[WeatherObservation]
) -> Optional[AIAdvisory]:
    """Build an alert draft only from real numbers; None if any input is unavailable."""
    if hotspot.risk_score is None or hotspot.risk_level is None or weather is None:
        return None
    needed = (weather.temp_max_c, weather.wind_speed_kmh, weather.wind_direction_deg,
              weather.soil_moisture, weather.precip_mm)
    if any(v is None for v in needed):
        return None
    adv_data = await generate_khmer_advisory(
        latitude=hotspot.latitude,
        longitude=hotspot.longitude,
        risk_score=hotspot.risk_score,
        risk_level=hotspot.risk_level,
        frp=hotspot.frp,
        temp_max_c=weather.temp_max_c,  # type: ignore[arg-type]
        wind_speed_kmh=weather.wind_speed_kmh,  # type: ignore[arg-type]
        wind_direction_deg=weather.wind_direction_deg,  # type: ignore[arg-type]
        soil_moisture=weather.soil_moisture,  # type: ignore[arg-type]
        precip_mm=weather.precip_mm,  # type: ignore[arg-type]
        protected_area_name=hotspot.protected_area_name,
    )
    return AIAdvisory(
        hotspot_id=hotspot.id,
        risk_level=hotspot.risk_level,
        alert_khmer=str(adv_data["alert_khmer"]),
        alert_english=str(adv_data["alert_english"]),
        recommended_actions_khmer=list(adv_data["recommended_actions_khmer"]),
        model_used=str(adv_data["model_used"]),
    )


@router.post(
    "/advisories/generate/{hotspot_id}",
    response_model=AIAdvisoryOut,
    dependencies=[Depends(require_admin)],
)
@limiter.limit(LIMIT_ADMIN)
async def generate_advisory_for_hotspot(
    request: Request,
    hotspot_id: int,
    db: Session = Depends(get_db),
) -> AIAdvisoryOut:
    """Admin: create a new Khmer/English alert draft for a real detection."""
    hotspot = real_detections(db).filter(WildfireHotspot.id == hotspot_id).first()
    if not hotspot:
        raise HTTPException(status_code=404, detail=f"Hotspot {hotspot_id} not found.")
    if hotspot.risk_score is None:
        raise HTTPException(
            status_code=409,
            detail=f"No model score for this hotspot ({hotspot.score_status}); alert not created.",
        )

    weather = await fetch_weather_for_grid(db, hotspot.lat_grid, hotspot.lon_grid, hotspot.acq_date)
    advisory = await _create_advisory(hotspot, weather)
    if advisory is None:
        raise HTTPException(status_code=409, detail="Weather for this hotspot is unavailable; alert not created.")
    db.add(advisory)
    db.commit()
    db.refresh(advisory)
    return AIAdvisoryOut.model_validate(advisory)
