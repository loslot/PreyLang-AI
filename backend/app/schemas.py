from datetime import date, datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


RiskLevel = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]


class HealthResponse(BaseModel):
    status: str
    database: str
    ml_model_loaded: bool
    gemini_configured: bool
    timestamp: datetime


class WeatherObservationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: Optional[int] = None
    obs_date: date
    lat_grid: float
    lon_grid: float
    temp_max_c: float
    wind_speed_kmh: float
    wind_direction_deg: float
    precip_mm: float
    soil_moisture: float
    dry_heat_index: float
    fetched_at: Optional[datetime] = None


class AIAdvisoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    hotspot_id: int
    risk_level: str
    alert_khmer: str
    alert_english: str
    recommended_actions_khmer: List[str]
    model_used: str
    created_at: datetime


class HotspotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    acq_date: date
    acq_time: str
    latitude: float
    longitude: float
    lat_grid: float
    lon_grid: float
    bright_ti4: float
    bright_ti5: float
    frp: float
    confidence: str
    daynight: str
    protected_area_name: Optional[str] = None
    risk_score: float
    risk_level: str
    created_at: datetime
    weather: Optional[WeatherObservationOut] = None
    latest_advisory: Optional[AIAdvisoryOut] = None


class HotspotListResponse(BaseModel):
    total: int
    risk_counts: Dict[str, int]
    avg_temp_max_c: Optional[float] = None
    avg_wind_speed_kmh: Optional[float] = None
    active_alerts_count: int
    items: List[HotspotOut]


class IngestSummaryResponse(BaseModel):
    source: str
    total_rows_read: int
    cambodia_rows_matched: int
    filtered_out_rows: int
    weather_grid_cells_used: int
    risk_breakdown: Dict[str, int]
    advisories_generated: int
    hotspots: List[HotspotOut]


class PredictRequest(BaseModel):
    fire_count: int = Field(default=1, ge=1, le=500)
    max_frp: float = Field(default=35.0, ge=0.0, le=5000.0)
    bright_ti4: float = Field(default=345.0, ge=250.0, le=500.0)
    bright_ti5: float = Field(default=305.0, ge=250.0, le=450.0)
    temp_max_c: float = Field(default=37.5, ge=10.0, le=55.0)
    wind_speed_kmh: float = Field(default=22.0, ge=0.0, le=150.0)
    wind_direction_deg: float = Field(default=195.0, ge=0.0, le=360.0)
    soil_moisture: float = Field(default=0.12, ge=0.0, le=1.0)
    precip_mm: float = Field(default=0.0, ge=0.0, le=500.0)
    lat: float = Field(default=13.15, ge=10.0, le=14.8)
    lon: float = Field(default=105.35, ge=102.3, le=107.7)
    protected_area_name: Optional[str] = Field(default=None, max_length=255)
    generate_advisory: bool = Field(default=True)
    save_to_db: bool = Field(default=True)


class PredictResponse(BaseModel):
    risk_score: float
    risk_level: RiskLevel
    dry_heat_index: float
    protected_area_name: Optional[str] = None
    model_backend: str
    hotspot_id: Optional[int] = None
    advisory: Optional[AIAdvisoryOut] = None
    feature_importance_summary: Dict[str, float]
