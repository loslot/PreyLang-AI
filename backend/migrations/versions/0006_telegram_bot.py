"""Telegram bot subscribers, anonymous question logs, and broadcast bulletin fields on alerts.

Revision ID: 0006_telegram_bot
Revises: 0005_admin_areas
"""
from alembic import op
import sqlalchemy as sa

revision = "0006_telegram_bot"
down_revision = "0005_admin_areas"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("alerts") as batch:
        batch.add_column(sa.Column("kind", sa.String(16), nullable=False, server_default="incident"))
        batch.add_column(sa.Column("bulletin_date", sa.Date(), nullable=True))
    op.create_index("ix_alerts_bulletin_date", "alerts", ["bulletin_date"])

    op.create_table(
        "telegram_subscribers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("telegram_user_id", sa.String(32), nullable=False, unique=True),
        sa.Column("language", sa.String(2), nullable=False, server_default="km"),
        sa.Column("subscriptions", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_telegram_subscribers_telegram_user_id", "telegram_subscribers", ["telegram_user_id"])

    op.create_table(
        "telegram_question_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("language", sa.String(2), nullable=False, server_default="km"),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("question_text", sa.String(240), nullable=False),
        sa.Column("writer", sa.String(64), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("error_reason", sa.String(240), nullable=True),
    )
    op.create_index("ix_telegram_question_logs_created_at", "telegram_question_logs", ["created_at"])
    op.create_index("ix_telegram_question_logs_status", "telegram_question_logs", ["status"])


def downgrade() -> None:
    op.drop_index("ix_telegram_question_logs_status", "telegram_question_logs")
    op.drop_index("ix_telegram_question_logs_created_at", "telegram_question_logs")
    op.drop_table("telegram_question_logs")
    op.drop_index("ix_telegram_subscribers_telegram_user_id", "telegram_subscribers")
    op.drop_table("telegram_subscribers")
    op.drop_index("ix_alerts_bulletin_date", "alerts")
    with op.batch_alter_table("alerts") as batch:
        batch.drop_column("bulletin_date")
        batch.drop_column("kind")
