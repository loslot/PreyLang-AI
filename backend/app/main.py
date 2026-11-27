from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import check_db_health, init_db
from app.routers import hotspots, layers, predict
from app.schemas import HealthResponse
from app.services.ml_service import ml_service


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Full-stack Cambodia wildfire hotspot ingestion, Open-Meteo weather enrichment, "
        "ML risk scoring, and Gemini Khmer early-warning advisory API."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(hotspots.router)
app.include_router(predict.router)
app.include_router(layers.router)


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health_check() -> HealthResponse:
    """Check service and PostgreSQL database connectivity."""
    db_ok = check_db_health()
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        database="connected" if db_ok else "unavailable",
        ml_model_loaded=ml_service.is_model_loaded,
        gemini_configured=bool(settings.gemini_api_key.strip()),
        timestamp=datetime.now(timezone.utc),
    )
