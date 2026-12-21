"""Open-Meteo 429 handling: per-minute limits retry in background imports; hourly/daily limits stop the run."""

import asyncio
from datetime import date

import httpx
import pytest

from app.services import weather_service as ws

_REAL_FETCH_BATCH = ws._fetch_batch


class _FakeClient:
    def __init__(self, responses, calls):
        self._responses, self._calls = responses, calls

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def get(self, url, params=None):
        self._calls.append((url, params))
        return self._responses.pop(0)


def _resp(status, body):
    return httpx.Response(status, json=body, request=httpx.Request("GET", "https://api.open-meteo.com/v1/forecast"))


@pytest.fixture
def fake(monkeypatch):
    calls, responses = [], []
    monkeypatch.setattr(ws.httpx, "AsyncClient", lambda timeout: _FakeClient(responses, calls))

    async def no_sleep(_):
        return None

    monkeypatch.setattr(ws.asyncio, "sleep", no_sleep)
    return responses, calls


def test_minute_limit_retries_in_background(fake):
    responses, calls = fake
    responses += [_resp(429, {"error": True, "reason": "Minutely API request limit exceeded."}), _resp(200, {"ok": 1})]
    assert asyncio.run(ws._get("https://x", {}, 5, wait_on_minute_limit=True)) == {"ok": 1}
    assert len(calls) == 2


def test_minute_limit_fails_fast_for_people(fake):
    responses, calls = fake
    responses += [_resp(429, {"error": True, "reason": "Minutely API request limit exceeded."})]
    with pytest.raises(ws.OpenMeteoLimitError):
        asyncio.run(ws._get("https://x", {}, 5))
    assert len(calls) == 1


def test_daily_limit_stops_remaining_batches(fake, monkeypatch):
    responses, calls = fake
    # conftest replaces _fetch_batch with canned data; use the real one so the 429 reaches it.
    monkeypatch.setattr(ws, "_fetch_batch", _REAL_FETCH_BATCH)
    responses += [_resp(429, {"error": True, "reason": "Daily API request limit exceeded."})]
    monkeypatch.setattr(ws, "_BATCH", 1)

    class _DB:
        def query(self, *_):
            return self

        def filter(self, *_):
            return self

        def all(self):
            return []

        def flush(self):
            pass

    d = date.today()
    keys = {(d, 11.0, 104.0), (d, 11.25, 104.0), (d, 11.5, 104.0)}
    stats = asyncio.run(ws.prefetch_weather(_DB(), keys, wait_on_minute_limit=True))
    assert len(calls) == 1  # no hammering after a daily limit
    assert stats["failed_requests"] == 3


def test_api_key_uses_customer_hosts(monkeypatch):
    from app.config import Settings

    s = Settings(open_meteo_api_key="k")
    assert s.weather_urls == ("https://customer-api.open-meteo.com/v1/forecast",
                              "https://customer-archive-api.open-meteo.com/v1/archive")
    assert Settings(open_meteo_api_key="").weather_urls[0] == "https://api.open-meteo.com/v1/forecast"
