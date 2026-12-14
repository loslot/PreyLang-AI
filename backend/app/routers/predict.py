from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request

from app.schemas import AIAdvisoryOut, PredictRequest, PredictResponse, ScoreExplanation
from app.security import LIMIT_PREDICT, limiter
from app.services.firms_service import find_protected_area
from app.services.gemini_service import generate_khmer_advisory
from app.services.ml_service import SCORE_MEANING, ml_service
from app.services.simulator_service import outside_training, simulator_config

router = APIRouter(prefix="/api/v1", tags=["prediction & simulator"])


@router.post("/predict", response_model=PredictResponse)
@limiter.limit(LIMIT_PREDICT)
async def predict_wildfire_risk(request: Request, payload: PredictRequest) -> PredictResponse:
    """What-If simulator: shows how the model responds to the given inputs.

    Results are never stored as hotspots.
    """
    if not ml_service.is_model_loaded:
        raise HTTPException(
            status_code=503,
            detail=f"Model unavailable ({ml_service.status.status}): {ml_service.status.detail}",
        )

    resolved_protected_area = payload.protected_area_name or find_protected_area(payload.lat, payload.lon)
    features = ml_service.build_features(
        fire_count=payload.fire_count,
        max_frp=payload.max_frp,
        bright_ti4=payload.bright_ti4,
        bright_ti5=payload.bright_ti5,
        temp_max_c=payload.temp_max_c,
        wind_speed_kmh=payload.wind_speed_kmh,
        soil_moisture=payload.soil_moisture,
        precip_mm=payload.precip_mm,
        in_protected_area=resolved_protected_area is not None,
    )
    pred = ml_service.predict_features(features)
    if pred.risk_score is None or pred.risk_level is None:
        raise HTTPException(status_code=503, detail=f"Model could not score these inputs ({pred.score_status}).")

    advisory = None
    if payload.generate_advisory:
        data = await generate_khmer_advisory(
            latitude=payload.lat,
            longitude=payload.lon,
            risk_score=pred.risk_score,
            risk_level=pred.risk_level,
            frp=payload.max_frp,
            temp_max_c=payload.temp_max_c,
            wind_speed_kmh=payload.wind_speed_kmh,
            wind_direction_deg=payload.wind_direction_deg,
            soil_moisture=payload.soil_moisture,
            precip_mm=payload.precip_mm,
            protected_area_name=resolved_protected_area,
        )
        advisory = AIAdvisoryOut(
            id=0,
            hotspot_id=0,
            risk_level=pred.risk_level,
            alert_khmer=str(data["alert_khmer"]),
            alert_english=str(data["alert_english"]),
            recommended_actions_khmer=list(data["recommended_actions_khmer"]),
            model_used=str(data["model_used"]),
            created_at=datetime.now(timezone.utc),
        )

    return PredictResponse(
        risk_score=pred.risk_score,
        risk_level=pred.risk_level,  # type: ignore[arg-type]
        score_meaning=SCORE_MEANING,
        dry_heat_index=float(features["dry_heat_index"]),  # type: ignore[arg-type]
        protected_area_name=resolved_protected_area,
        model_backend=ml_service.model_backend,
        explanation=ScoreExplanation.model_validate(pred.explanation) if pred.explanation else None,
        advisory=advisory,
        outside_training=outside_training({
            k: float(v) for k, v in features.items() if v is not None and k != "in_protected_area"
        }),
    )


@router.get("/simulator/config")
def get_simulator_config() -> dict:
    """Slider ranges, typical defaults and each input's measured effect on the loaded model."""
    return simulator_config()
