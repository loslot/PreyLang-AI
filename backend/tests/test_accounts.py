"""Accounts, roles, CSRF, lockout, reset links, user dashboard privacy, admin user management, export."""

import io
import re
from datetime import timedelta

import pytest

from conftest import ADMIN_EMAIL, login, make_user, new_client, post_report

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


def _register(c, email="user@test.org", password=PW, **extra):
    c.get("/api/v1/auth/csrf")
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_csrf")
    r = c.post("/api/v1/auth/register", json={"name": "Dara", "email": email, "password": password, **extra})
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_csrf") or ""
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


def test_session_cookie_is_httponly_samesite():
    c = new_client()
    r = _register(c)
    cookie = next(h for h in r.headers.get_list("set-cookie") if h.startswith("pl_session="))
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie
    assert "Secure" not in cookie  # development; ENVIRONMENT=production adds Secure


def test_secure_cookie_in_production(monkeypatch):
    from app.config import get_settings

    from fastapi.testclient import TestClient
    from app.main import app

    monkeypatch.setattr(get_settings(), "environment", "production")
    c = TestClient(app, base_url="https://testserver")
    r = _register(c)
    cookie = next(h for h in r.headers.get_list("set-cookie") if h.startswith("pl_session="))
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
    c.get("/api/v1/auth/csrf")
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_csrf")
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
                             "risk_level", "areas"}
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

    async def fake_send(text):
        return "1"

    monkeypatch.setattr(alert_service, "send_telegram", fake_send)
    _import(client)
    inc = client.get(f"/api/v1/incidents?date={DAY}").json()["items"][0]
    assert inc["status"] == "new"
    team = client.post("/api/v1/admin/teams", json={"name": "Prey Lang Patrol 1", "base_area": "Prey Lang"}).json()
    r = client.post(f"/api/v1/admin/incidents/{inc['id']}/assign", json={"team_id": team["id"]}).json()
    assert r["status"] == "assigned" and r["team_name"] == "Prey Lang Patrol 1"
    draft = client.post(f"/api/v1/admin/incidents/{inc['id']}/alerts").json()
    assert "/r/" in draft["message_text"] and f"/incident/{inc['id']}" not in draft["message_text"]
    client.post(f"/api/v1/admin/alerts/{draft['id']}/approve")
    client.post(f"/api/v1/admin/alerts/{draft['id']}/send")
    assert client.get(f"/api/v1/incidents/{inc['id']}").json()["status"] == "alerted"
    rep = post_report(new_client(), inc["id"], {"kind": "put_out"}).json()
    assert client.get(f"/api/v1/incidents/{inc['id']}").json()["status"] == "reviewing"
    blocked = client.post(f"/api/v1/admin/incidents/{inc['id']}/status", json={"status": "closed"})
    assert blocked.status_code == 409  # review the report first
    client.post(f"/api/v1/admin/reports/{rep['id']}/review")
    closed = client.post(f"/api/v1/admin/incidents/{inc['id']}/status", json={"status": "closed", "note": "out"}).json()
    assert closed["status"] == "closed" and closed["closed_at"]
    ov = client.get("/api/v1/admin/overview").json()
    assert ov["reports_to_review"] == 0 and ov["fires_today"] > 0
    kinds = {a["kind"] for a in client.get("/api/v1/admin/activity").json()}
    assert {"team_assigned", "alert_sent", "report_received", "incident_closed"} <= kinds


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
    team = client.post("/api/v1/admin/teams", json={"name": "=cmd|' /C calc'!A0"}).json()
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
