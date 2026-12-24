import io
import math

import pytest
from PIL import Image

from conftest import ADMIN, new_client, post_report
from conftest import SAMPLE_WEATHER

from app.services import alert_service, import_service
from app.services.incident_service import cluster_points, haversine_km, priority_parts

DAY = "2026-03-14"


def _import(client):
    resp = client.post("/api/v1/admin/import/replay", headers=ADMIN)
    assert resp.status_code == 200, resp.text
    return resp.json()


@pytest.fixture
def telegram_outbox(monkeypatch):
    sent = []

    async def fake_send(text, chat_id=None, **_):
        sent.append(text)
        return str(1000 + len(sent))

    monkeypatch.setattr(alert_service, "send_telegram", fake_send)
    return sent


# --------------------------------------------------------------------------- incidents & priority


def test_cluster_links_nearby_detections_only():
    base = (13.0, 105.0)
    one_km_north = (13.0 + 1.0 / 111.0, 105.0)
    far = (13.0 + 3.0 / 111.0, 105.0)
    assert haversine_km(*base, *one_km_north) == pytest.approx(1.0, abs=0.02)
    groups = cluster_points([(1, *base), (2, *one_km_north), (3, *far)], link_km=1.5)
    assert groups == [[1, 2], [3]]


def test_priority_formula_parts_and_missing_score():
    pr = priority_parts(0.8, True, 100.0, 20)
    assert pr["total"] == pytest.approx(50 * 0.8 + 20 + 15 + 15)
    no_score = priority_parts(None, False, 0.0, 1)
    parts = {p["key"]: p for p in no_score["parts"]}
    assert parts["model_score"]["available"] is False and parts["model_score"]["points"] == 0
    assert no_score["total"] == pytest.approx(15 * math.log1p(1) / math.log1p(20), abs=0.01)


def test_incidents_ranked_with_reasons(client, scored):
    summary = _import(client)
    assert summary["incidents"] > 0 and summary["score_status_counts"] == {"ok": summary["cambodia_rows"]}
    body = client.get(f"/api/v1/incidents?date={DAY}").json()
    items = body["items"]
    assert [i["priority_rank"] for i in items] == list(range(1, len(items) + 1))
    totals = [i["priority_score"] for i in items]
    assert totals == sorted(totals, reverse=True)
    for inc in items:
        assert inc["priority"]["total"] == pytest.approx(sum(p["points"] for p in inc["priority"]["parts"]), abs=0.05)
        assert {p["key"] for p in inc["priority"]["parts"]} == {"model_score", "protected_area", "fire_power", "detections"}
    prey_lang = [i for i in items if i["protected_area_name"] == "Prey Lang Wildlife Sanctuary"]
    # The two Prey Lang detections are ~10 km apart: two separate incidents, not one
    assert len(prey_lang) == 2 and all(i["detection_count"] == 1 for i in prey_lang)
    detail = client.get(f"/api/v1/incidents/{items[0]['id']}").json()
    assert detail["detections"] and detail["explanation"]["top_factors"]
    assert detail["wind_toward_deg"] == pytest.approx((SAMPLE_WEATHER["wind_direction_deg"] + 180) % 360)


def test_reimport_keeps_incident_ids_and_reports(client, scored):
    _import(client)
    first = client.get(f"/api/v1/incidents?date={DAY}").json()["items"]
    target = first[0]["id"]
    r = post_report(client, target, {"kind": "fire", "note": "smoke seen"})
    assert r.status_code == 201, r.text
    _import(client)
    again = client.get(f"/api/v1/incidents?date={DAY}").json()["items"]
    assert {i["id"] for i in again} == {i["id"] for i in first}
    detail = client.get(f"/api/v1/incidents/{target}").json()
    assert [rep["note"] for rep in detail["reports"]] == ["smoke seen"]


def test_incidents_work_without_model(client, tmp_dir, monkeypatch):
    from app.config import get_settings
    from app.services.ml_service import ml_service

    monkeypatch.setattr(get_settings(), "model_path", str(tmp_dir / "missing.pkl"))
    ml_service.load_model()
    try:
        _import(client)
    finally:
        monkeypatch.undo()
        ml_service.load_model()
    items = client.get(f"/api/v1/incidents?date={DAY}").json()["items"]
    assert items and all(i["max_score"] is None for i in items)
    assert all(i["priority"]["parts"][0]["available"] is False for i in items)


# --------------------------------------------------------------------------- alerts


def test_alert_needs_approval_before_sending(client, scored, telegram_outbox):
    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    assert new_client().post(f"/api/v1/admin/incidents/{inc['id']}/alerts").status_code == 401

    draft = client.post(f"/api/v1/admin/incidents/{inc['id']}/alerts", headers=ADMIN).json()
    assert draft["status"] == "draft" and telegram_outbox == []
    assert draft["writer"] == "template" and draft["validation"]["passed"] is True
    msg = draft["message_text"]
    assert "/map" not in msg and "Cambodia time" in msg  # the map is a tap button, added when sent
    # Public channel text: rounded public map only, never the exact point or the private ranger link.
    assert "maps.google.com" not in msg and "/r/" not in msg
    assert len(draft["actions_km"]) == 3 and "do not try to put out the fire" in draft["actions_en"][1]
    assert "tomorrow" in draft["summary_en"]

    assert client.post(f"/api/v1/admin/alerts/{draft['id']}/send", headers=ADMIN).status_code == 409
    assert client.post(f"/api/v1/admin/alerts/{draft['id']}/approve", headers=ADMIN).json()["status"] == "approved"
    sent = client.post(f"/api/v1/admin/alerts/{draft['id']}/send", headers=ADMIN).json()
    assert sent["status"] == "sent" and telegram_outbox == [msg]
    assert client.post(f"/api/v1/admin/alerts/{draft['id']}/discard", headers=ADMIN).status_code == 409


def test_gemini_text_is_validated(monkeypatch):
    facts = {
        "incident_id": 1, "place_en": "Prey Lang Wildlife Sanctuary", "protected_area": "Prey Lang Wildlife Sanctuary",
        "lat": 13.2, "lon": 105.4, "date": "2026-03-14", "time": "13:35", "detections": 3, "max_frp": 68.4,
        "score_pct": 81, "risk_level": "CRITICAL", "satellites": "N20", "wind_from_deg": 210.0,
        "map_link": "x", "web_link": "y",
    }
    good_en = "NASA detected 3 fire points in Prey Lang Wildlife Sanctuary on 2026-03-14. Chance of detection again tomorrow: 81%."
    good_km = "NASA រកឃើញភ្លើង ៣ ចំណុច នៅ Prey Lang Wildlife Sanctuary ។ ឱកាសរកឃើញម្តងទៀតនៅថ្ងៃស្អែក ៨១%។"
    assert alert_service.validate_summary(good_km, good_en, facts)["passed"] is True

    changed = good_en.replace("81%", "90%")
    checks = alert_service.validate_summary(good_km, changed, facts)
    assert checks["passed"] is False and "90" in checks["unexpected_numbers"]
    assert alert_service.validate_summary(good_km, good_en + " Villagers should put out the fire.", facts)["passed"] is False

    monkeypatch.setattr(alert_service.get_settings(), "gemini_api_key", "fake")
    monkeypatch.setattr(alert_service, "_call_gemini", lambda *a: (good_km, changed))
    import asyncio

    km, en, writer, val = asyncio.run(alert_service.write_summary(facts))
    assert writer == "template" and "gemini_rejected" in val and "81%" in en

    monkeypatch.setattr(alert_service, "_call_gemini", lambda *a: (good_km, good_en))
    _, _, writer, _ = asyncio.run(alert_service.write_summary(facts))
    assert writer.startswith("gemini:")


# --------------------------------------------------------------------------- field reports


def _jpeg_with_gps() -> bytes:
    img = Image.new("RGB", (40, 30), (200, 80, 20))
    exif = Image.Exif()
    exif[0x010F] = "TestCam"  # Make
    exif[0x8825] = {1: "N", 2: (13.0, 11.0, 6.0), 3: "E", 4: (105.0, 25.0, 15.0)}  # GPS IFD
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    raw = buf.getvalue()
    assert Image.open(io.BytesIO(raw)).getexif().get_ifd(0x8825)  # the input really has GPS
    return raw


def test_field_report_photo_has_no_gps(client):
    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    files = {"photo": ("p.jpg", _jpeg_with_gps(), "image/jpeg")}
    r = post_report(new_client(), inc["id"], {"kind": "farm_burning"}, files)  # ranger: no login
    assert r.status_code == 201, r.text
    assert new_client().get(f"/api/v1/reports/{r.json()['id']}/photo").status_code == 401
    photo = client.get(f"/api/v1/reports/{r.json()['id']}/photo")
    assert photo.status_code == 200
    # A browser <img>/<a> link sends only the admin cookie, without the X-Auth-Scope header.
    browser = new_client()
    browser.cookies.set("pl_admin_session", client.cookies.get("pl_admin_session"))
    assert browser.get(f"/api/v1/reports/{r.json()['id']}/photo").status_code == 200
    out = Image.open(io.BytesIO(photo.content))
    assert out.format == "JPEG" and len(out.getexif()) == 0 and not out.info.get("exif")

    bad = {"photo": ("x.jpg", b"not an image", "image/jpeg")}
    assert post_report(client, inc["id"], {"kind": "fire"}, bad).status_code == 415
    assert post_report(client, inc["id"], {"kind": "arson"}).status_code == 422
    assert client.post("/api/v1/ranger/not-a-real-token/reports", data={"kind": "fire", "reporter": "Ranger Sok"}).status_code == 404
    assert client.post(f"/api/v1/incidents/{inc['id']}/reports", data={"kind": "fire"}).status_code in (404, 405)

    rid = r.json()["id"]
    assert new_client().delete(f"/api/v1/admin/reports/{rid}").status_code == 401
    assert client.delete(f"/api/v1/admin/reports/{rid}", headers=ADMIN).status_code == 204


# --------------------------------------------------------------------------- areas, status, live import


def test_area_summary(client, scored):
    _import(client)
    body = client.get(f"/api/v1/areas/summary?date={DAY}").json()
    prey = next(a for a in body["areas"] if a["name"] == "Prey Lang Wildlife Sanctuary")
    assert prey["incidents_today"] >= 1 and len(prey["trend_7d"]) == 7 and prey["trend_7d"][-1] == prey["incidents_today"]
    assert body["past_years_with_data"] == []
    assert all(p["incidents_same_dates"] is None for p in prey["past_years"])


def test_status_reports_freshness(client):
    assert client.get("/api/v1/status").json()["stale"] is True
    _import(client)
    status = client.get("/api/v1/status").json()
    assert status["latest_data_date"] == "2026-03-16"
    assert status["last_successful_import"]["trigger"] == "replay"
    assert status["totals"]["incidents"] > 0 and "tomorrow" in status["score_meaning"]
    runs = client.get("/api/v1/admin/import/runs", headers=ADMIN).json()
    assert runs[0]["status"] == "ok" and runs[0]["inserted"] > 0


def test_live_import_uses_noaa20_and_noaa21_never_snpp(client, monkeypatch):
    fixture = (import_service.BASE_DIR / "tests" / "fixtures" / "firms_test.csv").resolve()
    header_only = fixture.read_text().splitlines()[0].encode() + b"\n"
    calls = []

    async def fake_download(name):
        calls.append(name)
        return header_only

    monkeypatch.setattr(import_service, "_download", fake_download)
    r = client.post("/api/v1/admin/import/live", headers=ADMIN)
    assert r.status_code == 200, r.text
    assert calls == ["J1_VIIRS_C2", "J2_VIIRS_C2"]  # never S-NPP
    src = r.json()["source"]
    assert "NOAA-20" in src and "NOAA-21" in src and r.json()["inserted"] == 0


def test_snpp_skipped_noaa21_kept_but_not_scored(client, scored):
    from conftest import FIRMS_HEADER
    rows = FIRMS_HEADER + (
        "13.2,105.4,340,300,0.4,0.4,2026-03-14,0635,N,VIIRS,n,2,10,D\n"
        "13.3,105.5,340,300,0.4,0.4,2026-03-14,0636,N20,VIIRS,n,2,10,D\n"
        "13.31,105.51,341,300,0.4,0.4,2026-03-14,0726,N21,VIIRS,n,2,12,D\n"
    )
    r = client.post("/api/v1/admin/import/csv", files={"file": ("f.csv", rows.encode(), "text/csv")})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["inserted"] == 2 and "other satellites skipped" in body["message"]
    assert body["score_status_counts"].get("not_model_satellite") == 1

    from app.database import SessionLocal
    from app.models import WildfireHotspot
    with SessionLocal() as db:
        n20 = db.query(WildfireHotspot).filter_by(satellite="N20").one()
        n21 = db.query(WildfireHotspot).filter_by(satellite="N21").one()
        # The model only sees NOAA-20: the N21 row is not counted in the cell features
        assert n20.model_features is None or n20.model_features["fire_count"] == 1
        assert n21.risk_score is None and n21.score_status == "not_model_satellite"
        assert n20.province is not None and n20.district is not None

    s = client.get("/api/v1/public/summary?from=2026-03-14&to=2026-03-14").json()
    assert s["total"] == 2
    assert {b["satellite"]: b["detections"] for b in s["by_satellite"]} == {"N20": 1, "N21": 1}
    assert s["timeline"][0]["N20"] == 1 and s["timeline"][0]["N21"] == 1
    assert s["top_provinces"] and s["top_provinces"][0]["detections"] == 2
    only21 = client.get("/api/v1/public/summary?from=2026-03-14&to=2026-03-14&satellite=N21").json()
    assert only21["total"] == 1

    det = client.get("/api/v1/public/detections?from=2026-03-14&to=2026-03-14").json()
    props = [f["properties"] for f in det["features"]]
    assert {p["satellite_label"] for p in props} == {"NOAA-20", "NOAA-21"}
    assert all(p["score"] is None for p in props if p["satellite"] == "N21")
    for forbidden in ("team", "ranger", "reporter", "token", "incident"):
        assert forbidden not in str(props)


def test_live_import_failure_is_logged(client, monkeypatch):
    async def boom(name):
        raise RuntimeError("network down")

    monkeypatch.setattr(import_service, "_download", boom)
    assert client.post("/api/v1/admin/import/live", headers=ADMIN).status_code == 502
    run = client.get("/api/v1/admin/import/runs", headers=ADMIN).json()[0]
    assert run["status"] == "error" and "network down" in run["message"]


# --------------------------------------------------------------------------- end-to-end demo


def test_end_to_end_demo_flow(client, scored, telegram_outbox):
    """Replay -> map list -> top incident + why -> Khmer alert approved & sent -> field report -> areas."""
    _import(client)
    status = client.get("/api/v1/status").json()
    day = status["latest_data_date"]
    dates = client.get("/api/v1/incidents/dates").json()
    assert dates[0]["date"] == day

    top = client.get(f"/api/v1/incidents?date={day}").json()["items"][0]
    assert top["priority_rank"] == 1 and top["priority"]["parts"]
    detail = client.get(f"/api/v1/incidents/{top['id']}").json()
    assert detail["explanation"] is not None and len(detail["explanation"]["top_factors"]) <= 3

    draft = client.post(f"/api/v1/admin/incidents/{top['id']}/alerts", headers=ADMIN).json()
    client.post(f"/api/v1/admin/alerts/{draft['id']}/approve", headers=ADMIN)
    sent = client.post(f"/api/v1/admin/alerts/{draft['id']}/send", headers=ADMIN).json()
    assert sent["status"] == "sent" and len(telegram_outbox) == 1

    rep = post_report(client, top["id"], {"kind": "false_alarm"})
    assert rep.status_code == 201
    after = client.get(f"/api/v1/incidents/{top['id']}").json()
    assert after["alert_status"] == "sent" and after["latest_report_kind"] == "false_alarm"
    assert client.get(f"/api/v1/areas/summary?date={day}").status_code == 200


def test_simulator_config_follows_the_model(scored):
    from fastapi.testclient import TestClient
    from app.main import app

    c = TestClient(app)
    cfg = c.get("/api/v1/simulator/config").json()
    assert cfg["model_loaded"] is True and 0 <= cfg["baseline_score"] <= 1
    keys = [i["key"] for i in cfg["inputs"]]
    assert set(keys) == {"fire_count", "precip_mm", "soil_moisture", "temp_max_c", "wind_speed_kmh",
                         "bright_ti4", "bright_ti5", "max_frp"}
    spans = [i["effect"]["span"] for i in cfg["inputs"]]
    assert spans == sorted(spans, reverse=True)  # strongest effect first
    for i in cfg["inputs"]:
        assert i["min"] <= i["default"] <= i["max"]
        assert i["effect"]["level"] in ("strong", "some", "little", "none")
    ti4 = next(i for i in cfg["inputs"] if i["key"] == "bright_ti4")
    assert ti4["max"] <= 367  # VIIRS I4 saturation


def test_predict_rejects_impossible_satellite_readings_and_flags_untrained_inputs(scored):
    from fastapi.testclient import TestClient
    from app.main import app

    c = TestClient(app)
    assert c.post("/api/v1/predict", json={"bright_ti4": 330, "bright_ti5": 335}).status_code == 422
    assert c.post("/api/v1/predict", json={"bright_ti4": 410, "bright_ti5": 300}).status_code == 422
    ok = c.post("/api/v1/predict", json={"bright_ti4": 340, "bright_ti5": 300})
    assert ok.status_code == 200 and isinstance(ok.json()["outside_training"], list)


def test_channel_alert_links_become_buttons(monkeypatch):
    from types import SimpleNamespace

    from app.services import alert_service

    fake = SimpleNamespace(public_web_url="https://preylangai.vercel.app/", telegram_bot_url="https://t.me/PreyLangBot")
    monkeypatch.setattr(alert_service, "get_settings", lambda: fake)
    old = ("🔥 <b>Alert</b>\nSome facts\n\n"
           "🗺 <b>ផែនទី / Map:</b> https://preylangai.vercel.app/map\n"
           "💬 <b>សួរ bot / Ask the bot:</b> https://t.me/PreyLangBot\n")
    text, buttons = alert_service.links_to_buttons(old)
    assert "http" not in text and text == "🔥 <b>Alert</b>\nSome facts"
    assert buttons == [("🗺 មើលផែនទី / Open the map", "https://preylangai.vercel.app/map"),
                       ("💬 សួរ bot / Chat with the bot", "https://t.me/PreyLangBot?start=channel")]
    assert alert_service.alert_buttons(chat=False) == buttons[:1]  # in the bot's own chat: map only
    # Text that merely mentions a link mid-sentence is kept.
    assert alert_service.links_to_buttons("See https://x.org today")[0] == "See https://x.org today"
