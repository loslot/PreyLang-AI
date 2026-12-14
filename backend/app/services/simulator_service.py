"""What-If simulator settings that follow the loaded model.

Slider ranges and defaults come from real NOAA-20 detections (about the 1st-99th percentile of
scored cells, clipped to physical limits: VIIRS I4 saturates at ~367 K). The "effect" of each
input is measured on the loaded model itself: sweep one input across its range while the others
stay at typical values, and record how far the score moves. Nothing here is hand-tuned per model.
"""

from functools import lru_cache
from typing import Any, Dict, List, Optional

from app.services.ml_service import ml_service

# key, min, max, step, default (typical real cell: the median of scored NOAA-20 detections)
INPUTS: List[Dict[str, Any]] = [
    {"key": "fire_count", "min": 1, "max": 60, "step": 1, "default": 6},
    {"key": "precip_mm", "min": 0.0, "max": 15.0, "step": 0.5, "default": 0.0},
    {"key": "soil_moisture", "min": 0.08, "max": 0.48, "step": 0.01, "default": 0.30},
    {"key": "temp_max_c", "min": 25.0, "max": 38.0, "step": 0.5, "default": 33.5},
    {"key": "wind_speed_kmh", "min": 3.0, "max": 25.0, "step": 1.0, "default": 14.0},
    {"key": "bright_ti4", "min": 300.0, "max": 367.0, "step": 1.0, "default": 337.0},
    {"key": "bright_ti5", "min": 280.0, "max": 316.0, "step": 1.0, "default": 299.0},
    {"key": "max_frp", "min": 1.0, "max": 150.0, "step": 1.0, "default": 10.0},
]
DEFAULTS: Dict[str, float] = {i["key"]: i["default"] for i in INPUTS}
SWEEP_POINTS = 9


def _score(values: Dict[str, float], in_protected_area: bool = False) -> Optional[float]:
    features = ml_service.build_features(
        fire_count=int(values["fire_count"]),
        max_frp=values["max_frp"],
        bright_ti4=values["bright_ti4"],
        bright_ti5=min(values["bright_ti5"], values["bright_ti4"]),
        temp_max_c=values["temp_max_c"],
        wind_speed_kmh=values["wind_speed_kmh"],
        soil_moisture=values["soil_moisture"],
        precip_mm=values["precip_mm"],
        in_protected_area=in_protected_area,
    )
    return ml_service.predict_features(features).risk_score


def effect_level(span: float) -> str:
    if span >= 0.15:
        return "strong"
    if span >= 0.05:
        return "some"
    if span >= 0.01:
        return "little"
    return "none"


@lru_cache(maxsize=4)
def _effects(model_key: str) -> Dict[str, Dict[str, Any]]:  # noqa: ARG001  (cache key: the loaded model)
    out: Dict[str, Dict[str, Any]] = {}
    for spec in INPUTS:
        lo, hi = spec["min"], spec["max"]
        scores = []
        for i in range(SWEEP_POINTS):
            v = lo + (hi - lo) * i / (SWEEP_POINTS - 1)
            s = _score({**DEFAULTS, spec["key"]: v})
            if s is not None:
                scores.append(s)
        if len(scores) < 2:
            out[spec["key"]] = {"span": None, "level": "unknown", "direction": None}
            continue
        span = max(scores) - min(scores)
        direction = "up" if scores[-1] > scores[0] + 0.005 else "down" if scores[-1] < scores[0] - 0.005 else "flat"
        out[spec["key"]] = {"span": round(span, 3), "level": effect_level(span), "direction": direction}
    return out


def training_range(feature: str) -> Optional[tuple]:
    """mean ± 3 sd of the model's training data, read from its StandardScaler (None if unknown)."""
    model = getattr(ml_service, "_model", None)
    steps = getattr(model, "named_steps", None) or {}
    scaler = steps.get("scaler")
    features = list(ml_service.status.features or [])
    if scaler is None or feature not in features or not hasattr(scaler, "mean_"):
        return None
    i = features.index(feature)
    mu, sd = float(scaler.mean_[i]), float(scaler.scale_[i])
    return mu - 3 * sd, mu + 3 * sd


def outside_training(values: Dict[str, float]) -> List[str]:
    out = []
    for key, v in values.items():
        rng = training_range(key)
        if rng is not None and not (rng[0] <= v <= rng[1]):
            out.append(key)
    return out


def simulator_config() -> Dict[str, Any]:
    if not ml_service.is_model_loaded:
        return {"model_loaded": False, "inputs": INPUTS, "model_backend": None}
    effects = _effects(f"{ml_service.model_backend}:{id(ml_service._model)}")
    inputs = [{**spec, "effect": effects.get(spec["key"])} for spec in INPUTS]
    inputs.sort(key=lambda s: -((s["effect"] or {}).get("span") or 0))
    return {
        "model_loaded": True,
        "model_backend": ml_service.model_backend,
        "baseline_score": _score(DEFAULTS),
        "inputs": inputs,
    }
