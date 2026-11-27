from collections import Counter
from datetime import date
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import and_, desc
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.database import get_db
from app.models import AIAdvisory, WeatherObservation, WildfireHotspot
from app.schemas import (
    AIAdvisoryOut,
    HotspotListResponse,
    HotspotOut,
    IngestSummaryResponse,
    WeatherObservationOut,
)
from app.services.firms_service import parse_firms_csv
from app.services.gemini_service import generate_khmer_advisory
from app.services.ml_service import ml_service
from app.services.weather_service import fetch_weather_for_grid

router = APIRouter(prefix="/api/v1", tags=["hotspots & advisories"])


def _build_hotspot_out(
    hotspot: WildfireHotspot,
    weather_map: Dict[Tuple[date, float, float], WeatherObservation],
) -> HotspotOut:
    weather_obs = weather_map.get((hotspot.acq_date, hotspot.lat_grid, hotspot.lon_grid))
    latest_adv = hotspot.advisories[0] if hotspot.advisories else None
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
        protected_area_name=hotspot.protected_area_name,
        risk_score=hotspot.risk_score,
        risk_level=hotspot.risk_level,
        created_at=hotspot.created_at,
        weather=WeatherObservationOut.model_validate(weather_obs) if weather_obs else None,
        latest_advisory=AIAdvisoryOut.model_validate(latest_adv) if latest_adv else None,
    )


def _fetch_weather_lookup(
    db: Session,
    hotspots: List[WildfireHotspot],
) -> Dict[Tuple[date, float, float], WeatherObservation]:
    if not hotspots:
        return {}
    dates = {h.acq_date for h in hotspots}
    rows = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.obs_date.in_(dates))
        .all()
    )
    return {(w.obs_date, w.lat_grid, w.lon_grid): w for w in rows}


@router.post("/ingest/firms-csv", response_model=IngestSummaryResponse)
async def ingest_firms_csv(
    file: Optional[UploadFile] = File(default=None),
    use_sample: bool = Query(default=False, description="Load built-in Cambodia FIRMS sample CSV"),
    generate_advisories: bool = Query(default=True, description="Auto-generate Khmer alerts for HIGH/CRITICAL hotspots"),
    db: Session = Depends(get_db),
) -> IngestSummaryResponse:
    """Ingest NASA FIRMS CSV, filter Cambodia coordinates, enrich with weather & ML risk."""
    settings = get_settings()

    if file is not None:
        csv_bytes = await file.read()
        source_name = file.filename or "uploaded_firms.csv"
    elif use_sample:
        sample_path = Path(settings.sample_firms_csv_path)
        if not sample_path.is_absolute():
            sample_path = Path(__file__).resolve().parent.parent.parent / sample_path
        if not sample_path.exists():
            raise HTTPException(status_code=404, detail="Sample FIRMS CSV fixture not found.")
        csv_bytes = sample_path.read_bytes()
        source_name = sample_path.name
    else:
        raise HTTPException(
            status_code=400,
            detail="Provide a CSV file upload or set use_sample=true.",
        )

    try:
        records, total_rows = parse_firms_csv(csv_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Count hotspot density per (acq_date, lat_grid, lon_grid) cell
    cell_counts: Counter[Tuple[date, float, float]] = Counter(
        (r["acq_date"], r["lat_grid"], r["lon_grid"]) for r in records
    )
    cell_max_frp: Dict[Tuple[date, float, float], float] = {}
    for r in records:
        key = (r["acq_date"], r["lat_grid"], r["lon_grid"])
        cell_max_frp[key] = max(cell_max_frp.get(key, 0.0), r["frp"])

    weather_cache: Dict[Tuple[date, float, float], WeatherObservation] = {}
    for key in cell_counts:
        obs_date, lat_grid, lon_grid = key
        weather_cache[key] = await fetch_weather_for_grid(db, lat_grid, lon_grid, obs_date)

    created_hotspots: List[WildfireHotspot] = []
    risk_breakdown: Counter[str] = Counter()
    advisories_generated = 0

    for rec in records:
        key = (rec["acq_date"], rec["lat_grid"], rec["lon_grid"])
        weather_obs = weather_cache[key]

        risk_score, risk_level, _, _ = ml_service.predict(
            fire_count=cell_counts[key],
            max_frp=max(rec["frp"], cell_max_frp[key]),
            bright_ti4=rec["bright_ti4"],
            bright_ti5=rec["bright_ti5"],
            temp_max_c=weather_obs.temp_max_c,
            wind_speed_kmh=weather_obs.wind_speed_kmh,
            soil_moisture=weather_obs.soil_moisture,
            precip_mm=weather_obs.precip_mm,
            protected_area_name=rec["protected_area_name"],
        )

        hotspot = WildfireHotspot(
            acq_date=rec["acq_date"],
            acq_time=rec["acq_time"],
            latitude=rec["latitude"],
            longitude=rec["longitude"],
            lat_grid=rec["lat_grid"],
            lon_grid=rec["lon_grid"],
            bright_ti4=rec["bright_ti4"],
            bright_ti5=rec["bright_ti5"],
            frp=rec["frp"],
            confidence=rec["confidence"],
            daynight=rec["daynight"],
            protected_area_name=rec["protected_area_name"],
            risk_score=risk_score,
            risk_level=risk_level,
        )
        db.add(hotspot)
        db.flush()
        created_hotspots.append(hotspot)
        risk_breakdown[risk_level] += 1

        if generate_advisories and risk_level in {"HIGH", "CRITICAL"}:
            adv_data = await generate_khmer_advisory(
                latitude=hotspot.latitude,
                longitude=hotspot.longitude,
                risk_score=hotspot.risk_score,
                risk_level=hotspot.risk_level,
                frp=hotspot.frp,
                temp_max_c=weather_obs.temp_max_c,
                wind_speed_kmh=weather_obs.wind_speed_kmh,
                wind_direction_deg=weather_obs.wind_direction_deg,
                soil_moisture=weather_obs.soil_moisture,
                precip_mm=weather_obs.precip_mm,
                protected_area_name=hotspot.protected_area_name,
            )
            adv = AIAdvisory(
                hotspot_id=hotspot.id,
                risk_level=hotspot.risk_level,
                alert_khmer=str(adv_data["alert_khmer"]),
                alert_english=str(adv_data["alert_english"]),
                recommended_actions_khmer=list(adv_data["recommended_actions_khmer"]),
                model_used=str(adv_data["model_used"]),
            )
            db.add(adv)
            advisories_generated += 1

    db.commit()

    # Reload with advisories for response
    hotspot_ids = [h.id for h in created_hotspots]
    hydrated = (
        db.query(WildfireHotspot)
        .options(joinedload(WildfireHotspot.advisories))
        .filter(WildfireHotspot.id.in_(hotspot_ids))
        .order_by(desc(WildfireHotspot.risk_score))
        .all()
        if hotspot_ids
        else []
    )

    return IngestSummaryResponse(
        source=source_name,
        total_rows_read=total_rows,
        cambodia_rows_matched=len(created_hotspots),
        filtered_out_rows=max(0, total_rows - len(created_hotspots)),
        weather_grid_cells_used=len(weather_cache),
        risk_breakdown={
            "LOW": risk_breakdown.get("LOW", 0),
            "MEDIUM": risk_breakdown.get("MEDIUM", 0),
            "HIGH": risk_breakdown.get("HIGH", 0),
            "CRITICAL": risk_breakdown.get("CRITICAL", 0),
        },
        advisories_generated=advisories_generated,
        hotspots=[_build_hotspot_out(h, weather_cache) for h in hydrated],
    )


@router.get("/hotspots", response_model=HotspotListResponse)
def list_hotspots(
    risk_level: Optional[str] = Query(default=None, description="LOW, MEDIUM, HIGH, or CRITICAL"),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    protected_area: Optional[str] = Query(default=None),
    limit: int = Query(default=250, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> HotspotListResponse:
    """Query stored Cambodia wildfire hotspots with optional filters and KPI aggregations."""
    filters = []
    if risk_level:
        filters.append(WildfireHotspot.risk_level == risk_level.upper())
    if start_date:
        filters.append(WildfireHotspot.acq_date >= start_date)
    if end_date:
        filters.append(WildfireHotspot.acq_date <= end_date)
    if protected_area:
        filters.append(WildfireHotspot.protected_area_name.ilike(f"%{protected_area}%"))

    query = db.query(WildfireHotspot).options(joinedload(WildfireHotspot.advisories))
    if filters:
        query = query.filter(and_(*filters))

    hotspots = (
        query.order_by(desc(WildfireHotspot.acq_date), desc(WildfireHotspot.risk_score))
        .limit(limit)
        .all()
    )

    weather_map = _fetch_weather_lookup(db, hotspots)
    items = [_build_hotspot_out(h, weather_map) for h in hotspots]

    counts = Counter(h.risk_level for h in hotspots)
    temps = [item.weather.temp_max_c for item in items if item.weather is not None]
    winds = [item.weather.wind_speed_kmh for item in items if item.weather is not None]
    active_alerts = sum(1 for item in items if item.latest_advisory is not None)

    return HotspotListResponse(
        total=len(items),
        risk_counts={
            "LOW": counts.get("LOW", 0),
            "MEDIUM": counts.get("MEDIUM", 0),
            "HIGH": counts.get("HIGH", 0),
            "CRITICAL": counts.get("CRITICAL", 0),
        },
        avg_temp_max_c=round(sum(temps) / len(temps), 1) if temps else None,
        avg_wind_speed_kmh=round(sum(winds) / len(winds), 1) if winds else None,
        active_alerts_count=active_alerts,
        items=items,
    )


@router.post("/advisories/generate/{hotspot_id}", response_model=AIAdvisoryOut)
async def generate_advisory_for_hotspot(
    hotspot_id: int,
    db: Session = Depends(get_db),
) -> AIAdvisoryOut:
    """Generate and persist a fresh Gemini API Khmer & English alert for a specific hotspot."""
    hotspot = db.query(WildfireHotspot).filter(WildfireHotspot.id == hotspot_id).first()
    if not hotspot:
        raise HTTPException(status_code=404, detail=f"Hotspot {hotspot_id} not found.")

    weather_obs = await fetch_weather_for_grid(
        db, hotspot.lat_grid, hotspot.lon_grid, hotspot.acq_date
    )

    adv_data = await generate_khmer_advisory(
        latitude=hotspot.latitude,
        longitude=hotspot.longitude,
        risk_score=hotspot.risk_score,
        risk_level=hotspot.risk_level,
        frp=hotspot.frp,
        temp_max_c=weather_obs.temp_max_c,
        wind_speed_kmh=weather_obs.wind_speed_kmh,
        wind_direction_deg=weather_obs.wind_direction_deg,
        soil_moisture=weather_obs.soil_moisture,
        precip_mm=weather_obs.precip_mm,
        protected_area_name=hotspot.protected_area_name,
    )

    advisory = AIAdvisory(
        hotspot_id=hotspot.id,
        risk_level=hotspot.risk_level,
        alert_khmer=str(adv_data["alert_khmer"]),
        alert_english=str(adv_data["alert_english"]),
        recommended_actions_khmer=list(adv_data["recommended_actions_khmer"]),
        model_used=str(adv_data["model_used"]),
    )
    db.add(advisory)
    db.commit()
    db.refresh(advisory)
    return AIAdvisoryOut.model_validate(advisory)
