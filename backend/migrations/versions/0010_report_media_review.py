"""Store short video reports and Gemini media review."""
from alembic import op
import sqlalchemy as sa

revision = "0010_report_media_review"
down_revision = "0009_team_location"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("field_reports") as batch:
        batch.add_column(sa.Column("video_filename", sa.String(length=64), nullable=True))
        batch.add_column(sa.Column("gemini_review", sa.Text(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("field_reports") as batch:
        batch.drop_column("gemini_review")
        batch.drop_column("video_filename")
