"""Admins can edit an alert's Telegram text before it is sent."""
from app.services.alert_service import editable_to_html, html_to_editable


def test_edit_converts_bold_and_escapes_html():
    html = editable_to_html("🔥 **Fire** near <village> & __soon__ at `13.1, 105.2`")
    assert html == "🔥 <b>Fire</b> near &lt;village&gt; &amp; <i>soon</i> at <code>13.1, 105.2</code>"
    assert html_to_editable(html) == "🔥 **Fire** near <village> & __soon__ at `13.1, 105.2`"


def test_admin_edits_alert_before_sending(client):
    draft = client.post("/api/v1/admin/alerts/daily").json()
    assert client.post(f"/api/v1/admin/alerts/{draft['id']}/approve").status_code == 200
    r = client.put(f"/api/v1/admin/alerts/{draft['id']}/message", json={"text": "**ការជូនដំណឹង** Fire alert"})
    assert r.status_code == 200
    out = r.json()
    assert out["message_text"] == "<b>ការជូនដំណឹង</b> Fire alert"
    assert out["status"] == "draft" and "edited" in out["writer"]  # must be approved again
    bad = [{"text": ""}, {"text": "see http://x/r/abc"}, {"text": "x" * 3900}]
    for body in bad:
        assert client.put(f"/api/v1/admin/alerts/{draft['id']}/message", json=body).status_code == 422
    client.post(f"/api/v1/admin/alerts/{draft['id']}/discard")
    assert client.put(f"/api/v1/admin/alerts/{draft['id']}/message", json={"text": "late"}).status_code == 409
