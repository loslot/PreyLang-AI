"""Background jobs inside the API process: live import every LIVE_IMPORT_INTERVAL_HOURS, and timed sends
(ranger-group task rounds and the daily channel early warning) on the Cambodia-time schedule."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import and_, or_

from app.config import get_settings, reload_settings_if_env_changed
from app.database import SessionLocal
from app.models import Alert, ImportRun
from app.services.alert_service import (
    KH_TZ,
    create_daily_bulletin_draft,
    early_warning_sent_in_slot,
    run_early_warning,
)
from app.services.dispatch_service import run_auto_assign
from app.services.import_service import run_live_import
from app.services.send_schedule import (
    assign_round_open,
    describe_schedule,
    early_warning_open,
    early_warning_slot,
    schedule_problems,
)

logger = logging.getLogger(__name__)


IMPORT_CHECK_S = 600  # look at the clock every 10 minutes; a failed import is retried at the next look


async def live_import_loop(first_delay_s: float = 20.0) -> None:
    """Import when the last scheduled import is LIVE_IMPORT_INTERVAL_HOURS old. The time comes from the database,
    so a restart or a sleeping server (Render free plan) never delays the next import by a whole interval."""
    await asyncio.sleep(first_delay_s)
    while True:
        db = SessionLocal()
        try:
            await import_if_due(db)
        except Exception as exc:  # noqa: BLE001  (logged in import_runs; keep the loop alive)
            logger.warning("Scheduled import failed: %s", exc)
        finally:
            db.close()
            await asyncio.sleep(IMPORT_CHECK_S)


async def import_if_due(db) -> bool:
    """Run the scheduled import if it is time. True if it ran."""
    hours = max(get_settings().live_import_interval_hours, 0.25)
    if _recent_run(db, hours - IMPORT_CHECK_S / 3600 / 2):  # half a check early, so runs do not drift later
        return False
    result = await run_live_import(db, trigger="schedule")
    logger.info("Scheduled import ok: %d new, %d updated", result.inserted, result.updated)
    _maybe_draft_daily_bulletin(db)
    return True


def _recent_run(db, hours: float) -> bool:
    """True if a scheduled run started within `hours` (several API processes can share one database)."""
    now = datetime.now(timezone.utc)
    since = now - timedelta(hours=hours)
    # A "running" row older than 30 minutes was cut off by a restart: it does not count.
    alive = max(since, now - timedelta(minutes=30))
    return (db.query(ImportRun.id)
            .filter(ImportRun.trigger == "schedule",
                    or_(and_(ImportRun.status == "ok", ImportRun.started_at >= since),
                        and_(ImportRun.status == "running", ImportRun.started_at >= alive)))
            .first() is not None)


def _maybe_draft_daily_bulletin(db) -> None:
    """After 07:00 Cambodia time, ensure today's daily bulletin DRAFT exists (never sends automatically)."""
    now_ict = datetime.now(KH_TZ)
    if now_ict.hour < 7:
        return
    today_ict = now_ict.date()
    exists = (
        db.query(Alert.id)
        .filter(Alert.kind == "daily", Alert.bulletin_date == today_ict, Alert.status != "discarded")
        .first()
    )
    if exists:
        return
    draft = create_daily_bulletin_draft(db)
    db.add(draft)
    db.commit()
    logger.info("Created daily news bulletin draft #%d for %s", draft.id, today_ict)



# --------------------------------------------------------------------------- timed sends

DISPATCH_TICK_S = 60  # check the clock every minute, so a test time like 18:34 fires within a minute


async def dispatch_tick(db, now: Optional[datetime] = None) -> dict:
    """One clock check: send what is due now. Safe to call repeatedly (every send is de-duplicated)."""
    settings = get_settings()
    now = now or datetime.now(KH_TZ)
    due_assign = settings.auto_assign_enabled and assign_round_open(now)
    slot = early_warning_slot(now)
    due_warning = (settings.auto_early_warning_enabled and early_warning_open(now)
                   and not early_warning_sent_in_slot(db, slot))
    done: dict = {"assign": None, "early_warning": None}
    if not (due_assign or due_warning):
        return done
    # Make sure the newest NASA data is in before deciding (at most one fetch per hour).
    if settings.live_import_enabled and not _recent_run(db, 1.0):
        try:
            await run_live_import(db, trigger="schedule")
        except Exception as exc:  # noqa: BLE001
            logger.warning("Pre-send import failed (sending with the data we have): %s", exc)
    if due_assign:
        done["assign"] = await run_auto_assign(db)
        logger.info("Auto-assign round: %s", done["assign"])
    if due_warning:
        done["early_warning"] = await run_early_warning(db, slot=slot)
        logger.info("Early warning: %s", done["early_warning"].get("areas") or done["early_warning"].get("reason"))
    return done


def _log_schedule(prefix: str) -> None:
    logger.info("%s: %s", prefix, describe_schedule())
    for problem in schedule_problems():
        logger.warning("Send schedule problem: %s", problem)


async def dispatch_loop(first_delay_s: float = 30.0) -> None:
    """Always running: the on/off switches and times are read from backend/.env on every tick,
    so AUTO_*_ENABLED, AUTO_*_TIME(S) and SEND_QUIET_HOURS can be changed without a restart."""
    _log_schedule("Send schedule")
    reload_settings_if_env_changed()  # remember the current .env
    await asyncio.sleep(first_delay_s)
    while True:
        if reload_settings_if_env_changed():
            _log_schedule("backend/.env changed, send schedule now")
        settings = get_settings()
        if not (settings.auto_assign_enabled or settings.auto_early_warning_enabled):
            await asyncio.sleep(DISPATCH_TICK_S)
            continue
        db = SessionLocal()
        try:
            await dispatch_tick(db)
        except Exception as exc:  # noqa: BLE001  (keep the loop alive)
            logger.warning("Timed send failed: %s", exc)
        finally:
            db.close()
            await asyncio.sleep(DISPATCH_TICK_S)
