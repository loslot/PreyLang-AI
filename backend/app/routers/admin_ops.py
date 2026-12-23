"""Admin dashboard data: overview numbers, charts, live activity, teams, users, incident workflow, Excel export.

Every route requires a logged-in Admin (DB role MANAGER). Visitor -> 401, User -> 403.
All numbers are counted from stored real NASA detections; days without data are null, never 0.
"""

import io
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.config import get_settings
from app.models import (
    AuditEvent,
    FieldReport,
    ImportRun,
    Incident,
    OAuthIdentity,
    PasswordReset,
    ROLE_USER,
    Team,
    User,
    UserPhoto,
    UserSession,
    WildfireHotspot,
)
from app.routers.incidents import incident_out
from app.schemas import IncidentOut
from app.security import aware, end_all_sessions, require_admin, role_label
from app.services.area_service import latest_data_date
from app.services.audit import log_event
from app.services.firms_service import protected_area_geometry
from app.services.dispatch_service import (
    CHAT_ID_HELP,
    auto_assign_candidates,
    clean_team_chat_id,
    nearest_team,
    ranked_teams,
    report_url as incident_report_url,
    run_auto_assign,
    send_team_task,
    valid_team_chat_id,
)

router = APIRouter(prefix="/api/v1/admin", tags=["admin dashboard"], dependencies=[Depends(require_admin)])

INCIDENT_STATUSES = ("new", "assigned", "alerted", "reviewing", "closed")


def _days(end: date, n: int) -> List[date]:
    return [end - timedelta(days=n - 1 - i) for i in range(n)]


# --------------------------------------------------------------------------- overview


@router.get("/overview")
def overview(days: int = Query(default=7, ge=1, le=60), db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Top line numbers and chart data for the admin overview."""
    latest = latest_data_date(db)
    last_ok = db.query(ImportRun).filter(ImportRun.status == "ok").order_by(ImportRun.id.desc()).first()
    reports_to_review = db.query(func.count(FieldReport.id)).filter(FieldReport.reviewed_at.is_(None)).scalar() or 0
    out: Dict[str, Any] = {
        "latest_date": latest,
        "last_import_finished_at": last_ok.finished_at if last_ok else None,
        "reports_to_review": int(reports_to_review),
        "fires_today": None,
        "detections_today": None,
        "high_critical_today": None,
        "waiting_for_team": None,
        "fires_per_day": [],
        "fires_by_area": [],
        "incidents_by_status": [],
    }
    if latest is None:
        return out

    latest_time = (db.query(func.max(WildfireHotspot.acq_time))
                   .filter(WildfireHotspot.acq_date == latest, WildfireHotspot.confidence != "simulated").scalar())
    out["latest_detection_utc"] = f"{latest.isoformat()} {latest_time[:2]}:{latest_time[2:]} UTC" if latest_time else None
    today = db.query(Incident).filter(Incident.incident_date == latest)
    out["fires_today"] = today.count()
    out["detections_today"] = int(
        db.query(func.count(WildfireHotspot.id))
        .filter(WildfireHotspot.acq_date == latest, WildfireHotspot.confidence != "simulated").scalar() or 0
    )
    out["high_critical_today"] = today.filter(Incident.risk_level.in_(("HIGH", "CRITICAL"))).count()
    out["waiting_for_team"] = today.filter(Incident.status == "new").count()

    window = _days(latest, days)
    start = window[0]
    inc_by_day = dict(db.query(Incident.incident_date, func.count(Incident.id))
                      .filter(Incident.incident_date >= start).group_by(Incident.incident_date).all())
    det_by_day = dict(db.query(WildfireHotspot.acq_date, func.count(WildfireHotspot.id))
                      .filter(WildfireHotspot.acq_date >= start, WildfireHotspot.confidence != "simulated")
                      .group_by(WildfireHotspot.acq_date).all())
    hc_by_day = dict(db.query(Incident.incident_date, func.count(Incident.id))
                     .filter(Incident.incident_date >= start, Incident.risk_level.in_(("HIGH", "CRITICAL")))
                     .group_by(Incident.incident_date).all())
    # A day with no stored detections at all is "no data" (null), not zero fires.
    out["fires_per_day"] = [
        {"date": d,
         "fires": int(inc_by_day.get(d, 0)) if d in det_by_day else None,
         "detections": int(det_by_day[d]) if d in det_by_day else None,
         "high_critical": int(hc_by_day.get(d, 0)) if d in det_by_day else None}
        for d in window
    ]
    by_area = (db.query(Incident.protected_area_name, func.count(Incident.id))
               .filter(Incident.incident_date >= start).group_by(Incident.protected_area_name)
               .order_by(func.count(Incident.id).desc()).all())
    out["fires_by_area"] = [{"area": a, "fires": int(n)} for a, n in by_area]
    by_status = dict(db.query(Incident.status, func.count(Incident.id))
                     .filter(Incident.incident_date >= start).group_by(Incident.status).all())
    out["incidents_by_status"] = [{"status": s, "count": int(by_status.get(s, 0))} for s in INCIDENT_STATUSES]
    return out


# --------------------------------------------------------------------------- live activity


@router.get("/activity")
def activity(limit: int = Query(default=30, ge=1, le=200), db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """Recent events: imports, field reports, alerts and admin actions, newest first."""
    items: List[Dict[str, Any]] = []
    names = dict(db.query(User.id, User.name).all())
    for e in db.query(AuditEvent).order_by(AuditEvent.at.desc()).limit(limit):
        items.append({"at": e.at, "kind": e.kind, "incident_id": e.incident_id, "detail": e.detail,
                      "actor": names.get(e.actor_id) if e.actor_id else None})
    for r in db.query(ImportRun).order_by(ImportRun.id.desc()).limit(3):  # imports are routine: newest 3 only
        items.append({"at": r.finished_at or r.started_at, "kind": f"import_{r.status}", "incident_id": None,
                      "detail": f"{r.source} · new {r.inserted} · updated {r.updated}" if r.status == "ok"
                      else (r.message or r.source), "actor": None})
    for f in db.query(FieldReport).order_by(FieldReport.id.desc()).limit(limit):
        items.append({"at": f.created_at, "kind": "report_received", "incident_id": f.incident_id,
                      "detail": f.kind, "actor": f.reporter})
    def _key(x: Dict[str, Any]) -> datetime:
        at = x["at"]
        return at if at.tzinfo else at.replace(tzinfo=timezone.utc)
    items.sort(key=_key, reverse=True)
    return items[:limit]


# --------------------------------------------------------------------------- teams


def _ensure_group_unused(db: Session, chat_id: str, team_id: Optional[int] = None) -> None:
    """One Telegram group belongs to one team: tasks for two teams must never land in the same group."""
    q = db.query(Team).filter(Team.telegram_chat_id == chat_id)
    if team_id is not None:
        q = q.filter(Team.id != team_id)
    other = q.first()
    if other is not None:
        raise HTTPException(status_code=409, detail=f"This Telegram group is already used by team '{other.name}'. "
                                                    "Each team needs its own group.")


PHONE_RE = re.compile(r"^\+?[0-9][0-9 \-]{6,18}[0-9]$")


def _required_text(v: Optional[str], label: str) -> str:
    v = " ".join((v or "").split())
    if not v:
        raise ValueError(f"{label} is required.")
    return v


class TeamIn(BaseModel):
    """Every field is required except the optional ranger station location (base_lat/base_lon)."""

    model_config = ConfigDict(extra="ignore")
    name: str = Field(max_length=100)
    leader: str = Field(max_length=100)
    base_area: str = Field(max_length=255)
    phone: str = Field(max_length=64)
    telegram_chat_id: str = Field(max_length=128)
    contact: Optional[str] = Field(default=None, max_length=255)
    base_lat: Optional[float] = Field(default=None, ge=-90, le=90)
    base_lon: Optional[float] = Field(default=None, ge=-180, le=180)
    active: bool = True

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        return _required_text(v, "Team name")

    @field_validator("leader")
    @classmethod
    def _leader(cls, v: str) -> str:
        return _required_text(v, "Team lead")

    @field_validator("base_area")
    @classmethod
    def _base_area(cls, v: str) -> str:
        v = _required_text(v, "Base area")
        if protected_area_geometry(v) is None:
            raise ValueError("Base area must be one of the protected areas in the list.")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = _required_text(v, "Phone")
        if not PHONE_RE.fullmatch(v):
            raise ValueError("Phone must be a valid number, for example 012 345 678 or +855 12 345 678.")
        return v

    @field_validator("telegram_chat_id")
    @classmethod
    def _numeric_chat_id(cls, v: str) -> str:
        cleaned = clean_team_chat_id(v)
        if cleaned is None:
            raise ValueError("Telegram group chat ID is required. Add the bot to the group and send /chatid there.")
        return cleaned

    @model_validator(mode="after")
    def _both_coordinates(self) -> "TeamIn":
        if (self.base_lat is None) != (self.base_lon is None):
            raise ValueError("Ranger station location needs both latitude and longitude, or leave it empty.")
        return self


class TeamActiveIn(BaseModel):
    active: bool


class TeamOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    base_area: Optional[str] = None
    contact: Optional[str] = None
    leader: Optional[str] = None
    phone: Optional[str] = None
    telegram_chat_id: Optional[str] = None
    base_lat: Optional[float] = None
    base_lon: Optional[float] = None
    active: bool
    open_incidents: int = 0


@router.get("/teams", response_model=List[TeamOut])
def list_teams(db: Session = Depends(get_db)) -> List[TeamOut]:
    open_counts = dict(db.query(Incident.team_id, func.count(Incident.id))
                       .filter(Incident.team_id.isnot(None), Incident.status != "closed")
                       .group_by(Incident.team_id).all())
    return [TeamOut.model_validate(t).model_copy(update={"open_incidents": int(open_counts.get(t.id, 0))})
            for t in db.query(Team).order_by(Team.active.desc(), Team.name)]


@router.post("/teams", response_model=TeamOut, status_code=201)
def create_team(body: TeamIn, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> TeamOut:
    name = " ".join(body.name.split())
    if not name:
        raise HTTPException(status_code=422, detail="Team name cannot be blank.")
    if db.query(Team.id).filter(func.lower(Team.name) == name.lower()).first():
        raise HTTPException(status_code=409, detail="A team with this name exists.")
    _ensure_group_unused(db, body.telegram_chat_id)
    team = Team(name=name, base_area=body.base_area, contact=body.contact, leader=body.leader,
                phone=body.phone, telegram_chat_id=body.telegram_chat_id, active=body.active,
                base_lat=body.base_lat, base_lon=body.base_lon)
    db.add(team)
    db.flush()
    log_event(db, actor, "team_created", detail=name)
    db.commit()
    return TeamOut.model_validate(team)


@router.put("/teams/{team_id}", response_model=TeamOut)
def update_team(team_id: int, body: TeamIn, db: Session = Depends(get_db),
                actor: User = Depends(require_admin)) -> TeamOut:
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")
    name = " ".join(body.name.split())
    if not name:
        raise HTTPException(status_code=422, detail="Team name cannot be blank.")
    if db.query(Team.id).filter(func.lower(Team.name) == name.lower(), Team.id != team_id).first():
        raise HTTPException(status_code=409, detail="A team with this name exists.")
    _ensure_group_unused(db, body.telegram_chat_id, team_id)
    team.name = name
    team.base_area, team.contact, team.leader = body.base_area, body.contact, body.leader
    team.phone, team.telegram_chat_id, team.active = body.phone, body.telegram_chat_id, body.active
    team.base_lat, team.base_lon = body.base_lat, body.base_lon
    log_event(db, actor, "team_updated", detail=team.name)
    db.commit()
    return TeamOut.model_validate(team)


@router.post("/teams/{team_id}/active", response_model=TeamOut)
def set_team_active(team_id: int, body: TeamActiveIn, db: Session = Depends(get_db),
                    actor: User = Depends(require_admin)) -> TeamOut:
    """Pause or activate a team without re-validating its other details (older teams may be incomplete)."""
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")
    team.active = body.active
    log_event(db, actor, "team_activated" if body.active else "team_paused", detail=team.name)
    db.commit()
    return TeamOut.model_validate(team)


@router.delete("/teams/{team_id}", status_code=204)
def delete_team(team_id: int, unassign: bool = Query(default=False), db: Session = Depends(get_db),
                actor: User = Depends(require_admin)) -> None:
    """Delete a team. With unassign=true, its incidents lose the team first (field reports are kept)."""
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")
    incidents = db.query(Incident).filter(Incident.team_id == team_id).all()
    open_count = sum(1 for i in incidents if i.status != "closed")
    if open_count and not unassign:
        raise HTTPException(status_code=409, detail=f"This team has {open_count} open incident(s). "
                                                    "Confirm to remove the team from them and delete it.")
    name = team.name
    for inc in incidents:
        inc.team_id, inc.assigned_at = None, None
        if inc.status == "assigned":
            inc.status = "new"  # back in the queue so another team can be assigned
        if inc.status != "closed":
            log_event(db, actor, "team_unassigned", inc.id, f"{name} (team deleted)")
    log_event(db, actor, "team_deleted", detail=name)
    db.delete(team)
    db.commit()


# --------------------------------------------------------------------------- incident workflow


class AssignIn(BaseModel):
    team_id: int


class StatusIn(BaseModel):
    status: Literal["new", "assigned", "alerted", "reviewing", "closed"]
    note: Optional[str] = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def _close_note(self) -> "StatusIn":
        if self.status == "closed" and len((self.note or "").strip()) < 3:
            raise ValueError("A closing note is required (what happened / why it is closed).")
        return self


def _incident(db: Session, incident_id: int) -> Incident:
    inc = (db.query(Incident).options(selectinload(Incident.alerts), selectinload(Incident.reports))
           .filter(Incident.id == incident_id).first())
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return inc


@router.post("/incidents/{incident_id}/assign", response_model=IncidentOut)
def assign_team(incident_id: int, body: AssignIn, db: Session = Depends(get_db),
                actor: User = Depends(require_admin)) -> IncidentOut:
    inc = _incident(db, incident_id)
    team = db.get(Team, body.team_id)
    if team is None or not team.active:
        raise HTTPException(status_code=404, detail="Team not found or not active.")
    if inc.status == "closed":
        raise HTTPException(status_code=409, detail="This incident is closed. Reopen it first.")
    inc.team_id = team.id
    inc.assigned_at = datetime.now(timezone.utc)
    if inc.status == "new":
        inc.status = "assigned"
    log_event(db, actor, "team_assigned", inc.id, team.name)
    db.commit()
    return incident_out(db, inc)


@router.post("/incidents/{incident_id}/notify-team")
async def notify_team(incident_id: int, db: Session = Depends(get_db),
                      actor: User = Depends(require_admin)) -> Dict[str, Any]:
    """Send the assigned ranger team its private location and one-time report link."""
    inc = _incident(db, incident_id)
    if inc.team_id is None:
        raise HTTPException(status_code=409, detail="Assign a team first.")
    team = db.get(Team, inc.team_id)
    if team is None or not team.telegram_chat_id:
        raise HTTPException(status_code=409, detail="Add this team's Telegram group chat ID first.")
    if not valid_team_chat_id(team.telegram_chat_id):
        raise HTTPException(status_code=409, detail=f"Team '{team.name}' has an invalid Telegram chat ID. {CHAT_ID_HELP}")
    try:
        message_id = await send_team_task(db, inc, team, actor)
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=f"{exc} You can still copy the report link and send it to the team.") from exc
    return {"sent": True, "message_id": message_id, "report_url": incident_report_url(inc)}


@router.post("/incidents/{incident_id}/report-link")
def report_link(incident_id: int, db: Session = Depends(get_db),
                actor: User = Depends(require_admin)) -> Dict[str, Any]:
    """Private one-time field-report link for the assigned team, for sharing by phone or any chat app."""
    inc = _incident(db, incident_id)
    if inc.team_id is None:
        raise HTTPException(status_code=409, detail="Assign a team first.")
    if inc.status == "closed":
        raise HTTPException(status_code=409, detail="This incident is closed. Reopen it first.")
    url = incident_report_url(inc)
    log_event(db, actor, "report_link_copied", inc.id)
    db.commit()
    return {"report_url": url}


@router.get("/incidents/{incident_id}/nearest-team")
def incident_nearest_team(incident_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Suggest the closest active team with a base location (no distance limit)."""
    inc = _incident(db, incident_id)
    match = nearest_team(db, inc.latitude, inc.longitude, area_name=inc.protected_area_name)
    if match is None:
        return {"team_id": None, "team_name": None, "distance_km": None}
    return {"team_id": match[0].id, "team_name": match[0].name, "distance_km": round(match[1], 1)}


@router.get("/incidents/{incident_id}/team-ranking")
def incident_team_ranking(incident_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Every active team ranked by closeness to the fire, so an admin can compare before assigning.

    Same order as automatic dispatch: teams based in the fire's protected area first, then by distance.
    Teams with no base location or base area cannot be measured and are listed separately.
    """
    inc = _incident(db, incident_id)
    rows = ranked_teams(db, inc.latitude, inc.longitude, area_name=inc.protected_area_name)
    ranked_ids = {team.id for team, _, _ in rows}
    unranked = db.query(Team).filter(Team.active.is_(True)).order_by(Team.name).all()
    return {
        "ranked": [
            {
                "rank": i + 1,
                "team_id": team.id,
                "team_name": team.name,
                "base_area": team.base_area,
                "distance_km": round(km, 1),
                "same_area": same_area,
                "basis": "station" if team.base_lat is not None and team.base_lon is not None else "area",
                "has_telegram": valid_team_chat_id(team.telegram_chat_id),
                "is_assigned": team.id == inc.team_id,
            }
            for i, (team, km, same_area) in enumerate(rows)
        ],
        "unranked": [{"team_id": t.id, "team_name": t.name} for t in unranked if t.id not in ranked_ids],
    }


@router.get("/auto-assign")
def auto_assign_status(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Automatic nearest-team dispatch settings and what the next run would do (nothing is sent)."""
    s = get_settings()
    return {
        "enabled": s.auto_assign_enabled,
        "min_score_pct": round(s.auto_assign_min_score * 100),
        "max_km": s.auto_assign_max_km,
        "teams_with_location": sum(
            1 for t in db.query(Team).filter(Team.active.is_(True))
            if (t.base_lat is not None and t.base_lon is not None) or protected_area_geometry(t.base_area) is not None
        ),
        "pending": [{k: v for k, v in c.items() if k != "incident"} for c in auto_assign_candidates(db)],
    }


@router.post("/auto-assign/run")
async def auto_assign_run(db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> Dict[str, Any]:
    """Run automatic nearest-team dispatch now (same rules as the schedule)."""
    return await run_auto_assign(db, actor)


@router.post("/incidents/{incident_id}/status", response_model=IncidentOut)
def set_status(incident_id: int, body: StatusIn, db: Session = Depends(get_db),
               actor: User = Depends(require_admin)) -> IncidentOut:
    inc = _incident(db, incident_id)
    if body.status == "assigned" and inc.team_id is None:
        raise HTTPException(status_code=409, detail="Assign a team first.")
    if body.status == "closed" and any(r.reviewed_at is None for r in inc.reports):
        raise HTTPException(status_code=409, detail="Review the field reports before closing.")
    inc.status = body.status
    if body.status == "closed":
        inc.closed_at = datetime.now(timezone.utc)
        inc.close_note = (body.note or "").strip() or None
    else:
        inc.closed_at = None
    log_event(db, actor, f"incident_{body.status}", inc.id, body.note)
    db.commit()
    return incident_out(db, inc)


# --------------------------------------------------------------------------- users


class UserRow(BaseModel):
    id: int
    name: str
    email: str
    role: str
    role_label: str
    is_blocked: bool
    created_at: datetime
    last_login_at: Optional[datetime] = None
    followed_areas: int
    # Admin-only path of the user's profile photo; null = no photo (show initials).
    photo_url: Optional[str] = None


class UserPage(BaseModel):
    total: int
    items: List[UserRow]


@router.get("/users", response_model=UserPage)
def list_users(
    q: Optional[str] = Query(default=None, max_length=100),
    role: Optional[Literal["MANAGER", "USER"]] = None,
    blocked: Optional[bool] = None,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> UserPage:
    """Search users by name or email. Password hashes are never returned."""
    query = db.query(User)
    if q:
        esc = q.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.filter(or_(func.lower(User.name).like(f"%{esc}%", escape="\\"),
                                 User.email.like(f"%{esc}%", escape="\\")))
    if role:
        query = query.filter(User.role == role)
    if blocked is not None:
        query = query.filter(User.is_blocked.is_(blocked))
    total = query.count()
    rows = query.options(selectinload(User.followed_areas)).order_by(User.created_at.desc()).offset(offset).limit(limit).all()
    return UserPage(total=total, items=[
        UserRow(id=u.id, name=u.name, email=u.email, role=u.role, role_label=role_label(u.role),
                is_blocked=u.is_blocked, created_at=u.created_at, last_login_at=u.last_login_at,
                followed_areas=len(u.followed_areas), photo_url=_admin_photo_url(u))
        for u in rows
    ])


def _admin_photo_url(u: User) -> Optional[str]:
    stamp = aware(u.photo_updated_at)
    return f"/api/v1/admin/users/{u.id}/photo?v={int(stamp.timestamp() * 1000)}" if stamp else None


@router.get("/users/{user_id}/photo")
def user_photo(user_id: int, db: Session = Depends(get_db)) -> Response:
    """A user's profile photo, for the admin Users page (admins only, via the router guard)."""
    photo = db.get(UserPhoto, user_id)
    if photo is None:
        raise HTTPException(status_code=404, detail="No profile photo.")
    return Response(photo.data, media_type="image/jpeg")


def _set_blocked(db: Session, actor: User, user_id: int, blocked: bool) -> Dict[str, Any]:
    if user_id == actor.id:
        raise HTTPException(status_code=400, detail="You cannot block yourself.")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")
    user.is_blocked = blocked
    if blocked:
        end_all_sessions(db, user.id)
    log_event(db, actor, "user_blocked" if blocked else "user_unblocked", detail=f"{role_label(user.role)} {user.id}")
    db.commit()
    return {"id": user.id, "is_blocked": user.is_blocked}


@router.post("/users/{user_id}/block")
def block_user(user_id: int, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> Dict[str, Any]:
    return _set_blocked(db, actor, user_id, True)


@router.post("/users/{user_id}/unblock")
def unblock_user(user_id: int, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> Dict[str, Any]:
    return _set_blocked(db, actor, user_id, False)


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: int, db: Session = Depends(get_db), actor: User = Depends(require_admin)) -> None:
    """Admins may permanently remove user accounts, but not themselves or other admins."""
    if user_id == actor.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account here.")
    user = db.get(User, user_id)
    if user is None or user.role != ROLE_USER:
        raise HTTPException(status_code=404, detail="User not found.")
    log_event(db, actor, "user_deleted", detail=f"User {user.id}")
    db.query(UserSession).filter(UserSession.user_id == user.id).delete(synchronize_session=False)
    db.query(PasswordReset).filter(PasswordReset.user_id == user.id).delete(synchronize_session=False)
    db.query(OAuthIdentity).filter(OAuthIdentity.user_id == user.id).delete(synchronize_session=False)
    db.delete(user)
    db.commit()


# --------------------------------------------------------------------------- Excel export

FORMULA_START = ("=", "+", "-", "@", "\t", "\r", "\n", "|", "%")


def safe_cell(value: Any) -> Any:
    """Neutralise spreadsheet formula injection: text starting with = + - @ etc. gets a leading '."""
    if isinstance(value, str) and value.startswith(FORMULA_START):
        return "'" + value
    return value


EXPORT_COLUMNS = ["Rank", "Date", "Local time", "Protected area", "Risk", "Score (chance of fire tomorrow, %)",
                  "Priority (0-100)", "Detections", "Max FRP (MW)", "Latitude", "Longitude", "Status", "Team",
                  "Alert", "Reports", "Satellite"]


@router.get("/export/incidents.xlsx")
def export_incidents(
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    status: Optional[str] = Query(default=None, max_length=16),
    risk_level: Optional[Literal["LOW", "MEDIUM", "HIGH", "CRITICAL", "NONE"]] = None,
    protected_area: Optional[str] = Query(default=None, max_length=255),
    db: Session = Depends(get_db),
    actor: User = Depends(require_admin),
) -> StreamingResponse:
    """The filtered incident list as an Excel file. Text cells are protected against formula injection."""
    from openpyxl import Workbook
    from openpyxl.styles import Font

    latest = latest_data_date(db)
    q = db.query(Incident).options(selectinload(Incident.alerts), selectinload(Incident.reports),
                                   selectinload(Incident.team))
    if date_from:
        q = q.filter(Incident.incident_date >= date_from)
    if date_to:
        q = q.filter(Incident.incident_date <= date_to)
    if not date_from and not date_to and latest:
        q = q.filter(Incident.incident_date == latest)
    if status:
        q = q.filter(Incident.status == status)
    if risk_level == "NONE":
        q = q.filter(Incident.risk_level.is_(None))
    elif risk_level:
        q = q.filter(Incident.risk_level == risk_level)
    if protected_area:
        q = q.filter(Incident.protected_area_name == protected_area)
    rows = q.order_by(Incident.incident_date.desc(), Incident.priority_rank.asc()).limit(20000).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "Incidents"
    ws.append(EXPORT_COLUMNS)
    for c in ws[1]:
        c.font = Font(bold=True)
    for inc in rows:
        o = incident_out(db, inc)
        ws.append([safe_cell(v) for v in [
            o.priority_rank if o.max_score is not None else None,
            o.incident_date.isoformat(), o.local_time, o.protected_area_name or "Outside protected areas",
            o.risk_level or "No score", round(o.max_score * 100, 1) if o.max_score is not None else None,
            round(o.priority_score, 1), o.detection_count, round(o.max_frp, 1), o.latitude, o.longitude,
            o.status, o.team_name or "", o.alert_status or "", o.reports_count, o.satellites,
        ]])
    meta = wb.create_sheet("About")
    for line in [
        ["Source", "NASA FIRMS VIIRS NOAA-20, Open-Meteo, Open Development Cambodia"],
        ["Score", "Chance that NASA detects fire in the same 0.25° cell tomorrow (model output)"],
        ["Exported (UTC)", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")],
        ["Rows", len(rows)],
    ]:
        meta.append([safe_cell(v) for v in line])
    log_event(db, actor, "export", detail=f"{len(rows)} incidents")
    db.commit()
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="preylang-incidents-{stamp}.xlsx"'},
    )



