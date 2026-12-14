from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    app_name: str = "PreyLang-AI"
    app_version: str = "1.0.0"

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/cambodia_wildfire"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    open_meteo_base_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_archive_url: str = "https://archive-api.open-meteo.com/v1/archive"

    model_path: str = str(BASE_DIR / "models" / "preylangai_model.pkl")
    metrics_path: str = str(BASE_DIR / "models" / "metrics.json")
    requirements_model_path: str = str(BASE_DIR / "models" / "requirements_model.txt")
    protected_areas_path: str = str(BASE_DIR / "data" / "protected_areas.geojson")
    cambodia_border_path: str = str(BASE_DIR / "data" / "cambodia_border.geojson")
    admin_communes_path: str = str(BASE_DIR / "data" / "admin_communes.geojson")
    
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # "production" turns on Secure cookies. Accounts: see app/security.py.
    environment: str = "development"
    cookie_secure_override: bool = False  # env COOKIE_SECURE_OVERRIDE=true forces Secure cookies
    session_hours: int = 24 * 7
    reset_link_minutes: int = 30
    google_client_id: str = ""
    google_client_secret: str = ""
    facebook_client_id: str = ""
    facebook_client_secret: str = ""
    facebook_graph_api_version: str = "v27.0"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""

    # Live NASA FIRMS import (public 7-day South-East Asia VIIRS files, no key needed)
    firms_url_template: str = (
        "https://firms.modaps.eosdis.nasa.gov/data/active_fire/{folder}/csv/{name}_SouthEast_Asia_7d.csv"
    )
    # Imported satellites: NOAA-20 (J1) and NOAA-21 (J2). S-NPP is never imported.
    # The model is trained on NOAA-20 only, so only NOAA-20 rows get a model score.
    firms_primary_source: str = "J1_VIIRS_C2"
    firms_sources: str = "J1_VIIRS_C2,J2_VIIRS_C2"
    live_import_enabled: bool = True
    live_import_interval_hours: float = 3.0

    # Incidents: detections from the same day closer than this are one fire event
    incident_link_km: float = 1.5

    # Telegram (alerts are only sent after an admin approves them)
    telegram_bot_token: str = ""
    telegram_channel_id: str = ""
    telegram_chat_id: str = ""  # fallback alias if telegram_channel_id is unset
    telegram_alert_chat_id: str = ""  # optional destination for admin-approved alerts; invite links are not accepted
    telegram_bot_username: str = ""
    telegram_webhook_secret: str = ""
    # Public channel link shown to users (e.g. https://t.me/PreyLangAI). Empty = not shown.
    telegram_public_url: str = ""
    # Automatic early warning: after each import, post areas with a high model chance of fire tomorrow
    # to the channel WITHOUT admin approval. Each area is warned at most once per Cambodia day.
    auto_early_warning_enabled: bool = False
    auto_early_warning_min_score: float = 0.55  # 0.55 = HIGH, 0.80 = CRITICAL
    auto_early_warning_max_areas: int = 5
    # Automatic dispatch: after each import, assign new high-chance incidents to the nearest active team
    # (by team base location) and send that team's Telegram group the private task + report link.
    auto_assign_enabled: bool = False
    auto_assign_min_score: float = 0.55
    auto_assign_max_km: float = 150.0  # incidents farther than this from every team stay unassigned
    auto_assign_max_per_run: int = 20

    # Field reports
    upload_dir: str = str(BASE_DIR / "uploads")
    max_photo_mb: int = 8

    # Replay / offline demo (real NASA snapshot bundled in the repo)
    replay_csv_path: str = str(BASE_DIR / "data" / "replay" / "firms_noaa20_viirs_cambodia_2026-11-30_to_2026-12-07.csv")
    weather_snapshot_path: str = str(BASE_DIR / "data" / "replay" / "weather_snapshot.json")

    # Public URL of the web app, used for links in Telegram messages
    public_web_url: str = "http://localhost:3000"

    # Abuse protection
    rate_limit_enabled: bool = True
    max_upload_mb: int = 25
    max_csv_rows: int = 200_000

    # Cambodia bounding box: only a fast pre-filter. The real border polygon decides.
    cambodia_min_lat: float = 10.0
    cambodia_max_lat: float = 14.8
    cambodia_min_lon: float = 102.3
    cambodia_max_lon: float = 107.7

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cookie_secure(self) -> bool:
        return self.environment.lower() == "production" or self.cookie_secure_override

    @property
    def firms_source_list(self) -> List[str]:
        allowed = {"J1_VIIRS_C2", "J2_VIIRS_C2"}
        out = [s.strip() for s in self.firms_sources.split(",") if s.strip() in allowed]
        return out or [self.firms_primary_source]

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def effective_telegram_channel_id(self) -> str:
        return self.telegram_channel_id.strip() or self.telegram_chat_id.strip()

    @property
    def effective_telegram_alert_chat_id(self) -> str:
        return self.telegram_alert_chat_id.strip() or self.effective_telegram_channel_id

    @property
    def telegram_bot_url(self) -> str:
        u = self.telegram_bot_username.strip().lstrip("@")
        return f"https://t.me/{u}" if u else ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
