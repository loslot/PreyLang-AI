"""Add ranger team delivery contacts.

Revision ID: 0007_team_delivery
Revises: 0006_telegram_bot
"""
from alembic import op
import sqlalchemy as sa

revision = "0007_team_delivery"
down_revision = "0006_telegram_bot"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("teams") as batch:
        batch.add_column(sa.Column("leader", sa.String(100), nullable=True))
        batch.add_column(sa.Column("phone", sa.String(64), nullable=True))
        batch.add_column(sa.Column("telegram_chat_id", sa.String(128), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("teams") as batch:
        batch.drop_column("telegram_chat_id")
        batch.drop_column("phone")
        batch.drop_column("leader")
