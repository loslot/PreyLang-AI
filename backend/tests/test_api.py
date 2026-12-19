import json
import math
from datetime import date
from pathlib import Path

import joblib
import pytest
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from conftest import ADMIN, FEATURES, FIRMS_HEADER, _install_model, _training_frame, count_hotspots

from app.config import get_settings
from app.database import SessionLocal
from app.models import WildfireHotspot
from app.services import weather_service
from app.services.firms_service import find_protected_area, is_within_cambodia
from app.services.ml_service import ml_service

# --------------------------------------------------------------------------- geography


def test_protected_area_lookup_uses_real_odc_polygons():
    assert find_protected_area(13.185, 105.421) == "Prey Lang Wildlife Sanctuary"
    assert find_protected_area(11.550, 105.880) is None


def test_border_polygon_excludes_points_inside_bbox():
    assert is_within_cambodia(13.185, 105.421) is True
    assert is_within_cambodia(15.620, 104.880) is False  # outside bbox
    assert is_within_cambodia(12.280, 103.040) is False  # inside bbox, outside test border


def test_protected_areas_layer(client):
    data = client.get("/api/v1/layers/protected-areas").json()
    assert data["type"] == "FeatureCollection"
    assert len(data["features"]) >= 80


def test_mef_village_lookup_search_and_missing_file_fallback(client, monkeypatch, tmp_dir):
    settings = get_settings()
    monkeypatch.setattr(settings, "villages_lookup_path", str(Path(__file__).resolve().parents[1] / "data" / "cambodia_village_lookup_2025.csv"))
    result = client.get("/api/v1/layers/villages/search?q=Ou%20Thum&limit=5").json()
    assert result["available"] and result["items"]
    village = next(row for row in result["items"] if row["village_en"] == "Ou Thum")
    assert village["village_code"] == "01020101"
    assert village["coordinate_source"] in ("", "adm3_commune_centroid_fallback")
    layer = client.get("/api/v1/layers/villages").json()
    assert layer["available"] and layer["features"]
    assert all(f["properties"]["coordinate_source"] == "adm3_commune_centroid_fallback" for f in layer["features"])
    assert all(f["geometry"]["type"] == "Point" for f in layer["features"])

    monkeypatch.setattr(settings, "villages_lookup_path", str(tmp_dir / "missing-villages.csv"))
    missing = client.get("/api/v1/layers/villages/search?q=Ou%20Thum").json()
    assert missing == {"available": False, "query": "Ou Thum", "items": []}


# --------------------------------------------------------------------------- model trust


def test_repo_pkl_must_match_metrics(tmp_dir, monkeypatch):
    """A .pkl whose type differs from metrics.json is refused, and nothing is scored."""
    X, y = _training_frame()
    gb = Pipeline([("scaler", StandardScaler()), ("classifier", GradientBoostingClassifier(n_estimators=5))]).fit(X, y)
    path = tmp_dir / "wrong.pkl"
    joblib.dump(gb, path)
    monkeypatch.setattr(get_settings(), "model_path", str(path))
    ml_service.load_model()
    try:
        assert ml_service.status.status == "type_mismatch"
        assert not ml_service.is_model_loaded
        pred = ml_service.predict_features({f: 1.0 for f in FEATURES})
        assert pred.risk_score is None and pred.score_status == "model_unavailable"
    finally:
        monkeypatch.undo()
        ml_service.load_model()


def test_simulator_returns_503_without_model(client, tmp_dir, monkeypatch):
    monkeypatch.setattr(get_settings(), "model_path", str(tmp_dir / "does-not-exist.pkl"))
    ml_service.load_model()
    try:
        resp = client.post("/api/v1/predict", json={})
        assert resp.status_code == 503
    finally:
        monkeypatch.undo()
        ml_service.load_model()


def test_linear_explanation_sums_to_model_output(scored, lr_model):
    X, _ = _training_frame(n=5, seed=7)
    for i in range(len(X)):
        row = X.iloc[[i]]
        exp = ml_service.explain(row)
        assert exp is not None and exp["method"] == "linear"
        total = exp["base_value"] + sum(c["contribution"] for c in exp["contributions"])
        raw = float(lr_model.decision_function(row)[0])
        assert math.isclose(total, raw, abs_tol=1e-4)
        assert math.isclose(exp["raw_output"], raw, abs_tol=1e-4)
        assert math.isclose(exp["probability"], float(lr_model.predict_proba(row)[0, 1]), abs_tol=1e-5)
        assert len(exp["top_factors"]) <= 3
        assert all(f["direction"] in {"raises", "lowers"} for f in exp["top_factors"])


def test_xgboost_explanation_sums_to_model_output(tmp_dir, monkeypatch):
    xgb = pytest.importorskip("xgboost")
    X, y = _training_frame()
    model = Pipeline(
        [("scaler", StandardScaler()), ("classifier", xgb.XGBClassifier(n_estimators=20, max_depth=3))]
    ).fit(X, y)
    _install_model(tmp_dir, model, "XGBoost", monkeypatch)
    try:
        row = X.iloc[[3]]
        exp = ml_service.explain(row)
        assert exp is not None and exp["method"] == "xgboost_pred_contribs"
        total = exp["base_value"] + sum(c["contribution"] for c in exp["contributions"])
        margin = float(model.predict(row, output_margin=True)[0])
        assert math.isclose(total, margin, abs_tol=1e-4)
    finally:
        monkeypatch.undo()
        ml_service.load_model()


# --------------------------------------------------------------------------- import


def test_login_required_for_import(anon):
    assert anon.post("/api/v1/ingest/firms-csv?use_sample=true").status_code == 401
    bad = {"X-Admin-Key": "anything"}  # the old browser key is gone
    assert anon.post("/api/v1/ingest/firms-csv?use_sample=true", headers=bad).status_code == 401
    assert anon.post("/api/v1/advisories/generate/1").status_code == 401


def test_import_sample_scores_and_explains(client, scored):
    resp = client.post("/api/v1/ingest/firms-csv?use_sample=true", headers=ADMIN)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["border_filter"] == "polygon"
    assert body["outside_cambodia_rows"] >= 2
    assert body["inserted"] == body["cambodia_rows_matched"] > 0
    assert body["score_status_counts"] == {"ok": body["inserted"]}
    first = body["hotspots"][0]
    assert 0.0 <= first["risk_score"] <= 1.0
    assert first["score_explanation"]["top_factors"]
    prey_lang = [h for h in body["hotspots"] if h["protected_area_name"] == "Prey Lang Wildlife Sanctuary"]
    assert prey_lang


def test_import_twice_does_not_duplicate(client, scored):
    first = client.post("/api/v1/ingest/firms-csv?use_sample=true", headers=ADMIN).json()
    count = count_hotspots()
    second = client.post("/api/v1/ingest/firms-csv?use_sample=true", headers=ADMIN).json()
    assert count_hotspots() == count == first["inserted"]
    assert second["inserted"] == 0
    assert second["duplicates_updated"] == first["inserted"]


def test_missing_weather_gives_no_score(client, scored, monkeypatch):
    async def down(*_args, **_kwargs):
        raise RuntimeError("Open-Meteo unreachable")

    monkeypatch.setattr(weather_service, "_query_open_meteo", down)
    monkeypatch.setattr(weather_service, "_fetch_batch", down)
    body = client.post("/api/v1/ingest/firms-csv?use_sample=true", headers=ADMIN).json()
    assert body["weather_unavailable_cells"] > 0
    assert all(h["risk_score"] is None for h in body["hotspots"])
    assert all(h["score_status"] == "weather_unavailable" for h in body["hotspots"])
    assert all(h["weather"] is None for h in body["hotspots"])

    listing = client.get("/api/v1/hotspots").json()
    assert listing["unscored_count"] == listing["total"] > 0
    assert sum(listing["risk_counts"].values()) == 0


def test_no_model_gives_no_score(client, tmp_dir, monkeypatch):
    monkeypatch.setattr(get_settings(), "model_path", str(tmp_dir / "missing.pkl"))
    ml_service.load_model()
    try:
        body = client.post("/api/v1/ingest/firms-csv?use_sample=true", headers=ADMIN).json()
        assert all(h["risk_score"] is None for h in body["hotspots"])
        assert {h["score_status"] for h in body["hotspots"]} == {"model_unavailable"}
    finally:
        monkeypatch.undo()
        ml_service.load_model()


def test_csv_validation(client):
    files = {"file": ("x.csv", b"lat,lon\n1,2\n", "text/csv")}
    resp = client.post("/api/v1/ingest/firms-csv", files=files, headers=ADMIN)
    assert resp.status_code == 400 and "Missing columns" in resp.text

    files = {"file": ("x.exe", b"MZ", "application/octet-stream")}
    assert client.post("/api/v1/ingest/firms-csv", files=files, headers=ADMIN).status_code == 415

    bad_rows = FIRMS_HEADER + "13.2,105.4,abc,300,0.4,0.4,2026-03-14,0635,N,VIIRS,n,2,10,D\n"
    files = {"file": ("f.csv", bad_rows.encode(), "text/csv")}
    body = client.post("/api/v1/ingest/firms-csv", files=files, headers=ADMIN).json()
    assert body["invalid_rows"] == 1 and body["inserted"] == 0


def test_list_filters_are_validated(client):
    assert client.get("/api/v1/hotspots?risk_level=EXTREME").status_code == 422
    assert client.get("/api/v1/hotspots?start_date=2026-03-15&end_date=2026-03-01").status_code == 422


# --------------------------------------------------------------------------- simulator


def test_simulator_never_saves_and_simulated_rows_hidden(client, scored):
    payload = {"lat": 13.18, "lon": 105.45, "max_frp": 88.5, "save_to_db": True, "generate_advisory": True}
    resp = client.post("/api/v1/predict", json=payload)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "hotspot_id" not in body and "feature_importance_summary" not in body
    assert body["protected_area_name"] == "Prey Lang Wildlife Sanctuary"
    assert "tomorrow" in body["score_meaning"]
    assert body["explanation"]["top_factors"]
    assert body["advisory"] is not None
    assert count_hotspots() == 0

    # A legacy simulator row in the DB must never be listed
    with SessionLocal() as db:
        db.add(WildfireHotspot(
            acq_date=date(2026, 3, 14), acq_time="0100", latitude=13.0, longitude=105.0,
            lat_grid=13.0, lon_grid=105.0, bright_ti4=340, bright_ti5=300, frp=10,
            confidence="simulated", daynight="D", score_status="ok", risk_score=0.9, risk_level="CRITICAL",
        ))
        db.commit()
    assert client.get("/api/v1/hotspots").json()["total"] == 0


def test_alert_template_is_safe_and_uses_score_meaning(client, scored):
    client.post("/api/v1/ingest/firms-csv?use_sample=true", headers=ADMIN)
    with SessionLocal() as db:
        hotspot = db.query(WildfireHotspot).filter(WildfireHotspot.risk_score.isnot(None)).first()
        hotspot_id = hotspot.id
    resp = client.post(f"/api/v1/advisories/generate/{hotspot_id}", headers=ADMIN)
    assert resp.status_code == 200, resp.text
    adv = resp.json()
    assert adv["model_used"] == "template-v2"
    assert "tomorrow" in adv["alert_english"]
    assert "firebreak" not in json.dumps(adv, ensure_ascii=False).lower()


def test_health_reports_trust_status(client):
    body = client.get("/health").json()
    assert body["database"] == "connected"
    assert body["border_filter"].startswith("polygon")
    assert body["protected_areas_loaded"] >= 80
    assert "tomorrow" in body["score_meaning"]
    assert body["admin_enabled"] is True


def test_total_is_not_the_page_size(client, scored):
    client.post("/api/v1/ingest/firms-csv?use_sample=true", headers=ADMIN)
    full = client.get("/api/v1/hotspots").json()
    page = client.get("/api/v1/hotspots?limit=2").json()
    assert page["returned"] == 2 and page["limit"] == 2
    assert page["total"] == full["total"] > 2
    assert sum(page["risk_counts"].values()) + page["unscored_count"] == full["total"]
