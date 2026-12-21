"""Step-by-step fire report in the Telegram bot: where the user is in the flow."""
from alembic import op
import sqlalchemy as sa

revision = "0014_bot_report_drafts"
down_revision = "0013_report_media_date"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "bot_report_drafts",
        sa.Column("chat_id", sa.String(length=32), primary_key=True),
        sa.Column("step", sa.String(length=16), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("bot_report_drafts")
