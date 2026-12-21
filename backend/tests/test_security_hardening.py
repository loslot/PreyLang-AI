"""Client IP behind proxies, API security headers, and API docs in production."""

from types import SimpleNamespace

from starlette.requests import Request

from app import security
from app.config import Settings


def _req(xff=None, peer="10.0.0.9"):
    headers = [(b"x-forwarded-for", xff.encode())] if xff is not None else []
    return Request({"type": "http", "method": "GET", "path": "/", "headers": headers, "client": (peer, 1234)})


def _hops(monkeypatch, n):
    monkeypatch.setattr(security, "get_settings", lambda: SimpleNamespace(trusted_proxy_hops=n))


def test_client_ip_ignores_forwarded_header_by_default(monkeypatch):
    _hops(monkeypatch, 0)
    assert security.client_ip(_req("1.2.3.4")) == "10.0.0.9"


def test_client_ip_takes_entry_left_of_trusted_proxies(monkeypatch):
    _hops(monkeypatch, 2)
    # A forged first entry from the client is ignored: only the last 2 come from our proxies.
    assert security.client_ip(_req("6.6.6.6, 203.0.113.7, 76.76.21.1")) == "203.0.113.7"


def test_client_ip_falls_back_to_peer_when_chain_is_short(monkeypatch):
    _hops(monkeypatch, 2)
    assert security.client_ip(_req("76.76.21.1")) == "10.0.0.9"
    assert security.client_ip(_req()) == "10.0.0.9"


def test_api_responses_carry_security_headers(client):
    r = client.get("/api/v1/auth/me")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    assert "default-src 'none'" in r.headers["Content-Security-Policy"]
    assert r.headers["Cache-Control"] == "private, no-store"


def test_api_docs_off_in_production_unless_enabled():
    assert Settings(environment="production").api_docs_on is False
    assert Settings(environment="production", api_docs_enabled=True).api_docs_on is True
    assert Settings(environment="development").api_docs_on is True
