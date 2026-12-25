import re
import logging
from functools import lru_cache
from pathlib import Path
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


OFFICIAL_CHANNEL_URL = "https://t.me/preylangAI_alert"


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    app_name: str = "PreyLang-AI"
    app_version: str = "1.0.0"

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/cambodia_wildfire"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    open_meteo_base_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_archive_url: str = "https://archive-api.open-meteo.com/v1/archive"
    # Optional paid Open-Meteo key. The free API limits calls per IP, and cloud hosts share outgoing IPs,
    # so imports can hit "429 Too Many Requests". With a key, requests go to the customer-* hosts.
    open_meteo_api_key: str = ""

    model_path: str = str(BASE_DIR / "models" / "preylangai_model.pkl")
    metrics_path: str = str(BASE_DIR / "models" / "metrics.json")
    requirements_model_path: str = str(BASE_DIR / "models" / "requirements_model.txt")
    protected_areas_path: str = str(BASE_DIR / "data" / "protected_areas.geojson")
    cambodia_border_path: str = str(BASE_DIR / "data" / "cambodia_border.geojson")
    admin_communes_path: str = str(BASE_DIR / "data" / "admin_communes.geojson")
    villages_lookup_path: str = str(BASE_DIR / "data" / "cambodia_village_lookup_2025.csv")
    management_zones_path: str = str(BASE_DIR / "data" / "management_zones.geojson")
    cpa_path: str = str(BASE_DIR / "data" / "cpa_en.geojson")
    
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # "production" turns on Secure cookies. Accounts: see app/security.py.
    environment: str = "development"
    cookie_secure_override: bool = False  # env COOKIE_SECURE_OVERRIDE=true forces Secure cookies
    session_hours: int = 24 * 7
    # Proxies in front of the API that append to X-Forwarded-For (Vercel rewrite + Render = 2).
    # Used to find each visitor's IP for rate limits. 0 = use the connecting address (local runs).
    trusted_proxy_hops: int = 0
    # Interactive API docs (/docs, /redoc, /openapi.json). Off in production unless API_DOCS_ENABLED=true.
    api_docs_enabled: Optional[bool] = None
    reset_link_minutes: int = 30
    google_client_id: str = ""
    google_client_secret: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    # Google Apps Script mail relay over HTTPS (port 443), for hosts that block SMTP (Render free plan).
    # See backend/scripts/gmail_relay.gs. Both set = emails go through the relay instead of SMTP.
    mail_relay_url: str = ""
    mail_relay_secret: str = ""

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
    # Public channel link shown to users (e.g. https://t.me/preylangAI_alert), not the bot. Empty = not shown.
    telegram_public_url: str = ""
    # Automatic early warning: after each import, post areas with a high model chance of fire tomorrow
    # to the channel WITHOUT admin approval. Each area is warned at most once per Cambodia day.
    # Send schedule (Cambodia time). Nothing automatic is sent during quiet hours.
    send_quiet_hours: str = "20:00-06:00"
    auto_early_warning_time: str = "18:00"  # once a day, after the afternoon NASA pass has arrived
    auto_assign_times: str = "06:00,17:00"  # ranger-group task rounds; each round lasts 3 hours
    auto_early_warning_enabled: bool = False
    auto_early_warning_min_score: float = 0.55  # 0.55 = HIGH, 0.80 = CRITICAL
    auto_early_warning_max_areas: int = 5
    # Automatic dispatch: after each import, assign new high-chance incidents to the nearest active team
    # (by team base location) and send that team's Telegram group the private task + report link.
    auto_assign_enabled: bool = False
    auto_assign_min_score: float = 0.55
    auto_assign_max_km: float = 150.0  # incidents farther than this from every team stay unassigned
    auto_assign_max_per_run: int = 20

    # Telegram Mini App (/mini). Sign-in data from Telegram is accepted for this many hours.
    mini_auth_max_age_hours: int = 24
    # Make every quiz read-aloud recording in the background when the server starts.
    mini_audio_warmup: bool = True
    # Local testing in a normal browser without Telegram. Ignored when ENVIRONMENT=production.
    mini_dev_login: bool = False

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
    def weather_urls(self) -> tuple:
        """(forecast_url, archive_url); the customer-* hosts when OPEN_METEO_API_KEY is set."""
        if not self.open_meteo_api_key.strip():
            return self.open_meteo_base_url, self.open_meteo_archive_url
        swap = lambda u: u.replace("://api.open-meteo.com", "://customer-api.open-meteo.com").replace(  # noqa: E731
            "://archive-api.open-meteo.com", "://customer-archive-api.open-meteo.com")
        return swap(self.open_meteo_base_url), swap(self.open_meteo_archive_url)

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def api_docs_on(self) -> bool:
        return (not self.is_production) if self.api_docs_enabled is None else self.api_docs_enabled

    @property
    def mini_dev_login_allowed(self) -> bool:
        return self.mini_dev_login and self.environment.lower() == "development"

    @property
    def mini_app_url(self) -> str:
        """Telegram only opens Mini Apps over HTTPS; empty = do not offer the button."""
        base = self.public_web_url.strip().rstrip("/")
        return f"{base}/mini" if base.startswith("https://") else ""

    @property
    def firms_source_list(self) -> List[str]:
        allowed = {"J1_VIIRS_C2", "J2_VIIRS_C2"}
        out = [s.strip() for s in self.firms_sources.split(",") if s.strip() in allowed]
        return out or [self.firms_primary_source]

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def active_gemini_model(self) -> str:
        """GEMINI_MODEL, except retired models (gemini-1.x / 2.0 / 2.5 answer 404 since Dec 2026) use the current one."""
        name = self.gemini_model.strip()
        if not name or re.match(r"^gemini-(1\.|2\.0|2\.5)", name):
            return "gemini-3.5-flash-lite"
        return name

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

    @property
    def telegram_channel_url(self) -> str:
        """Public channel link, or empty. If TELEGRAM_PUBLIC_URL holds the bot's link by mistake, use the real channel."""
        url = self.telegram_public_url.strip()
        if not url.startswith("https://t.me/"):
            return ""
        bot = self.telegram_bot_url.lower()
        if bot and url.lower().split("?")[0].rstrip("/") == bot:
            channel = self.effective_telegram_channel_id
            return f"https://t.me/{channel[1:]}" if channel.startswith("@") else OFFICIAL_CHANNEL_URL
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()


ENV_FILE = BASE_DIR / ".env"
_env_mtime: Optional[float] = None
_env_seen = False


def reload_settings_if_env_changed() -> bool:
    """Pick up edits to backend/.env without a restart (used by the timed-send loop).

    Returns True when the file changed and the new values were loaded. A file that does not
    parse (e.g. half-saved) is ignored and the old settings stay in use.
    Real environment variables still win over .env, as at startup.
    """
    global _env_mtime, _env_seen
    try:
        mtime: Optional[float] = ENV_FILE.stat().st_mtime
    except OSError:
        mtime = None
    if not _env_seen:
        _env_seen, _env_mtime = True, mtime
        return False
    if mtime == _env_mtime:
        return False
    _env_mtime = mtime
    try:
        Settings()
    except Exception as exc:  # noqa: BLE001
        logging.getLogger(__name__).warning("backend/.env changed but could not be read; keeping old settings: %s", exc)
        return False
    get_settings.cache_clear()
    return True
