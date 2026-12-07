"""Background live import every LIVE_IMPORT_INTERVAL_HOURS (runs inside the API process)."""

import asyncio
import logging

from app.config import get_settings
from app.database import SessionLocal
from app.services.import_service import run_live_import

logger = logging.getLogger(__name__)


async def live_import_loop(first_delay_s: float = 20.0) -> None:
    settings = get_settings()
    await asyncio.sleep(first_delay_s)
    while True:
        db = SessionLocal()
        try:
            result = await run_live_import(db, trigger="schedule")
            logger.info("Scheduled import ok: %d new, %d updated", result.inserted, result.updated)
        except Exception as exc:  # noqa: BLE001  (logged in import_runs; keep the loop alive)
            logger.warning("Scheduled import failed: %s", exc)
        finally:
            db.close()
        await asyncio.sleep(max(settings.live_import_interval_hours, 0.25) * 3600)
