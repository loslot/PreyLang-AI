import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Point tests at a temporary isolated SQLite database before importing app modules
TEST_DB_PATH = Path("/tmp/cambodia_wildfire_test.db")
if TEST_DB_PATH.exists():
    TEST_DB_PATH.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH}"
os.environ["GEMINI_API_KEY"] = ""

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database import init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.firms_service import find_protected_area, is_within_cambodia  # noqa: E402


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as c:
        yield c
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


def test_cambodia_bounding_box_and_protected_area():
    assert is_within_cambodia(13.185, 105.421) is True
    assert is_within_cambodia(15.620, 104.880) is False
    assert is_within_cambodia(9.120, 105.110) is False
    assert find_protected_area(13.185, 105.421) == "Prey Lang Wildlife Sanctuary"
    assert find_protected_area(11.550, 105.880) is None


def test_health_endpoint(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"


def test_protected_areas_layer(client: TestClient):
    resp = client.get("/api/v1/layers/protected-areas")
    assert resp.status_code == 200
    data = resp.json()
    assert data["type"] == "FeatureCollection"
    assert len(data["features"]) >= 8


def test_ingest_sample_firms_and_query_hotspots(client: TestClient):
    resp = client.post("/api/v1/ingest/firms-csv?use_sample=true&generate_advisories=true")
    assert resp.status_code == 200
    summary = resp.json()
    assert summary["total_rows_read"] == 20
    assert summary["cambodia_rows_matched"] == 18
    assert summary["filtered_out_rows"] == 2
    assert summary["advisories_generated"] >= 1

    list_resp = client.get("/api/v1/hotspots")
    assert list_resp.status_code == 200
    listed = list_resp.json()
    assert listed["total"] == 18
    assert sum(listed["risk_counts"].values()) == 18
    assert listed["avg_temp_max_c"] is not None

    filtered_resp = client.get("/api/v1/hotspots?protected_area=Prey%20Lang")
    assert filtered_resp.status_code == 200
    assert filtered_resp.json()["total"] >= 1


def test_predict_and_regenerate_advisory(client: TestClient):
    predict_payload = {
        "fire_count": 4,
        "max_frp": 88.5,
        "bright_ti4": 368.0,
        "bright_ti5": 314.0,
        "temp_max_c": 39.2,
        "wind_speed_kmh": 27.5,
        "wind_direction_deg": 210.0,
        "soil_moisture": 0.08,
        "precip_mm": 0.0,
        "lat": 13.18,
        "lon": 105.45,
        "generate_advisory": True,
        "save_to_db": True,
    }
    resp = client.post("/api/v1/predict", json=predict_payload)
    assert resp.status_code == 200
    body = resp.json()
    assert 0.0 < body["risk_score"] < 1.0
    assert body["risk_level"] in {"HIGH", "CRITICAL"}
    assert body["protected_area_name"] == "Prey Lang Wildlife Sanctuary"
    assert body["hotspot_id"] is not None
    assert body["advisory"] is not None
    assert len(body["advisory"]["recommended_actions_khmer"]) >= 3

    hotspot_id = body["hotspot_id"]
    regen_resp = client.post(f"/api/v1/advisories/generate/{hotspot_id}")
    assert regen_resp.status_code == 200
    regen_body = regen_resp.json()
    assert regen_body["hotspot_id"] == hotspot_id
    assert "alert_khmer" in regen_body and len(regen_body["alert_khmer"]) > 20
