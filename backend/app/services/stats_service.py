"""Detection statistics for the public map, the dashboards, exports and the Telegram bot.

Only real NASA FIRMS detections (NOAA-20 and NOAA-21). Never simulated rows.
Time: NASA gives acq_date + acq_time in UTC; Cambodia is UTC+7 (no daylight saving).
"""

from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import ImportRun, WildfireHotspot
from app.services.firms_service import SATELLITE_LABELS
from app.services.ml_service import ml_service

ICT = timezone(timedelta(hours=7))
SATELLITES = ("N20", "N21")


@dataclass
class Filters:
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    province: Optional[str] = None
    district: Optional[str] = None
    commune: Optional[str] = None
    satellite: Optional[str] = None  # "N20" | "N21" | None (both)
    protected_only: bool = False
    hours: Optional[int] = None  # rolling window ending now (overrides dates)


def detected_at(acq_date: date, acq_time: str) -> datetime:
    t = (acq_time or "0000").zfill(4)
    return datetime(acq_date.year, acq_date.month, acq_date.day, int(t[:2]), int(t[2:4]), tzinfo=timezone.utc)


def latest_detection(db: Session) -> Optional[datetime]:
    d = db.query(func.max(WildfireHotspot.acq_date)).filter(WildfireHotspot.confidence != "simulated").scalar()
    if d is None:
        return None
    t = (db.query(func.max(WildfireHotspot.acq_time))
         .filter(WildfireHotspot.acq_date == d, WildfireHotspot.confidence != "simulated").scalar())
    return detected_at(d, t)


def last_import(db: Session) -> Optional[datetime]:
    run = db.query(ImportRun).filter(ImportRun.status == "ok").order_by(ImportRun.id.desc()).first()
    if run is None or run.finished_at is None:
        return None
    f = run.finished_at
    return f if f.tzinfo else f.replace(tzinfo=timezone.utc)


def resolve_range(db: Session, f: Filters) -> Dict[str, Any]:
    """Concrete UTC window. Default: the 7 days ending on the latest day with data."""
    if f.hours:
        end = datetime.now(timezone.utc)
        return {"start": end - timedelta(hours=f.hours), "end": end}
    latest = latest_detection(db)
    end_day = f.date_to or (latest.astimezone(ICT).date() if latest else datetime.now(ICT).date())
    start_day = f.date_from or end_day - timedelta(days=6)
    if start_day > end_day:
        start_day, end_day = end_day, start_day
    # Dates are Cambodia days: 00:00 ICT of start .. 24:00 ICT of end
    start = datetime(start_day.year, start_day.month, start_day.day, tzinfo=ICT).astimezone(timezone.utc)
    end = datetime(end_day.year, end_day.month, end_day.day, tzinfo=ICT).astimezone(timezone.utc) + timedelta(days=1)
    return {"start": start, "end": end, "date_from": start_day, "date_to": end_day}


def query_detections(db: Session, f: Filters) -> List[WildfireHotspot]:
    rng = resolve_range(db, f)
    q = (db.query(WildfireHotspot)
         .filter(WildfireHotspot.confidence != "simulated",
                 WildfireHotspot.satellite.in_(SATELLITES),
                 WildfireHotspot.acq_date >= rng["start"].date(),
                 WildfireHotspot.acq_date <= rng["end"].date()))
    if f.satellite in SATELLITES:
        q = q.filter(WildfireHotspot.satellite == f.satellite)
    if f.province:
        q = q.filter(WildfireHotspot.province == f.province)
    if f.district:
        q = q.filter(WildfireHotspot.district == f.district)
    if f.commune:
        q = q.filter(WildfireHotspot.commune == f.commune)
    if f.protected_only:
        q = q.filter(WildfireHotspot.protected_area_name.isnot(None))
    rows = q.all()
    return [r for r in rows if rng["start"] <= detected_at(r.acq_date, r.acq_time) < rng["end"]]


def detection_public(r: WildfireHotspot) -> Dict[str, Any]:
    """One NASA detection as published by NASA (real location) plus our lookups. No private data."""
    at = detected_at(r.acq_date, r.acq_time)
    score = r.risk_score if (ml_service.is_model_loaded and r.satellite == "N20") else None
    return {
        "id": r.id,
        "lat": r.latitude,
        "lon": r.longitude,
        "time_utc": at.isoformat(),
        "satellite": r.satellite,
        "satellite_label": SATELLITE_LABELS.get(r.satellite, r.satellite),
        "frp": r.frp,
        "confidence": r.confidence,
        "daynight": r.daynight,
        "protected_area": r.protected_area_name,
        "province": r.province,
        "district": r.district,
        "commune": r.commune,
        "score": round(score, 4) if score is not None else None,
        "risk_level": r.risk_level if score is not None else None,
    }


def _top(counter: Counter, frp: Dict[str, float], n: int, extra: Optional[Dict[str, Dict[str, Any]]] = None):
    out = []
    for name, count in counter.most_common(n):
        item = {"name": name, "detections": count, "frp": round(frp.get(name, 0.0), 1)}
        if extra and name in extra:
            item.update(extra[name])
        out.append(item)
    return out


def summarize(db: Session, f: Filters, top_n: int = 10) -> Dict[str, Any]:
    rng = resolve_range(db, f)
    rows = query_detections(db, f)

    by_sat: Counter = Counter()
    by_day: Dict[str, Counter] = defaultdict(Counter)
    prov: Counter = Counter()
    dist: Counter = Counter()
    comm: Counter = Counter()
    areas: Counter = Counter()
    frp_p: Dict[str, float] = defaultdict(float)
    frp_d: Dict[str, float] = defaultdict(float)
    frp_c: Dict[str, float] = defaultdict(float)
    frp_a: Dict[str, float] = defaultdict(float)
    dist_parent: Dict[str, Dict[str, Any]] = {}
    comm_parent: Dict[str, Dict[str, Any]] = {}
    largest = None
    total_frp = 0.0
    day_night: Counter = Counter()

    for r in rows:
        at = detected_at(r.acq_date, r.acq_time)
        by_sat[r.satellite] += 1
        by_day[at.astimezone(ICT).date().isoformat()][r.satellite] += 1
        total_frp += r.frp or 0.0
        day_night[r.daynight] += 1
        if r.province:
            prov[r.province] += 1
            frp_p[r.province] += r.frp or 0.0
        if r.district:
            key = f"{r.district} | {r.province}"
            dist[key] += 1
            frp_d[key] += r.frp or 0.0
            dist_parent[key] = {"district": r.district, "province": r.province}
        if r.commune:
            key = f"{r.commune} | {r.district} | {r.province}"
            comm[key] += 1
            frp_c[key] += r.frp or 0.0
            comm_parent[key] = {"commune": r.commune, "district": r.district, "province": r.province}
        if r.protected_area_name:
            areas[r.protected_area_name] += 1
            frp_a[r.protected_area_name] += r.frp or 0.0
        if largest is None or (r.frp or 0) > (largest.frp or 0):
            largest = r

    # Every day of a date range is listed; a day without stored detections is 0 only if an
    # import ran after that day ended, otherwise null ("no data"), never an invented zero.
    timeline = []
    if "date_from" in rng:
        imported_until = last_import(db)
        d = rng["date_from"]
        while d <= rng["date_to"]:
            c = by_day.get(d.isoformat())
            day_end = datetime(d.year, d.month, d.day, tzinfo=ICT) + timedelta(days=1)
            known = c is not None or (imported_until is not None and imported_until >= day_end.astimezone(timezone.utc))
            timeline.append({"date": d.isoformat(),
                             "N20": c.get("N20", 0) if known and c else (0 if known else None),
                             "N21": c.get("N21", 0) if known and c else (0 if known else None)})
            d += timedelta(days=1)
    else:
        timeline = [{"date": k, "N20": v.get("N20", 0), "N21": v.get("N21", 0)} for k, v in sorted(by_day.items())]

    def _strip(top, parents):
        for item in top:
            item.update(parents.get(item["name"], {}))
            item["name"] = item["name"].split(" | ")[0]
        return top

    latest = latest_detection(db)
    return {
        "range": {k: (v.isoformat() if hasattr(v, "isoformat") else v) for k, v in rng.items()},
        "filters": {"province": f.province, "district": f.district, "commune": f.commune,
                    "satellite": f.satellite, "protected_only": f.protected_only},
        "total": len(rows),
        "total_frp": round(total_frp, 1),
        "by_satellite": [{"satellite": s, "label": SATELLITE_LABELS[s], "detections": by_sat.get(s, 0)}
                         for s in SATELLITES],
        "day_night": {"day": day_night.get("D", 0), "night": day_night.get("N", 0)},
        "timeline": timeline,
        "provinces_affected": len(prov),
        "districts_affected": len(dist),
        "communes_affected": len(comm),
        "top_provinces": _top(prov, frp_p, top_n),
        "top_districts": _strip(_top(dist, frp_d, top_n), dist_parent),
        "top_communes": _strip(_top(comm, frp_c, top_n), comm_parent),
        "in_protected_areas": sum(areas.values()),
        "top_protected_areas": _top(areas, frp_a, top_n),
        "largest": detection_public(largest) if largest is not None else None,
        "latest_detection_utc": latest.isoformat() if latest else None,
        "last_import_utc": (li.isoformat() if (li := last_import(db)) else None),
        "sources": "NASA FIRMS VIIRS (NOAA-20, NOAA-21)",
    }
