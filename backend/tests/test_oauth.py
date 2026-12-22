"""Google sign-in: provider HTTP calls are faked, no network."""

from urllib.parse import parse_qs, urlparse

import pytest

from conftest import make_user, new_client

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
    assert r.status_code == 303 and r.headers["location"].endswith("/dashboard")
    c.headers["X-Auth-Scope"] = "user"
    me = c.get("/api/v1/auth/me")
    assert me.status_code == 200 and me.json()["email"] == "new.google@test.org"
    # Second sign-in reuses the same account.
    _, r2 = _sign_in("google", profile, monkeypatch)
    assert r2.headers["location"].endswith("/dashboard")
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
