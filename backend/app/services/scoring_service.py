"""Score stored FIRMS detections, one 0.25-degree cell-day at a time.

The model was trained on NOAA-20 VIIRS only. Cell features (fire_count, max_frp) are computed
from the stored NOAA-20 detections of the cell-day, and only NOAA-20 detections get a score.
NOAA-21 detections are kept for the map with score_status "not_model_satellite" and no score.
Re-imports and partial imports give the same result.
"""

from collections import Counter
from datetime import date, datetime, timezone
from typing import Dict, Iterable, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import WeatherObservation, WildfireHotspot
from app.services.firms_service import MODEL_SATELLITE
from app.services.ml_service import ml_service
from app.services.weather_service import fetch_weather_for_grid

CellKey = Tuple[date, float, float]


def real_detections(db: Session):
    """Query base for real NASA detections (never simulator rows)."""
    return db.query(WildfireHotspot).filter(WildfireHotspot.confidence != "simulated")


def _cached_weather(db: Session, key: CellKey) -> Optional[WeatherObservation]:
    obs_date, lat_grid, lon_grid = key
    return (
        db.query(WeatherObservation)
        .filter(WeatherObservation.obs_date == obs_date,
                WeatherObservation.lat_grid == lat_grid,
                WeatherObservation.lon_grid == lon_grid)
        .first()
    )


async def score_cells(
    db: Session, keys: Iterable[CellKey], allow_fetch: bool = True
) -> Tuple[Counter, Dict[CellKey, Optional[WeatherObservation]]]:
    """(Re)score all detections in the given cell-days. Returns status counts and weather.

    allow_fetch=False uses only cached weather (after a batched prefetch, or offline).
    """
    status_counts: Counter = Counter()
    weather_by_cell: Dict[CellKey, Optional[WeatherObservation]] = {}
    now = datetime.now(timezone.utc)

    for key in sorted(set(keys)):
        obs_date, lat_grid, lon_grid = key
        detections = (
            real_detections(db)
            .filter(
                WildfireHotspot.acq_date == obs_date,
                WildfireHotspot.lat_grid == lat_grid,
                WildfireHotspot.lon_grid == lon_grid,
            )
            .all()
        )
        if not detections:
            continue
        for det in detections:
            if det.satellite != MODEL_SATELLITE:
                det.risk_score = det.risk_level = det.model_features = det.score_explanation = None
                det.model_version = None
                det.score_status = "not_model_satellite"
                det.scored_at = now
                status_counts["not_model_satellite"] += 1
        detections = [d for d in detections if d.satellite == MODEL_SATELLITE]
        if not detections:
            continue

        weather = (
            await fetch_weather_for_grid(db, lat_grid, lon_grid, obs_date)
            if allow_fetch
            else _cached_weather(db, key)
        )
        weather_by_cell[key] = weather
        fire_count = len(detections)
        max_frp = max(d.frp for d in detections)

        for det in detections:
            features = ml_service.build_features(
                fire_count=fire_count,
                max_frp=max_frp,
                bright_ti4=det.bright_ti4,
                bright_ti5=det.bright_ti5,
                temp_max_c=weather.temp_max_c if weather else None,
                wind_speed_kmh=weather.wind_speed_kmh if weather else None,
                soil_moisture=weather.soil_moisture if weather else None,
                precip_mm=weather.precip_mm if weather else None,
                in_protected_area=det.protected_area_name is not None,
            )
            pred = ml_service.predict_features(features)
            status = pred.score_status
            if status == "missing_inputs":
                status = "weather_unavailable"

            det.risk_score = pred.risk_score
            det.risk_level = pred.risk_level
            det.score_status = status
            det.model_features = features
            det.score_explanation = pred.explanation
            det.model_version = ml_service.model_backend if pred.risk_score is not None else None
            det.scored_at = now
            status_counts[status] += 1

    db.flush()
    return status_counts, weather_by_cell
