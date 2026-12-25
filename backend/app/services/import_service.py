"""Import pipeline shared by uploads, the admin button, the 3-hour schedule and replay.

parse -> upsert detections (no duplicates) -> batched weather -> score -> incidents -> log run
"""

import asyncio
import json
import logging
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

import httpx
from sqlalchemy import tuple_
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.config import BASE_DIR, get_settings
from app.models import ImportRun, WildfireHotspot
from app.services.firms_service import ParsedFirms, border_filter_status, parse_firms_csv
from app.services.incident_service import rebuild_incidents
from app.services.scoring_service import CellKey, score_cells
from app.services.weather_service import prefetch_weather, store_weather

logger = logging.getLogger(__name__)

UPSERT_KEY = ("acq_date", "acq_time", "latitude", "longitude", "satellite")
UPDATABLE = ("bright_ti4", "bright_ti5", "frp", "confidence", "daynight", "protected_area_name",
             "lat_grid", "lon_grid", "province", "district", "commune")

# FIRMS folder names for the public 7-day files
FIRMS_FOLDERS = {
    "SUOMI_VIIRS_C2": "suomi-npp-viirs-c2",
    "J1_VIIRS_C2": "noaa-20-viirs-c2",
    "J2_VIIRS_C2": "noaa-21-viirs-c2",
}
SATELLITE_NAMES = {"SUOMI_VIIRS_C2": "S-NPP", "J1_VIIRS_C2": "NOAA-20", "J2_VIIRS_C2": "NOAA-21"}

# Only one import at a time (schedule and admin button share this lock)
import_lock = asyncio.Lock()


@dataclass
class ImportResult:
    run_id: int
    source: str
    parsed: ParsedFirms
    inserted: int
    updated: int
    ids: List[int]
    status_counts: Counter
    weather_cells_ok: int
    weather_cells_missing: int
    incidents: int
    dates: List[date] = field(default_factory=list)
    message: str = ""


def _resolve(path_str: str) -> Path:
    p = Path(path_str)
    return p if p.is_absolute() else BASE_DIR / p


def upsert_detections(db: Session, records: List[dict]) -> Tuple[int, int, List[int]]:
    """Insert new detections and update existing ones with the same key. Returns (new, updated, ids)."""
    if not records:
        return 0, 0, []
    unique_rows: Dict[tuple, dict] = {}
    for r in records:
        unique_rows[tuple(r[k] for k in UPSERT_KEY)] = r
    dates = {r["acq_date"] for r in records}
    existing = {
        tuple(row)
        for row in db.query(*(getattr(WildfireHotspot, k) for k in UPSERT_KEY))
        .filter(WildfireHotspot.acq_date.in_(dates))
        .all()
    }
    already = len(set(unique_rows) & existing)

    insert_fn = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    now = datetime.now(timezone.utc)
    rows = [{**r, "score_status": "pending", "created_at": now} for r in unique_rows.values()]
    for start in range(0, len(rows), 500):
        stmt = insert_fn(WildfireHotspot).values(rows[start:start + 500])
        stmt = stmt.on_conflict_do_update(
            index_elements=list(UPSERT_KEY),
            set_={**{c: getattr(stmt.excluded, c) for c in UPDATABLE}, "updated_at": now},
        )
        db.execute(stmt)
    db.flush()

    keys = list(unique_rows)
    ids: List[int] = []
    for start in range(0, len(keys), 400):
        ids += [
            r[0]
            for r in db.query(WildfireHotspot.id)
            .filter(tuple_(*(getattr(WildfireHotspot, k) for k in UPSERT_KEY)).in_(keys[start:start + 400]))
            .all()
        ]
    return len(unique_rows) - already, already, ids


def load_weather_snapshot(db: Session, keys: Set[CellKey]) -> int:
    """Fill missing weather from the bundled real Open-Meteo snapshot (offline replay)."""
    path = _resolve(get_settings().weather_snapshot_path)
    if not path.exists():
        return 0
    data = json.loads(path.read_text(encoding="utf-8"))
    n = 0
    for row in data.get("rows", []):
        key = (date.fromisoformat(row["obs_date"]), float(row["lat_grid"]), float(row["lon_grid"]))
        if key in keys:
            metrics = {k: row.get(k) for k in ("temp_max_c", "wind_speed_kmh", "wind_direction_deg",
                                              "precip_mm", "soil_moisture")}
            if store_weather(db, *key, metrics, source=f"{row.get('source', 'open-meteo')} (snapshot)"):
                n += 1
    db.flush()
    return n


async def run_import(
    db: Session,
    csv_bytes: bytes,
    source: str,
    trigger: str,
    use_snapshot: bool = False,
    run: Optional[ImportRun] = None,
) -> ImportResult:
    settings = get_settings()
    if run is None:
        run = ImportRun(trigger=trigger, source=source[:255], status="running")
        db.add(run)
        db.flush()
    try:
        parsed = parse_firms_csv(csv_bytes, max_rows=settings.max_csv_rows)
        inserted, updated, ids = upsert_detections(db, parsed.records)
        keys: Set[CellKey] = {(r["acq_date"], r["lat_grid"], r["lon_grid"]) for r in parsed.records}

        # Background imports can wait out Open-Meteo's per-minute limit; an admin clicking should not.
        weather_stats = await prefetch_weather(db, keys, wait_on_minute_limit=(trigger == "schedule"))
        if use_snapshot:
            load_weather_snapshot(db, keys)
        status_counts, weather_by_cell = await score_cells(db, keys, allow_fetch=False)
        dates = sorted({k[0] for k in keys})
        incidents = rebuild_incidents(db, dates)

        run.status = "ok"
        run.rows_read = parsed.total_rows
        run.cambodia_rows = len(parsed.records)
        run.inserted, run.updated = inserted, updated
        run.scored = status_counts.get("ok", 0)
        run.unscored = sum(v for k, v in status_counts.items() if k not in ("ok", "not_model_satellite"))
        notes = [f"border filter: {border_filter_status()['mode']}"]
        if parsed.other_satellite_rows:
            notes.append(f"{parsed.other_satellite_rows} rows from other satellites skipped (NOAA-20/21 only)")
        n21 = sum(1 for r in parsed.records if r["satellite"] == "N21")
        if n21:
            notes.append(f"{n21} NOAA-21 rows stored without model score (model uses NOAA-20)")
        if weather_stats["failed_requests"]:
            notes.append(f"{weather_stats['failed_requests']} Open-Meteo requests failed")
        run.message = "; ".join(filter(None, [run.message, *notes]))
        run.finished_at = datetime.now(timezone.utc)
        db.flush()
        return ImportResult(
            run_id=run.id, source=source, parsed=parsed, inserted=inserted, updated=updated, ids=ids,
            status_counts=status_counts,
            weather_cells_ok=sum(1 for w in weather_by_cell.values() if w is not None),
            weather_cells_missing=sum(1 for w in weather_by_cell.values() if w is None),
            incidents=incidents, dates=dates, message=run.message or "",
        )
    except Exception as exc:
        run_id = run.id
        db.rollback()
        failed = db.get(ImportRun, run_id) if run_id else None
        if failed is None:
            failed = ImportRun(trigger=trigger, source=source[:255])
            db.add(failed)
        failed.status = "error"
        failed.message = str(exc)[:2000]
        failed.finished_at = datetime.now(timezone.utc)
        db.commit()
        raise


async def _download(name: str) -> bytes:
    settings = get_settings()
    url = settings.firms_url_template.format(folder=FIRMS_FOLDERS[name], name=name)
    async with httpx.AsyncClient(timeout=120.0, follow_redirects=True) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        return resp.content


async def prefetch_todays_weather(db: Session, trigger: str) -> None:
    """Cache today's weather for every cell that ever had a fire, before today's fires arrive.

    Cloud hosts share outgoing IPs, so Open-Meteo's free daily limit is often used up by the time the
    afternoon satellite pass is published, and those fires would stay unscored until the next day.
    Cells already cached cost nothing. A failure here never fails the import.
    """
    today = datetime.now(timezone.utc).date()
    cells = (db.query(WildfireHotspot.lat_grid, WildfireHotspot.lon_grid)
             .filter(WildfireHotspot.confidence != "simulated").distinct().all())
    try:
        stats = await prefetch_weather(db, {(today, la, lo) for la, lo in cells},
                                       wait_on_minute_limit=(trigger == "schedule"))
        db.commit()
        logger.info("Today's weather for %d cells: %s", len(cells), stats)
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        logger.warning("Could not cache today's weather: %s", exc)


async def run_live_import(db: Session, trigger: str) -> ImportResult:
    """Download the NASA FIRMS 7-day South-East Asia VIIRS files (NOAA-20 and NOAA-21) and import
    the Cambodia detections. S-NPP is never downloaded. Each satellite file is a separate run, so a
    failed download of one satellite is logged without hiding the other.

    Only NOAA-20 detections are scored by the model (it was trained on NOAA-20); NOAA-21 detections
    are stored and shown on the map with score_status "not_model_satellite".
    """
    settings = get_settings()
    results: List[ImportResult] = []
    errors: List[str] = []
    async with import_lock:
        for name in settings.firms_source_list:
            label = SATELLITE_NAMES.get(name, name)
            run = ImportRun(trigger=trigger, source=f"NASA FIRMS {label} VIIRS 7-day South-East Asia",
                            status="running")
            db.add(run)
            db.commit()
            try:
                content = await _download(name)
            except Exception as exc:
                run.status = "error"
                run.message = f"{label} download failed: {exc}"[:2000]
                run.finished_at = datetime.now(timezone.utc)
                db.commit()
                errors.append(f"{label}: {exc}")
                continue
            results.append(await run_import(db, content, run.source, trigger, run=run))
            db.commit()
        if results:
            await prefetch_todays_weather(db, trigger)
    if not results:
        raise RuntimeError("; ".join(errors) or "no satellite configured")
    return _combine(results, errors)


def _combine(results: List[ImportResult], errors: List[str]) -> ImportResult:
    if len(results) == 1 and not errors:
        return results[0]
    first = results[0]
    status: Counter = Counter()
    for r in results:
        status.update(r.status_counts)
    parsed = ParsedFirms(
        records=[rec for r in results for rec in r.parsed.records],
        total_rows=sum(r.parsed.total_rows for r in results),
        invalid_rows=sum(r.parsed.invalid_rows for r in results),
        outside_cambodia_rows=sum(r.parsed.outside_cambodia_rows for r in results),
        other_satellite_rows=sum(r.parsed.other_satellite_rows for r in results),
    )
    return ImportResult(
        run_id=results[-1].run_id,
        source=" + ".join(r.source.replace(" VIIRS 7-day South-East Asia", "") for r in results)
        + " VIIRS 7-day South-East Asia",
        parsed=parsed,
        inserted=sum(r.inserted for r in results),
        updated=sum(r.updated for r in results),
        ids=[i for r in results for i in r.ids],
        status_counts=status,
        weather_cells_ok=sum(r.weather_cells_ok for r in results),
        weather_cells_missing=sum(r.weather_cells_missing for r in results),
        incidents=results[-1].incidents,
        dates=sorted({d for r in results for d in r.dates}),
        message="; ".join([*(r.message for r in results if r.message), *(f"failed: {e}" for e in errors)])
        or first.message,
    )


async def run_replay_import(db: Session) -> ImportResult:
    """Import the bundled real NASA snapshot (works offline with the weather snapshot)."""
    path = _resolve(get_settings().replay_csv_path)
    if not path.exists():
        raise FileNotFoundError(f"Replay file not found: {path.name}")
    async with import_lock:
        result = await run_import(db, path.read_bytes(), f"replay: {path.name}", "replay", use_snapshot=True)
        db.commit()
        return result
