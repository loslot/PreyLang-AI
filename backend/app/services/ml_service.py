import math
from pathlib import Path
from typing import Dict, Optional, Tuple

import joblib
import pandas as pd

from app.config import get_settings
from app.services.weather_service import compute_dry_heat_index


FEATURE_COLUMNS = [
    "fire_count",
    "max_frp",
    "bright_ti4",
    "bright_ti5",
    "temp_max_c",
    "wind_speed_kmh",
    "soil_moisture",
    "precip_mm",
    "dry_heat_index",
    "in_protected_area",
]


def score_to_risk_level(risk_score: float) -> str:
    """Map continuous risk probability [0..1] to discrete severity tier."""
    if risk_score >= 0.80:
        return "CRITICAL"
    if risk_score >= 0.55:
        return "HIGH"
    if risk_score >= 0.30:
        return "MEDIUM"
    return "LOW"


class WildfireMLService:
    """Loads serialized scikit-learn/XGBoost model with calibrated heuristic fallback."""

    def __init__(self) -> None:
        self._model = None
        self._model_backend = "fallback-calibrated-scorer"
        self.load_model()

    def load_model(self) -> bool:
        settings = get_settings()
        path = Path(settings.model_path)
        if not path.is_absolute():
            path = Path(__file__).resolve().parent.parent.parent / path

        if path.exists():
            try:
                loaded = joblib.load(path)
                self._model = loaded
                self._model_backend = f"joblib:{type(loaded).__name__}"
                return True
            except Exception:
                self._model = None
                self._model_backend = "fallback-calibrated-scorer"
        return False

    @property
    def is_model_loaded(self) -> bool:
        return self._model is not None

    @property
    def model_backend(self) -> str:
        return self._model_backend

    def _fallback_score(self, features: Dict[str, float]) -> float:
        """Calibrated logistic risk scorer used when no .pkl artifact is available."""
        frp_norm = min(features["max_frp"] / 90.0, 1.2)
        bright_norm = min(max((features["bright_ti4"] - 315.0) / 60.0, 0.0), 1.2)
        temp_norm = min(max((features["temp_max_c"] - 26.0) / 16.0, 0.0), 1.2)
        wind_norm = min(features["wind_speed_kmh"] / 35.0, 1.2)
        soil_dry = min(max((0.35 - features["soil_moisture"]) / 0.30, 0.0), 1.0)
        precip_damp = min(features["precip_mm"] / 15.0, 1.0)
        cluster_boost = min(math.log1p(features["fire_count"]) / 3.0, 0.5)
        protected_boost = 0.35 if features["in_protected_area"] > 0.5 else 0.0

        logit = (
            -2.45
            + 1.65 * frp_norm
            + 1.15 * bright_norm
            + 1.25 * temp_norm
            + 0.95 * wind_norm
            + 0.85 * soil_dry
            - 1.35 * precip_damp
            + 0.65 * cluster_boost
            + protected_boost
        )
        prob = 1.0 / (1.0 + math.exp(-logit))
        return round(min(max(prob, 0.01), 0.99), 4)

    def predict(
        self,
        *,
        fire_count: int,
        max_frp: float,
        bright_ti4: float,
        bright_ti5: float,
        temp_max_c: float,
        wind_speed_kmh: float,
        soil_moisture: float,
        precip_mm: float,
        protected_area_name: Optional[str] = None,
    ) -> Tuple[float, str, float, Dict[str, float]]:
        """Predict wildfire risk score [0..1], risk level, dry heat index, and driver weights."""
        dry_heat_index = compute_dry_heat_index(
            temp_max_c=temp_max_c,
            wind_speed_kmh=wind_speed_kmh,
            precip_mm=precip_mm,
            soil_moisture=soil_moisture,
        )
        in_protected = 1.0 if protected_area_name else 0.0

        feature_row = {
            "fire_count": float(fire_count),
            "max_frp": float(max_frp),
            "bright_ti4": float(bright_ti4),
            "bright_ti5": float(bright_ti5),
            "temp_max_c": float(temp_max_c),
            "wind_speed_kmh": float(wind_speed_kmh),
            "soil_moisture": float(soil_moisture),
            "precip_mm": float(precip_mm),
            "dry_heat_index": float(dry_heat_index),
            "in_protected_area": in_protected,
        }

        if self._model is not None:
            try:
                frame = pd.DataFrame([feature_row], columns=FEATURE_COLUMNS)
                proba = float(self._model.predict_proba(frame)[0][1])
                risk_score = round(min(max(proba, 0.01), 0.99), 4)
            except Exception:
                risk_score = self._fallback_score(feature_row)
        else:
            risk_score = self._fallback_score(feature_row)

        risk_level = score_to_risk_level(risk_score)

        # Normalized contribution breakdown for UI interpretability
        contributions = {
            "fire_radiative_power": round(min(max_frp / 100.0, 1.0), 3),
            "thermal_brightness": round(min(max((bright_ti4 - 310.0) / 70.0, 0.0), 1.0), 3),
            "dry_heat_weather": round(dry_heat_index, 3),
            "wind_spread_potential": round(min(wind_speed_kmh / 40.0, 1.0), 3),
            "protected_area_sensitivity": round(in_protected, 3),
        }

        return risk_score, risk_level, dry_heat_index, contributions


ml_service = WildfireMLService()
