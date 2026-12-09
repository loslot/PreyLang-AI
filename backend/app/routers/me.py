"""User dashboard data (role USER). Protected-area level only: no team, ranger or exact location data.

Status wording is "fires detected" / "no fires detected" — never "safe", satellites can miss fires.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import FollowedArea, Incident, User, WildfireHotspot
from app.routers.public import _freshness
from app.security import aware, require_user
from app.services.firms_service import load_protected_areas

router = APIRouter(prefix="/api/v1/me", tags=["user dashboard"])

MAX_FOLLOWED = 20


def area_names() -> List[str]:
    return sorted({(f.get("properties") or {}).get("name") for f in load_protected_areas().get("features", [])} - {None})


class AreasIn(BaseModel):
    areas: List[str] = Field(default_factory=list, max_length=MAX_FOLLOWED)


@router.get("/areas")
def get_areas(user: User = Depends(require_user)) -> Dict[str, Any]:
    return {"followed": [f.area_name for f in user.followed_areas], "available": area_names()}


@router.put("/areas")
def put_areas(body: AreasIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> Dict[str, Any]:
    valid = set(area_names())
    wanted = list(dict.fromkeys(a for a in body.areas))
    unknown = [a for a in wanted if a not in valid]
    if unknown:
        raise HTTPException(status_code=422, detail=f"Unknown protected area: {unknown[0][:100]}")
    db.query(FollowedArea).filter(FollowedArea.user_id == user.id).delete()
    for name in wanted:
        db.add(FollowedArea(user_id=user.id, area_name=name))
    db.commit()
    db.refresh(user)
    return {"followed": [f.area_name for f in user.followed_areas]}


@router.get("/overview")
def my_overview(user: User = Depends(require_user), db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Status of followed areas on the latest NASA day, 7-day trend each, and new activity since last visit."""
    info = _freshness(db)
    latest = info["latest_date"]
    followed = [f.area_name for f in user.followed_areas]
    previous_visit = aware(user.last_seen_at)
    out: Dict[str, Any] = {**info, "followed": followed, "previous_visit": previous_visit,
                           "status": "no_data", "areas": [], "days": [], "new_since_last_visit": None}
    if latest is None:
        return out
    days = [latest - timedelta(days=6 - i) for i in range(7)]
    have_data = {d for (d,) in db.query(WildfireHotspot.acq_date)
                 .filter(WildfireHotspot.acq_date >= days[0], WildfireHotspot.confidence != "simulated").distinct()}
    out["days"] = days
    counts: Dict[str, Dict[Any, int]] = {}
    if followed:
        for name, d, n in (db.query(Incident.protected_area_name, Incident.incident_date, func.count(Incident.id))
                           .filter(Incident.protected_area_name.in_(followed), Incident.incident_date >= days[0])
                           .group_by(Incident.protected_area_name, Incident.incident_date)):
            counts.setdefault(name, {})[d] = int(n)
    for name in followed:
        by_day = counts.get(name, {})
        out["areas"].append({
            "name": name,
            "fires_today": by_day.get(latest, 0) if latest in have_data else None,
            "trend_7d": [by_day.get(d, 0) if d in have_data else None for d in days],
        })
    if followed and latest in have_data:
        out["status"] = "fires_detected" if any(a["fires_today"] for a in out["areas"]) else "no_fires_detected"
    if followed and previous_visit is not None:
        out["new_since_last_visit"] = (
            db.query(func.count(Incident.id))
            .filter(Incident.protected_area_name.in_(followed), Incident.created_at > previous_visit).scalar() or 0
        )
    return out


@router.post("/seen", status_code=204)
def mark_seen(user: User = Depends(require_user), db: Session = Depends(get_db)) -> None:
    """Remember this visit for "new since your last visit"."""
    user.last_seen_at = datetime.now(timezone.utc)
    db.commit()
