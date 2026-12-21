"""Open-Meteo weather for a 0.25-degree grid cell and date.

There is no invented fallback. If Open-Meteo cannot be reached or returns no value for a
variable, that variable stays None and nothing is cached, so a later import can retry.
"""

import asyncio
import logging
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import WeatherObservation

logger = logging.getLogger(__name__)

# Open-Meteo answers 429 with a JSON reason. Minutely limits clear quickly; hourly/daily ones do not.
_MINUTE_WAIT_S = 65


class OpenMeteoLimitError(Exception):
    """Open-Meteo refused because an hourly or daily limit is used up; retrying now is pointless."""


def _limit_reason(resp: httpx.Response) -> str:
    try:
        return str(resp.json().get("reason") or "")
    except ValueError:
        return ""


async def _get(url: str, params: Dict[str, Any], timeout: float, wait_on_minute_limit: bool = False) -> Any:
    """GET with the API key (if any). On a per-minute 429, background imports wait once and retry;
    requests a person is waiting for fail at once instead."""
    key = get_settings().open_meteo_api_key.strip()
    if key:
        params = {**params, "apikey": key}
    async with httpx.AsyncClient(timeout=timeout) as client:
        for attempt in (1, 2):
            resp = await client.get(url, params=params)
            if resp.status_code != 429:
                resp.raise_for_status()
                return resp.json()
            reason = _limit_reason(resp)
            if wait_on_minute_limit and attempt == 1 and "minut" in reason.lower():
                logger.info("Open-Meteo per-minute limit reached; retrying in %ds.", _MINUTE_WAIT_S)
                await asyncio.sleep(_MINUTE_WAIT_S)
                continue
            raise OpenMeteoLimitError(reason or "429 Too Many Requests")
    raise OpenMeteoLimitError("429 Too Many Requests")


WEATHER_FIELDS = ("temp_max_c", "wind_speed_kmh", "wind_direction_deg", "precip_mm", "soil_moisture")


def compute_dry_heat_index(
    temp_max_c: float,
    wind_speed_kmh: float,
    precip_mm: float,
    soil_moisture: float,
) -> float:
    """Normalized [0..1] dry-heat index. Must stay identical to the training pipeline."""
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


def _first(values: Optional[List[Any]]) -> Optional[float]:
    if not values or values[0] is None:
        return None
    return float(values[0])


async def _query_open_meteo(lat_grid: float, lon_grid: float, obs_date: date) -> Dict[str, Optional[float]]:
    """Fetch daily weather & soil moisture from the Open-Meteo forecast or archive API."""
    settings = get_settings()
    today = date.today()
    use_archive = obs_date < (today - timedelta(days=5))
    forecast_url, archive_url = settings.weather_urls
    base_url = archive_url if use_archive else forecast_url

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

    payload = await _get(base_url, params, timeout=8.0)

    daily = payload.get("daily") or {}
    soil = _first(daily.get("soil_moisture_0_to_7cm_mean"))
    if soil is None:
        hourly_soil = (payload.get("hourly") or {}).get("soil_moisture_0_to_7cm") or []
        valid = [float(v) for v in hourly_soil if v is not None]
        soil = sum(valid) / len(valid) if valid else None

    def rnd(v: Optional[float], n: int) -> Optional[float]:
        return None if v is None else round(v, n)

    return {
        "temp_max_c": rnd(_first(daily.get("temperature_2m_max")), 2),
        "wind_speed_kmh": rnd(_first(daily.get("wind_speed_10m_max")), 2),
        "wind_direction_deg": rnd(_first(daily.get("wind_direction_10m_dominant")), 1),
        "precip_mm": rnd(_first(daily.get("precipitation_sum")), 2),
        "soil_moisture": rnd(soil, 3),
        "source": "open-meteo-archive" if use_archive else "open-meteo-forecast",  # type: ignore[dict-item]
    }


async def fetch_weather_for_grid(
    db: Session,
    lat_grid: float,
    lon_grid: float,
    obs_date: date,
) -> Optional[WeatherObservation]:
    """Return cached or freshly fetched weather, or None if Open-Meteo is unavailable."""
    existing = (
        db.query(WeatherObservation)
        .filter(
            WeatherObservation.obs_date == obs_date,
            WeatherObservation.lat_grid == lat_grid,
            WeatherObservation.lon_grid == lon_grid,
        )
        .first()
    )
    if existing and all(getattr(existing, f) is not None for f in WEATHER_FIELDS):
        return existing

    try:
        metrics = await _query_open_meteo(lat_grid, lon_grid, obs_date)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Open-Meteo unavailable for %s,%s %s: %s", lat_grid, lon_grid, obs_date, exc)
        return existing  # may be None or a partially filled real observation

    if all(metrics.get(f) is None for f in WEATHER_FIELDS):
        return existing

    dry_heat = None
    if None not in (metrics["temp_max_c"], metrics["wind_speed_kmh"], metrics["precip_mm"], metrics["soil_moisture"]):
        dry_heat = compute_dry_heat_index(
            temp_max_c=metrics["temp_max_c"],  # type: ignore[arg-type]
            wind_speed_kmh=metrics["wind_speed_kmh"],  # type: ignore[arg-type]
            precip_mm=metrics["precip_mm"],  # type: ignore[arg-type]
            soil_moisture=metrics["soil_moisture"],  # type: ignore[arg-type]
        )

    observation = existing or WeatherObservation(obs_date=obs_date, lat_grid=lat_grid, lon_grid=lon_grid)
    for f in WEATHER_FIELDS:
        setattr(observation, f, metrics[f])
    observation.dry_heat_index = dry_heat
    observation.source = str(metrics["source"])
    if existing is None:
        db.add(observation)
    db.flush()
    return observation


# ---------------------------------------------------------------------------
# Batched prefetch: many cells and days in a few requests
# ---------------------------------------------------------------------------

_BATCH = 50


def _uses_archive(obs_date: date) -> bool:
    return obs_date < (date.today() - timedelta(days=5))


async def _fetch_batch(cells: List[tuple], start: date, end: date, archive: bool,
                       wait_on_minute_limit: bool = False) -> List[Dict[str, Any]]:
    settings = get_settings()
    daily_vars = ["temperature_2m_max", "wind_speed_10m_max", "wind_direction_10m_dominant", "precipitation_sum"]
    if archive:
        daily_vars.append("soil_moisture_0_to_7cm_mean")
    params: Dict[str, Any] = {
        "latitude": ",".join(str(c[0]) for c in cells),
        "longitude": ",".join(str(c[1]) for c in cells),
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "daily": ",".join(daily_vars),
        "timezone": "Asia/Bangkok",
    }
    if not archive:
        params["hourly"] = "soil_moisture_0_to_7cm"
    forecast_url, archive_url = settings.weather_urls
    payload = await _get(archive_url if archive else forecast_url, params, timeout=30.0,
                         wait_on_minute_limit=wait_on_minute_limit)
    return payload if isinstance(payload, list) else [payload]


def _parse_location(payload: Dict[str, Any], archive: bool) -> Dict[date, Dict[str, Optional[float]]]:
    daily = payload.get("daily") or {}
    days = daily.get("time") or []
    soil_by_day: Dict[str, List[float]] = {}
    if not archive:
        hourly = payload.get("hourly") or {}
        for t, v in zip(hourly.get("time") or [], hourly.get("soil_moisture_0_to_7cm") or []):
            if v is not None:
                soil_by_day.setdefault(t[:10], []).append(float(v))

    def at(name: str, i: int) -> Optional[float]:
        values = daily.get(name) or []
        return float(values[i]) if i < len(values) and values[i] is not None else None

    out: Dict[date, Dict[str, Optional[float]]] = {}
    for i, day in enumerate(days):
        if archive:
            soil = at("soil_moisture_0_to_7cm_mean", i)
        else:
            vals = soil_by_day.get(day) or []
            soil = sum(vals) / len(vals) if vals else None
        out[date.fromisoformat(day)] = {
            "temp_max_c": None if at("temperature_2m_max", i) is None else round(at("temperature_2m_max", i), 2),  # type: ignore[arg-type]
            "wind_speed_kmh": None if at("wind_speed_10m_max", i) is None else round(at("wind_speed_10m_max", i), 2),  # type: ignore[arg-type]
            "wind_direction_deg": None if at("wind_direction_10m_dominant", i) is None else round(at("wind_direction_10m_dominant", i), 1),  # type: ignore[arg-type]
            "precip_mm": None if at("precipitation_sum", i) is None else round(at("precipitation_sum", i), 2),  # type: ignore[arg-type]
            "soil_moisture": None if soil is None else round(soil, 3),
        }
    return out


def store_weather(db: Session, obs_date: date, lat_grid: float, lon_grid: float,
                  metrics: Dict[str, Optional[float]], source: str) -> Optional[WeatherObservation]:
    """Insert or complete a cached weather row with real values (None stays None)."""
    if all(metrics.get(f) is None for f in WEATHER_FIELDS):
        return None
    row = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.obs_date == obs_date,
                WeatherObservation.lat_grid == lat_grid,
                WeatherObservation.lon_grid == lon_grid)
        .first()
    )
    if row is None:
        row = WeatherObservation(obs_date=obs_date, lat_grid=lat_grid, lon_grid=lon_grid)
        db.add(row)
    for f in WEATHER_FIELDS:
        if metrics.get(f) is not None:
            setattr(row, f, metrics[f])
    if None not in (row.temp_max_c, row.wind_speed_kmh, row.precip_mm, row.soil_moisture):
        row.dry_heat_index = compute_dry_heat_index(
            row.temp_max_c, row.wind_speed_kmh, row.precip_mm, row.soil_moisture  # type: ignore[arg-type]
        )
    row.source = source
    return row


def _is_complete(row: Optional[WeatherObservation]) -> bool:
    return row is not None and all(getattr(row, f) is not None for f in WEATHER_FIELDS)


async def prefetch_weather(db: Session, keys, wait_on_minute_limit: bool = False) -> Dict[str, int]:
    """Fetch weather for all (date, lat_grid, lon_grid) keys not yet complete in the cache.

    Returns counts: {"cached", "fetched", "failed_requests"}.
    """
    keys = set(keys)
    if not keys:
        return {"cached": 0, "fetched": 0, "failed_requests": 0}
    dates = {k[0] for k in keys}
    existing = {
        (w.obs_date, w.lat_grid, w.lon_grid): w
        for w in db.query(WeatherObservation).filter(WeatherObservation.obs_date.in_(dates)).all()
    }
    missing = [k for k in keys if not _is_complete(existing.get(k))]
    stats = {"cached": len(keys) - len(missing), "fetched": 0, "failed_requests": 0}

    for archive in (True, False):
        group = [k for k in missing if _uses_archive(k[0]) == archive]
        if not group:
            continue
        cells = sorted({(k[1], k[2]) for k in group})
        start, end = min(k[0] for k in group), max(k[0] for k in group)
        wanted = set(group)
        for i in range(0, len(cells), _BATCH):
            chunk = cells[i:i + _BATCH]
            try:
                payloads = await _fetch_batch(chunk, start, end, archive, wait_on_minute_limit)
            except OpenMeteoLimitError as exc:
                # Hourly/daily limit: the remaining batches would fail too. Missing cells are retried next import.
                left = (len(cells) - i + _BATCH - 1) // _BATCH
                logger.warning("Open-Meteo limit reached (%s); skipping %d batch(es) until the next import. "
                               "Set OPEN_METEO_API_KEY for a dedicated limit.", exc, left)
                stats["failed_requests"] += left
                break
            except Exception as exc:  # noqa: BLE001
                logger.warning("Open-Meteo batch failed (%d cells): %s", len(chunk), exc)
                stats["failed_requests"] += 1
                continue
            source = "open-meteo-archive" if archive else "open-meteo-forecast"
            for cell, payload in zip(chunk, payloads):
                for obs_date, metrics in _parse_location(payload, archive).items():
                    if (obs_date, cell[0], cell[1]) in wanted:
                        if store_weather(db, obs_date, cell[0], cell[1], metrics, source) is not None:
                            stats["fetched"] += 1
    db.flush()
    return stats
