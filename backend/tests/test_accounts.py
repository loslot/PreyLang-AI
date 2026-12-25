"""Accounts, roles, CSRF, lockout, reset links, user dashboard privacy, admin user management, export."""

import io
import re
from datetime import timedelta

import pytest

from conftest import ADMIN_EMAIL, email_code, login, make_user, new_client, post_report

from app.database import SessionLocal
from app.models import User
from app.routers.admin_ops import safe_cell
from app.security import LOGIN_ERROR, utcnow

DAY = "2026-03-14"
PW = "correct-horse-battery"

# Every admin route (method, path). A User must get 403 and a visitor 401 on each one.
ADMIN_ROUTES = [
    ("get", "/api/v1/admin/check"),
    ("get", "/api/v1/admin/overview"),
    ("get", "/api/v1/admin/activity"),
    ("get", "/api/v1/admin/users"),
    ("post", "/api/v1/admin/users/1/block"),
    ("post", "/api/v1/admin/users/1/unblock"),
    ("get", "/api/v1/admin/teams"),
    ("post", "/api/v1/admin/teams"),
    ("put", "/api/v1/admin/teams/1"),
    ("post", "/api/v1/admin/incidents/1/assign"),
    ("post", "/api/v1/admin/incidents/1/status"),
    ("post", "/api/v1/admin/incidents/1/alerts"),
    ("get", "/api/v1/admin/alerts"),
    ("post", "/api/v1/admin/alerts/1/approve"),
    ("post", "/api/v1/admin/alerts/1/send"),
    ("post", "/api/v1/admin/alerts/1/discard"),
    ("get", "/api/v1/admin/reports"),
    ("post", "/api/v1/admin/reports/1/review"),
    ("delete", "/api/v1/admin/reports/1"),
    ("get", "/api/v1/admin/import/runs"),
    ("post", "/api/v1/admin/import/live"),
    ("post", "/api/v1/admin/import/replay"),
    ("post", "/api/v1/admin/rescore"),
    ("get", "/api/v1/admin/export/incidents.xlsx"),
    ("get", "/api/v1/incidents"),
    ("get", "/api/v1/incidents/dates"),
    ("get", "/api/v1/incidents/1"),
    ("get", "/api/v1/hotspots"),
    ("get", "/api/v1/reports/1/photo"),
    ("post", "/api/v1/ingest/firms-csv"),
    ("post", "/api/v1/advisories/generate/1"),
]


def _area_name(i: int = 0) -> str:
    from app.services.firms_service import _load_protected_area_index

    return sorted(set(_load_protected_area_index().names))[i]


def team_body(name: str, **overrides) -> dict:
    """A complete, valid team (every field except the optional station location is required)."""
    body = {"name": name, "leader": "Team Lead", "base_area": _area_name(), "phone": "012 345 678",
            "telegram_chat_id": "-100" + str(sum(map(ord, name)) * 7919).zfill(10)}
    body.update(overrides)
    return body


def _db_team(**fields) -> int:
    """Insert a team directly (to model older, incomplete teams saved before validation existed)."""
    from app.models import Team

    with SessionLocal() as db:
        t = Team(active=True, **fields)
        db.add(t)
        db.commit()
        return t.id


def _register(c, email="user@test.org", password=PW, **extra):
    c.headers["X-Auth-Scope"] = "user"
    c.get("/api/v1/auth/csrf?scope=user")
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_user_csrf")
    # A real chain from the MEF 2025 list (the location dropdowns only offer real ones).
    address = {"village": "Ou Thum", "commune": "Banteay Neang", "district": "Mangkul Bourei", "province": "Banteay Meanchey"}
    r = c.post("/api/v1/auth/register", json={"name": "Dara", "email": email, "email_code": email_code(email), "password": password, **address, **extra})
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_user_csrf") or ""
    return r


def _import(client):
    assert client.post("/api/v1/admin/import/replay").status_code == 200


# --------------------------------------------------------------------------- register / login


def test_register_creates_user_role_only_and_ignores_role_field():
    c = new_client()
    r = _register(c, role="MANAGER", is_admin=True)
    assert r.status_code == 201, r.text
    assert r.json()["role"] == "USER" and r.json()["home"] == "/dashboard"
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == "user@test.org").one()
        assert u.role == "USER" and u.password_hash.startswith("$argon2id$")
    assert c.get("/api/v1/auth/me").json()["email"] == "user@test.org"


def test_register_rules():
    c = new_client()
    assert _register(c, password="short").status_code == 422  # under 10 characters
    assert _register(c, email="not-an-email").status_code == 422
    assert _register(c, email="Same@Test.org").status_code == 201
    assert _register(new_client(), email="same@test.org").status_code == 409


def _post(c, path, body, method="post"):
    c.headers["X-Auth-Scope"] = "user"
    c.get("/api/v1/auth/csrf?scope=user")
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_user_csrf")
    return getattr(c, method)(f"/api/v1/auth/{path}", json=body)


def _catch_mail(monkeypatch, ok=True):
    """Pretend a mailbox is configured; returns the (address, code) pairs "sent"."""
    from app.routers import auth as auth_router

    sent = []
    monkeypatch.setattr(auth_router, "_smtp_configured", lambda: True)
    monkeypatch.setattr(auth_router, "_send_code_email", lambda to, code: (sent.append((to, code)), ok)[1])
    return sent


REG = {"name": "Dara", "password": PW, "village": "Ou Thum", "commune": "Banteay Neang",
       "district": "Mangkul Bourei", "province": "Banteay Meanchey"}


def test_register_needs_the_code_sent_to_the_email(monkeypatch):
    sent, c = _catch_mail(monkeypatch), new_client()
    assert _post(c, "register", {**REG, "email": "real@test.org"}).status_code == 422  # no code at all
    assert _post(c, "register", {**REG, "email": "real@test.org", "email_code": "000000"}).status_code == 400
    assert _post(c, "email-code", {"email": "not-an-email"}).status_code == 422
    assert _post(c, "email-code", {"email": "Real@Test.org"}).status_code == 202
    assert _post(c, "email-code", {"email": "real@test.org"}).status_code == 429  # wait a minute
    (to, code), = sent
    assert to == "real@test.org" and re.fullmatch(r"[0-9]{6}", code)
    assert _post(c, "register", {**REG, "email": "fake@test.org", "email_code": code}).status_code == 400  # other address
    with SessionLocal() as db:
        assert db.query(User).filter(User.email.in_(["real@test.org", "fake@test.org"])).count() == 0
    assert _post(c, "register", {**REG, "email": "real@test.org", "email_code": code}).status_code == 201
    assert _post(new_client(), "email-code", {"email": "real@test.org"}).status_code == 409


def test_email_code_stops_after_five_wrong_tries_and_expires(monkeypatch):
    from app.models import EmailCode

    sent, c = _catch_mail(monkeypatch), new_client()
    _post(c, "email-code", {"email": "guess@test.org"})
    code = sent[0][1]
    wrong = "111111" if code != "111111" else "222222"
    for _ in range(5):
        assert _post(c, "register", {**REG, "email": "guess@test.org", "email_code": wrong}).status_code == 400
    assert _post(c, "register", {**REG, "email": "guess@test.org", "email_code": code}).status_code == 400
    code = email_code("late@test.org")
    with SessionLocal() as db:
        db.query(EmailCode).filter_by(email="late@test.org").update({"expires_at": utcnow() - timedelta(seconds=1)})
        db.commit()
    assert _post(c, "register", {**REG, "email": "late@test.org", "email_code": code}).status_code == 400


def test_email_code_send_failure_and_missing_mail_setup(monkeypatch):
    from app.config import get_settings
    from app.routers import auth as auth_router

    _catch_mail(monkeypatch, ok=False)
    c = new_client()
    assert _post(c, "email-code", {"email": "bounce@test.org"}).status_code == 502
    assert _post(c, "email-code", {"email": "bounce@test.org"}).status_code == 502  # no wait after a failure
    monkeypatch.setattr(auth_router, "_smtp_configured", lambda: False)
    monkeypatch.setattr(get_settings(), "environment", "production")
    assert _post(c, "email-code", {"email": "bounce@test.org"}).status_code == 503


def test_email_change_needs_the_password_and_the_code_sent_to_the_new_email(monkeypatch):
    sent, c = _catch_mail(monkeypatch), new_client()
    make_user("old@test.org", PW)
    make_user("taken@test.org", PW)
    assert _post(new_client(), "me/email-code", {"email": "new@test.org", "current_password": PW}).status_code == 401
    login(c, "old@test.org", PW)
    assert _post(c, "me/email-code", {"email": "new@test.org", "current_password": "wrong-password"}).status_code == 400
    assert _post(c, "me/email-code", {"email": "taken@test.org", "current_password": PW}).status_code == 409
    assert _post(c, "me/email-code", {"email": "new@test.org", "current_password": PW}).status_code == 202
    (to, code), = sent
    assert to == "new@test.org"
    change = {"name": "Changed", "email": "new@test.org", "current_password": PW}
    assert _post(c, "me", change, "patch").status_code == 400  # no code
    assert _post(new_client(), "register", {**REG, "email": "new@test.org", "email_code": code}).status_code == 400  # other purpose
    me = c.get("/api/v1/auth/me").json()
    assert (me["email"], me["name"]) == ("old@test.org", "Test")  # nothing half-saved
    r = _post(c, "me", {**change, "email_code": code}, "patch")
    assert r.status_code == 200 and (r.json()["email"], r.json()["name"]) == ("new@test.org", "Changed")
    assert login(new_client(), "new@test.org", PW).status_code == 200


def test_admin_units_list_each_level():
    c = new_client()
    provinces = c.get("/api/v1/layers/admin-units").json()
    assert provinces["available"] and provinces["level"] == "province"
    assert {"code": "01", "en": "Banteay Meanchey", "km": "បន្ទាយមានជ័យ"} in provinces["items"]
    districts = c.get("/api/v1/layers/admin-units?parent=01").json()
    assert districts["level"] == "district" and any(d["code"] == "0102" for d in districts["items"])
    assert all(d["code"].startswith("01") and len(d["code"]) == 4 for d in districts["items"])
    villages = c.get("/api/v1/layers/admin-units?parent=010201").json()
    assert villages["level"] == "village" and any(v["en"] == "Ou Thum" for v in villages["items"])
    assert c.get("/api/v1/layers/admin-units?parent=01020101").json()["items"] == []  # a village has no children
    assert c.get("/api/v1/layers/admin-units?parent=abc").status_code == 422


def test_register_location_must_come_from_the_list():
    made_up = {"village": "Test Village", "commune": "Banteay Neang", "district": "Mangkul Bourei", "province": "Banteay Meanchey"}
    assert _register(new_client(), **made_up).status_code == 422
    # Khmer names are accepted and stored in English.
    khmer = {"village": "អូរធំ", "commune": "បន្ទាយនាង", "district": "មង្គលបូរី", "province": "បន្ទាយមានជ័យ"}
    r = _register(new_client(), email="km@test.org", **khmer)
    assert r.status_code == 201, r.text
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == "km@test.org").one()
        assert (u.province, u.district, u.commune, u.village) == ("Banteay Meanchey", "Mangkul Bourei", "Banteay Neang", "Ou Thum")


def test_profile_location_update_needs_a_full_real_chain():
    c = new_client()
    assert _register(c, email="loc@test.org").status_code == 201
    assert c.patch("/api/v1/auth/me", json={"village": "Phnum"}).status_code == 422  # one field alone
    bad = {"province": "Banteay Meanchey", "district": "Mangkul Bourei", "commune": "Banteay Neang", "village": "Nowhere"}
    assert c.patch("/api/v1/auth/me", json=bad).status_code == 422
    good = {**bad, "village": "Phnum"}
    r = c.patch("/api/v1/auth/me", json=good)
    assert r.status_code == 200, r.text
    assert r.json()["village"] == "Phnum"
    assert c.patch("/api/v1/auth/me", json={"name": "Dara K"}).status_code == 200  # no location: untouched


def test_timezone_defaults_to_cambodia_and_can_be_changed():
    c = new_client()
    assert _register(c, email="tz@test.org").json()["timezone"] == "Asia/Phnom_Penh"
    assert c.patch("/api/v1/auth/me", json={"timezone": "Mars/Base"}).status_code == 422
    assert c.patch("/api/v1/auth/me", json={"timezone": "Asia/Tokyo"}).json()["timezone"] == "Asia/Tokyo"
    assert c.patch("/api/v1/auth/me", json={"name": "Dara K"}).json()["timezone"] == "Asia/Tokyo"  # untouched


def test_timezone_list_matches_the_website():
    from pathlib import Path

    from app.routers.auth import TIMEZONES

    page = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "timezone.ts"
    if not page.exists():
        pytest.skip("backend checked out alone")
    assert tuple(re.findall(r'\{ id: "([^"]+)"', page.read_text(encoding="utf-8"))) == TIMEZONES


def test_session_cookie_is_httponly_samesite():
    c = new_client()
    r = _register(c)
    cookie = next(h for h in r.headers.get_list("set-cookie") if h.startswith("pl_user_session="))
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie
    assert "Secure" not in cookie  # development; ENVIRONMENT=production adds Secure


def test_secure_cookie_in_production(monkeypatch):
    from app.config import get_settings

    from fastapi.testclient import TestClient
    from app.main import app

    monkeypatch.setattr(get_settings(), "environment", "production")
    c = TestClient(app, base_url="https://testserver")
    r = _register(c)
    cookie = next(h for h in r.headers.get_list("set-cookie") if h.startswith("pl_user_session="))
    assert "Secure" in cookie


def test_same_error_for_unknown_email_and_wrong_password():
    make_user("dara@test.org", PW)
    a = login(new_client(), "nobody@test.org", PW)
    b = login(new_client(), "dara@test.org", "wrong-password-x")
    assert a.status_code == b.status_code == 401
    assert a.json()["detail"] == b.json()["detail"] == LOGIN_ERROR


def test_lock_after_five_wrong_tries_for_15_minutes():
    make_user("dara@test.org", PW)
    for _ in range(5):
        assert login(new_client(), "dara@test.org", "wrong-password-x").status_code == 401
    locked = login(new_client(), "dara@test.org", PW)  # right password, but locked
    assert locked.status_code == 401 and locked.json()["detail"] == LOGIN_ERROR
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == "dara@test.org").one()
        until = u.locked_until if u.locked_until.tzinfo else u.locked_until.replace(tzinfo=utcnow().tzinfo)
        assert timedelta(minutes=14) < until - utcnow() <= timedelta(minutes=15)
        u.locked_until = utcnow() - timedelta(seconds=1)  # 15 minutes later
        db.commit()
    assert login(new_client(), "dara@test.org", PW).status_code == 200


def test_blocked_user_cannot_log_in_same_message():
    uid = make_user("dara@test.org", PW)
    with SessionLocal() as db:
        db.get(User, uid).is_blocked = True
        db.commit()
    r = login(new_client(), "dara@test.org", PW)
    assert r.status_code == 401 and r.json()["detail"] == LOGIN_ERROR


def test_csrf_required():
    c = new_client()
    c.get("/api/v1/auth/csrf")
    # No header -> refused, even for login
    r = c.post("/api/v1/auth/login", json={"email": "x@test.org", "password": PW})
    assert r.status_code == 403
    _register(c)
    c.headers.pop("X-CSRF-Token")
    assert c.post("/api/v1/auth/logout").status_code == 403
    c.headers["X-CSRF-Token"] = "wrong"
    assert c.patch("/api/v1/auth/me", json={"name": "X"}).status_code == 403


def test_logout_ends_session():
    c = new_client()
    _register(c)
    assert c.post("/api/v1/auth/logout").status_code == 204
    assert c.get("/api/v1/auth/me").status_code == 401


def test_change_password_and_delete_account():
    c = new_client()
    _register(c)
    other = new_client()
    assert login(other, "user@test.org", PW).status_code == 200
    assert c.post("/api/v1/auth/change-password",
                  json={"current_password": "nope-nope-nope", "new_password": "another-pass-123"}).status_code == 400
    assert c.post("/api/v1/auth/change-password",
                  json={"current_password": PW, "new_password": "another-pass-123"}).status_code == 204
    assert other.get("/api/v1/auth/me").status_code == 401  # other devices signed out
    assert c.get("/api/v1/auth/me").status_code == 200
    assert login(new_client(), "user@test.org", "another-pass-123").status_code == 200
    assert c.post("/api/v1/auth/delete-account", json={"password": "wrong-wrong-wrong"}).status_code == 400
    assert c.post("/api/v1/auth/delete-account", json={"password": "another-pass-123"}).status_code == 204
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "user@test.org").first() is None


def test_only_admin_cannot_delete_itself(client):
    from conftest import ADMIN_PASSWORD
    r = client.post("/api/v1/auth/delete-account", json={"password": ADMIN_PASSWORD})
    assert r.status_code == 409


def test_reset_link_one_time_and_expires():
    from scripts.reset_link import make_link

    make_user("dara@test.org", PW)
    link = make_link("dara@test.org")
    token = re.search(r"token=([\w-]+)", link).group(1)
    c = new_client()
    c.get("/api/v1/auth/csrf?scope=user")
    c.headers["X-Auth-Scope"] = "user"
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_user_csrf")
    assert c.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "brand-new-pass-1"}).status_code == 204
    assert c.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "brand-new-pass-2"}).status_code == 400
    assert login(new_client(), "dara@test.org", "brand-new-pass-1").status_code == 200

    from app.models import PasswordReset
    token2 = re.search(r"token=([\w-]+)", make_link("dara@test.org")).group(1)
    with SessionLocal() as db:
        for row in db.query(PasswordReset).filter(PasswordReset.used_at.is_(None)):
            row.expires_at = utcnow() - timedelta(minutes=1)  # 30 minutes passed
        db.commit()
    assert c.post("/api/v1/auth/reset-password", json={"token": token2, "new_password": "brand-new-pass-3"}).status_code == 400


# --------------------------------------------------------------------------- roles on every route


@pytest.mark.parametrize("method,path", ADMIN_ROUTES)
def test_visitor_gets_401_on_admin_api(method, path):
    assert getattr(new_client(), method)(path).status_code == 401


@pytest.mark.parametrize("method,path", ADMIN_ROUTES)
def test_user_gets_403_on_admin_api(method, path):
    c = new_client()
    _register(c)
    r = getattr(c, method)(path)
    assert r.status_code == 403 and r.json()["detail"] == "Admins only."  # the role check, not CSRF


def test_user_routes_need_user_role(client):
    assert new_client().get("/api/v1/me/overview").status_code == 401
    assert client.get("/api/v1/me/overview").status_code == 403  # admins use /admin


# --------------------------------------------------------------------------- public + user data privacy


def test_public_and_user_api_have_no_exact_locations_or_team_data(client, scored):
    _import(client)
    c = new_client()
    cells = c.get(f"/api/v1/public/cells?date={DAY}").json()["cells"]
    assert cells
    for cell in cells:
        assert set(cell) == {"lat", "lon", "detections", "first_time_utc", "last_time_utc", "score",
                             "risk_level", "areas", "management_zone_name", "management_zone_category"}
        if cell["management_zone_category"]:
            assert cell["management_zone_category"] in {
                "Core zone", "Conservation zone", "Sustainable use zone", "Community zone"
            }
        assert (cell["lat"] / 0.25).is_integer() and (cell["lon"] / 0.25).is_integer()
    ticker = c.get("/api/v1/public/ticker").json()
    assert ticker and all((t["lat"] / 0.25).is_integer() for t in ticker)
    overview = c.get("/api/v1/public/overview").json()
    assert overview["latest_date"] == "2026-03-16" and overview["detections_today"] > 0

    _register(c)
    assert c.put("/api/v1/me/areas", json={"areas": ["Not A Real Park"]}).status_code == 422
    assert c.put("/api/v1/me/areas", json={"areas": ["Prey Lang Wildlife Sanctuary"]}).status_code == 200
    me = c.get("/api/v1/me/overview").json()
    assert me["followed"] == ["Prey Lang Wildlife Sanctuary"] and len(me["areas"][0]["trend_7d"]) == 7
    assert me["status"] in ("fires_detected", "no_fires_detected")
    text = str(me) + str(cells) + str(ticker)
    for forbidden in ("latitude", "longitude", "team", "ranger", "reporter", "token"):
        assert forbidden not in text


def test_user_status_no_data_without_nasa_data():
    c = new_client()
    _register(c)
    me = c.get("/api/v1/me/overview").json()
    assert me["status"] == "no_data" and me["latest_date"] is None
    assert new_client().get("/api/v1/public/overview").json()["detections_today"] is None


# --------------------------------------------------------------------------- admin: users, workflow, export


def test_admin_user_search_block_unblock_never_self(client):
    uid = make_user("dara@test.org", PW, name="Dara Sok")
    body = client.get("/api/v1/admin/users?q=sok").json()
    assert body["total"] == 1 and body["items"][0]["email"] == "dara@test.org"
    assert "password" not in str(body) and "argon2" not in str(body)
    u = new_client()
    assert login(u, "dara@test.org", PW).status_code == 200
    assert client.post(f"/api/v1/admin/users/{uid}/block").json()["is_blocked"] is True
    assert u.get("/api/v1/auth/me").status_code == 401  # blocked: session ended
    assert login(new_client(), "dara@test.org", PW).status_code == 401
    assert client.post(f"/api/v1/admin/users/{uid}/unblock").json()["is_blocked"] is False
    assert login(new_client(), "dara@test.org", PW).status_code == 200
    me = client.get("/api/v1/auth/me").json()
    assert me["email"] == ADMIN_EMAIL and me["role_label"] == "Admin"
    assert client.post(f"/api/v1/admin/users/{me['id']}/block").status_code == 400


def test_incident_workflow_assign_alert_report_close(client, scored, monkeypatch):
    from app.services import alert_service

    async def fake_send(text, chat_id=None, **_):
        return "1"

    monkeypatch.setattr(alert_service, "send_telegram", fake_send)
    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    assert inc["status"] == "new"
    team = client.post("/api/v1/admin/teams", json=team_body("Prey Lang Patrol 1")).json()
    r = client.post(f"/api/v1/admin/incidents/{inc['id']}/assign", json={"team_id": team["id"]}).json()
    assert r["status"] == "assigned" and r["team_name"] == "Prey Lang Patrol 1"
    draft = client.post(f"/api/v1/admin/incidents/{inc['id']}/alerts").json()
    # The channel alert never carries the private ranger link (/r/...) or an internal incident page.
    assert "/r/" not in draft["message_text"] and f"/incident/{inc['id']}" not in draft["message_text"]
    client.post(f"/api/v1/admin/alerts/{draft['id']}/approve")
    client.post(f"/api/v1/admin/alerts/{draft['id']}/send")
    assert client.get(f"/api/v1/incidents/{inc['id']}").json()["status"] == "alerted"
    rep = post_report(new_client(), inc["id"], {"kind": "put_out"}).json()
    assert client.get(f"/api/v1/incidents/{inc['id']}").json()["status"] == "reviewing"
    blocked = client.post(f"/api/v1/admin/incidents/{inc['id']}/status", json={"status": "closed", "note": "out"})
    assert blocked.status_code == 409  # review the report first
    client.post(f"/api/v1/admin/reports/{rep['id']}/review")
    closed = client.post(f"/api/v1/admin/incidents/{inc['id']}/status", json={"status": "closed", "note": "out"}).json()
    assert closed["status"] == "closed" and closed["closed_at"]
    ov = client.get("/api/v1/admin/overview").json()
    assert ov["reports_to_review"] == 0 and ov["fires_today"] > 0
    kinds = {a["kind"] for a in client.get("/api/v1/admin/activity").json()}
    assert {"team_assigned", "alert_sent", "report_received", "incident_closed"} <= kinds


def test_team_chat_id_must_be_numeric_and_assigned_team_can_report(client, scored, monkeypatch):
    from app.services import dispatch_service

    sent = []

    async def fake_send(text, chat_id=None, **_):
        sent.append((chat_id, text))
        return "42"

    monkeypatch.setattr(dispatch_service, "send_telegram", fake_send)
    for bad in ("https://t.me/+RTV-abc", "t.me/+abc", "@someone"):
        r = client.post("/api/v1/admin/teams", json=team_body("Bad team", telegram_chat_id=bad))
        assert r.status_code == 422 and "invite links" in r.text
    team = client.post("/api/v1/admin/teams", json=team_body("Patrol 2", telegram_chat_id=" -1001234567890 ")).json()
    assert team["telegram_chat_id"] == "-1001234567890"

    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    assert client.post(f"/api/v1/admin/incidents/{inc['id']}/report-link").status_code == 409  # no team yet
    client.post(f"/api/v1/admin/incidents/{inc['id']}/assign", json={"team_id": team["id"]})
    link = client.post(f"/api/v1/admin/incidents/{inc['id']}/report-link").json()["report_url"]
    notified = client.post(f"/api/v1/admin/incidents/{inc['id']}/notify-team").json()
    assert notified["sent"] and notified["report_url"] == link
    assert sent[0][0] == "-1001234567890" and link in sent[0][1]

    token = link.rsplit("/r/", 1)[1]
    rep = new_client().post(f"/api/v1/ranger/{token}/reports", data={"kind": "fire", "note": "Team on site", "reporter": "Ranger Dara"})
    assert rep.status_code in (200, 201)
    detail = client.get(f"/api/v1/incidents/{inc['id']}").json()
    assert detail["status"] == "reviewing" and detail["reports"][0]["kind"] == "fire"


def test_notify_team_refuses_stored_invite_link(client, scored):
    from app.models import Team

    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    with SessionLocal() as db:  # a value saved before validation existed
        t = Team(name="Legacy team", telegram_chat_id="https://t.me/+RTV-abc", active=True)
        db.add(t)
        db.commit()
        team_id = t.id
    client.post(f"/api/v1/admin/incidents/{inc['id']}/assign", json={"team_id": team_id})
    r = client.post(f"/api/v1/admin/incidents/{inc['id']}/notify-team")
    assert r.status_code == 409 and "numeric chat ID" in r.json()["detail"]
    assert "/r/" in client.post(f"/api/v1/admin/incidents/{inc['id']}/report-link").json()["report_url"]


def test_overview_marks_days_without_data_as_null(client, scored):
    _import(client)
    days = client.get("/api/v1/admin/overview?days=7").json()["fires_per_day"]
    assert len(days) == 7
    assert any(d["fires"] is None for d in days)  # fixture has only 3 days of data
    assert all(d["fires"] is None or d["fires"] >= 0 for d in days)


def test_safe_cell_blocks_formula_injection():
    for bad in ("=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)", "\t=1"):
        assert safe_cell(bad).startswith("'")
    assert safe_cell("Prey Lang") == "Prey Lang" and safe_cell(-3.5) == -3.5


def test_excel_export_is_filtered_and_safe(client, scored):
    from openpyxl import load_workbook

    _import(client)
    team = client.post("/api/v1/admin/teams", json=team_body("=cmd|' /C calc'!A0")).json()
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    client.post(f"/api/v1/admin/incidents/{inc['id']}/assign", json={"team_id": team["id"]})
    r = client.get(f"/api/v1/admin/export/incidents.xlsx?date_from={DAY}&date_to={DAY}&status=assigned")
    assert r.status_code == 200 and "spreadsheetml" in r.headers["content-type"]
    ws = load_workbook(io.BytesIO(r.content)).active
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0][0] == "Rank" and len(rows) == 2  # header + the one assigned incident
    team_cell = rows[1][rows[0].index("Team")]
    assert team_cell.startswith("'=")
    for row in ws.iter_rows():
        for cell in row:
            assert cell.data_type != "f"  # no formulas anywhere


def test_public_telegram_link_only_when_valid(anon, monkeypatch):
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "telegram_public_url", "")
    assert anon.get("/api/v1/public/overview").json()["telegram_channel_url"] is None
    monkeypatch.setattr(s, "telegram_public_url", "javascript:alert(1)")
    assert anon.get("/api/v1/public/overview").json()["telegram_channel_url"] is None
    monkeypatch.setattr(s, "telegram_public_url", "https://t.me/preylang_alerts")
    assert anon.get("/api/v1/public/overview").json()["telegram_channel_url"] == "https://t.me/preylang_alerts"


def test_channel_link_never_points_to_the_bot(anon, monkeypatch):
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "telegram_bot_username", "PreyLangbot")
    monkeypatch.setattr(s, "telegram_public_url", "https://t.me/PreyLangBot")
    monkeypatch.setattr(s, "telegram_channel_id", "")
    for chat in ("@preylangAI_alert", "-1001234567890", ""):
        monkeypatch.setattr(s, "telegram_chat_id", chat)
        overview = anon.get("/api/v1/public/overview").json()
        assert overview["telegram_channel_url"] == "https://t.me/preylangAI_alert"
        assert overview["telegram_bot_url"] == "https://t.me/PreyLangbot"
        assert anon.get("/api/v1/mini/config").json()["channel_url"] == "https://t.me/preylangAI_alert"


def test_password_reset_without_smtp_logs_link_in_development(client, monkeypatch, caplog):
    from app.config import get_settings
    from app.models import PasswordReset

    for key in ("SMTP_HOST", "SMTP_FROM"):
        monkeypatch.setenv(key, "")
    monkeypatch.setenv("ENVIRONMENT", "development")
    get_settings.cache_clear()
    try:
        uid = make_user("dev.reset@test.org", "long-password-1")
        with caplog.at_level("WARNING", logger="preylang.auth"):
            visitor = new_client()
            visitor.get("/api/v1/auth/csrf?scope=user")
            visitor.headers["X-CSRF-Token"] = visitor.cookies.get("pl_user_csrf")
            r = visitor.post("/api/v1/auth/request-password-reset", json={"email": "dev.reset@test.org"})
        assert r.status_code == 202
        assert "/reset-password?token=" in caplog.text
        with SessionLocal() as db:
            assert db.query(PasswordReset).filter_by(user_id=uid).count() == 1
    finally:
        get_settings.cache_clear()


def test_early_warning_auto_sends_high_chance_areas_once_per_day(client, scored, monkeypatch):
    import asyncio

    from app.config import get_settings
    from app.models import Alert, Incident
    from app.services import alert_service

    sent = []

    async def fake_send(text, chat_id=None, **_):
        sent.append(text)
        return str(len(sent))

    monkeypatch.setattr(alert_service, "send_telegram", fake_send)
    monkeypatch.setattr(get_settings(), "auto_early_warning_min_score", 0.0)
    _import(client)

    preview = client.get("/api/v1/admin/early-warning").json()
    assert preview["pending_areas"] and "EARLY WARNING" in preview["message_text"]
    assert sent == []  # preview never sends

    with SessionLocal() as db:
        first = asyncio.run(alert_service.run_early_warning(db))
        assert first["sent"] and len(sent) == 1
        assert "EARLY WARNING" in sent[0] and "°" not in sent[0]
        incs = db.query(Incident).all()
        assert not any(f"{i.latitude:.4f}" in sent[0] for i in incs)  # no exact coordinates in the channel
        again = asyncio.run(alert_service.run_early_warning(db))
        assert again["sent"] is False and len(sent) == 1  # each area once per day
        a = db.query(Alert).filter(Alert.kind == "early_warning").one()
        assert a.status == "sent" and a.validation["auto"] is True
    assert client.get("/api/v1/admin/early-warning").json()["pending_areas"] == []


def test_early_warning_skips_low_chance(client, scored, monkeypatch):
    import asyncio

    from app.config import get_settings
    from app.services import alert_service

    monkeypatch.setattr(get_settings(), "auto_early_warning_min_score", 1.01)
    _import(client)
    with SessionLocal() as db:
        assert asyncio.run(alert_service.run_early_warning(db))["sent"] is False


def test_auto_assign_nearest_team_and_sends_private_task(client, scored, monkeypatch):
    import asyncio

    from app.config import get_settings
    from app.models import Incident
    from app.services import dispatch_service

    sent = []

    async def fake_send(text, chat_id=None, **_):
        sent.append((chat_id, text))
        return "7"

    monkeypatch.setattr(dispatch_service, "send_telegram", fake_send)
    monkeypatch.setattr(get_settings(), "auto_assign_min_score", 0.0)
    monkeypatch.setattr(get_settings(), "auto_assign_max_km", 10_000.0)
    _import(client)
    with SessionLocal() as db:
        first = dispatch_service.auto_assign_candidates(db)[0]["incident"]
        inc_id, lat, lon = first.id, first.latitude, first.longitude
    near = client.post("/api/v1/admin/teams", json=team_body("Near", telegram_chat_id="-1001111111111",
                                                             base_lat=lat + 0.05, base_lon=lon)).json()
    client.post("/api/v1/admin/teams", json=team_body("Far", telegram_chat_id="-1002222222222",
                                                      base_lat=lat + 3, base_lon=lon))
    assert client.post("/api/v1/admin/teams", json=team_body("Bad", base_lat=123, base_lon=1)).status_code == 422

    assert client.get(f"/api/v1/admin/incidents/{inc_id}/nearest-team").json()["team_name"] == "Near"
    _db_team(name="Nowhere")  # older team with no base location or area: listed, but not ranked
    ranking = client.get(f"/api/v1/admin/incidents/{inc_id}/team-ranking").json()
    assert [r["team_name"] for r in ranking["ranked"]] == ["Near", "Far"]
    assert [r["rank"] for r in ranking["ranked"]] == [1, 2]
    assert ranking["ranked"][0]["distance_km"] < ranking["ranked"][1]["distance_km"]
    assert ranking["ranked"][0]["basis"] == "station" and ranking["ranked"][0]["has_telegram"]
    assert [u["team_name"] for u in ranking["unranked"]] == ["Nowhere"]
    preview = client.get("/api/v1/admin/auto-assign").json()
    assert preview["pending"] and sent == []  # preview never sends

    result = client.post("/api/v1/admin/auto-assign/run").json()
    assert inc_id in result["assigned"] and inc_id in result["sent"]
    detail = client.get(f"/api/v1/incidents/{inc_id}").json()
    assert detail["status"] == "assigned" and detail["team_id"] == near["id"]
    chat, text = next((c, t) for c, t in sent if f"Incident #{inc_id}" in t)
    assert chat == "-1001111111111" and "/r/" in text and "Distance from your base" in text

    n = len(sent)
    assert client.post("/api/v1/admin/auto-assign/run").json()["assigned"] == []  # never twice
    assert len(sent) == n


def test_auto_assign_keeps_assignment_when_team_has_no_group(client, scored, monkeypatch):
    import asyncio

    from app.config import get_settings
    from app.models import Incident
    from app.services import dispatch_service

    monkeypatch.setattr(get_settings(), "auto_assign_min_score", 0.0)
    monkeypatch.setattr(get_settings(), "auto_assign_max_km", 10_000.0)
    _import(client)
    with SessionLocal() as db:
        first = dispatch_service.auto_assign_candidates(db)[0]["incident"]
        inc_id = first.id
        _db_team(name="No group", base_lat=first.latitude, base_lon=first.longitude)  # older team, no chat ID
    with SessionLocal() as db:
        result = asyncio.run(dispatch_service.run_auto_assign(db))
    assert inc_id in result["assigned"] and inc_id in result["failed"] and not result["sent"]


def test_team_task_has_link_buttons_only_with_public_url(client, scored, monkeypatch):
    import asyncio

    from app.config import get_settings
    from app.models import Team
    from app.services import dispatch_service
    from app.services.alert_service import is_public_url

    assert not is_public_url("http://localhost:3000/r/x") and not is_public_url("http://127.0.0.1:3000/r/x")
    assert is_public_url("https://preylang.example.org/r/x")

    calls = []

    async def fake_send(text, chat_id=None, buttons=None, **_):
        calls.append(buttons)
        return "1"

    monkeypatch.setattr(dispatch_service, "send_telegram", fake_send)
    _import(client)
    with SessionLocal() as db:
        inc = dispatch_service.auto_assign_candidates(db)[0]["incident"] if dispatch_service.auto_assign_candidates(db) else None
        from app.models import Incident
        inc = inc or db.query(Incident).first()
        team = Team(name="Btn", telegram_chat_id="-1009999999999", active=True)
        db.add(team)
        db.commit()
        asyncio.run(dispatch_service.send_team_task(db, inc, team))
        monkeypatch.setattr(get_settings(), "public_web_url", "https://preylang.example.org")
        asyncio.run(dispatch_service.send_team_task(db, inc, team))
    assert calls[0] is None
    assert calls[1][0][1].startswith("https://preylang.example.org/r/") and "maps.google.com" in calls[1][1][1]


def test_delete_team_with_open_incidents_needs_unassign(client, scored):
    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    team = client.post("/api/v1/admin/teams", json=team_body("To delete")).json()
    client.post(f"/api/v1/admin/incidents/{inc['id']}/assign", json={"team_id": team["id"]})
    blocked = client.delete(f"/api/v1/admin/teams/{team['id']}")
    assert blocked.status_code == 409 and "1 open incident" in blocked.json()["detail"]
    assert client.delete(f"/api/v1/admin/teams/{team['id']}?unassign=true").status_code == 204
    after = client.get(f"/api/v1/incidents/{inc['id']}").json()
    assert after["team_id"] is None and after["status"] == "new"
    assert all(t["id"] != team["id"] for t in client.get("/api/v1/admin/teams").json())


def test_nearest_team_uses_base_area_when_no_coordinates(client, scored, monkeypatch):
    from app.config import get_settings
    from app.models import Incident
    from app.services import dispatch_service

    monkeypatch.setattr(get_settings(), "auto_assign_min_score", 0.0)
    _import(client)
    with SessionLocal() as db:
        inc = (db.query(Incident).filter(Incident.protected_area_name.isnot(None))
               .order_by(Incident.priority_rank).first())
        inc_id, lat, lon, area = inc.id, inc.latitude, inc.longitude, inc.protected_area_name

    # A team with an exact station 5 km away, and a team that only names the fire's base area.
    other = next(n for i in range(5) if (n := _area_name(i)).lower() != area.lower())
    client.post("/api/v1/admin/teams", json=team_body("Station 5km", base_area=other, base_lat=lat + 0.045, base_lon=lon))
    in_area = client.post("/api/v1/admin/teams", json=team_body("Area team", base_area=area)).json()
    _db_team(name="No location")  # older team without base area: can never be matched

    best = client.get(f"/api/v1/admin/incidents/{inc_id}/nearest-team").json()
    assert best["team_id"] == in_area["id"] and best["distance_km"] == 0.0

    with SessionLocal() as db:
        from app.models import Team
        far = Team(name="Other area", base_area=area, active=True)
        assert dispatch_service.team_distance_km(far, lat, lon) == 0.0
        assert dispatch_service.team_distance_km(Team(name="x", active=True), lat, lon) is None
        outside = dispatch_service.team_distance_km(far, lat + 3, lon)  # ~330 km north of the fire
        assert outside is not None and outside > 50
        assert "Inside your team's base area" in dispatch_service.team_task_message(db.get(Incident, inc_id), 0.0)


def test_team_requires_all_details_except_station_location(client):
    ok = client.post("/api/v1/admin/teams", json=team_body("Complete team"))
    assert ok.status_code == 201 and ok.json()["base_lat"] is None  # station location stays optional
    for field, label in (("leader", "Team lead"), ("base_area", "Base area"), ("phone", "Phone"),
                         ("telegram_chat_id", "Telegram group chat ID")):
        r = client.post("/api/v1/admin/teams", json=team_body(f"Missing {field}", **{field: "  "}))
        assert r.status_code == 422 and f"{label} is required" in r.text, (field, r.text)
        body = team_body(f"Absent {field}")
        body.pop(field)
        assert client.post("/api/v1/admin/teams", json=body).status_code == 422
    assert client.post("/api/v1/admin/teams", json={**team_body("Blank"), "name": " "}).status_code == 422
    assert "protected areas" in client.post("/api/v1/admin/teams", json=team_body("Area", base_area="SR")).text
    assert "valid number" in client.post("/api/v1/admin/teams", json=team_body("Phone", phone="call me")).text
    half = client.post("/api/v1/admin/teams", json=team_body("Half", base_lat=12.5))
    assert half.status_code == 422 and "both latitude and longitude" in half.text
    team = ok.json()
    assert client.put(f"/api/v1/admin/teams/{team['id']}", json=team_body("Complete team", phone="")).status_code == 422


def test_older_incomplete_team_can_still_be_paused(client):
    team_id = _db_team(name="Old incomplete")
    r = client.post(f"/api/v1/admin/teams/{team_id}/active", json={"active": False})
    assert r.status_code == 200 and r.json()["active"] is False


def test_input_validation_rules(client, scored):
    from conftest import ranger_token

    assert login(new_client(), "", "").status_code == 422
    anon = new_client()
    anon.get("/api/v1/auth/csrf?scope=user")
    anon.headers["X-CSRF-Token"] = anon.cookies.get("pl_user_csrf")
    assert anon.post("/api/v1/auth/request-password-reset", json={"email": "not-an-email"}).status_code == 422

    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    url = f"/api/v1/ranger/{ranger_token(inc['id'])}/reports"
    assert new_client().post(url, data={"kind": "fire"}).status_code == 422           # name missing
    assert new_client().post(url, data={"kind": "fire", "reporter": " "}).status_code == 422
    assert new_client().post(url, data={"kind": "fire", "reporter": "Dara"}).status_code == 201

    no_note = client.post(f"/api/v1/admin/incidents/{inc['id']}/status", json={"status": "closed"})
    assert no_note.status_code == 422 and "closing note" in no_note.text


def test_new_password_must_differ():
    c = new_client()
    _register(c, email="pw@test.org")
    r = c.post("/api/v1/auth/change-password", json={"current_password": PW, "new_password": PW})
    assert r.status_code == 422 and "different" in r.text


def test_one_telegram_group_per_team(client):
    a = client.post("/api/v1/admin/teams", json=team_body("Group owner", telegram_chat_id="-1004444444444")).json()
    dup = client.post("/api/v1/admin/teams", json=team_body("Same group", telegram_chat_id="-1004444444444"))
    assert dup.status_code == 409 and "Group owner" in dup.json()["detail"]
    b = client.post("/api/v1/admin/teams", json=team_body("Other group", telegram_chat_id="-1005555555555")).json()
    moved = client.put(f"/api/v1/admin/teams/{b['id']}", json=team_body("Other group", telegram_chat_id="-1004444444444"))
    assert moved.status_code == 409
    # Saving a team with its own group is fine.
    assert client.put(f"/api/v1/admin/teams/{a['id']}", json=team_body("Group owner", telegram_chat_id="-1004444444444")).status_code == 200


def test_send_schedule_windows():
    from datetime import datetime

    from app.services.alert_service import KH_TZ
    from app.services.send_schedule import assign_round_open, early_warning_open, is_quiet

    at = lambda h, m=0: datetime(2026, 12, 15, h, m, tzinfo=KH_TZ)  # noqa: E731
    assert is_quiet(at(23)) and is_quiet(at(2)) and is_quiet(at(20)) and not is_quiet(at(6)) and not is_quiet(at(19, 59))
    assert [h for h in range(24) if assign_round_open(at(h))] == [6, 7, 8, 17, 18, 19]
    assert [h for h in range(24) if early_warning_open(at(h))] == [18, 19]


def test_dispatch_tick_sends_only_in_windows_and_warns_once(client, scored, monkeypatch):
    import asyncio
    from datetime import datetime

    from app.config import get_settings
    from app.services import alert_service, dispatch_service, scheduler
    from app.services.alert_service import KH_TZ

    sent = []

    async def fake_send(text, chat_id=None, buttons=None, **_):
        sent.append(text)
        return str(len(sent))

    monkeypatch.setattr(alert_service, "send_telegram", fake_send)
    monkeypatch.setattr(dispatch_service, "send_telegram", fake_send)
    s = get_settings()
    for k, v in (("auto_early_warning_enabled", True), ("auto_assign_enabled", True),
                 ("auto_early_warning_min_score", 0.0), ("auto_assign_min_score", 0.0)):
        monkeypatch.setattr(s, k, v)
    _import(client)
    today = datetime.now(KH_TZ)
    at = lambda h: today.replace(hour=h, minute=10, second=0, microsecond=0)  # noqa: E731

    with SessionLocal() as db:
        assert asyncio.run(scheduler.dispatch_tick(db, at(2))) == {"assign": None, "early_warning": None}
        assert asyncio.run(scheduler.dispatch_tick(db, at(12))) == {"assign": None, "early_warning": None}
        assert sent == []  # quiet hours and midday: nothing goes out
        evening = asyncio.run(scheduler.dispatch_tick(db, at(18)))
        assert evening["early_warning"]["sent"] is True
        n = len(sent)
        again = asyncio.run(scheduler.dispatch_tick(db, at(19)))
        assert again["early_warning"] is None and len(sent) == n  # the channel warning goes out once a day


def test_early_warning_goes_out_again_when_the_time_is_moved(client, scored, monkeypatch):
    """Testing a new AUTO_EARLY_WARNING_TIME the same day: the new slot sends again; the same slot does not."""
    import asyncio
    from datetime import datetime

    from app.config import get_settings
    from app.services import alert_service, scheduler
    from app.services.alert_service import KH_TZ

    sent = []

    async def fake_send(text, chat_id=None, buttons=None, **_):
        sent.append(text)
        return str(len(sent))

    monkeypatch.setattr(alert_service, "send_telegram", fake_send)
    s = get_settings()
    for k, v in (("auto_early_warning_enabled", True), ("auto_assign_enabled", False),
                 ("auto_early_warning_min_score", 0.0), ("auto_early_warning_time", "18:00")):
        monkeypatch.setattr(s, k, v)
    _import(client)
    today = datetime.now(KH_TZ)
    at = lambda h, m: today.replace(hour=h, minute=m, second=0, microsecond=0)  # noqa: E731

    with SessionLocal() as db:
        db.query(alert_service.Alert).filter(alert_service.Alert.kind == "early_warning").delete()
        db.commit()
        assert asyncio.run(scheduler.dispatch_tick(db, at(18, 5)))["early_warning"]["sent"] is True
        assert asyncio.run(scheduler.dispatch_tick(db, at(18, 30)))["early_warning"] is None
        monkeypatch.setattr(s, "auto_early_warning_time", "18:34")
        assert asyncio.run(scheduler.dispatch_tick(db, at(18, 33)))["early_warning"] is None
        moved = asyncio.run(scheduler.dispatch_tick(db, at(18, 34)))
        assert moved["early_warning"]["sent"] is True
        assert asyncio.run(scheduler.dispatch_tick(db, at(18, 40)))["early_warning"] is None


def test_env_edits_are_picked_up_without_restart(tmp_path, monkeypatch):
    import os

    from app import config

    env = tmp_path / ".env"
    env.write_text("AUTO_EARLY_WARNING_TIME=18:00\n", encoding="utf-8")
    monkeypatch.setattr(config, "ENV_FILE", env)
    monkeypatch.setattr(config, "_env_seen", False)
    monkeypatch.delenv("AUTO_EARLY_WARNING_TIME", raising=False)
    monkeypatch.setitem(config.Settings.model_config, "env_file", str(env))
    config.get_settings.cache_clear()
    try:
        assert config.reload_settings_if_env_changed() is False  # first look only remembers the file
        assert config.get_settings().auto_early_warning_time == "18:00"
        env.write_text("AUTO_EARLY_WARNING_TIME=18:34\n", encoding="utf-8")
        os.utime(env, (env.stat().st_atime, env.stat().st_mtime + 5))
        assert config.reload_settings_if_env_changed() is True
        assert config.get_settings().auto_early_warning_time == "18:34"
        assert config.reload_settings_if_env_changed() is False  # unchanged file: nothing to do
    finally:
        config.get_settings.cache_clear()


def test_reset_email_uses_gmail_relay_when_set(monkeypatch):
    """The HTTPS Gmail relay is used instead of SMTP when it is set, e.g. on Render's free plan."""
    from app.config import get_settings
    from app.routers import auth as auth_router

    s = get_settings()
    monkeypatch.setattr(s, "mail_relay_url", "https://script.example/exec")
    monkeypatch.setattr(s, "mail_relay_secret", "shh")
    monkeypatch.setattr(s, "smtp_from", "PreyLang-AI <sender@test.org>")
    sent = {}

    class _Resp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"ok": True}

    def fake_post(url, json=None, timeout=None, follow_redirects=None):
        sent.update(url=url, json=json)
        return _Resp()

    monkeypatch.setattr(auth_router.httpx, "post", fake_post)
    monkeypatch.setattr(auth_router.smtplib, "SMTP", lambda *a, **k: (_ for _ in ()).throw(AssertionError("SMTP used")))
    auth_router._send_reset_email("someone@test.org", "tok123")
    body = sent["json"]
    assert sent["url"] == "https://script.example/exec" and body["secret"] == "shh"
    assert body["to"] == "someone@test.org" and body["name"] == "PreyLang-AI"
    assert "reset-password?token=tok123" in body["html"] and "reset-password?token=tok123" in body["text"]
