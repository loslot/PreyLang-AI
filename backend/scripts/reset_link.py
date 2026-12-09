"""Make a one-time password reset link (valid 30 minutes). There is no email service:
the link is printed here and you give it to the person yourself. Nothing is emailed.

Run from backend/:   python -m scripts.reset_link someone@example.org
"""

import secrets
import sys
from datetime import timedelta

from app.config import get_settings
from app.database import SessionLocal, init_db
from app.models import PasswordReset, User
from app.security import normalize_email, token_hash, utcnow


def make_link(email: str) -> str:
    settings = get_settings()
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == normalize_email(email)).first()
        if user is None:
            raise LookupError("No account with this email.")
        # Older unused links for this account stop working.
        db.query(PasswordReset).filter(PasswordReset.user_id == user.id, PasswordReset.used_at.is_(None)).update(
            {PasswordReset.used_at: utcnow()}, synchronize_session=False)
        token = secrets.token_urlsafe(32)
        db.add(PasswordReset(token_hash=token_hash(token), user_id=user.id,
                             expires_at=utcnow() + timedelta(minutes=settings.reset_link_minutes)))
        db.commit()
    return f"{settings.public_web_url.rstrip('/')}/reset-password?token={token}"


def main() -> int:
    email = sys.argv[1] if len(sys.argv) > 1 else input("Email of the account: ")
    init_db()
    try:
        link = make_link(email)
    except LookupError as exc:
        print(exc, file=sys.stderr)
        return 1
    minutes = get_settings().reset_link_minutes
    print(f"One-time reset link (valid {minutes} minutes, works once). Send it privately:\n\n{link}\n")
    print("No email was sent.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
