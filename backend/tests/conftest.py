"""Test setup: isolated SQLite DB, a logged-in admin client, no rate limits, no network.

Environment variables must be set before any app module is imported.
"""

import json
import os
import shutil
import sys
import tempfile
from datetime import timedelta
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
TMP_DIR = Path(tempfile.mkdtemp(prefix="preylang_tests_"))

# A simple test border: a box over central/eastern Cambodia that deliberately excludes the
# west (Battambang / Pailin), so points inside the national bbox can be outside the border.
TEST_BORDER = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "properties": {"name": "test-border"},
            "geometry": {
                "type": "Polygon",
                "coordinates": [[[103.5, 10.0], [107.7, 10.0], [107.7, 14.8], [103.5, 14.8], [103.5, 10.0]]],
            },
        }
    ],
}
(TMP_DIR / "border.geojson").write_text(json.dumps(TEST_BORDER), encoding="utf-8")

os.environ["MINI_AUDIO_WARMUP"] = "false"
os.environ["DATABASE_URL"] = f"sqlite:///{TMP_DIR / 'test.db'}"
os.environ["GEMINI_API_KEY"] = ""
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["SMTP_HOST"] = ""  # the developer's .env may hold a real mailbox: tests never send email
os.environ["MAIL_RELAY_URL"] = ""
os.environ["CAMBODIA_BORDER_PATH"] = str(TMP_DIR / "border.geojson")
os.environ["LIVE_IMPORT_ENABLED"] = "false"
os.environ["AUTO_EARLY_WARNING_ENABLED"] = "false"  # timed sends are tested by calling dispatch_tick
os.environ["AUTO_ASSIGN_ENABLED"] = "false"
os.environ["MINI_DEV_LOGIN"] = "false"  # the developer's .env may allow the dev sign-in
os.environ["SEND_QUIET_HOURS"] = "20:00-06:00"  # fixed schedule: the developer's .env may hold test times
os.environ["AUTO_EARLY_WARNING_TIME"] = "18:00"
os.environ["AUTO_ASSIGN_TIMES"] = "06:00,17:00"
os.environ["UPLOAD_DIR"] = str(TMP_DIR / "uploads")
os.environ["TELEGRAM_BOT_TOKEN"] = "test-token"
os.environ["TELEGRAM_CHAT_ID"] = "-100123"
# Test-only FIRMS-format fixture (NOT shown to users): known points incl. Prey Lang and out-of-area rows
os.environ["REPLAY_CSV_PATH"] = str(Path(__file__).parent / "fixtures" / "firms_test.csv")
os.environ["WEATHER_SNAPSHOT_PATH"] = str(TMP_DIR / "no_snapshot.json")

if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import pytest  # noqa: E402

# The shared `client` is logged in as an admin, so ADMIN headers are no longer needed.
ADMIN: dict = {}
ADMIN_EMAIL = "admin@test.org"
ADMIN_PASSWORD = "admin-password-123"


def pytest_sessionfinish(session, exitstatus):  # noqa: ARG001
    shutil.rmtree(TMP_DIR, ignore_errors=True)


@pytest.fixture(scope="session")
def tmp_dir() -> Path:
    return TMP_DIR


# --------------------------------------------------------------------------- shared helpers & fixtures
# (imported after the environment above is set)
import joblib  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from datetime import timedelta  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.pipeline import Pipeline  # noqa: E402
from sklearn.preprocessing import StandardScaler  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.database import SessionLocal, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import WildfireHotspot  # noqa: E402
from app.services import weather_service  # noqa: E402
from app.services.ml_service import ml_service  # noqa: E402

REAL_METRICS = json.loads((BACKEND_ROOT / "models" / "metrics.json").read_text())
FEATURES = REAL_METRICS["features"]

SAMPLE_WEATHER = {
    "temp_max_c": 36.4,
    "wind_speed_kmh": 18.0,
    "wind_direction_deg": 210.0,
    "precip_mm": 0.0,
    "soil_moisture": 0.12,
    "source": "test-mock",
}

FIRMS_HEADER = "latitude,longitude,bright_ti4,bright_ti5,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,frp,daynight\n"


# --------------------------------------------------------------------------- helpers


def _training_frame(n: int = 400, seed: int = 0):
    """Random inputs for TEST-ONLY models that exercise the explanation maths."""
    rng = np.random.default_rng(seed)
    X = pd.DataFrame(
        {
            "fire_count": rng.integers(1, 20, n).astype(float),
            "max_frp": rng.gamma(2.0, 20.0, n),
            "bright_ti4": rng.normal(340, 15, n),
            "bright_ti5": rng.normal(300, 10, n),
            "temp_max_c": rng.normal(34, 3, n),
            "wind_speed_kmh": rng.gamma(2.0, 8.0, n),
            "soil_moisture": rng.uniform(0.05, 0.4, n),
            "precip_mm": rng.exponential(2.0, n),
            "dry_heat_index": rng.uniform(0, 1, n),
            "in_protected_area": rng.integers(0, 2, n).astype(float),
        },
        columns=FEATURES,
    )
    y = (X["max_frp"] + 30 * X["in_protected_area"] + rng.normal(0, 20, n) > 45).astype(int)
    return X, y


def _install_model(tmp_dir: Path, model, model_type: str, monkeypatch) -> None:
    """Point the ML service at a test model + matching metrics.json in a temp folder."""
    model_path = tmp_dir / f"model_{model_type.replace(' ', '_')}.pkl"
    metrics_path = tmp_dir / f"metrics_{model_type.replace(' ', '_')}.json"
    joblib.dump(model, model_path)
    metrics_path.write_text(json.dumps({**REAL_METRICS, "model": model_type}))
    settings = get_settings()
    monkeypatch.setattr(settings, "model_path", str(model_path))
    monkeypatch.setattr(settings, "metrics_path", str(metrics_path))
    ml_service.load_model()
    assert ml_service.status.status == "ok", ml_service.status


@pytest.fixture(scope="session")
def lr_model():
    X, y = _training_frame()
    return Pipeline([("scaler", StandardScaler()), ("classifier", LogisticRegression())]).fit(X, y)


def fake_batch_payload(cells, start, end, archive):
    """Open-Meteo-shaped response for each cell, every day in [start, end]."""
    days = [(start + timedelta(days=i)).isoformat() for i in range((end - start).days + 1)]
    n = len(days)
    out = []
    for _ in cells:
        daily = {
            "time": days,
            "temperature_2m_max": [SAMPLE_WEATHER["temp_max_c"]] * n,
            "wind_speed_10m_max": [SAMPLE_WEATHER["wind_speed_kmh"]] * n,
            "wind_direction_10m_dominant": [SAMPLE_WEATHER["wind_direction_deg"]] * n,
            "precipitation_sum": [SAMPLE_WEATHER["precip_mm"]] * n,
        }
        payload = {"daily": daily}
        if archive:
            daily["soil_moisture_0_to_7cm_mean"] = [SAMPLE_WEATHER["soil_moisture"]] * n
        else:
            payload["hourly"] = {"time": [f"{d}T12:00" for d in days],
                                 "soil_moisture_0_to_7cm": [SAMPLE_WEATHER["soil_moisture"]] * n}
        out.append(payload)
    return out


@pytest.fixture(autouse=True)
def mock_open_meteo(monkeypatch):
    async def fake(lat_grid, lon_grid, obs_date):  # noqa: ARG001
        return dict(SAMPLE_WEATHER)

    async def fake_batch(cells, start, end, archive, wait_on_minute_limit=False):  # noqa: ARG001
        return fake_batch_payload(cells, start, end, archive)

    monkeypatch.setattr(weather_service, "_query_open_meteo", fake)
    monkeypatch.setattr(weather_service, "_fetch_batch", fake_batch)


@pytest.fixture
def scored(lr_model, tmp_dir, monkeypatch):
    _install_model(tmp_dir, lr_model, "Logistic Regression", monkeypatch)
    yield
    monkeypatch.undo()
    ml_service.load_model()  # restore whatever the real configuration gives


def make_user(email: str, password: str, role: str = "USER", name: str = "Test") -> int:
    from app.models import User
    from app.security import hash_password

    with SessionLocal() as db:
        u = User(email=email, name=name, password_hash=hash_password(password), role=role, onboarded=True)
        db.add(u)
        db.commit()
        return u.id


def email_code(email: str, user_id: int | None = None) -> str:
    """Store a valid code for this address, as if the email had arrived."""
    from app.models import EmailCode
    from app.routers.auth import code_hash
    from app.security import utcnow

    with SessionLocal() as db:
        db.add(EmailCode(email=email.lower(), user_id=user_id, code_hash=code_hash(email.lower(), "123456"),
                         expires_at=utcnow() + timedelta(minutes=10)))
        db.commit()
    return "123456"


def login(c: TestClient, email: str, password: str, scope: str = "user"):
    c.headers["X-Auth-Scope"] = scope
    c.get(f"/api/v1/auth/csrf?scope={scope}")
    csrf_cookie = "pl_admin_csrf" if scope == "admin" else "pl_user_csrf"
    c.headers["X-CSRF-Token"] = c.cookies.get(csrf_cookie)
    r = c.post("/api/v1/auth/login", json={"email": email, "password": password})
    c.headers["X-CSRF-Token"] = c.cookies.get(csrf_cookie)  # rotated at login
    return r


def new_client() -> TestClient:
    """A browser with no cookies (a visitor)."""
    return TestClient(app)


@pytest.fixture(scope="session")
def client():
    init_db()
    with TestClient(app) as c:
        make_user(ADMIN_EMAIL, ADMIN_PASSWORD, role="MANAGER", name="Test Admin")
        assert login(c, ADMIN_EMAIL, ADMIN_PASSWORD, scope="admin").status_code == 200
        yield c


@pytest.fixture
def anon():
    return new_client()


def ranger_token(incident_id: int) -> str:
    """Give an incident its private Telegram link token (what drafting an alert does)."""
    from app.models import Incident
    from app.services.alert_service import ensure_ranger_token

    with SessionLocal() as db:
        token = ensure_ranger_token(db.get(Incident, incident_id))
        db.commit()
        return token


def post_report(c: TestClient, incident_id: int, data: dict, files=None):
    data = {"reporter": "Ranger Sok", **data}  # the reporter's name is required
    return c.post(f"/api/v1/ranger/{ranger_token(incident_id)}/reports", data=data, files=files)


@pytest.fixture(autouse=True)
def clean_db(client):  # noqa: ARG001
    with SessionLocal() as db:
        tables = WildfireHotspot.metadata.tables
        for name in ("ai_advisories", "field_reports", "alerts", "wildfire_hotspots", "incidents",
                     "weather_observations", "import_runs", "audit_events", "followed_areas",
                     "password_resets", "email_codes", "teams", "user_photos"):
            db.execute(tables[name].delete())
        users = tables["users"]
        keep = db.execute(users.select().where(users.c.email == ADMIN_EMAIL)).first()
        sessions = tables["user_sessions"]
        db.execute(sessions.delete().where(sessions.c.user_id != (keep.id if keep else -1)))
        db.execute(users.delete().where(users.c.email != ADMIN_EMAIL))
        db.commit()
    yield


def count_hotspots() -> int:
    with SessionLocal() as db:
        return db.query(WildfireHotspot).count()


