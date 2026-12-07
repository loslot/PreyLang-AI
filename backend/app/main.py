import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.config import get_settings
from app.database import check_db_health, init_db
from app.routers import admin, hotspots, incidents, layers, predict
from app.schemas import HealthResponse
from app.security import limiter
from app.services.firms_service import border_filter_status, load_protected_areas
from app.services.ml_service import SCORE_MEANING, ml_service

logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    task = None
    if get_settings().live_import_enabled:
        from app.services.scheduler import live_import_loop

        task = asyncio.create_task(live_import_loop())
    yield
    if task:
        task.cancel()


settings = get_settings()

app = FastAPI(
    title="PreyLang-AI API",
    version=settings.app_version,
    description=(
        "PreyLang-AI turns open NASA FIRMS satellite detections into a ranked list of where "
        "Cambodian rangers should go first. Score = " + SCORE_MEANING + "."
    ),
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Admin-Key"],
)

app.include_router(hotspots.router)
app.include_router(predict.router)
app.include_router(layers.router)
app.include_router(incidents.router)
app.include_router(admin.router)


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health_check() -> HealthResponse:
    """Service status, including whether the model and geography are trustworthy."""
    db_ok = check_db_health()
    border = border_filter_status()
    model = ml_service.status
    ok = db_ok and model.loaded and border["mode"] == "polygon"
    return HealthResponse(
        status="ok" if ok else "degraded",
        database="connected" if db_ok else "unavailable",
        ml_model_loaded=ml_service.is_model_loaded,
        model_status=model.status,
        model_detail=model.detail,
        model_type=model.model_type,
        explanation_method=model.explanation_method,
        score_meaning=SCORE_MEANING,
        border_filter=f"{border['mode']}: {border['detail']}",
        protected_areas_loaded=len(load_protected_areas().get("features", [])),
        gemini_configured=bool(settings.gemini_api_key.strip()),
        admin_enabled=bool(settings.admin_api_key.strip()),
        timestamp=datetime.now(timezone.utc),
    )
