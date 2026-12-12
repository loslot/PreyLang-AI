"""Background live import every LIVE_IMPORT_INTERVAL_HOURS (runs inside the API process)."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from app.config import get_settings
from app.database import SessionLocal
from app.models import ImportRun
from app.services.import_service import run_live_import

logger = logging.getLogger(__name__)


async def live_import_loop(first_delay_s: float = 20.0) -> None:
    settings = get_settings()
    await asyncio.sleep(first_delay_s)
    while True:
        db = SessionLocal()
        try:
            if _recent_run(db, settings.live_import_interval_hours / 2):
                logger.info("Scheduled import skipped: another process imported recently")
                continue
            result = await run_live_import(db, trigger="schedule")
            logger.info("Scheduled import ok: %d new, %d updated", result.inserted, result.updated)
        except Exception as exc:  # noqa: BLE001  (logged in import_runs; keep the loop alive)
            logger.warning("Scheduled import failed: %s", exc)
        finally:
            db.close()
            await asyncio.sleep(max(settings.live_import_interval_hours, 0.25) * 3600)


def _recent_run(db, hours: float) -> bool:
    """True if a scheduled run started within `hours` (several API processes can share one database)."""
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    return (db.query(ImportRun.id)
            .filter(ImportRun.trigger == "schedule", ImportRun.started_at >= since,
                    ImportRun.status.in_(("ok", "running")))
            .first() is not None)

