from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    app_name: str = "Cambodia Wildfire Risk & Early Warning Hub"
    app_version: str = "1.0.0"

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/cambodia_wildfire"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    open_meteo_base_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_archive_url: str = "https://archive-api.open-meteo.com/v1/archive"

    model_path: str = str(BASE_DIR / "models" / "wildfire_risk_model.pkl")
    protected_areas_path: str = str(BASE_DIR / "data" / "sample_protected_areas.geojson")
    sample_firms_csv_path: str = str(BASE_DIR / "data" / "sample_firms_cambodia.csv")

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Cambodia bounding box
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
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
