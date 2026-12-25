"""Today's weather is cached before today's fires arrive, so a used-up Open-Meteo limit cannot leave them unscored."""

import asyncio
from datetime import datetime, timedelta, timezone

from app.database import SessionLocal
from app.models import WeatherObservation, WildfireHotspot
from app.services import import_service, weather_service

CELL = (12.75, 105.5)


def _add_old_fire(db):
    day = datetime.now(timezone.utc).date() - timedelta(days=3)
    db.add(WildfireHotspot(latitude=12.76, longitude=105.51, bright_ti4=330.0, bright_ti5=300.0, frp=5.0,
                           acq_date=day, acq_time="0600", satellite="N20", confidence="nominal", daynight="D",
                           lat_grid=CELL[0], lon_grid=CELL[1], score_status="pending"))
    db.commit()


def _clean(db):
    db.query(WildfireHotspot).delete()
    db.query(WeatherObservation).delete()
    db.commit()


def test_todays_weather_is_cached_once_for_known_cells(client, monkeypatch):
    today, calls = datetime.now(timezone.utc).date(), []

    async def fake_batch(cells, start, end, archive, wait_on_minute_limit=False):
        calls.append((cells, start, end))
        return [{"daily": {"time": [today.isoformat()], "temperature_2m_max": [34.0], "wind_speed_10m_max": [12.0],
                           "wind_direction_10m_dominant": [90.0], "precipitation_sum": [0.0]},
                 "hourly": {"time": [f"{today}T00:00"], "soil_moisture_0_to_7cm": [0.12]}} for _ in cells]

    monkeypatch.setattr(weather_service, "_fetch_batch", fake_batch)
    db = SessionLocal()
    try:
        _clean(db)
        _add_old_fire(db)
        asyncio.run(import_service.prefetch_todays_weather(db, "schedule"))
        row = db.query(WeatherObservation).filter_by(obs_date=today, lat_grid=CELL[0], lon_grid=CELL[1]).one()
        assert row.temp_max_c == 34.0 and row.soil_moisture == 0.12
        asyncio.run(import_service.prefetch_todays_weather(db, "schedule"))
        assert calls == [([CELL], today, today)]  # second run used the cache
    finally:
        _clean(db)
        db.close()


def test_used_up_limit_does_not_raise(client, monkeypatch):
    async def refused(*args, **kwargs):
        raise weather_service.OpenMeteoLimitError("Daily API request limit exceeded")

    monkeypatch.setattr(weather_service, "_fetch_batch", refused)
    db = SessionLocal()
    try:
        _clean(db)
        _add_old_fire(db)
        asyncio.run(import_service.prefetch_todays_weather(db, "schedule"))
        assert db.query(WeatherObservation).count() == 0
    finally:
        _clean(db)
        db.close()
