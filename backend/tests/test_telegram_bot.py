"""Tests for the Telegram news bot, broadcasts, fact validation, privacy, and public Excel export."""

from unittest.mock import AsyncMock, patch

from app.config import get_settings
from app.database import SessionLocal
from app.models import TelegramQuestionLog, TelegramSubscriber
from app.services.telegram_bot_service import _RATE_BUCKETS, scrub_text, validate_bot_reply


def _post_update(client, update, secret="sec-123"):
    with patch("app.routers.telegram.dispatch_telegram_action", new=AsyncMock()):
        return client.post(
            "/api/v1/telegram/webhook",
            json=update,
            headers={"X-Telegram-Bot-Api-Secret-Token": secret} if secret is not None else {},
        )


def test_webhook_secret_validation(client):
    settings = get_settings()
    orig = settings.telegram_webhook_secret
    try:
        settings.telegram_webhook_secret = ""
        r503 = client.post("/api/v1/telegram/webhook", json={})
        assert r503.status_code == 503

        settings.telegram_webhook_secret = "my-secret"
        r403 = client.post(
            "/api/v1/telegram/webhook",
            json={},
            headers={"X-Telegram-Bot-Api-Secret-Token": "wrong"},
        )
        assert r403.status_code == 403

        r200 = _post_update(client, {"update_id": 1}, secret="my-secret")
        assert r200.status_code == 200
    finally:
        settings.telegram_webhook_secret = orig


def test_bot_commands_privacy_and_delete(client):
    settings = get_settings()
    orig_secret = settings.telegram_webhook_secret
    settings.telegram_webhook_secret = "sec-123"
    _RATE_BUCKETS.clear()
    try:
        uid = 99887766
        # /start creates subscriber with language km
        r = _post_update(client, {"message": {"from": {"id": uid}, "chat": {"id": uid, "type": "private"}, "text": "/start"}})
        assert r.status_code == 200

        # Callback switches to English
        r = _post_update(client, {"callback_query": {"id": "cb1", "from": {"id": uid}, "message": {"chat": {"id": uid}}, "data": "lang:en"}})
        assert r.status_code == 200

        # /subscribe Mondulkiri
        r = _post_update(client, {"message": {"from": {"id": uid}, "chat": {"id": uid, "type": "private"}, "text": "/subscribe Mondulkiri"}})
        assert r.status_code == 200

        # /near location share (coordinates must NEVER be stored anywhere in DB)
        r = _post_update(
            client,
            {"message": {"from": {"id": uid}, "chat": {"id": uid, "type": "private"}, "location": {"latitude": 12.91234, "longitude": 107.12345}}},
        )
        assert r.status_code == 200

        with SessionLocal() as db:
            sub = db.query(TelegramSubscriber).filter(TelegramSubscriber.telegram_user_id == str(uid)).first()
            assert sub is not None
            assert sub.language == "en"
            assert "Mondulkiri" in (sub.subscriptions or [])
            logs = db.query(TelegramQuestionLog).all()
            assert not any("12.91234" in l.question_text or "107.12345" in l.question_text for l in logs)

        # /today, /about, /safety, /help
        for cmd in ("/today", "/about", "/safety", "/help", "/province Mondulkiri", "/area Prey Lang", "/unsubscribe"):
            r = _post_update(client, {"message": {"from": {"id": uid}, "chat": {"id": uid, "type": "private"}, "text": cmd}})
            assert r.status_code == 200

        # /delete removes subscriber row
        r = _post_update(client, {"message": {"from": {"id": uid}, "chat": {"id": uid, "type": "private"}, "text": "/delete"}})
        assert r.status_code == 200
        with SessionLocal() as db:
            assert db.query(TelegramSubscriber).filter(TelegramSubscriber.telegram_user_id == str(uid)).first() is None
    finally:
        settings.telegram_webhook_secret = orig_secret


def test_bot_fact_validation_rejects_hallucinations():
    facts = {
        "place": "Mondulkiri",
        "detections_24h": 42,
        "detections_7d": 120,
        "n20_24h": 22,
        "n21_24h": 20,
        "top_provinces": ["Mondulkiri"],
        "top_areas": ["Phnom Prich"],
    }
    ok, reason = validate_bot_reply(
        "🛰️ NASA detected 42 fires in Mondulkiri in the last 24 h (NOAA-20: 22, NOAA-21: 20). Sources: NASA FIRMS (NOAA-20/21), Open-Meteo, ODC.",
        facts,
    )
    assert ok, reason

    # Hallucinated number 999
    ok2, r2 = validate_bot_reply("There were 999 fires in Mondulkiri.", facts)
    assert not ok2 and "unexpected_numbers" in r2

    # Forbidden "is safe" claim
    ok3, r3 = validate_bot_reply("Mondulkiri is safe right now.", facts)
    assert not ok3 and r3 == "forbidden_phrase"

    # Unmentioned province
    ok4, r4 = validate_bot_reply("There were 42 fires in Siem Reap.", facts)
    assert not ok4 and "unexpected_place" in r4


def test_anonymous_question_log_scrubs_common_identifiers():
    scrubbed = scrub_text("Fire near 12.91234, 107.12345? contact me@example.org or https://example.org/profile")
    assert "12.91234" not in scrubbed
    assert "me@example.org" not in scrubbed
    assert "https://example.org" not in scrubbed


def test_admin_daily_bulletin_and_telegram_status(client):
    r = client.post("/api/v1/admin/alerts/daily")
    assert r.status_code == 201
    data = r.json()
    assert data["status"] == "draft"
    assert data["kind"] == "daily"
    assert "NASA FIRMS (NOAA-20/21), Open-Meteo, ODC" in data["message_text"]

    # Clean up test draft
    client.post(f"/api/v1/admin/alerts/{data['id']}/discard")

    st = client.get("/api/v1/admin/telegram/status")
    assert st.status_code == 200
    body = st.json()
    assert "subscriber_count" in body
    assert "recent_questions" in body
    assert "failed_replies" in body

    tr = client.get("/api/v1/admin/telegram/tracking")
    assert tr.status_code == 200
    tb = tr.json()
    assert tb["subscribers"]["total"] == body["subscriber_count"]
    assert len(tb["subscribers"]["growth_30d"]) == 30
    assert "groups" in tb["ranger_groups"]


def test_public_excel_export(client):
    r = client.get("/api/v1/public/export.xlsx?hours=168")
    assert r.status_code == 200
    assert "spreadsheetml" in r.headers["content-type"]
    assert r.content[:2] == b"PK"  # valid .xlsx zip header


def test_menu_buttons_run_commands(client):
    import asyncio

    from app.services.telegram_bot_service import _MENU, _known_places, _msg_start, handle_update

    _RATE_BUCKETS.clear()
    uid = 55443322

    def tap(data):
        update = {"callback_query": {"id": "cb1", "from": {"id": uid}, "data": data,
                                     "message": {"chat": {"id": uid, "type": "private"}}}}
        with SessionLocal() as db:
            return asyncio.run(handle_update(db, update))

    # Every button fits Telegram's 64-byte callback limit and is two per row.
    rows = _msg_start("en")[1]["inline_keyboard"]
    assert all(len(b["callback_data"].encode()) <= 64 for row in rows for b in row if "callback_data" in b)
    assert all(len(row) in (1, 2) for row in _MENU)  # 📸 Report a fire is a full-width row

    today = tap("cmd:today")
    assert today["method"] == "sendMessage" and today["callback_query_id"] == "cb1"
    assert today["reply_markup"]["inline_keyboard"][0][0]["callback_data"] == "menu"

    picker = tap("cmd:province")
    first = picker["reply_markup"]["inline_keyboard"][0][0]
    assert first["callback_data"].startswith("prov:")
    assert "text" in tap(first["callback_data"])

    sub_btn = tap("cmd:subscribe")["reply_markup"]["inline_keyboard"][0][0]
    tap(sub_btn["callback_data"])
    with SessionLocal() as db:
        sub = db.query(TelegramSubscriber).filter(TelegramSubscriber.telegram_user_id == str(uid)).first()
        assert sub_btn["text"] in sub.subscriptions
    assert _known_places()["provinces"][0] == sub_btn["text"]

    # Unknown or tampered button data does nothing but close the button's spinner.
    assert tap("prov:9999") == {"callback_query_id": "cb1"}
    assert tap("cmd:delete") == {"callback_query_id": "cb1"}
    assert "Menu" in str(tap("menu")) or "ម៉ឺនុយ" in str(tap("menu")) or tap("menu")["reply_markup"]
