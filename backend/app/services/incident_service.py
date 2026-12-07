"""Group detections into incidents and rank them for patrols.

Incident: detections from the same day linked if closer than INCIDENT_LINK_KM (single linkage).

Patrol priority (0-100), a simple documented rule, NOT a trained model:

    priority = 50*S + 20*P + 15*F + 15*D

    S = model score of the incident (highest detection score: chance that NASA detects fire
        in the same 0.25-degree cell tomorrow). If no score is available, S = 0 and the reasons
        say so; the incident is still ranked by the other parts.
    P = 1 if the incident is inside a protected area, else 0
    F = fire power: min(1, ln(1 + max FRP in MW) / ln(1 + 100))
    D = detections: min(1, ln(1 + number of detections) / ln(1 + 20))

Ties are broken by the higher max FRP, then by the lower incident id.
"""

import math
from collections import Counter
from datetime import date, datetime, timezone
from typing import Dict, Iterable, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Alert, FieldReport, Incident, WildfireHotspot
from app.services.ml_service import score_to_risk_level

WEIGHTS = {"model_score": 50.0, "protected_area": 20.0, "fire_power": 15.0, "detections": 15.0}
FRP_REF_MW = 100.0
COUNT_REF = 20

FORMULA_TEXT = (
    "priority = 50 x model score + 20 x in protected area + 15 x fire power + 15 x detections; "
    "fire power = min(1, ln(1+max FRP)/ln(101)); detections = min(1, ln(1+count)/ln(21))"
)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def cluster_points(points: List[Tuple[int, float, float]], link_km: float) -> List[List[int]]:
    """Single-linkage clusters of (id, lat, lon). Returns lists of ids."""
    parent = {pid: pid for pid, _, _ in points}

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cell = max(link_km / 111.0, 1e-6)  # degrees per bucket (latitude scale; longitude is smaller)
    buckets: Dict[Tuple[int, int], List[Tuple[int, float, float]]] = {}
    for p in points:
        buckets.setdefault((int(p[1] // cell), int(p[2] // cell)), []).append(p)

    for (bx, by), members in buckets.items():
        neighbours = [q for dx in (-1, 0, 1) for dy in (-1, 0, 1) for q in buckets.get((bx + dx, by + dy), [])]
        for a in members:
            for b in neighbours:
                if a[0] < b[0] and haversine_km(a[1], a[2], b[1], b[2]) <= link_km:
                    ra, rb = find(a[0]), find(b[0])
                    if ra != rb:
                        parent[max(ra, rb)] = min(ra, rb)

    groups: Dict[int, List[int]] = {}
    for pid, _, _ in points:
        groups.setdefault(find(pid), []).append(pid)
    return sorted((sorted(g) for g in groups.values()), key=lambda g: g[0])


def priority_parts(
    max_score: Optional[float], in_protected_area: bool, max_frp: float, count: int
) -> Dict[str, object]:
    s = max_score if max_score is not None else 0.0
    p = 1.0 if in_protected_area else 0.0
    f = min(1.0, math.log1p(max(max_frp, 0.0)) / math.log1p(FRP_REF_MW))
    d = min(1.0, math.log1p(max(count, 0)) / math.log1p(COUNT_REF))
    parts = [
        {"key": "model_score", "input": max_score, "normalized": round(s, 4),
         "points": round(WEIGHTS["model_score"] * s, 2), "available": max_score is not None},
        {"key": "protected_area", "input": in_protected_area, "normalized": p,
         "points": round(WEIGHTS["protected_area"] * p, 2), "available": True},
        {"key": "fire_power", "input": round(max_frp, 2), "normalized": round(f, 4),
         "points": round(WEIGHTS["fire_power"] * f, 2), "available": True},
        {"key": "detections", "input": count, "normalized": round(d, 4),
         "points": round(WEIGHTS["detections"] * d, 2), "available": True},
    ]
    total = round(sum(float(x["points"]) for x in parts), 2)  # type: ignore[arg-type]
    return {"total": total, "parts": parts, "formula": FORMULA_TEXT}


def _time_range(times: Iterable[str]) -> Tuple[str, str]:
    ts = sorted(t for t in times if t)
    return (ts[0], ts[-1]) if ts else ("", "")


def rebuild_incidents(db: Session, dates: Iterable[date]) -> int:
    """Re-group detections for the given dates. Existing incident ids are kept where possible."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    touched = 0

    for day in sorted(set(dates)):
        detections = (
            db.query(WildfireHotspot)
            .filter(WildfireHotspot.acq_date == day, WildfireHotspot.confidence != "simulated")
            .all()
        )
        by_id = {d.id: d for d in detections}
        old_incidents = {i.id: i for i in db.query(Incident).filter(Incident.incident_date == day).all()}
        groups = cluster_points([(d.id, d.latitude, d.longitude) for d in detections], settings.incident_link_km)

        reused: set = set()
        new_owner: Dict[int, Incident] = {}  # old incident id -> incident that took most of its points
        for group in groups:
            members = [by_id[i] for i in group]
            votes = Counter(m.incident_id for m in members if m.incident_id in old_incidents and m.incident_id not in reused)
            if votes:
                inc_id = votes.most_common(1)[0][0]
                incident = old_incidents[inc_id]
                reused.add(inc_id)
            else:
                incident = Incident(incident_date=day, latitude=0, longitude=0, detection_count=0,
                                    max_frp=0, total_frp=0, created_at=now)
                db.add(incident)
                db.flush()
            for old_id in {m.incident_id for m in members if m.incident_id in old_incidents}:
                new_owner.setdefault(old_id, incident)

            lat = sum(m.latitude for m in members) / len(members)
            lon = sum(m.longitude for m in members) / len(members)
            scored = [m for m in members if m.risk_score is not None]
            top = max(scored, key=lambda m: (m.risk_score, m.frp)) if scored else max(members, key=lambda m: m.frp)
            areas = Counter(m.protected_area_name for m in members if m.protected_area_name)
            first, last = _time_range(m.acq_time for m in members)

            incident.latitude = round(lat, 5)
            incident.longitude = round(lon, 5)
            incident.radius_km = round(max(haversine_km(lat, lon, m.latitude, m.longitude) for m in members), 2)
            incident.detection_count = len(members)
            incident.max_frp = max(m.frp for m in members)
            incident.total_frp = round(sum(m.frp for m in members), 2)
            incident.max_score = top.risk_score if scored else None
            incident.risk_level = score_to_risk_level(top.risk_score) if scored else None  # type: ignore[arg-type]
            incident.top_detection_id = top.id
            incident.protected_area_name = areas.most_common(1)[0][0] if areas else None
            incident.satellites = ",".join(sorted({m.satellite for m in members if m.satellite}))[:64]
            incident.first_time_utc, incident.last_time_utc = first, last
            pr = priority_parts(incident.max_score, incident.protected_area_name is not None,
                                incident.max_frp, incident.detection_count)
            incident.priority_score = float(pr["total"])  # type: ignore[arg-type]
            incident.priority_parts = pr
            incident.updated_at = now
            for m in members:
                m.incident_id = incident.id
            touched += 1

        # Incidents that no longer own any detections: move their reports/alerts, then delete.
        for old_id, old in old_incidents.items():
            if old_id in reused:
                continue
            target = new_owner.get(old_id)
            for model in (FieldReport, Alert):
                db.query(model).filter(model.incident_id == old_id).update(
                    {model.incident_id: target.id if target else None}, synchronize_session=False
                )
            db.delete(old)

        db.flush()
        ranked = (
            db.query(Incident)
            .filter(Incident.incident_date == day)
            .order_by(Incident.priority_score.desc(), Incident.max_frp.desc(), Incident.id.asc())
            .all()
        )
        for rank, inc in enumerate(ranked, start=1):
            inc.priority_rank = rank

    db.flush()
    return touched
