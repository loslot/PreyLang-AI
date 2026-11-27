from datetime import date, datetime, timezone
from typing import List, Optional

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


JSON_VARIANT = JSON().with_variant(JSONB, "postgresql")


class WildfireHotspot(Base):
    __tablename__ = "wildfire_hotspots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    acq_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    acq_time: Mapped[str] = mapped_column(String(16), nullable=False, default="1200")
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    lat_grid: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    lon_grid: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    bright_ti4: Mapped[float] = mapped_column(Float, nullable=False, default=320.0)
    bright_ti5: Mapped[float] = mapped_column(Float, nullable=False, default=295.0)
    frp: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    confidence: Mapped[str] = mapped_column(String(32), nullable=False, default="nominal")
    daynight: Mapped[str] = mapped_column(String(8), nullable=False, default="D")
    protected_area_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    advisories: Mapped[List["AIAdvisory"]] = relationship(
        "AIAdvisory",
        back_populates="hotspot",
        cascade="all, delete-orphan",
        order_by="desc(AIAdvisory.created_at)",
    )

    __table_args__ = (
        Index("ix_hotspot_grid_date", "lat_grid", "lon_grid", "acq_date"),
    )


class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    obs_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    lat_grid: Mapped[float] = mapped_column(Float, nullable=False)
    lon_grid: Mapped[float] = mapped_column(Float, nullable=False)
    temp_max_c: Mapped[float] = mapped_column(Float, nullable=False)
    wind_speed_kmh: Mapped[float] = mapped_column(Float, nullable=False)
    wind_direction_deg: Mapped[float] = mapped_column(Float, nullable=False, default=180.0)
    precip_mm: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    soil_moisture: Mapped[float] = mapped_column(Float, nullable=False, default=0.15)
    dry_heat_index: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (
        Index("ix_weather_grid_date", "obs_date", "lat_grid", "lon_grid"),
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
    model_used: Mapped[str] = mapped_column(String(64), nullable=False, default="fallback-template-v1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    hotspot: Mapped["WildfireHotspot"] = relationship("WildfireHotspot", back_populates="advisories")
