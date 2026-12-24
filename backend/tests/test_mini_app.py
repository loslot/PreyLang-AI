"""Telegram Mini App: sign-in, lessons, quiz, chat, observations, notifications, admin."""

import hashlib
import hmac
import io
import json
import time
from datetime import timedelta
from urllib.parse import urlencode

import pytest
from PIL import Image

from app.config import get_settings
from app.database import SessionLocal
from app.models import ImportRun, MiniObservation, MiniUser, TelegramSubscriber
from app.security import utcnow
from app.services import mini_chat_service as chat
from tests.conftest import new_client

BASE = "/api/v1/mini"
ADMIN = "/api/v1/admin/mini"


def init_data(uid=501, token="test-token", age=0, **extra) -> str:
    data = {"auth_date": str(int(time.time()) - age), "query_id": "q",
            "user": json.dumps({"id": uid, "first_name": "សុវណ្ណ", "last_name": "Test", **extra}, ensure_ascii=False)}
    check = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    return urlencode({**data, "hash": hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()})


def tg(uid=501, **kw):
    return {"Authorization": f"tma {init_data(uid, **kw)}"}


@pytest.fixture
def app_client(client):  # `client` starts the app (tables + first content)
    return new_client()


def form(**kw):
    return {"province": "Kratie", "district": "Sambour", "place": "near the river", "kind": "smoke",
            "description": "Grey smoke behind the hill", "observed_at": utcnow().isoformat(), **kw}


def test_sign_in_only_with_valid_telegram_data(app_client):
    get = lambda h: app_client.get(f"{BASE}/me", headers=h).status_code  # noqa: E731
    assert get(tg()) == 200
    assert get({}) == 401
    assert get(tg(token="other-token")) == 401
    assert get(tg(age=25 * 3600)) == 401
    assert get({"Authorization": f"tma {init_data().replace('501', '502')}"}) == 401
    assert get({"Authorization": f"tma {init_data()}&user=%7B%22id%22%3A9%7D"}) == 401
    assert get({"Authorization": "tma dev"}) == 401


def test_dev_login_never_in_production(app_client, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "mini_dev_login", True)
    assert app_client.get(f"{BASE}/me", headers={"Authorization": "tma dev"}).status_code == 200
    monkeypatch.setattr(s, "environment", "production")
    assert app_client.get(f"{BASE}/me", headers={"Authorization": "tma dev"}).status_code == 401


def test_lessons_bilingual_and_progress(app_client):
    lessons = app_client.get(f"{BASE}/lessons").json()
    assert len(lessons) >= 7
    for les in lessons:
        assert chat.detect_lang(les["content"]["km"]) == "km" and les["content"]["en"].isascii() or "°" in les["content"]["en"]
        count = lambda t: [line[:2] for line in t.splitlines() if line[:2] in ("##", "- ", "! ")]  # noqa: E731
        assert count(les["content"]["km"]) == count(les["content"]["en"]), les["slug"]
    h = tg(510)
    for _ in range(2):
        me = app_client.post(f"{BASE}/lessons/wildfire-safety/complete", headers=h).json()
    assert me["completed_lessons"] == ["wildfire-safety"]
    assert app_client.post(f"{BASE}/lessons/wildfire-safety/complete").status_code == 401
    assert app_client.post(f"{BASE}/lessons/nope/complete", headers=h).status_code == 404


def test_quiz_hides_answers_and_scores_on_server(app_client):
    qs = app_client.get(f"{BASE}/quiz").json()
    assert "correct_index" not in json.dumps(qs) and all(3 <= len(q["options"]["km"]) <= 4 for q in qs)
    right = {q["id"]: app_client.post(f"{BASE}/quiz/check", json={"question_id": q["id"], "choice": 0}).json()["correct_index"] for q in qs}
    h = tg(511)
    r = app_client.post(f"{BASE}/quiz/submit", json={"answers": right}, headers=h).json()
    assert r == {"score": len(qs), "total": len(qs), "saved": True}
    assert app_client.post(f"{BASE}/quiz/submit", json={"answers": right}).json()["saved"] is False
    right.popitem()
    assert app_client.post(f"{BASE}/quiz/submit", json={"answers": right}, headers=h).status_code == 422
    assert len(app_client.get(f"{BASE}/me", headers=h).json()["quiz_results"]) == 1


def test_observation_is_private_and_unverified(app_client, client):
    img = Image.new("RGB", (40, 30), "red")
    exif = Image.Exif()
    exif[0x8825] = {1: "N"}
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    h = tg(520)
    r = app_client.post(f"{BASE}/observations", headers=h, files={"photo": ("a.jpg", buf.getvalue(), "image/jpeg")},
                        data=form(latitude="12.5", longitude="106"))
    assert r.status_code == 201, r.text
    o = r.json()
    assert o["status"] == "unverified" and o["latitude"] is None and o["has_photo"]  # no consent, no location
    url = f"{BASE}/observations/{o['id']}/photo"
    photo = app_client.get(url, headers=h)
    assert photo.status_code == 200 and not Image.open(io.BytesIO(photo.content)).getexif()
    assert app_client.get(url, headers=tg(521)).status_code == 404
    assert app_client.get(f"{BASE}/observations", headers=tg(521)).json() == []
    assert app_client.get(f"{BASE}/observations").status_code == 401
    ok = app_client.post(f"{BASE}/observations", headers=h, data=form(gps_consent="true", latitude="12.5", longitude="106")).json()
    assert ok["latitude"] == 12.5

    # admin review, shown to the author; visitors and Telegram users can not use admin routes
    assert app_client.get(f"{ADMIN}/observations", headers=h).status_code in (401, 403)
    assert any(x["id"] == o["id"] for x in client.get(f"{ADMIN}/observations").json())
    assert client.put(f"{ADMIN}/observations/{o['id']}", json={"status": "confirmed"}).status_code == 422
    assert client.put(f"{ADMIN}/observations/{o['id']}", json={"status": "reviewed", "admin_note": "Thank you"}).status_code == 200
    mine = app_client.get(f"{BASE}/observations", headers=h).json()
    assert next(x for x in mine if x["id"] == o["id"])["admin_note"] == "Thank you"


@pytest.mark.parametrize("bad", [
    {"province": "Atlantis"}, {"kind": "party"}, {"description": "short"}, {"place": " "},
    {"observed_at": (utcnow() + timedelta(days=1)).isoformat()}, {"observed_at": (utcnow() - timedelta(days=40)).isoformat()},
    {"observed_at": "2026-01-01T10:00"}, {"gps_consent": "true", "latitude": "48", "longitude": "2"}, {"gps_consent": "true"},
])
def test_observation_validation(app_client, bad):
    assert app_client.post(f"{BASE}/observations", headers=tg(522), data=form(**bad)).status_code == 422


def test_observation_limits(app_client, monkeypatch):
    h = tg(523)
    for _ in range(10):
        assert app_client.post(f"{BASE}/observations", headers=h, data=form()).status_code == 201
    assert app_client.post(f"{BASE}/observations", headers=h, data=form()).status_code == 429
    monkeypatch.setattr(get_settings(), "rate_limit_enabled", True)
    codes = [app_client.post(f"{BASE}/chat", headers=tg(524), json={"message": "hello"}).status_code for _ in range(13)]
    assert codes == [200] * 12 + [429]


def test_notifications_reach_the_real_subscriber_list(app_client):
    h = tg(530)
    put = lambda **b: app_client.put(f"{BASE}/notifications", headers=h, json=b)  # noqa: E731

    def subs():
        with SessionLocal() as db:
            return db.query(TelegramSubscriber).filter_by(telegram_user_id="530").one().subscriptions

    assert put(enabled=True).status_code == 422
    assert put(enabled=True, province="Kratie", language="en").json()["enabled"] is True
    assert subs() == ["Kratie"]
    put(enabled=True, province="Kampot")
    assert subs() == ["Kampot"]
    put(enabled=False)
    assert subs() == []


def test_delete_everything(app_client):
    h = tg(540)
    app_client.post(f"{BASE}/lessons/wildfire-safety/complete", headers=h)
    app_client.post(f"{BASE}/observations", headers=h, data=form())
    app_client.put(f"{BASE}/notifications", headers=h, json={"enabled": True, "province": "Kep"})
    assert app_client.delete(f"{BASE}/me", headers=h).status_code == 204
    with SessionLocal() as db:
        assert not db.query(MiniUser).filter_by(telegram_id="540").first()
        assert not db.query(TelegramSubscriber).filter_by(telegram_user_id="540").first()
        ids = {i for (i,) in db.query(MiniUser.id)}
        assert all(o.user_id in ids for o in db.query(MiniObservation))


def test_admin_edits_content(app_client, client):
    les = client.get(f"{ADMIN}/lessons").json()[0]
    body = {"slug": les["slug"], "category": les["category"], "icon": les["icon"], "title_en": "New title", "title_km": les["title"]["km"],
            "content_en": les["content"]["en"], "content_km": les["content"]["km"], "sort": les["sort"], "published": True}
    assert client.put(f"{ADMIN}/lessons/{les['id']}", json=body).status_code == 200
    assert app_client.get(f"{BASE}/lessons").json()[0]["title"]["en"] == "New title"
    new = client.post(f"{ADMIN}/lessons", json={**body, "slug": "extra", "published": False})
    assert new.status_code == 201 and "extra" not in [x["slug"] for x in app_client.get(f"{BASE}/lessons").json()]
    assert client.post(f"{ADMIN}/lessons", json=body).status_code == 409
    assert client.delete(f"{ADMIN}/lessons/{new.json()['id']}").status_code == 204
    q = client.get(f"{ADMIN}/questions").json()[0]
    assert client.put(f"{ADMIN}/questions/{q['id']}", json={**q, "options_km": q["options_km"][:3]}).status_code == 422
    assert client.put(f"{ADMIN}/questions/{q['id']}", json=q).status_code == 200
    assert app_client.post(f"{ADMIN}/questions", json=q).status_code in (401, 403)
    assert client.get(f"{ADMIN}/stats").json()["users"] > 0


# --------------------------------------------------------------------------- chat


def test_find_place():
    assert chat.find_place("Are there fires in Kratie?") == ("Kratie", None)
    assert chat.find_place("តើមានភ្លើងនៅខេត្តមណ្ឌលគិរីទេ?") == ("Mondulkiri", None)
    assert chat.find_place("how do I keep the forest clean") == (None, None)
    assert chat.find_place("fires in Prey Lang today")[1] == "Prey Lang Wildlife Sanctuary"
    assert chat.find_place("ភ្លើងនៅព្រៃឡង់")[1] == "Prey Lang Wildlife Sanctuary"


def ask(c, message, **kw):
    r = c.post(f"{BASE}/chat", json={"message": message, **kw})
    assert r.status_code == 200, r.text
    return r.json()


def test_chat_without_ai_key(app_client):
    assert ask(app_client, "How many fires are there today?")["source"] == "data"
    r = ask(app_client, "តើត្រូវបង្ការភ្លើងដូចម្តេច?")
    assert (r["source"], r["lesson"], r["language"]) == ("lesson", "wildfire-prevention", "km")
    assert ask(app_client, "Who wrote Romeo and Juliet?")["source"] == "unavailable"
    r = ask(app_client, "There is a fire near my house")
    assert r["emergency"] is True and r["lesson"] == "wildfire-safety" and "Move away" in r["reply"]
    assert ask(app_client, "What causes wildfires?")["emergency"] is False


def test_chat_data_is_honest(app_client):
    """No import: unknown, not zero. Old import: marked as old."""
    with SessionLocal() as db:
        runs = [(r.id, r.status) for r in db.query(ImportRun)]
        db.query(ImportRun).update({"status": "hidden"})
        db.commit()
    oid = None
    try:
        assert "no satellite data" in ask(app_client, "Any fires today?")["reply"]
        with SessionLocal() as db:
            old = ImportRun(trigger="test", source="test", status="ok", started_at=utcnow() - timedelta(days=3), finished_at=utcnow() - timedelta(days=3))
            db.add(old)
            db.commit()
            oid = old.id
        assert "This data is old" in ask(app_client, "Any fires today?")["reply"]
        assert "ចាស់" in ask(app_client, "តើថ្ងៃនេះមានភ្លើងទេ?")["reply"]
    finally:
        with SessionLocal() as db:
            db.query(ImportRun).filter_by(id=oid).delete()
            for i, st in runs:
                db.query(ImportRun).filter_by(id=i).update({"status": st})
            db.commit()


def test_chat_with_ai(app_client, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "k")
    seen = {}

    def fake(question, history, lang, facts, lessons):
        seen.update(question=question, history=history, facts=facts, lessons=lessons)
        return seen["answer"]

    monkeypatch.setattr(chat, "_call_gemini", fake)
    seen["answer"] = "William Shakespeare wrote it in 1597."
    r = ask(app_client, "Who wrote Romeo and Juliet?", history=[{"role": "bot", "text": "hi"}, {"role": "user", "text": "a"}])
    assert r["source"] == "ai" and seen["facts"] is None and seen["history"][0]["role"] == "user" and "118" in seen["lessons"]
    seen["answer"] = "There are 98765 fires in Cambodia today."  # invented number
    r = ask(app_client, "How many fires today?")
    assert r["source"] == "data" and "98765" not in r["reply"]
    seen["answer"] = "Do not worry, you are safe."
    assert ask(app_client, "Is smoke dangerous?")["source"] == "lesson"


def test_ai_can_not_name_a_province_outside_the_facts():
    facts = {"place": "Kratie"}
    assert chat._other_province("Fires in Kratie", facts) is None
    assert chat._other_province("Fires in Pursat", facts) == "Pursat"
    assert chat._other_province("ភ្លើងនៅកំពត", facts) == "Kampot"
    assert chat._other_province("We kept looking", facts) is None


def test_gemini_request_shape(monkeypatch):
    """The real google-genai types are built; only the network call is replaced."""
    from google import genai

    seen = {}

    class Models:
        def generate_content(self, **kw):
            seen.update(kw)
            return type("R", (), {"text": " **Hello** "})()

    monkeypatch.setattr(genai, "Client", lambda api_key: type("C", (), {"models": Models()})())
    out = chat._call_gemini("Question?", [{"role": "user", "text": "a"}, {"role": "bot", "text": "b"}], "km", {"n": 1}, "LESSON")
    assert out == "Hello" and [c.role for c in seen["contents"]] == ["user", "model", "user"]
    assert "Khmer" in seen["config"].system_instruction and "LESSON" in seen["config"].system_instruction


def test_private_details_removed_before_ai():
    out = chat.scrub_long("call me 012 345 678 or a@b.com " + "word " * 100)
    assert "345" not in out and "a@b.com" not in out and out.count("word") == 100


def test_start_button_only_with_https(monkeypatch):
    from app.services.telegram_bot_service import _msg_start

    assert not any("web_app" in b for row in _msg_start("en")[1]["inline_keyboard"] for b in row)
    monkeypatch.setattr(get_settings(), "public_web_url", "https://example.org/")
    assert _msg_start("en")[1]["inline_keyboard"][0][0]["web_app"]["url"] == "https://example.org/mini"


def test_quiz_has_twenty_bilingual_questions(app_client):
    qs = app_client.get(f"{BASE}/quiz").json()
    assert len(qs) >= 20
    assert all(q["question"]["km"] and q["question"]["en"] and len(q["options"]["km"]) == len(q["options"]["en"]) for q in qs)


def test_quiz_read_aloud_is_made_once(app_client, monkeypatch):
    from app.services import mini_audio

    calls = []

    async def fake(text, voice):
        calls.append((text, voice))
        return b"ID3-fake-mp3"

    monkeypatch.setattr(mini_audio, "_synthesize", fake)
    qid = app_client.get(f"{BASE}/quiz").json()[0]["id"]
    r = app_client.get(f"{BASE}/quiz/{qid}/audio?lang=km")
    pieces = len(calls)  # one request per sentence, joined into one MP3
    assert r.status_code == 200 and r.headers["content-type"] == "audio/mpeg" and r.content == b"ID3-fake-mp3" * pieces
    assert pieces > 1 and all(v == "km-KH-SreymomNeural" for _, v in calls) and "ក៖" in " ".join(t for t, _ in calls)
    assert app_client.get(f"{BASE}/quiz/{qid}/audio?lang=km").content == r.content
    assert len(calls) == pieces  # cached after the first play

    app_client.get(f"{BASE}/quiz/{qid}/audio?lang=en&part=answer")
    assert calls[pieces][1] == "en-US-JennyNeural" and calls[pieces][0].startswith("The right answer is")
    assert app_client.get(f"{BASE}/quiz/999999/audio").status_code == 404
    assert app_client.get(f"{BASE}/quiz/{qid}/audio?lang=fr").status_code == 422

    async def broken(text, voice):
        raise OSError("offline")

    monkeypatch.setattr(mini_audio, "_synthesize", broken)
    assert app_client.get(f"{BASE}/quiz/{qid}/audio?lang=en&part=question").status_code == 503


def test_robot_speaks_screen_lines(app_client, monkeypatch):
    from app.services import mini_audio

    calls = []

    async def fake(text, voice):
        calls.append((text, voice))
        return b"mp3"

    monkeypatch.setattr(mini_audio, "_synthesize", fake)
    r = app_client.post(f"{BASE}/speech", json={"text": "សួស្តី! 👋 សូមស្វាគមន៍មកកាន់ PreyLang AI។", "lang": "km"})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/mpeg"
    spoken = " ".join(t for t, _ in calls)
    assert "👋" not in spoken and "ព្រៃឡង់ អេអាយ" in spoken and calls[0][1] == "km-KH-SreymomNeural"
    n = len(calls)
    assert app_client.post(f"{BASE}/speech", json={"text": "សួស្តី! 👋 សូមស្វាគមន៍មកកាន់ PreyLang AI។", "lang": "km"}).content == r.content
    assert len(calls) == n  # saved: the voice service is asked only once

    assert app_client.post(f"{BASE}/speech", json={"text": "Hello", "lang": "fr"}).status_code == 422
    assert app_client.post(f"{BASE}/speech", json={"text": "🔥 👋", "lang": "en"}).status_code == 422
    assert app_client.post(f"{BASE}/speech", json={"text": "x" * 3001, "lang": "en"}).status_code == 422


def test_first_screen_lines_are_ready_to_record():
    from app.services import mini_audio

    lines = mini_audio.screen_lines()
    assert len(lines) >= 10 and {lang for _, lang in lines} == {"km", "en"}
    assert all(text and "👋" not in text for text, _ in lines)
    assert any("ព្រៃឡង់ អេអាយ" in text for text, lang in lines if lang == "km")


def test_read_aloud_retries_a_dropped_connection(monkeypatch):
    import asyncio

    from app.services import mini_audio

    tries = []

    async def flaky(text, voice):
        tries.append(1)
        if len(tries) < 3:
            raise ConnectionError("closed before audio")
        return b"mp3"

    monkeypatch.setattr(mini_audio, "_synthesize", flaky)
    assert asyncio.run(mini_audio._synthesize_with_retry("hi", "en-US-JennyNeural")) == b"mp3" and len(tries) == 3
