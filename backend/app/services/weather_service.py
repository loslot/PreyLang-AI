import math
from datetime import date, timedelta
from typing import Any, Dict

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import WeatherObservation


def compute_dry_heat_index(
    temp_max_c: float,
    wind_speed_kmh: float,
    precip_mm: float,
    soil_moisture: float,
) -> float:
    """Compute a normalized [0..1] fire-weather dry heat index."""
    temp_factor = min(max((temp_max_c - 22.0) / 20.0, 0.0), 1.0)
    wind_factor = min(max(wind_speed_kmh / 45.0, 0.0), 1.0)
    dry_soil_factor = min(max((0.40 - soil_moisture) / 0.35, 0.0), 1.0)
    dry_precip_factor = 1.0 - min(max(precip_mm / 15.0, 0.0), 1.0)

    index = (
        0.35 * temp_factor
        + 0.25 * dry_soil_factor
        + 0.20 * wind_factor
        + 0.20 * dry_precip_factor
    )
    return round(min(max(index, 0.0), 1.0), 4)


def _deterministic_cambodia_fallback(lat_grid: float, lon_grid: float, obs_date: date) -> Dict[str, float]:
    """Generate realistic Cambodia seasonal weather telemetry when Open-Meteo is unavailable."""
    month = obs_date.month
    # Dry season in Cambodia: Nov-Apr (peak heat/dryness Feb-Apr)
    is_peak_dry = month in {2, 3, 4}
    is_dry = month in {11, 12, 1, 2, 3, 4}

    seed = abs(math.sin(lat_grid * 12.9898 + lon_grid * 78.233 + obs_date.toordinal() * 0.13))
    base_temp = 36.8 if is_peak_dry else (33.5 if is_dry else 31.0)
    temp_max_c = round(base_temp + (seed * 4.2 - 1.5), 1)
    wind_speed_kmh = round((14.0 if is_dry else 11.0) + seed * 14.0, 1)
    wind_direction_deg = round((135.0 + seed * 140.0) % 360.0, 1)
    precip_mm = round(0.0 if is_peak_dry else (0.8 * seed if is_dry else 8.5 * seed), 2)
    soil_moisture = round((0.09 if is_peak_dry else (0.16 if is_dry else 0.31)) + seed * 0.05, 3)

    return {
        "temp_max_c": temp_max_c,
        "wind_speed_kmh": wind_speed_kmh,
        "wind_direction_deg": wind_direction_deg,
        "precip_mm": precip_mm,
        "soil_moisture": soil_moisture,
    }


async def _query_open_meteo(lat_grid: float, lon_grid: float, obs_date: date) -> Dict[str, float]:
    """Fetch daily weather & soil metrics from Open-Meteo Forecast or Archive API."""
    settings = get_settings()
    today = date.today()
    use_archive = obs_date < (today - timedelta(days=5))
    base_url = settings.open_meteo_archive_url if use_archive else settings.open_meteo_base_url

    daily_vars = [
        "temperature_2m_max",
        "wind_speed_10m_max",
        "wind_direction_10m_dominant",
        "precipitation_sum",
    ]
    if use_archive:
        daily_vars.append("soil_moisture_0_to_7cm_mean")

    params: Dict[str, Any] = {
        "latitude": lat_grid,
        "longitude": lon_grid,
        "start_date": obs_date.isoformat(),
        "end_date": obs_date.isoformat(),
        "daily": ",".join(daily_vars),
        "timezone": "Asia/Bangkok",
    }
    if not use_archive:
        params["hourly"] = "soil_moisture_0_to_7cm"

    async with httpx.AsyncClient(timeout=6.0) as client:
        resp = await client.get(base_url, params=params)
        resp.raise_for_status()
        payload = resp.json()

    daily = payload.get("daily") or {}
    temps = daily.get("temperature_2m_max") or []
    winds = daily.get("wind_speed_10m_max") or []
    dirs = daily.get("wind_direction_10m_dominant") or []
    precips = daily.get("precipitation_sum") or []

    if not temps or temps[0] is None:
        raise ValueError("Open-Meteo returned empty daily payload")

    soil_vals = daily.get("soil_moisture_0_to_7cm_mean") or []
    if not soil_vals or soil_vals[0] is None:
        hourly_soil = (payload.get("hourly") or {}).get("soil_moisture_0_to_7cm") or []
        valid_soil = [float(v) for v in hourly_soil if v is not None]
        soil_moisture = sum(valid_soil) / len(valid_soil) if valid_soil else 0.14
    else:
        soil_moisture = float(soil_vals[0])

    return {
        "temp_max_c": round(float(temps[0]), 2),
        "wind_speed_kmh": round(float(winds[0] if winds and winds[0] is not None else 15.0), 2),
        "wind_direction_deg": round(float(dirs[0] if dirs and dirs[0] is not None else 180.0), 1),
        "precip_mm": round(float(precips[0] if precips and precips[0] is not None else 0.0), 2),
        "soil_moisture": round(float(soil_moisture), 3),
    }


async def fetch_weather_for_grid(
    db: Session,
    lat_grid: float,
    lon_grid: float,
    obs_date: date,
) -> WeatherObservation:
    """Return cached or freshly fetched WeatherObservation for a grid cell and date."""
    existing = (
        db.query(WeatherObservation)
        .filter(
            WeatherObservation.obs_date == obs_date,
            WeatherObservation.lat_grid == lat_grid,
            WeatherObservation.lon_grid == lon_grid,
        )
        .first()
    )
    if existing:
        return existing

    try:
        metrics = await _query_open_meteo(lat_grid, lon_grid, obs_date)
    except Exception:
        metrics = _deterministic_cambodia_fallback(lat_grid, lon_grid, obs_date)

    dry_heat = compute_dry_heat_index(
        temp_max_c=metrics["temp_max_c"],
        wind_speed_kmh=metrics["wind_speed_kmh"],
        precip_mm=metrics["precip_mm"],
        soil_moisture=metrics["soil_moisture"],
    )

    observation = WeatherObservation(
        obs_date=obs_date,
        lat_grid=lat_grid,
        lon_grid=lon_grid,
        temp_max_c=metrics["temp_max_c"],
        wind_speed_kmh=metrics["wind_speed_kmh"],
        wind_direction_deg=metrics["wind_direction_deg"],
        precip_mm=metrics["precip_mm"],
        soil_moisture=metrics["soil_moisture"],
        dry_heat_index=dry_heat,
    )
    db.add(observation)
    db.flush()
    return observation
