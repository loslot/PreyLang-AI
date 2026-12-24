from datetime import date, datetime, timezone
from typing import List, Optional

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, LargeBinary, String, Text, UniqueConstraint, true
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


JSON_VARIANT = JSON().with_variant(JSONB, "postgresql")


class WildfireHotspot(Base):
    """One NASA FIRMS VIIRS detection. Never a simulated or invented point."""

    __tablename__ = "wildfire_hotspots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    acq_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    acq_time: Mapped[str] = mapped_column(String(16), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    satellite: Mapped[str] = mapped_column(String(16), nullable=False, default="", server_default="")
    lat_grid: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    lon_grid: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    bright_ti4: Mapped[float] = mapped_column(Float, nullable=False)
    bright_ti5: Mapped[float] = mapped_column(Float, nullable=False)
    frp: Mapped[float] = mapped_column(Float, nullable=False)
    confidence: Mapped[str] = mapped_column(String(32), nullable=False)
    daynight: Mapped[str] = mapped_column(String(8), nullable=False)
    protected_area_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    province: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    district: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    commune: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    # Model output: chance that NASA detects fire in the same 0.25° cell tomorrow.
    # NULL when the model or its inputs (weather) are unavailable.
    risk_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    risk_level: Mapped[Optional[str]] = mapped_column(String(16), nullable=True, index=True)
    score_status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending", server_default="pending")
    model_features: Mapped[Optional[dict]] = mapped_column(JSON_VARIANT, nullable=True)
    score_explanation: Mapped[Optional[dict]] = mapped_column(JSON_VARIANT, nullable=True)
    model_version: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    scored_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    incident_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    advisories: Mapped[List["AIAdvisory"]] = relationship(
        "AIAdvisory",
        back_populates="hotspot",
        cascade="all, delete-orphan",
        order_by="desc(AIAdvisory.created_at)",
    )

    __table_args__ = (
        Index("ix_hotspot_grid_date", "lat_grid", "lon_grid", "acq_date"),
        UniqueConstraint(
            "acq_date", "acq_time", "latitude", "longitude", "satellite", name="uq_hotspot_detection"
        ),
    )


class WeatherObservation(Base):
    """Real Open-Meteo values for one grid cell and day. Missing values stay NULL."""

    __tablename__ = "weather_observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    obs_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    lat_grid: Mapped[float] = mapped_column(Float, nullable=False)
    lon_grid: Mapped[float] = mapped_column(Float, nullable=False)
    temp_max_c: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    wind_speed_kmh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    wind_direction_deg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    precip_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    soil_moisture: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    dry_heat_index: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(32), nullable=False, default="open-meteo", server_default="open-meteo")
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("obs_date", "lat_grid", "lon_grid", name="uq_weather_grid_date"),
    )


class AIAdvisory(Base):
    __tablename__ = "ai_advisories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    hotspot_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("wildfire_hotspots.id", ondelete="CASCADE"), nullable=False, index=True
    )
    risk_level: Mapped[str] = mapped_column(String(16), nullable=False)
    alert_khmer: Mapped[str] = mapped_column(Text, nullable=False)
    alert_english: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_actions_khmer: Mapped[List[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    model_used: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    hotspot: Mapped["WildfireHotspot"] = relationship("WildfireHotspot", back_populates="advisories")


class ImportRun(Base):
    """One import of NASA FIRMS data (scheduled, admin button, upload or replay)."""

    __tablename__ = "import_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trigger: Mapped[str] = mapped_column(String(16), nullable=False)  # schedule | admin | upload | replay
    source: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="running")  # running | ok | error
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    rows_read: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cambodia_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    inserted: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    scored: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unscored: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class Incident(Base):
    """Nearby detections from the same day grouped into one fire event."""

    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    incident_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    radius_km: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    detection_count: Mapped[int] = mapped_column(Integer, nullable=False)
    max_frp: Mapped[float] = mapped_column(Float, nullable=False)
    total_frp: Mapped[float] = mapped_column(Float, nullable=False)
    max_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    risk_level: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    top_detection_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    protected_area_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    satellites: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    first_time_utc: Mapped[str] = mapped_column(String(8), nullable=False, default="")
    last_time_utc: Mapped[str] = mapped_column(String(8), nullable=False, default="")
    priority_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    priority_rank: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    priority_parts: Mapped[Optional[dict]] = mapped_column(JSON_VARIANT, nullable=True)
    # Workflow: new -> assigned -> alerted -> reviewing -> closed
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="new", server_default="new", index=True)
    team_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("teams.id", ondelete="SET NULL"), nullable=True, index=True
    )
    assigned_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    close_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # Secret for the ranger page link sent in Telegram (/r/<token>). Never shown publicly.
    ranger_token: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    team: Mapped[Optional["Team"]] = relationship("Team")

    alerts: Mapped[List["Alert"]] = relationship(
        "Alert", back_populates="incident", order_by="desc(Alert.created_at)"
    )
    reports: Mapped[List["FieldReport"]] = relationship(
        "FieldReport", back_populates="incident", order_by="desc(FieldReport.created_at)"
    )


class Alert(Base):
    """Telegram alert for an incident. Draft -> approved -> sent. Never sent automatically."""

    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    incident_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="incident", server_default="incident")
    bulletin_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft", index=True)
    summary_km: Mapped[str] = mapped_column(Text, nullable=False)
    summary_en: Mapped[str] = mapped_column(Text, nullable=False)
    actions_km: Mapped[List[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    actions_en: Mapped[List[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    message_text: Mapped[str] = mapped_column(Text, nullable=False)
    writer: Mapped[str] = mapped_column(String(64), nullable=False)  # "template" or "gemini:<model>"
    validation: Mapped[Optional[dict]] = mapped_column(JSON_VARIANT, nullable=True)
    facts: Mapped[Optional[dict]] = mapped_column(JSON_VARIANT, nullable=True)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    telegram_message_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    incident: Mapped[Optional["Incident"]] = relationship("Incident", back_populates="alerts")


class FieldReport(Base):
    """A ranger or community report on an incident."""

    __tablename__ = "field_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    incident_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)  # fire | farm_burning | false_alarm | put_out
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reporter: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    photo_filename: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    video_filename: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    gemini_review: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    incident: Mapped[Optional["Incident"]] = relationship("Incident", back_populates="reports")


# --------------------------------------------------------------------------- accounts

ROLE_MANAGER = "MANAGER"  # shown as "Admin" in the interface
ROLE_USER = "USER"
ROLES = (ROLE_MANAGER, ROLE_USER)


class User(Base):
    """An account. Admins (MANAGER) are created only by scripts/create_admin.py."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(254), nullable=False, unique=True, index=True)  # lower-case
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)  # Argon2id
    # False while an account made by Google sign-in still has a random password its owner never saw.
    password_set: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    village: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    commune: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    district: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    province: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default=ROLE_USER, server_default=ROLE_USER)
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="km", server_default="km")
    # Zone the website shows times in (one of TIMEZONES in routers/auth.py).
    timezone: Mapped[str] = mapped_column(String(40), nullable=False, default="Asia/Phnom_Penh", server_default="Asia/Phnom_Penh")
    is_blocked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    onboarded: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    failed_logins: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    locked_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    # Previous visit, for "new since your last visit" on the user dashboard.
    last_seen_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    # Set while the account has a profile photo (the bytes are in user_photos); also busts the browser cache.
    photo_updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    followed_areas: Mapped[List["FollowedArea"]] = relationship(
        "FollowedArea", cascade="all, delete-orphan", order_by="FollowedArea.area_name"
    )
    # Loaded only when used, so ordinary user queries never carry the image bytes.
    photo: Mapped[Optional["UserPhoto"]] = relationship("UserPhoto", cascade="all, delete-orphan", uselist=False)


class UserPhoto(Base):
    """Profile photo: a metadata-free square JPEG. Kept in the database because the API host's disk
    is not persistent (files would vanish on each deploy)."""

    __tablename__ = "user_photos"

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class UserSession(Base):
    """A login session. Only the SHA-256 of the cookie token is stored."""

    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    user: Mapped["User"] = relationship("User")


class OAuthIdentity(Base):
    """An external identity that can sign in to one user account."""

    __tablename__ = "oauth_identities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    provider: Mapped[str] = mapped_column(String(16), nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user: Mapped["User"] = relationship("User")
    __table_args__ = (UniqueConstraint("provider", "subject", name="uq_oauth_provider_subject"),)


class PasswordReset(Base):
    """One-time reset link made by scripts/reset_link.py (no email service)."""

    __tablename__ = "password_resets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class EmailCode(Base):
    """A 6-digit code emailed to an address before it is accepted. user_id: null = new account, set = email change."""

    __tablename__ = "email_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(254), nullable=False, index=True)
    user_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class FollowedArea(Base):
    __tablename__ = "followed_areas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    area_name: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("user_id", "area_name", name="uq_follow_user_area"),)


class Team(Base):
    """A ranger / patrol team. Admin-only data."""

    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    base_area: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # Base camp / ranger station, used to auto-assign the nearest team. Admin-only, never public.
    base_lat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    base_lon: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    contact: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    leader: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    telegram_chat_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class AuditEvent(Base):
    """Admin actions and workflow steps, shown as live activity."""

    __tablename__ = "audit_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    actor_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    incident_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    detail: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)


# --------------------------------------------------------------------------- Telegram bot


class TelegramSubscriber(Base):
    """Private bot subscriber. Stores ONLY Telegram user ID, language, and subscriptions."""

    __tablename__ = "telegram_subscribers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    telegram_user_id: Mapped[str] = mapped_column(String(32), nullable=False, unique=True, index=True)
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="km", server_default="km")
    subscriptions: Mapped[List[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class TelegramQuestionLog(Base):
    """Anonymous bot question & reply status log for /admin monitoring (no personal data)."""

    __tablename__ = "telegram_question_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="km")
    kind: Mapped[str] = mapped_column(String(16), nullable=False)  # command | question | location
    question_text: Mapped[str] = mapped_column(String(240), nullable=False)
    writer: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, index=True)  # ok | fallback | failed
    error_reason: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)


# --------------------------------------------------------------------------- Telegram Mini App (/mini)


class MiniUser(Base):
    """A person who opened the Mini App. Identity comes only from Telegram's signed initData."""

    __tablename__ = "mini_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    telegram_id: Mapped[str] = mapped_column(String(32), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    photo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="km", server_default="km")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class MiniLesson(Base):
    """One bilingual lesson. Edited in /admin/mini-app."""

    __tablename__ = "mini_lessons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    category: Mapped[str] = mapped_column(String(16), nullable=False, index=True)  # detection | education | reporting
    icon: Mapped[str] = mapped_column(String(16), nullable=False, default="📘")
    title_en: Mapped[str] = mapped_column(String(160), nullable=False)
    title_km: Mapped[str] = mapped_column(String(160), nullable=False)
    content_en: Mapped[str] = mapped_column(Text, nullable=False)
    content_km: Mapped[str] = mapped_column(Text, nullable=False)
    sort: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class MiniLessonProgress(Base):
    __tablename__ = "mini_lesson_progress"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("mini_users.id", ondelete="CASCADE"), nullable=False, index=True)
    lesson_id: Mapped[int] = mapped_column(Integer, ForeignKey("mini_lessons.id", ondelete="CASCADE"), nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("user_id", "lesson_id", name="uq_mini_progress_user_lesson"),)


class MiniQuizQuestion(Base):
    """The quiz is all published questions, in order."""

    __tablename__ = "mini_quiz_questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    question_en: Mapped[str] = mapped_column(String(400), nullable=False)
    question_km: Mapped[str] = mapped_column(String(400), nullable=False)
    options_en: Mapped[List[str]] = mapped_column(JSON_VARIANT, nullable=False)
    options_km: Mapped[List[str]] = mapped_column(JSON_VARIANT, nullable=False)
    correct_index: Mapped[int] = mapped_column(Integer, nullable=False)
    explanation_en: Mapped[str] = mapped_column(String(600), nullable=False)
    explanation_km: Mapped[str] = mapped_column(String(600), nullable=False)
    sort: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class MiniQuizResult(Base):
    __tablename__ = "mini_quiz_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("mini_users.id", ondelete="CASCADE"), nullable=False, index=True)
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    total: Mapped[int] = mapped_column(Integer, nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class MiniObservation(Base):
    """A community observation. Private: only its author and admins can read it. Never an alert or incident."""

    __tablename__ = "mini_observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("mini_users.id", ondelete="CASCADE"), nullable=False, index=True)
    province: Mapped[str] = mapped_column(String(64), nullable=False)
    district: Mapped[str] = mapped_column(String(64), nullable=False)
    place: Mapped[str] = mapped_column(String(200), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)  # smoke | flames | burnt | other
    description: Mapped[str] = mapped_column(Text, nullable=False)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # only with explicit consent
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    photo_filename: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    # unverified | in_review | reviewed | rejected. No "confirmed": this app has no authority to confirm a fire.
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="unverified", server_default="unverified", index=True)
    admin_note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    video_filename: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    source: Mapped[str] = mapped_column(String(16), nullable=False, default="miniapp", server_default="miniapp")  # miniapp | bot
    # Admin-run AI check: Gemini on the photo/video + the XGBoost score near the place.
    ai_result: Mapped[Optional[dict]] = mapped_column(JSON_VARIANT, nullable=True)
    ai_checked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    severity: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)  # critical | high | medium | low | none
    risk_pct: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    incident_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True)
    # When the photo/video was really taken (camera EXIF / MP4 header), if the file still carries it.
    media_taken_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    media_date_source: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)  # exif | video


class MiniNotificationPref(Base):
    """Opt-in choice. When on, the province is also put in telegram_subscribers, which the alert sender reads."""

    __tablename__ = "mini_notification_prefs"

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("mini_users.id", ondelete="CASCADE"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    province: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="km")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class BotReportDraft(Base):
    """A fire report being filled in step by step in the Telegram bot (place > time > photo/video)."""

    __tablename__ = "bot_report_drafts"

    chat_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    step: Mapped[str] = mapped_column(String(16), nullable=False)  # where | loc | pick | time | media
    data: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class MiniAudio(Base):
    """Read-aloud MP3 for Mini App text, made once per voice + text (key = sha256) and kept in the database."""

    __tablename__ = "mini_audio"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
