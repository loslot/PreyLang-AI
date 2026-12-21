"""Telegram Mini App: users, lessons, quiz, progress, observations, notification choices."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0011_mini_app"
down_revision = "0010_report_media_review"
branch_labels = None
depends_on = None

JSON_V = sa.JSON().with_variant(JSONB, "postgresql")
TS = sa.DateTime(timezone=True)


def _user_fk(**kw):
    return sa.Column("user_id", sa.Integer, sa.ForeignKey("mini_users.id", ondelete="CASCADE"), nullable=False, **kw)


def upgrade() -> None:
    op.create_table(
        "mini_users",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("telegram_id", sa.String(32), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("photo_url", sa.String(500)),
        sa.Column("language", sa.String(2), nullable=False, server_default="km"),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("last_seen_at", TS, nullable=False),
    )
    op.create_index("ix_mini_users_telegram_id", "mini_users", ["telegram_id"], unique=True)
    op.create_table(
        "mini_lessons",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("slug", sa.String(64), nullable=False),
        sa.Column("category", sa.String(16), nullable=False),
        sa.Column("icon", sa.String(16), nullable=False),
        sa.Column("title_en", sa.String(160), nullable=False),
        sa.Column("title_km", sa.String(160), nullable=False),
        sa.Column("content_en", sa.Text, nullable=False),
        sa.Column("content_km", sa.Text, nullable=False),
        sa.Column("sort", sa.Integer, nullable=False),
        sa.Column("published", sa.Boolean, nullable=False),
        sa.Column("updated_at", TS, nullable=False),
    )
    op.create_index("ix_mini_lessons_slug", "mini_lessons", ["slug"], unique=True)
    op.create_index("ix_mini_lessons_category", "mini_lessons", ["category"])
    op.create_table(
        "mini_lesson_progress",
        sa.Column("id", sa.Integer, primary_key=True),
        _user_fk(),
        sa.Column("lesson_id", sa.Integer, sa.ForeignKey("mini_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("completed_at", TS, nullable=False),
        sa.UniqueConstraint("user_id", "lesson_id", name="uq_mini_progress_user_lesson"),
    )
    op.create_index("ix_mini_lesson_progress_user_id", "mini_lesson_progress", ["user_id"])
    op.create_table(
        "mini_quiz_questions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("question_en", sa.String(400), nullable=False),
        sa.Column("question_km", sa.String(400), nullable=False),
        sa.Column("options_en", JSON_V, nullable=False),
        sa.Column("options_km", JSON_V, nullable=False),
        sa.Column("correct_index", sa.Integer, nullable=False),
        sa.Column("explanation_en", sa.String(600), nullable=False),
        sa.Column("explanation_km", sa.String(600), nullable=False),
        sa.Column("sort", sa.Integer, nullable=False),
        sa.Column("published", sa.Boolean, nullable=False),
    )
    op.create_table(
        "mini_quiz_results",
        sa.Column("id", sa.Integer, primary_key=True),
        _user_fk(),
        sa.Column("score", sa.Integer, nullable=False),
        sa.Column("total", sa.Integer, nullable=False),
        sa.Column("completed_at", TS, nullable=False),
    )
    op.create_index("ix_mini_quiz_results_user_id", "mini_quiz_results", ["user_id"])
    op.create_table(
        "mini_observations",
        sa.Column("id", sa.Integer, primary_key=True),
        _user_fk(),
        sa.Column("province", sa.String(64), nullable=False),
        sa.Column("district", sa.String(64), nullable=False),
        sa.Column("place", sa.String(200), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("observed_at", TS, nullable=False),
        sa.Column("latitude", sa.Float),
        sa.Column("longitude", sa.Float),
        sa.Column("photo_filename", sa.String(64)),
        sa.Column("status", sa.String(16), nullable=False, server_default="unverified"),
        sa.Column("admin_note", sa.String(500)),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("reviewed_at", TS),
    )
    for col in ("user_id", "status", "created_at"):
        op.create_index(f"ix_mini_observations_{col}", "mini_observations", [col])
    op.create_table(
        "mini_notification_prefs",
        _user_fk(primary_key=True),
        sa.Column("enabled", sa.Boolean, nullable=False),
        sa.Column("province", sa.String(64)),
        sa.Column("language", sa.String(2), nullable=False),
        sa.Column("updated_at", TS, nullable=False),
    )


def downgrade() -> None:
    for t in ("mini_notification_prefs", "mini_observations", "mini_quiz_results", "mini_quiz_questions",
              "mini_lesson_progress", "mini_lessons", "mini_users"):
        op.drop_table(t)
