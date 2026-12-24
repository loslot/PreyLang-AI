"""Google sign-in: provider HTTP calls are faked, no network."""

from urllib.parse import parse_qs, urlparse

import pytest

from conftest import login, make_user, new_client

from app.config import get_settings
from app.database import SessionLocal
from app.models import OAuthIdentity, User
from app.routers import oauth as oauth_router


class _Resp:
    def __init__(self, data):
        self._data = data

    def raise_for_status(self):
        return None

    def json(self):
        return self._data


def _fake_client(profile):
    class _Client:
        def __init__(self, *a, **k):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def post(self, url, data=None, **k):
            return _Resp({"access_token": "tok"})

        def get(self, url, **k):
            return _Resp(profile)

    return _Client


@pytest.fixture(autouse=True)
def _configured(monkeypatch, client):  # `client` ensures the DB exists
    s = get_settings()
    monkeypatch.setattr(s, "google_client_id", "gid")
    monkeypatch.setattr(s, "google_client_secret", "gsecret")


def _sign_in(provider, profile, monkeypatch):
    monkeypatch.setattr(oauth_router.httpx, "Client", _fake_client(profile))
    c = new_client()
    start = c.get(f"/api/v1/auth/oauth/{provider}/start", follow_redirects=False)
    assert start.status_code == 303
    state = parse_qs(urlparse(start.headers["location"]).query)["state"][0]
    r = c.get(f"/api/v1/auth/oauth/{provider}/callback", params={"code": "abc", "state": state},
              follow_redirects=False)
    return c, r


def test_start_unconfigured_redirects_to_login(monkeypatch):
    monkeypatch.setattr(get_settings(), "google_client_id", "")
    r = new_client().get("/api/v1/auth/oauth/google/start", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"].endswith("/login?oauth=unavailable")


def test_google_creates_user_and_signs_in(monkeypatch):
    profile = {"sub": "g-1", "email": "New.Google@Test.org", "email_verified": True, "name": "G User"}
    c, r = _sign_in("google", profile, monkeypatch)
    assert r.status_code == 303 and r.headers["location"].endswith("/set-password")  # no password yet
    c.headers["X-Auth-Scope"] = "user"
    me = c.get("/api/v1/auth/me")
    assert me.status_code == 200 and me.json()["email"] == "new.google@test.org"
    # Second sign-in reuses the same account.
    _, r2 = _sign_in("google", profile, monkeypatch)
    assert r2.headers["location"].endswith("/set-password")
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "new.google@test.org").count() == 1


def test_google_links_existing_password_account(monkeypatch):
    uid = make_user("g.existing@test.org", "password-12345")
    profile = {"sub": "g-2", "email": "g.existing@test.org", "email_verified": True, "name": "G User"}
    _, r = _sign_in("google", profile, monkeypatch)
    assert r.headers["location"].endswith("/dashboard")
    with SessionLocal() as db:
        ident = db.query(OAuthIdentity).filter_by(provider="google", subject="g-2").one()
        assert ident.user_id == uid


def test_google_account_creates_a_password_once_then_uses_it(monkeypatch):
    profile = {"sub": "g-pw", "email": "g.pw@test.org", "email_verified": True, "name": "G"}
    c, _ = _sign_in("google", profile, monkeypatch)
    c.headers["X-Auth-Scope"] = "user"
    assert c.get("/api/v1/auth/me").json()["password_set"] is False

    def post(path, body):
        c.headers["X-CSRF-Token"] = c.cookies.get("pl_user_csrf")
        return c.post(f"/api/v1/auth/{path}", json=body).status_code

    place = {"village": "Ou Thum", "commune": "Banteay Neang", "district": "Mangkul Bourei", "province": "Banteay Meanchey"}
    assert post("set-password", {"new_password": "short", **place}) == 422
    assert post("set-password", {"new_password": "first-password-1"}) == 422  # no location yet
    assert post("set-password", {"new_password": "first-password-1", **place, "village": "Nowhere"}) == 422
    assert c.get("/api/v1/auth/me").json()["password_set"] is False  # nothing half-saved
    assert post("set-password", {"new_password": "first-password-1", **place}) == 204
    assert place.items() <= c.get("/api/v1/auth/me").json().items()
    assert c.get("/api/v1/auth/me").json()["password_set"] is True  # still signed in
    assert post("set-password", {"new_password": "other-password-1"}) == 409  # cannot skip the current password
    _, again = _sign_in("google", profile, monkeypatch)
    assert again.headers["location"].endswith("/dashboard")
    assert login(new_client(), "g.pw@test.org", "first-password-1").status_code == 200
    assert post("change-password", {"current_password": "first-password-1", "new_password": "second-password-1"}) == 204
    assert post("delete-account", {"password": "first-password-1"}) == 400
    assert post("delete-account", {"password": "second-password-1"}) == 204


def test_set_password_keeps_a_location_the_account_already_has(monkeypatch):
    c, _ = _sign_in("google", {"sub": "g-loc", "email": "g.loc@test.org", "email_verified": True, "name": "G"}, monkeypatch)
    with SessionLocal() as db:
        u = db.query(User).filter_by(email="g.loc@test.org").one()
        u.province, u.district, u.commune, u.village = "P", "D", "C", "V"
        db.commit()
    c.headers.update({"X-Auth-Scope": "user", "X-CSRF-Token": c.cookies.get("pl_user_csrf")})
    assert c.post("/api/v1/auth/set-password", json={"new_password": "first-password-1"}).status_code == 204
    assert c.get("/api/v1/auth/me").json()["village"] == "V"


def test_set_password_needs_a_session_and_is_refused_for_password_accounts():
    make_user("pw.already@test.org", "password-12345")
    c = new_client()
    c.get("/api/v1/auth/csrf?scope=user")
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_user_csrf")
    assert c.post("/api/v1/auth/set-password", json={"new_password": "new-password-1"}).status_code == 401
    assert login(c, "pw.already@test.org", "password-12345").status_code == 200
    c.headers["X-CSRF-Token"] = c.cookies.get("pl_user_csrf")
    assert c.post("/api/v1/auth/set-password", json={"new_password": "new-password-1"}).status_code == 409


def test_facebook_sign_in_is_not_offered():
    r = new_client().get("/api/v1/auth/oauth/facebook/start", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"].endswith("/login?oauth=unavailable")


def test_staff_email_is_never_linked(monkeypatch):
    make_user("staff.oauth@test.org", "password-12345", role="MANAGER")
    _, r = _sign_in("google", {"sub": "g-staff", "email": "staff.oauth@test.org",
                               "email_verified": True}, monkeypatch)
    assert r.headers["location"].endswith("/login?oauth=failed")


def test_unverified_google_email_rejected(monkeypatch):
    _, r = _sign_in("google", {"sub": "g-2", "email": "unverified@test.org",
                               "email_verified": False}, monkeypatch)
    assert r.headers["location"].endswith("/login?oauth=failed")


def test_bad_state_rejected(monkeypatch):
    monkeypatch.setattr(oauth_router.httpx, "Client", _fake_client({}))
    c = new_client()
    c.get("/api/v1/auth/oauth/google/start", follow_redirects=False)
    r = c.get("/api/v1/auth/oauth/google/callback", params={"code": "x", "state": "wrong"},
              follow_redirects=False)
    assert r.headers["location"].endswith("/login?oauth=failed")
