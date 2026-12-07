"""Per protected area summary: incidents on a day, 7-day trend, same dates in past years."""

from collections import defaultdict
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Incident, WildfireHotspot
from app.services.firms_service import load_protected_areas


def _counts(db: Session, start: date, end: date) -> Dict[str, Dict[date, int]]:
    rows = (
        db.query(Incident.protected_area_name, Incident.incident_date, func.count(Incident.id))
        .filter(Incident.incident_date >= start, Incident.incident_date <= end,
                Incident.protected_area_name.isnot(None))
        .group_by(Incident.protected_area_name, Incident.incident_date)
        .all()
    )
    out: Dict[str, Dict[date, int]] = defaultdict(dict)
    for name, day, n in rows:
        out[name][day] = int(n)
    return out


def _has_data(db: Session, start: date, end: date) -> bool:
    return (
        db.query(WildfireHotspot.id)
        .filter(WildfireHotspot.acq_date >= start, WildfireHotspot.acq_date <= end,
                WildfireHotspot.confidence != "simulated")
        .first()
        is not None
    )


def area_summary(db: Session, as_of: date, years_back: int = 3) -> Dict[str, Any]:
    start = as_of - timedelta(days=6)
    days = [start + timedelta(days=i) for i in range(7)]
    current = _counts(db, start, as_of)

    past: List[Dict[str, Any]] = []
    for y in range(1, years_back + 1):
        try:
            p_start, p_end = start.replace(year=start.year - y), as_of.replace(year=as_of.year - y)
        except ValueError:  # 29 Feb
            p_start, p_end = start - timedelta(days=365 * y), as_of - timedelta(days=365 * y)
        past.append({"year": as_of.year - y, "start": p_start, "end": p_end,
                     "has_data": _has_data(db, p_start, p_end), "counts": _counts(db, p_start, p_end)})

    features = load_protected_areas().get("features", [])
    areas = []
    for feat in features:
        props = feat.get("properties") or {}
        name = props.get("name")
        if not name:
            continue
        by_day = current.get(name, {})
        trend = [by_day.get(d, 0) for d in days]
        areas.append({
            "name": name,
            "category": props.get("categor_en") or props.get("category"),
            "province": props.get("province"),
            "incidents_today": by_day.get(as_of, 0),
            "incidents_7d": sum(trend),
            "trend_7d": trend,
            "past_years": [
                {"year": p["year"],
                 "incidents_same_dates": sum(p["counts"].get(name, {}).values()) if p["has_data"] else None}
                for p in past
            ],
        })
    areas.sort(key=lambda a: (-a["incidents_today"], -a["incidents_7d"], a["name"]))
    return {
        "as_of": as_of,
        "days": days,
        "past_years_with_data": [p["year"] for p in past if p["has_data"]],
        "areas": areas,
    }


def latest_data_date(db: Session) -> Optional[date]:
    return (
        db.query(func.max(WildfireHotspot.acq_date))
        .filter(WildfireHotspot.confidence != "simulated")
        .scalar()
    )
