"""Accounts (users, sessions, resets, followed areas), teams, audit log, incident workflow.

Roles: MANAGER (shown as "Admin") and USER. Admins are created only by scripts/create_admin.py.

Revision ID: 0004_accounts
Revises: 0003_phase2_incidents
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_accounts"
down_revision = "0003_phase2_incidents"
branch_labels = None
depends_on = None

TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(16), nullable=False, server_default="USER"),
        sa.Column("language", sa.String(2), nullable=False, server_default="km"),
        sa.Column("is_blocked", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("onboarded", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("failed_logins", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("locked_until", TS, nullable=True),
        sa.Column("last_login_at", TS, nullable=True),
        sa.Column("last_seen_at", TS, nullable=True),
        sa.Column("created_at", TS, nullable=False),
        sa.CheckConstraint("role IN ('MANAGER', 'USER')", name="ck_users_role"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "user_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("expires_at", TS, nullable=False),
    )
    op.create_index("ix_user_sessions_token_hash", "user_sessions", ["token_hash"], unique=True)
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])

    op.create_table(
        "password_resets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("expires_at", TS, nullable=False),
        sa.Column("used_at", TS, nullable=True),
    )
    op.create_index("ix_password_resets_token_hash", "password_resets", ["token_hash"], unique=True)

    op.create_table(
        "followed_areas",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("area_name", sa.String(255), nullable=False),
        sa.Column("created_at", TS, nullable=False),
        sa.UniqueConstraint("user_id", "area_name", name="uq_follow_user_area"),
    )
    op.create_index("ix_followed_areas_user_id", "followed_areas", ["user_id"])

    op.create_table(
        "teams",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False, unique=True),
        sa.Column("base_area", sa.String(255), nullable=True),
        sa.Column("contact", sa.String(255), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", TS, nullable=False),
    )

    op.create_table(
        "audit_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("at", TS, nullable=False),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("incident_id", sa.Integer(), nullable=True),
        sa.Column("detail", sa.String(500), nullable=True),
    )
    op.create_index("ix_audit_events_at", "audit_events", ["at"])

    with op.batch_alter_table("incidents") as batch:
        batch.add_column(sa.Column("status", sa.String(16), nullable=False, server_default="new"))
        batch.add_column(sa.Column("team_id", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("assigned_at", TS, nullable=True))
        batch.add_column(sa.Column("closed_at", TS, nullable=True))
        batch.add_column(sa.Column("close_note", sa.Text(), nullable=True))
        batch.add_column(sa.Column("ranger_token", sa.String(64), nullable=True))
        batch.create_foreign_key("fk_incident_team", "teams", ["team_id"], ["id"], ondelete="SET NULL")
        batch.create_index("ix_incidents_status", ["status"])
        batch.create_index("ix_incidents_team_id", ["team_id"])
        batch.create_unique_constraint("uq_incidents_ranger_token", ["ranger_token"])

    with op.batch_alter_table("field_reports") as batch:
        batch.add_column(sa.Column("reviewed_at", TS, nullable=True))
        batch.add_column(sa.Column("reviewed_by", sa.Integer(), nullable=True))
        batch.create_foreign_key("fk_report_reviewer", "users", ["reviewed_by"], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    with op.batch_alter_table("field_reports") as batch:
        batch.drop_constraint("fk_report_reviewer", type_="foreignkey")
        batch.drop_column("reviewed_by")
        batch.drop_column("reviewed_at")
    with op.batch_alter_table("incidents") as batch:
        batch.drop_constraint("uq_incidents_ranger_token", type_="unique")
        batch.drop_index("ix_incidents_team_id")
        batch.drop_index("ix_incidents_status")
        batch.drop_constraint("fk_incident_team", type_="foreignkey")
        for col in ("ranger_token", "close_note", "closed_at", "assigned_at", "team_id", "status"):
            batch.drop_column(col)
    op.drop_table("audit_events")
    op.drop_table("teams")
    op.drop_table("followed_areas")
    op.drop_table("password_resets")
    op.drop_table("user_sessions")
    op.drop_table("users")
