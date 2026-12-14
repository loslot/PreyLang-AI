"""Loads the saved model, verifies it against metrics.json, scores and explains.

Score meaning (use everywhere): the chance that NASA FIRMS detects fire in the same
0.25-degree grid cell tomorrow. It is not "the chance of a wildfire", and the
explanation factors describe how the model responds, not what causes fire.

There is no fallback scorer. If the model is missing, does not match metrics.json, or the
installed library versions differ from models/requirements_model.txt, scores are None.
"""

import json
import logging
import math
import warnings
from dataclasses import dataclass, field
from importlib import metadata
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd

from app.config import BASE_DIR, get_settings
from app.services.weather_service import compute_dry_heat_index

logger = logging.getLogger(__name__)

SCORE_MEANING = "chance that NASA detects fire in the same 0.25° cell tomorrow"

# metrics.json "model" value -> accepted final-estimator class names
_MODEL_TYPES = {
    "logistic regression": {"LogisticRegression"},
    "xgboost": {"XGBClassifier"},
    "random forest": {"RandomForestClassifier"},
    "gradient boosting": {"GradientBoostingClassifier", "HistGradientBoostingClassifier"},
}

# Explanation methods by final-estimator class (lightest exact method for each)
_LINEAR = {"LogisticRegression"}
_XGB = {"XGBClassifier"}


def score_to_risk_level(risk_score: float) -> str:
    """Map the model probability to a display tier."""
    if risk_score >= 0.80:
        return "CRITICAL"
    if risk_score >= 0.55:
        return "HIGH"
    if risk_score >= 0.30:
        return "MEDIUM"
    return "LOW"


def _resolve(path_str: str) -> Path:
    path = Path(path_str)
    return path if path.is_absolute() else BASE_DIR / path


def _read_pins(path: Path) -> Dict[str, str]:
    pins: Dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if "==" in line:
            name, version = line.split("==", 1)
            pins[name.strip().lower()] = version.strip()
    return pins


def _load_with_portable_rng(model_path: Path) -> Any:
    """Load a pickled XGBoost model saved on another platform.

    XGBoost stores the training random-number generator state as text written by the C++
    standard library, and libstdc++ (Linux/macOS) and MSVC (Windows) use different formats.
    A model trained on Linux therefore fails on Windows with "input stream corrupted".
    That state is only used to continue training, so it is replaced with a fresh one from
    this platform; the trees, and so every prediction, are unchanged.
    """
    import struct

    import xgboost as xgb
    from xgboost.core import Booster

    probe = xgb.XGBClassifier(n_estimators=1).fit(np.array([[0.0], [1.0]]), [0, 1])
    local_rng = json.loads(probe.get_booster().save_config())["learner"]["generic_param"][
        "rng_state"
    ].encode()

    key = b"L" + struct.pack(">q", len(b"rng_state")) + b"rng_state"

    def swap(buf: bytes) -> bytes:
        start = buf.find(key)
        value = start + len(key)
        if start < 0 or buf[value:value + 2] != b"SL":
            return buf
        length = struct.unpack(">q", buf[value + 2:value + 10])[0]
        return (buf[:value] + b"SL" + struct.pack(">q", len(local_rng)) + local_rng
                + buf[value + 10 + length:])

    original = Booster.__setstate__

    def patched(self: Any, state: Dict[str, Any]) -> None:
        state = dict(state)
        if state.get("handle") is not None:
            state["handle"] = bytearray(swap(bytes(state["handle"])))
        original(self, state)

    Booster.__setstate__ = patched  # type: ignore[method-assign]
    try:
        return joblib.load(model_path)
    finally:
        Booster.__setstate__ = original  # type: ignore[method-assign]


@dataclass
class ModelStatus:
    loaded: bool = False
    status: str = "not_loaded"
    detail: str = ""
    model_type: Optional[str] = None
    estimator: Optional[str] = None
    explanation_method: Optional[str] = None
    features: List[str] = field(default_factory=list)
    version_check: Dict[str, Dict[str, Optional[str]]] = field(default_factory=dict)


@dataclass
class Prediction:
    risk_score: Optional[float]
    risk_level: Optional[str]
    score_status: str  # ok | model_unavailable | missing_inputs | error
    features: Dict[str, Optional[float]]
    explanation: Optional[Dict[str, Any]]
    explanation_status: str  # ok | unavailable


class WildfireMLService:
    def __init__(self) -> None:
        self._model: Any = None
        self.status = ModelStatus()
        self.metrics: Dict[str, Any] = {}
        self.load_model()

    # ------------------------------------------------------------------ loading

    def load_model(self) -> bool:
        settings = get_settings()
        self._model = None
        self.status = ModelStatus()
        self.metrics = {}

        model_path = _resolve(settings.model_path)
        metrics_path = _resolve(settings.metrics_path)
        pins_path = _resolve(settings.requirements_model_path)

        for path, code in ((model_path, "missing_model"), (metrics_path, "missing_metrics"),
                           (pins_path, "missing_requirements")):
            if not path.exists():
                return self._fail(code, f"{path.name} not found in {path.parent}")

        try:
            self.metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            return self._fail("invalid_metrics", f"metrics.json unreadable: {exc}")

        features = list(self.metrics.get("features") or [])
        model_type = str(self.metrics.get("model") or "")
        self.status.features = features
        self.status.model_type = model_type
        if not features:
            return self._fail("invalid_metrics", "metrics.json has no 'features' list")
        expected_classes = _MODEL_TYPES.get(model_type.strip().lower())
        if not expected_classes:
            return self._fail("invalid_metrics", f"Unknown model type in metrics.json: {model_type!r}")

        # Pinned versions must match exactly (pickles are not portable across versions).
        pins = _read_pins(pins_path)
        mismatches = []
        for pkg, wanted in pins.items():
            try:
                installed: Optional[str] = metadata.version(pkg)
            except metadata.PackageNotFoundError:
                installed = None
            self.status.version_check[pkg] = {"pinned": wanted, "installed": installed}
            if installed != wanted:
                mismatches.append(f"{pkg} pinned {wanted}, installed {installed}")
        if mismatches:
            return self._fail("version_mismatch", "; ".join(mismatches))

        try:
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always")
                try:
                    model = joblib.load(model_path)
                except Exception as exc:  # noqa: BLE001
                    try:
                        model = _load_with_portable_rng(model_path)
                        logger.info("Model loaded after replacing XGBoost rng_state (%s)", exc)
                    except Exception:  # noqa: BLE001
                        raise exc
        except Exception as exc:  # noqa: BLE001
            return self._fail("load_error", f"Could not load model: {exc}")
        version_warnings = [
            str(w.message) for w in caught if w.category.__name__ == "InconsistentVersionWarning"
        ]

        estimator = model.steps[-1][1] if hasattr(model, "steps") else model
        estimator_name = type(estimator).__name__
        self.status.estimator = estimator_name
        if estimator_name not in expected_classes:
            return self._fail(
                "type_mismatch",
                f"metrics.json says {model_type!r} but the .pkl contains {estimator_name}. "
                "This is not the trained model described by metrics.json.",
            )
        if version_warnings:
            return self._fail(
                "version_mismatch",
                "The .pkl was saved with a different scikit-learn version than "
                f"requirements_model.txt: {version_warnings[0][:300]}",
            )

        model_features = getattr(model, "feature_names_in_", None)
        if model_features is not None and list(model_features) != features:
            return self._fail(
                "feature_mismatch",
                f"Model features {list(model_features)} differ from metrics.json {features}",
            )
        if not hasattr(model, "predict_proba"):
            return self._fail("load_error", "Model has no predict_proba()")

        self._model = model
        self.status.loaded = True
        self.status.status = "ok"
        self.status.detail = f"{model_type} ({estimator_name}), test season {self.metrics.get('test_season')}"
        if estimator_name in _LINEAR:
            self.status.explanation_method = "linear: coefficient x scaled value"
        elif estimator_name in _XGB:
            self.status.explanation_method = "xgboost: pred_contribs"
        else:
            self.status.explanation_method = None
        return True

    def _fail(self, code: str, detail: str) -> bool:
        logger.error("Model unavailable (%s): %s", code, detail)
        self._model = None
        self.status.loaded = False
        self.status.status = code
        self.status.detail = detail
        return False

    @property
    def is_model_loaded(self) -> bool:
        return self._model is not None

    @property
    def model_backend(self) -> str:
        if not self.is_model_loaded:
            return f"unavailable:{self.status.status}"
        return f"{self.status.estimator}"

    # ------------------------------------------------------------------ scoring

    @staticmethod
    def build_features(
        *,
        fire_count: int,
        max_frp: float,
        bright_ti4: float,
        bright_ti5: float,
        temp_max_c: Optional[float],
        wind_speed_kmh: Optional[float],
        soil_moisture: Optional[float],
        precip_mm: Optional[float],
        in_protected_area: bool,
    ) -> Dict[str, Optional[float]]:
        dry_heat_index = None
        if None not in (temp_max_c, wind_speed_kmh, soil_moisture, precip_mm):
            dry_heat_index = compute_dry_heat_index(
                temp_max_c=temp_max_c,  # type: ignore[arg-type]
                wind_speed_kmh=wind_speed_kmh,  # type: ignore[arg-type]
                precip_mm=precip_mm,  # type: ignore[arg-type]
                soil_moisture=soil_moisture,  # type: ignore[arg-type]
            )
        return {
            "fire_count": float(fire_count),
            "max_frp": float(max_frp),
            "bright_ti4": float(bright_ti4),
            "bright_ti5": float(bright_ti5),
            "temp_max_c": temp_max_c,
            "wind_speed_kmh": wind_speed_kmh,
            "soil_moisture": soil_moisture,
            "precip_mm": precip_mm,
            "dry_heat_index": dry_heat_index,
            "in_protected_area": 1.0 if in_protected_area else 0.0,
        }

    def predict_features(self, features: Dict[str, Optional[float]]) -> Prediction:
        if not self.is_model_loaded:
            return Prediction(None, None, "model_unavailable", features, None, "unavailable")

        columns = self.status.features
        if any(features.get(c) is None for c in columns):
            return Prediction(None, None, "missing_inputs", features, None, "unavailable")

        frame = pd.DataFrame([[float(features[c]) for c in columns]], columns=columns)  # type: ignore[arg-type]
        try:
            proba = float(self._model.predict_proba(frame)[0][1])
        except Exception as exc:  # noqa: BLE001
            logger.exception("Model prediction failed: %s", exc)
            return Prediction(None, None, "error", features, None, "unavailable")

        score = round(proba, 4)
        explanation = self.explain(frame)
        return Prediction(
            risk_score=score,
            risk_level=score_to_risk_level(score),
            score_status="ok",
            features=features,
            explanation=explanation,
            explanation_status="ok" if explanation else "unavailable",
        )

    # ------------------------------------------------------------------ explaining

    def _split_pipeline(self):
        if hasattr(self._model, "steps") and len(self._model.steps) > 1:
            return self._model[:-1], self._model.steps[-1][1]
        return None, self._model

    def explain(self, frame: pd.DataFrame) -> Optional[Dict[str, Any]]:
        """Exact per-feature contributions on the model's raw (log-odds) scale.

        base_value + sum(contributions) == raw model output (decision function).
        Returns None if the model type has no exact, dependency-free method.
        """
        try:
            preprocess, estimator = self._split_pipeline()
            columns = list(frame.columns)
            transformed = preprocess.transform(frame) if preprocess is not None else frame.to_numpy()
            transformed = np.asarray(transformed, dtype=float)
            if transformed.shape[1] != len(columns):
                return None  # preprocessing changes columns: contributions can't map to features

            name = type(estimator).__name__
            if name in _LINEAR:
                coef = np.asarray(estimator.coef_, dtype=float).reshape(-1)
                if coef.shape[0] != len(columns):
                    return None
                contribs = coef * transformed[0]
                base = float(np.asarray(estimator.intercept_).reshape(-1)[0])
                method = "linear"
            elif name in _XGB:
                import xgboost as xgb

                booster = estimator.get_booster()
                dmatrix = xgb.DMatrix(transformed, feature_names=booster.feature_names)
                values = booster.predict(dmatrix, pred_contribs=True)[0]
                contribs = np.asarray(values[:-1], dtype=float)
                base = float(values[-1])
                method = "xgboost_pred_contribs"
            else:
                return None

            raw_output = base + float(contribs.sum())
            items = [
                {
                    "feature": col,
                    "value": float(frame.iloc[0][col]),
                    "contribution": round(float(c), 6),
                    "direction": "raises" if c > 0 else ("lowers" if c < 0 else "neutral"),
                }
                for col, c in zip(columns, contribs)
            ]
            ranked = sorted(items, key=lambda x: abs(x["contribution"]), reverse=True)
            return {
                "method": method,
                "scale": "log-odds",
                "base_value": round(base, 6),
                "raw_output": round(raw_output, 6),
                "probability": round(1.0 / (1.0 + math.exp(-raw_output)), 6),
                "contributions": items,
                "top_factors": [f for f in ranked if f["direction"] != "neutral"][:3],
            }
        except Exception as exc:  # noqa: BLE001
            logger.warning("Explanation failed: %s", exc)
            return None


ml_service = WildfireMLService()
