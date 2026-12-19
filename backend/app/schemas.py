import datetime as _dt
from datetime import date, datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


RiskLevel = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]


ScoreStatus = Literal[
    "ok", "pending", "needs_rescore", "model_unavailable", "weather_unavailable", "missing_inputs", "error"
]

SCORE_DESCRIPTION = (
    "Model probability (0..1) that NASA FIRMS detects fire in the same 0.25° grid cell tomorrow. "
    "Null when the model or its weather inputs are unavailable."
)


class HealthResponse(BaseModel):
    status: str
    database: str
    ml_model_loaded: bool
    model_status: str
    model_detail: str
    model_type: Optional[str] = None
    explanation_method: Optional[str] = None
    score_meaning: str
    border_filter: str
    protected_areas_loaded: int
    gemini_configured: bool
    admin_enabled: bool
    timestamp: datetime


class ExplanationFactor(BaseModel):
    feature: str
    value: float
    contribution: float = Field(description="Contribution on the model's log-odds scale (not a percentage).")
    direction: Literal["raises", "lowers", "neutral"]


class ScoreExplanation(BaseModel):
    """Exact decomposition: base_value + sum(contributions) == raw_output (log-odds)."""

    method: str
    scale: str
    base_value: float
    raw_output: float
    probability: float
    contributions: List[ExplanationFactor]
    top_factors: List[ExplanationFactor]


class WeatherObservationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: Optional[int] = None
    obs_date: date
    lat_grid: float
    lon_grid: float
    temp_max_c: Optional[float] = None
    wind_speed_kmh: Optional[float] = None
    wind_direction_deg: Optional[float] = None
    precip_mm: Optional[float] = None
    soil_moisture: Optional[float] = None
    dry_heat_index: Optional[float] = None
    source: Optional[str] = None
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
    satellite: str = ""
    protected_area_name: Optional[str] = None
    management_zone_name: Optional[str] = None
    management_zone_category: Optional[str] = None
    risk_score: Optional[float] = Field(default=None, description=SCORE_DESCRIPTION)
    risk_level: Optional[RiskLevel] = None
    score_status: str
    score_explanation: Optional[ScoreExplanation] = None
    model_version: Optional[str] = None
    created_at: datetime
    weather: Optional[WeatherObservationOut] = None
    latest_advisory: Optional[AIAdvisoryOut] = None


class HotspotListResponse(BaseModel):
    total: int = Field(description="All detections matching the filters (not limited by page size).")
    returned: int = Field(default=0, description="Number of items in this response.")
    limit: int = 0
    risk_counts: Dict[str, int]
    unscored_count: int = 0
    avg_temp_max_c: Optional[float] = None
    avg_wind_speed_kmh: Optional[float] = None
    active_alerts_count: int
    items: List[HotspotOut]


class IngestSummaryResponse(BaseModel):
    source: str
    total_rows_read: int
    cambodia_rows_matched: int
    filtered_out_rows: int
    invalid_rows: int
    outside_cambodia_rows: int
    inserted: int
    duplicates_updated: int
    weather_grid_cells_used: int
    weather_unavailable_cells: int
    risk_breakdown: Dict[str, int]
    score_status_counts: Dict[str, int]
    border_filter: str
    advisories_generated: int
    hotspots: List[HotspotOut]


class PredictRequest(BaseModel):
    fire_count: int = Field(default=1, ge=1, le=500)
    max_frp: float = Field(default=35.0, ge=0.0, le=5000.0)
    # VIIRS I4 saturates at ~367 K; I5 (longer wave) reads cooler than I4 for a real fire pixel.
    bright_ti4: float = Field(default=345.0, ge=270.0, le=370.0)
    bright_ti5: float = Field(default=305.0, ge=250.0, le=340.0)
    temp_max_c: float = Field(default=37.5, ge=10.0, le=55.0)
    wind_speed_kmh: float = Field(default=22.0, ge=0.0, le=150.0)
    wind_direction_deg: float = Field(default=195.0, ge=0.0, le=360.0)
    soil_moisture: float = Field(default=0.12, ge=0.0, le=1.0)
    precip_mm: float = Field(default=0.0, ge=0.0, le=500.0)
    lat: float = Field(default=13.15, ge=10.0, le=14.8)
    lon: float = Field(default=105.35, ge=102.3, le=107.7)
    protected_area_name: Optional[str] = Field(default=None, max_length=255)
    generate_advisory: bool = Field(default=False)

    @model_validator(mode="after")
    def _i5_not_hotter_than_i4(self) -> "PredictRequest":
        if self.bright_ti5 > self.bright_ti4:
            raise ValueError("Satellite reading I5 cannot be hotter than I4 for a fire pixel.")
        return self


class PredictResponse(BaseModel):
    """What-If simulator result. Never stored as a hotspot."""

    risk_score: float = Field(description=SCORE_DESCRIPTION)
    risk_level: RiskLevel
    score_meaning: str
    dry_heat_index: float
    protected_area_name: Optional[str] = None
    model_backend: str
    explanation: Optional[ScoreExplanation] = None
    advisory: Optional[AIAdvisoryOut] = None
    # Inputs outside what the model saw in training (mean ± 3 sd): the score there is less reliable.
    outside_training: List[str] = Field(default_factory=list)


# --------------------------------------------------------------------------- Phase 2


class PriorityPart(BaseModel):
    key: Literal["model_score", "protected_area", "fire_power", "detections"]
    input: Optional[float | bool | int] = None
    normalized: float
    points: float
    available: bool


class PriorityOut(BaseModel):
    total: float
    parts: List[PriorityPart]
    formula: str


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: Optional[int] = None
    kind: str = "incident"
    bulletin_date: Optional[date] = None
    status: Literal["draft", "approved", "sent", "failed", "discarded"]
    summary_km: str
    summary_en: str
    actions_km: List[str]
    actions_en: List[str]
    message_text: str
    writer: str
    validation: Optional[Dict[str, object]] = None
    error: Optional[str] = None
    created_at: datetime
    approved_at: Optional[datetime] = None
    sent_at: Optional[datetime] = None


class FieldReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: Optional[int] = None
    kind: Literal["fire", "farm_burning", "false_alarm", "put_out"]
    note: Optional[str] = None
    reporter: Optional[str] = None
    has_photo: bool = False
    has_video: bool = False
    gemini_review: Optional[Dict[str, object]] = None
    created_at: datetime
    reviewed_at: Optional[datetime] = None


class DetectionBrief(BaseModel):
    id: int
    latitude: float
    longitude: float
    acq_time: str
    frp: float
    satellite: str
    confidence: str
    risk_score: Optional[float] = None
    score_status: str


class IncidentOut(BaseModel):
    id: int
    incident_date: date
    latitude: float
    longitude: float
    radius_km: float
    detection_count: int
    max_frp: float
    total_frp: float
    max_score: Optional[float] = Field(default=None, description=SCORE_DESCRIPTION)
    risk_level: Optional[RiskLevel] = None
    score_status: str
    protected_area_name: Optional[str] = None
    community_protected_area_name: Optional[str] = None
    management_zone_name: Optional[str] = None
    management_zone_category: Optional[str] = None
    satellites: str
    first_time_utc: str
    last_time_utc: str
    local_time: str
    priority_score: float
    priority_rank: int
    priority: Optional[PriorityOut] = None
    weather: Optional[WeatherObservationOut] = None
    wind_toward_deg: Optional[float] = Field(default=None, description="Direction the wind blows toward (deg).")
    explanation: Optional[ScoreExplanation] = None
    alert_status: Optional[str] = None
    reports_count: int = 0
    reports_unreviewed: int = 0
    latest_report_kind: Optional[str] = None
    status: str = "new"
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    assigned_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None


class IncidentDetail(IncidentOut):
    detections: List[DetectionBrief]
    alerts: List[AlertOut]
    reports: List[FieldReportOut]


class DateCount(BaseModel):
    date: _dt.date
    incidents: int
    detections: int


class IncidentListResponse(BaseModel):
    date: Optional[_dt.date] = None
    latest_date: Optional[_dt.date] = None
    total: int
    items: List[IncidentOut]


class ImportRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    trigger: str
    source: str
    status: str
    message: Optional[str] = None
    rows_read: int
    cambodia_rows: int
    inserted: int
    updated: int
    scored: int
    unscored: int
    started_at: datetime
    finished_at: Optional[datetime] = None


class StatusResponse(BaseModel):
    """Data freshness and trust status for the UI."""

    latest_data_date: Optional[date] = None
    latest_detection_utc: Optional[str] = None
    last_successful_import: Optional[ImportRunOut] = None
    last_import: Optional[ImportRunOut] = None
    stale: bool
    live_import_enabled: bool
    live_import_interval_hours: float
    model_loaded: bool
    model_status: str
    score_meaning: str
    border_filter: str
    telegram_configured: bool
    gemini_configured: bool
    replay_available: bool
    replay_busiest_day: Optional[date] = None
    totals: Dict[str, int]


class AreaRow(BaseModel):
    name: str
    category: Optional[str] = None
    province: Optional[str] = None
    incidents_today: int
    incidents_7d: int
    trend_7d: List[int]
    past_years: List[Dict[str, Optional[int]]]


class AreaSummaryResponse(BaseModel):
    as_of: date
    days: List[date]
    past_years_with_data: List[int]
    areas: List[AreaRow]
