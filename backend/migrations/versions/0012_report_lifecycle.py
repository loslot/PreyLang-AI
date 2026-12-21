"""Subscriber report life cycle: video, AI verdict (Gemini + XGBoost) and the incident sent to rangers."""
from alembic import op
import sqlalchemy as sa

revision = "0012_report_lifecycle"
down_revision = "0011_mini_app"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("mini_observations") as batch:
        batch.add_column(sa.Column("video_filename", sa.String(length=64), nullable=True))
        batch.add_column(sa.Column("source", sa.String(length=16), nullable=False, server_default="miniapp"))
        batch.add_column(sa.Column("ai_result", sa.JSON(), nullable=True))
        batch.add_column(sa.Column("ai_checked_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("severity", sa.String(length=16), nullable=True))
        batch.add_column(sa.Column("risk_pct", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("incident_id", sa.Integer(), nullable=True))
        batch.create_foreign_key("fk_mini_obs_incident", "incidents", ["incident_id"], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    with op.batch_alter_table("mini_observations") as batch:
        batch.drop_constraint("fk_mini_obs_incident", type_="foreignkey")
        for col in ("incident_id", "risk_pct", "severity", "ai_checked_at", "ai_result", "source", "video_filename"):
            batch.drop_column(col)
