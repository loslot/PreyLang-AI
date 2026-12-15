"""Ranger team dispatch: nearest-team choice, the private Telegram task, and automatic assignment.

The task message carries the exact coordinates and the one-time report link, so it only ever goes
to the assigned team's own Telegram group (a numeric chat ID), never to the public channel.
"""

import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from shapely.geometry import Point
from shapely.ops import nearest_points
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Incident, Team
from app.services.alert_service import ensure_ranger_token, is_public_url, send_telegram
from app.services.area_service import latest_data_date
from app.services.audit import log_event
from app.services.firms_service import protected_area_geometry
from app.services.incident_service import haversine_km

logger = logging.getLogger(__name__)

TELEGRAM_CHAT_ID_RE = re.compile(r"^-?\d{5,20}$")
CHAT_ID_HELP = ("Telegram invite links cannot receive bot messages. Use the group's numeric chat ID "
                "(usually starts with -100): add the bot to the group and send /chatid there.")


def clean_team_chat_id(value: Optional[str]) -> Optional[str]:
    """Only numeric Bot API chat IDs are valid destinations; invite links, URLs and @usernames are refused."""
    v = (value or "").strip()
    if not v:
        return None
    if not TELEGRAM_CHAT_ID_RE.fullmatch(v):
        raise ValueError(CHAT_ID_HELP)
    return v


def valid_team_chat_id(value: Optional[str]) -> bool:
    return bool(value) and bool(TELEGRAM_CHAT_ID_RE.fullmatch(value.strip()))


def report_url(incident: Incident) -> str:
    return f"{get_settings().public_web_url.rstrip('/')}/r/{ensure_ranger_token(incident)}"


def team_task_message(incident: Incident, distance_km: Optional[float] = None) -> str:
    when = f"{incident.incident_date.isoformat()} {incident.last_time_utc} UTC"
    lines = [
        f"PreyLang-AI ranger task · Incident #{incident.id}",
        f"Area: {incident.protected_area_name or 'Outside protected areas'}",
        f"Detected: {when}",
        f"Coordinates: {incident.latitude:.5f}, {incident.longitude:.5f}",
        f"Map: https://maps.google.com/?q={incident.latitude:.5f},{incident.longitude:.5f}",
        f"Satellite detections: {incident.detection_count} · Max FRP: {incident.max_frp:.1f} MW",
        f"Risk score: {round(incident.max_score * 100)}%" if incident.max_score is not None else "Risk score: unavailable",
    ]
    if distance_km is not None:
        lines.append("Inside your team's base area (assigned automatically)" if distance_km < 0.5
                     else f"Distance from your base: about {distance_km:.0f} km (assigned automatically as nearest team)")
    lines.append(f"Submit field report: {report_url(incident)}")
    return "\n".join(lines)


def team_distance_km(team: Team, lat: float, lon: float) -> Optional[float]:
    """Distance from a fire to a team.

    1. The team's exact base (station) location, when set.
    2. Otherwise its base area: 0 km if the fire is inside that protected area, else km to the area's edge.
    None when the team has neither (it cannot be matched).
    """
    if team.base_lat is not None and team.base_lon is not None:
        return haversine_km(lat, lon, team.base_lat, team.base_lon)
    shape = protected_area_geometry(team.base_area)
    if shape is None:
        return None
    point = Point(lon, lat)
    if shape.covers(point):
        return 0.0
    edge = nearest_points(shape, point)[0]
    return haversine_km(lat, lon, edge.y, edge.x)


def nearest_team(db: Session, lat: float, lon: float, max_km: Optional[float] = None,
                 area_name: Optional[str] = None) -> Optional[Tuple[Team, float]]:
    """Best active team for a fire. Teams whose base area contains the fire come first; then the shortest distance."""
    best = None  # (rank, km, team)
    area_key = (area_name or "").strip().lower()
    for team in db.query(Team).filter(Team.active.is_(True)):
        km = team_distance_km(team, lat, lon)
        if km is None or (max_km is not None and km > max_km):
            continue
        rank = 0 if area_key and (team.base_area or "").strip().lower() == area_key else 1
        if best is None or (rank, km) < (best[0], best[1]):
            best = (rank, km, team)
    return (best[2], best[1]) if best else None


async def send_team_task(db: Session, incident: Incident, team: Team, actor=None,
                         distance_km: Optional[float] = None) -> str:
    """Send the private task to the team's group. Raises RuntimeError when it cannot be delivered."""
    if not valid_team_chat_id(team.telegram_chat_id):
        raise RuntimeError(f"Team '{team.name}' has no valid Telegram group chat ID. {CHAT_ID_HELP}")
    message = team_task_message(incident, distance_km)
    db.commit()  # keep the report token even if Telegram fails, so the link can be shared by hand
    url = report_url(incident)
    if is_public_url(url):
        maps = f"https://maps.google.com/?q={incident.latitude:.5f},{incident.longitude:.5f}"
        message_id = await send_telegram(message, chat_id=team.telegram_chat_id, buttons=[
            ("📝 Open report form / បើកទម្រង់រាយការណ៍", url),
            ("🗺️ Open in Google Maps / បើកផែនទី", maps),
        ])
    else:
        message_id = await send_telegram(message, chat_id=team.telegram_chat_id)
    log_event(db, actor, "team_task_sent", incident.id, team.name)
    db.commit()
    return message_id


def auto_assign_candidates(db: Session) -> List[Dict[str, Any]]:
    """New, unassigned, high-chance incidents of the latest data day and their nearest team (preview)."""
    settings = get_settings()
    day = latest_data_date(db)
    if day is None:
        return []
    rows = (db.query(Incident)
            .filter(Incident.incident_date == day, Incident.status == "new", Incident.team_id.is_(None),
                    Incident.max_score.isnot(None), Incident.max_score >= settings.auto_assign_min_score)
            .order_by(Incident.priority_rank)
            .limit(settings.auto_assign_max_per_run)
            .all())
    out = []
    for inc in rows:
        match = nearest_team(db, inc.latitude, inc.longitude, settings.auto_assign_max_km, inc.protected_area_name)
        out.append({
            "incident": inc,
            "incident_id": inc.id,
            "area": inc.protected_area_name or "Outside protected areas",
            "score_pct": round(inc.max_score * 100),
            "team_id": match[0].id if match else None,
            "team_name": match[0].name if match else None,
            "distance_km": round(match[1], 1) if match else None,
            "can_send": bool(match and valid_team_chat_id(match[0].telegram_chat_id)),
        })
    return out


async def run_auto_assign(db: Session, actor=None) -> Dict[str, Any]:
    """Assign each candidate to its nearest team and send the private task to that team's group."""
    assigned, sent, failed, no_team = [], [], [], []
    for c in auto_assign_candidates(db):
        inc: Incident = c["incident"]
        if c["team_id"] is None:
            no_team.append(inc.id)
            continue
        team = db.get(Team, c["team_id"])
        inc.team_id = team.id
        inc.assigned_at = datetime.now(timezone.utc)
        inc.status = "assigned"
        log_event(db, actor, "team_auto_assigned", inc.id, f"{team.name} · {c['distance_km']} km")
        db.commit()
        assigned.append(inc.id)
        try:
            await send_team_task(db, inc, team, actor, distance_km=c["distance_km"])
            sent.append(inc.id)
        except Exception as exc:  # noqa: BLE001  (assignment stays; admin can resend or copy the link)
            logger.warning("Auto-assign task for incident %s not delivered: %s", inc.id, exc)
            log_event(db, actor, "team_task_failed", inc.id, f"{team.name}: {str(exc)[:200]}")
            db.commit()
            failed.append(inc.id)
    return {"assigned": assigned, "sent": sent, "failed": failed, "no_team_in_range": no_team}
