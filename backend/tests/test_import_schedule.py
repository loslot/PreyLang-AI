"""The scheduled NASA import runs every LIVE_IMPORT_INTERVAL_HOURS, also after restarts and failures."""

import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.config import get_settings
from app.database import SessionLocal
from app.models import ImportRun
from app.services import scheduler


@pytest.mark.parametrize("status,trigger,age_min,runs", [
    (None, None, 0, True),              # never imported
    ("ok", "schedule", 60, False),
    ("ok", "schedule", 170, False),
    ("ok", "schedule", 181, True),      # 3 hours passed
    ("error", "schedule", 10, True),    # failed: try again
    ("running", "schedule", 5, False),  # another process is importing
    ("running", "schedule", 45, True),  # cut off by a restart
    ("ok", "admin", 5, True),           # the button does not move the schedule
])
def test_import_only_when_due(client, monkeypatch, status, trigger, age_min, runs):
    calls = []

    async def fake_import(db, trigger):
        calls.append(trigger)
        return SimpleNamespace(inserted=0, updated=0)

    monkeypatch.setattr(get_settings(), "live_import_interval_hours", 3.0)
    monkeypatch.setattr(scheduler, "run_live_import", fake_import)
    monkeypatch.setattr(scheduler, "_maybe_draft_daily_bulletin", lambda db: None)
    with SessionLocal() as db:
        if status:
            db.add(ImportRun(trigger=trigger, source="test", status=status,
                             started_at=datetime.now(timezone.utc) - timedelta(minutes=age_min)))
            db.commit()
        assert asyncio.run(scheduler.import_if_due(db)) is runs
    assert calls == (["schedule"] if runs else [])
