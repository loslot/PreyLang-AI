import pytest
"""Subscriber report -> AI check (Gemini + XGBoost) -> ranger team -> ranger reports back, plus the bells."""
from datetime import date, datetime, timezone
from unittest.mock import AsyncMock, patch

from app.database import SessionLocal
from app.models import Alert, Incident, MiniObservation, MiniUser, Team
from app.services import report_lifecycle


def _report(lat=12.5, lon=105.1, **kw):
    with SessionLocal() as db:
        u = db.query(MiniUser).filter_by(telegram_id="9901").first() or MiniUser(telegram_id="9901", name="Sok")
        db.add(u)
        db.flush()
        o = MiniObservation(user_id=u.id, province="Kampong Thom", district="Sandan", place="near the road", kind="smoke",
                            description="Thick smoke over the forest", observed_at=datetime.now(timezone.utc),
                            latitude=lat, longitude=lon, status="unverified", **kw)
        db.add(o)
        db.commit()
        return o.id


def _scored_fire_nearby():
    with SessionLocal() as db:
        db.add(Incident(incident_date=datetime.now(timezone.utc).date(), latitude=12.52, longitude=105.12,
                        detection_count=3, max_frp=20.0, total_frp=40.0, max_score=0.86, risk_level="CRITICAL",
                        satellites="N20"))
        db.commit()


def test_analyze_combines_gemini_and_model_and_admin_dispatches(client):
    _scored_fire_nearby()
    oid = _report(photo_filename="x.jpg")
    gemini = {"is_wildfire": True, "incident_type": "smoke", "severity": "medium", "confidence": 0.9,
              "summary_km": "មានផ្សែងក្រាស់។", "summary_en": "Thick smoke."}
    with patch.object(report_lifecycle, "_gemini", new=AsyncMock(return_value=gemini)), \
            patch("pathlib.Path.read_bytes", return_value=b"jpg"), patch("pathlib.Path.exists", return_value=True):
        out = client.post(f"/api/v1/admin/mini/observations/{oid}/analyze").json()
    assert out["ai_result"]["verdict"] == "true"
    assert out["severity"] == "critical" and out["risk_pct"] == 86  # model says critical nearby -> higher wins
    with SessionLocal() as db:
        db.add(Team(name="Lifecycle team", leader="L", base_area="x", phone="012", telegram_chat_id="-1001234567890",
                    base_lat=12.6, base_lon=105.2, active=True))
        db.commit()
    with patch("app.services.dispatch_service.send_telegram", new=AsyncMock(return_value="1")):
        sent = client.post(f"/api/v1/admin/mini/observations/{oid}/dispatch", json={}).json()
    assert sent["incident_id"] and sent["status"] == "reviewed"
    with SessionLocal() as db:
        inc = db.get(Incident, sent["incident_id"])
        assert inc.status == "assigned" and inc.risk_level == "CRITICAL" and inc.ranger_token
        token = inc.ranger_token
    # The ranger dictates the note; Gemini types it.
    with patch.object(report_lifecycle, "transcribe", new=AsyncMock(return_value="ភ្លើងត្រូវបានពន្លត់ហើយ")):
        r = client.post(f"/api/v1/ranger/{token}/transcribe", files={"audio": ("note.webm", b"123", "audio/webm")})
    assert r.json()["text"] == "ភ្លើងត្រូវបានពន្លត់ហើយ"
    assert client.post(f"/api/v1/ranger/{token}/transcribe", files={"audio": ("a.txt", b"1", "text/plain")}).status_code == 415
    bell = client.get("/api/v1/admin/notifications").json()
    assert "user_reports" in bell and "ranger_reports" in bell


def test_false_report_and_no_gps_cannot_go_to_rangers(client):
    oid = _report(lat=None, lon=None, photo_filename="x.jpg")
    with patch.object(report_lifecycle, "_gemini", new=AsyncMock(return_value={
            "is_wildfire": False, "incident_type": "false_alarm", "severity": "none", "confidence": 0.9,
            "summary_km": "ជាភ្លើងដុតសំរាម។", "summary_en": "A rubbish fire."})), \
            patch("pathlib.Path.read_bytes", return_value=b"jpg"), patch("pathlib.Path.exists", return_value=True):
        out = client.post(f"/api/v1/admin/mini/observations/{oid}/analyze").json()
    assert out["ai_result"]["verdict"] == "false" and out["severity"] == "none"
    r = client.post(f"/api/v1/admin/mini/observations/{oid}/dispatch", json={})
    assert r.status_code == 422 and "GPS" in r.json()["detail"]
    with SessionLocal() as db:
        db.query(MiniObservation).filter(MiniObservation.id == oid).delete()
        db.commit()


def test_public_bell_lists_only_sent_channel_alerts(client):
    with SessionLocal() as db:
        db.add(Alert(kind="early_warning", status="sent", sent_at=datetime.now(timezone.utc), summary_km="ព្រមាន",
                     summary_en="Warning", message_text="x", writer="template", bulletin_date=date.today(),
                     facts={"forecast_date": "2031-01-02", "areas": [{"risk_level": "CRITICAL"}, {"risk_level": "HIGH"}]}))
        db.add(Alert(kind="early_warning", status="draft", summary_km="d", summary_en="d", message_text="x", writer="t"))
        db.commit()
    feed = client.get("/api/v1/public/alerts-feed").json()
    assert all(a["kind"] in ("early_warning", "urgent", "daily") for a in feed)
    assert any(a["top_level"] == "CRITICAL" and a["forecast_date"] == "2031-01-02" for a in feed)
    assert not any(a["summary_en"] == "d" for a in feed)


def test_freshness_old_photo_is_never_sent_to_rangers():
    from datetime import datetime, timedelta, timezone
    from types import SimpleNamespace
    from app.services.report_lifecycle import freshness

    now = datetime.now(timezone.utc)
    o = SimpleNamespace(created_at=now, media_taken_at=now - timedelta(days=30), media_date_source="exif")
    assert freshness(o, None)["status"] == "old"
    o.media_taken_at = now - timedelta(hours=1)
    assert freshness(o, {"looks_recent": "old"})["status"] == "recent"  # the file's own date wins
    o.media_taken_at = None
    assert freshness(o, {"looks_recent": "old"})["status"] == "old"
    assert freshness(o, {"looks_recent": "unclear"})["status"] == "unknown"


def test_bot_only_keeps_wildfire_media(monkeypatch, tmp_path):
    import asyncio
    import io
    from PIL import Image
    from app.database import SessionLocal
    from app.models import MiniObservation
    from app.services import report_lifecycle, report_service, telegram_bot_service as bot

    buf = io.BytesIO()
    Image.new("RGB", (8, 8), "red").save(buf, "JPEG")
    monkeypatch.setattr(report_service, "upload_dir", lambda: tmp_path)

    class FakeResp:
        status_code = 200
        content = buf.getvalue()
        def json(self):
            return {"ok": True, "result": {"file_path": "photos/x.jpg"}}
        def raise_for_status(self):
            pass

    class FakeClient:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): pass
        async def get(self, *a, **k): return FakeResp()

    monkeypatch.setattr(bot.httpx, "AsyncClient", FakeClient)
    msg = {"photo": [{"file_id": "f", "file_size": 10}], "from": {"first_name": "A"}, "caption": "fire"}

    for is_fire, kept in ((False, 0), (True, 1)):
        async def fake_gemini(*a, **k):
            return {"is_wildfire": is_fire, "incident_type": "wildfire" if is_fire else "false_alarm", "severity": "medium" if is_fire else "none",
                    "confidence": 0.9, "summary_km": "", "summary_en": "", "looks_recent": "recent", "visible_date": ""}
        monkeypatch.setattr(report_lifecycle, "_gemini", fake_gemini)
        with SessionLocal() as db:
            before = db.query(MiniObservation).count()
            out = asyncio.run(bot._subscriber_media_report(db, msg, "777", "777", "en", "f", "image/jpeg", False))
            assert db.query(MiniObservation).count() - before == kept
        assert ("not sent to the admin" in out["text"]) == (not is_fire)


def test_bot_report_flow_steps(monkeypatch):
    import asyncio
    from app.database import SessionLocal
    from app.services import bot_report_flow as flow, telegram_bot_service as bot
    from app.services.geography_service import children

    prov = children("")
    if not prov:
        pytest.skip("gazetteer not bundled")
    dist = children(prov[0]["code"])[0]
    with SessionLocal() as db:
        out = asyncio.run(bot.handle_update(db, {"callback_query": {"id": "q", "from": {"id": 55}, "data": "cmd:report",
                                                                     "message": {"chat": {"id": 55}}}}))
        assert "rep:u:" in str(out["reply_markup"]) and "rep:loc" in str(out["reply_markup"])
        out = flow.on_callback(db, "55", "en", "rep:u:")
        assert prov[0]["en"] in str(out["reply_markup"])
        out = flow.on_callback(db, "55", "en", f"rep:ok:{dist['code']}")  # province + district, then skip
        assert "When did you see" in out["text"] and dist["en"] in out["text"]
        assert "valid" in flow.on_text(db, "55", "31/02 10:00")["text"]
        out = flow.on_callback(db, "55", "en", "rep:t:1")
        assert "Step 3/3" in out["text"]
        d = flow.get_draft(db, "55")
        assert d.step == "media" and d.data["names"]["district"]["en"] == dist["en"]
        # GPS path
        flow.start(db, "56", "km")
        out = asyncio.run(bot.handle_update(db, {"message": {"from": {"id": 56}, "chat": {"id": 56, "type": "private"},
                                                              "location": {"latitude": 12.5, "longitude": 105.1}}}))
        assert "GPS 12.50000" in out["text"] and out["pre"]["reply_markup"] == {"remove_keyboard": True}
        assert flow.on_callback(db, "56", "km", "rep:x")["text"].startswith("❌")
        assert flow.get_draft(db, "56") is None


def test_voice_mime_accepts_phone_recorder_names():
    from app.routers.ranger import _voice_mime

    assert _voice_mime("audio/webm;codecs=opus", "note.webm") == "audio/webm"
    assert _voice_mime("audio/x-m4a", "Recording 1.m4a") == "audio/mp4"
    assert _voice_mime("audio/m4a", None) == "audio/mp4"
    assert _voice_mime("", "voice.m4a") == "audio/mp4"
    assert _voice_mime("application/octet-stream", "rec.mp3") == "audio/mpeg"
    assert _voice_mime("audio/x-wav", "a.wav") == "audio/wav"
    assert _voice_mime("image/png", "x.png") is None
    assert _voice_mime(None, None) is None
