from datetime import date, datetime, timezone
from typing import List, Optional

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    incident: Mapped[Optional["Incident"]] = relationship("Incident", back_populates="reports")
