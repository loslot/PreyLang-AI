from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AIAdvisory, WeatherObservation, WildfireHotspot
from app.schemas import AIAdvisoryOut, PredictRequest, PredictResponse
from app.services.firms_service import find_protected_area, snap_to_grid
from app.services.gemini_service import generate_khmer_advisory
from app.services.ml_service import ml_service

router = APIRouter(prefix="/api/v1", tags=["prediction & simulator"])


@router.post("/predict", response_model=PredictResponse)
async def predict_wildfire_risk(
    payload: PredictRequest,
    db: Session = Depends(get_db),
) -> PredictResponse:
    """Run ML wildfire risk prediction and optional Gemini Khmer advisory generation."""
    resolved_protected_area = payload.protected_area_name or find_protected_area(
        payload.lat, payload.lon
    )

    risk_score, risk_level, dry_heat_index, contributions = ml_service.predict(
        fire_count=payload.fire_count,
        max_frp=payload.max_frp,
        bright_ti4=payload.bright_ti4,
        bright_ti5=payload.bright_ti5,
        temp_max_c=payload.temp_max_c,
        wind_speed_kmh=payload.wind_speed_kmh,
        soil_moisture=payload.soil_moisture,
        precip_mm=payload.precip_mm,
        protected_area_name=resolved_protected_area,
    )

    advisory_data = None
    if payload.generate_advisory:
        advisory_data = await generate_khmer_advisory(
            latitude=payload.lat,
            longitude=payload.lon,
            risk_score=risk_score,
            risk_level=risk_level,
            frp=payload.max_frp,
            temp_max_c=payload.temp_max_c,
            wind_speed_kmh=payload.wind_speed_kmh,
            wind_direction_deg=payload.wind_direction_deg,
            soil_moisture=payload.soil_moisture,
            precip_mm=payload.precip_mm,
            protected_area_name=resolved_protected_area,
        )

    hotspot_id = None
    saved_advisory = None

    if payload.save_to_db:
        today = date.today()
        lat_grid = snap_to_grid(payload.lat)
        lon_grid = snap_to_grid(payload.lon)

        existing_weather = (
            db.query(WeatherObservation)
            .filter(
                WeatherObservation.obs_date == today,
                WeatherObservation.lat_grid == lat_grid,
                WeatherObservation.lon_grid == lon_grid,
            )
            .first()
        )
        if not existing_weather:
            db.add(
                WeatherObservation(
                    obs_date=today,
                    lat_grid=lat_grid,
                    lon_grid=lon_grid,
                    temp_max_c=payload.temp_max_c,
                    wind_speed_kmh=payload.wind_speed_kmh,
                    wind_direction_deg=payload.wind_direction_deg,
                    precip_mm=payload.precip_mm,
                    soil_moisture=payload.soil_moisture,
                    dry_heat_index=dry_heat_index,
                )
            )

        hotspot = WildfireHotspot(
            acq_date=today,
            acq_time=datetime.now(timezone.utc).strftime("%H%M"),
            latitude=round(payload.lat, 6),
            longitude=round(payload.lon, 6),
            lat_grid=lat_grid,
            lon_grid=lon_grid,
            bright_ti4=payload.bright_ti4,
            bright_ti5=payload.bright_ti5,
            frp=payload.max_frp,
            confidence="simulated",
            daynight="D",
            protected_area_name=resolved_protected_area,
            risk_score=risk_score,
            risk_level=risk_level,
        )
        db.add(hotspot)
        db.flush()
        hotspot_id = hotspot.id

        if advisory_data is not None:
            adv = AIAdvisory(
                hotspot_id=hotspot.id,
                risk_level=risk_level,
                alert_khmer=str(advisory_data["alert_khmer"]),
                alert_english=str(advisory_data["alert_english"]),
                recommended_actions_khmer=list(advisory_data["recommended_actions_khmer"]),
                model_used=str(advisory_data["model_used"]),
            )
            db.add(adv)
            db.flush()
            saved_advisory = AIAdvisoryOut.model_validate(adv)

        db.commit()
    elif advisory_data is not None:
        saved_advisory = AIAdvisoryOut(
            id=0,
            hotspot_id=0,
            risk_level=risk_level,
            alert_khmer=str(advisory_data["alert_khmer"]),
            alert_english=str(advisory_data["alert_english"]),
            recommended_actions_khmer=list(advisory_data["recommended_actions_khmer"]),
            model_used=str(advisory_data["model_used"]),
            created_at=datetime.now(timezone.utc),
        )

    return PredictResponse(
        risk_score=risk_score,
        risk_level=risk_level,  # type: ignore[arg-type]
        dry_heat_index=dry_heat_index,
        protected_area_name=resolved_protected_area,
        model_backend=ml_service.model_backend,
        hotspot_id=hotspot_id,
        advisory=saved_advisory,
        feature_importance_summary=contributions,
    )
