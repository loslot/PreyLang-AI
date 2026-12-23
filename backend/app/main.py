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
from app.routers import admin, admin_ops, auth, hotspots, incidents, layers, me, mini, oauth, predict, public, ranger, telegram
from app.schemas import HealthResponse
from app.models import ROLE_MANAGER, User
from app.database import SessionLocal
from app.security import CSRFMiddleware, SecurityHeadersMiddleware, limiter
from app.services.firms_service import border_filter_status, load_protected_areas
from app.services.ml_service import SCORE_MEANING, ml_service

logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    from app.services.mini_content import seed_mini_content

    with SessionLocal() as db:
        seed_mini_content(db)
    tasks = []
    s = get_settings()
    if s.live_import_enabled:
        from app.services.scheduler import live_import_loop

        tasks.append(asyncio.create_task(live_import_loop()))
    if s.mini_audio_warmup:
        from app.services.mini_audio import warm_quiz_audio

        tasks.append(asyncio.create_task(warm_quiz_audio()))
    # Always started: it reads AUTO_*_ENABLED and the times from backend/.env on every tick.
    from app.services.scheduler import dispatch_loop

    tasks.append(asyncio.create_task(dispatch_loop()))
    yield
    for task in tasks:
        task.cancel()


settings = get_settings()

if settings.is_production:
    _log = logging.getLogger("preylang.startup")
    if not settings.public_web_url.startswith("https://"):
        _log.warning("ENVIRONMENT=production but PUBLIC_WEB_URL is not https; links in emails and Telegram will be insecure.")
    if any("localhost" in o or "127.0.0.1" in o for o in settings.cors_origin_list):
        _log.warning("ENVIRONMENT=production but CORS_ORIGINS still lists localhost; set it to the real web origin.")
    if settings.trusted_proxy_hops <= 0:
        _log.warning("TRUSTED_PROXY_HOPS is 0: behind a proxy every visitor shares one rate limit.")

app = FastAPI(
    title="PreyLang-AI API",
    version=settings.app_version,
    description=(
        "PreyLang-AI turns open NASA FIRMS satellite detections into a ranked list of where "
        "Cambodian rangers should go first. Score = " + SCORE_MEANING + "."
    ),
    lifespan=lifespan,
    docs_url="/docs" if settings.api_docs_on else None,
    redoc_url="/redoc" if settings.api_docs_on else None,
    openapi_url="/openapi.json" if settings.api_docs_on else None,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(CSRFMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
# The web app calls the API through its own /api proxy (same origin), so CORS is only for tools.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "X-Auth-Scope", "Authorization"],
)

app.include_router(hotspots.router)
app.include_router(predict.router)
app.include_router(layers.router)
app.include_router(incidents.router)
app.include_router(admin.router)
app.include_router(admin_ops.router)
app.include_router(auth.router)
app.include_router(oauth.router)
app.include_router(me.router)
app.include_router(public.router)
app.include_router(ranger.router)
app.include_router(telegram.router)
app.include_router(mini.router)
app.include_router(mini.admin_router)


def _admin_exists() -> bool:
    try:
        with SessionLocal() as db:
            return db.query(User.id).filter(User.role == ROLE_MANAGER).first() is not None
    except Exception:  # noqa: BLE001
        return False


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
        admin_enabled=_admin_exists(),
        timestamp=datetime.now(timezone.utc),
    )
