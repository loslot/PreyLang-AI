"""Write admin actions and workflow steps to audit_events (shown as live activity)."""

from typing import Optional

from sqlalchemy.orm import Session

from app.models import AuditEvent, User


def log_event(db: Session, actor: Optional[User], kind: str, incident_id: Optional[int] = None,
              detail: Optional[str] = None) -> None:
    db.add(AuditEvent(actor_id=actor.id if actor else None, kind=kind, incident_id=incident_id,
                      detail=(detail or "")[:500] or None))
