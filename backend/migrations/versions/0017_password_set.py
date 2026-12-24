"""users.password_set: false for accounts made by Google sign-in until the person creates a password."""
from datetime import datetime, timedelta

from alembic import op
import sqlalchemy as sa

revision = "0017_password_set"
down_revision = "0016_quiz_audio"
branch_labels = None
depends_on = None


def _time(value) -> datetime:
    value = datetime.fromisoformat(value) if isinstance(value, str) else value
    return value.replace(tzinfo=None)


def upgrade() -> None:
    op.add_column("users", sa.Column("password_set", sa.Boolean(), nullable=False, server_default=sa.true()))
    # Accounts Google sign-in created earlier hold a random password nobody knows. They are the ones whose
    # Google identity was saved together with the account (a linked older account got its identity later).
    conn = op.get_bind()
    rows = conn.execute(sa.text(
        "SELECT u.id, u.created_at, MIN(o.created_at) FROM users u JOIN oauth_identities o ON o.user_id = u.id "
        "GROUP BY u.id, u.created_at"
    )).fetchall()
    for user_id, created, linked in rows:
        if abs(_time(linked) - _time(created)) > timedelta(seconds=5):
            continue
        # A newer request also marks older links used, so only the newest link shows a finished reset.
        newest = conn.execute(sa.text(
            "SELECT used_at FROM password_resets WHERE user_id = :id ORDER BY id DESC LIMIT 1"), {"id": user_id}).first()
        if newest is None or newest[0] is None:
            conn.execute(sa.text("UPDATE users SET password_set = :no WHERE id = :id").bindparams(
                sa.bindparam("no", False, sa.Boolean())), {"id": user_id})


def downgrade() -> None:
    op.drop_column("users", "password_set")
