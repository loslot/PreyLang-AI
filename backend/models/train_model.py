"""Train and serialize the Cambodia wildfire risk classifier pipeline."""

from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.services.ml_service import FEATURE_COLUMNS
from app.services.weather_service import compute_dry_heat_index


def generate_training_data(n_samples: int = 3000, seed: int = 42) -> tuple[pd.DataFrame, np.ndarray]:
    rng = np.random.default_rng(seed)

    fire_count = rng.integers(1, 16, size=n_samples)
    max_frp = rng.gamma(shape=2.2, scale=22.0, size=n_samples)
    bright_ti4 = rng.normal(loc=345.0, scale=18.0, size=n_samples).clip(295.0, 420.0)
    bright_ti5 = (bright_ti4 - rng.uniform(18.0, 52.0, size=n_samples)).clip(275.0, 360.0)
    temp_max_c = rng.normal(loc=35.0, scale=4.2, size=n_samples).clip(22.0, 44.0)
    wind_speed_kmh = rng.gamma(shape=2.5, scale=7.0, size=n_samples).clip(1.0, 55.0)
    soil_moisture = rng.beta(a=2.0, b=5.5, size=n_samples).clip(0.03, 0.50)
    precip_mm = np.where(rng.random(n_samples) < 0.72, 0.0, rng.exponential(scale=7.0, size=n_samples))
    in_protected = (rng.random(n_samples) < 0.48).astype(float)

    dry_heat_index = np.array(
        [
            compute_dry_heat_index(
                float(t), float(w), float(p), float(s)
            )
            for t, w, p, s in zip(temp_max_c, wind_speed_kmh, precip_mm, soil_moisture)
        ]
    )

    frame = pd.DataFrame(
        {
            "fire_count": fire_count.astype(float),
            "max_frp": max_frp,
            "bright_ti4": bright_ti4,
            "bright_ti5": bright_ti5,
            "temp_max_c": temp_max_c,
            "wind_speed_kmh": wind_speed_kmh,
            "soil_moisture": soil_moisture,
            "precip_mm": precip_mm,
            "dry_heat_index": dry_heat_index,
            "in_protected_area": in_protected,
        },
        columns=FEATURE_COLUMNS,
    )

    # Underlying risk propensity combining thermal intensity, fire weather, and protected-forest fuel
    logit = (
        -2.75
        + 0.032 * max_frp
        + 0.035 * (bright_ti4 - 320.0)
        + 1.85 * dry_heat_index
        + 0.03 * wind_speed_kmh
        - 0.14 * precip_mm
        + 0.12 * np.log1p(fire_count)
        + 0.45 * in_protected
        + rng.normal(0.0, 0.35, size=n_samples)
    )
    prob = 1.0 / (1.0 + np.exp(-logit))
    labels = (prob >= 0.5).astype(int)
    return frame, labels


def train_and_save(output_path: Path) -> None:
    X, y = generate_training_data()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            (
                "classifier",
                GradientBoostingClassifier(
                    n_estimators=160,
                    learning_rate=0.06,
                    max_depth=3,
                    random_state=42,
                ),
            ),
        ]
    )
    pipeline.fit(X_train, y_train)
    accuracy = pipeline.score(X_test, y_test)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, output_path)
    print(f"Saved trained wildfire risk model to {output_path} (test accuracy={accuracy:.3f})")


if __name__ == "__main__":
    model_file = Path(__file__).resolve().parent / "wildfire_risk_model.pkl"
    train_and_save(model_file)
