"""Profile photo: upload, replace, view, delete; metadata stripped; only the owner's own photo."""

import io

from PIL import Image

from tests.conftest import login, make_user, new_client


def _image(fmt="PNG", size=(900, 600), color=(200, 60, 30), exif=False) -> bytes:
    img = Image.new("RGB", size, color)
    out = io.BytesIO()
    if exif:
        ex = Image.Exif()
        ex[0x010F] = "SecretCam"  # Make
        img.save(out, format="JPEG", exif=ex)
    else:
        img.save(out, format=fmt)
    return out.getvalue()


def _user_client(email="photo@example.org"):
    make_user(email, "correct-horse-battery")
    c = new_client()
    assert login(c, email, "correct-horse-battery").status_code == 200
    return c


def test_upload_view_replace_delete():
    c = _user_client()
    assert c.get("/api/v1/auth/me").json()["photo_url"] is None
    assert c.get("/api/v1/auth/me/photo").status_code == 404

    r = c.put("/api/v1/auth/me/photo", files={"file": ("me.png", _image(), "image/png")})
    assert r.status_code == 200, r.text
    url = r.json()["photo_url"]
    assert url.startswith("/api/v1/auth/me/photo?v=")

    img = c.get(url)
    assert img.status_code == 200 and img.headers["content-type"] == "image/jpeg"
    with Image.open(io.BytesIO(img.content)) as got:
        assert got.size == (512, 512)  # square crop

    r2 = c.put("/api/v1/auth/me/photo", files={"file": ("me.png", _image(color=(10, 10, 200)), "image/png")})
    assert r2.status_code == 200 and r2.json()["photo_url"] != url  # new URL busts the cache

    r3 = c.delete("/api/v1/auth/me/photo")
    assert r3.status_code == 200 and r3.json()["photo_url"] is None
    assert c.get("/api/v1/auth/me/photo").status_code == 404


def test_metadata_is_removed():
    c = _user_client("exif@example.org")
    assert c.put("/api/v1/auth/me/photo", files={"file": ("a.jpg", _image(exif=True), "image/jpeg")}).status_code == 200
    data = c.get("/api/v1/auth/me/photo").content
    assert b"SecretCam" not in data
    with Image.open(io.BytesIO(data)) as got:
        assert not got.getexif()


def test_rejects_non_images():
    c = _user_client("bad@example.org")
    r = c.put("/api/v1/auth/me/photo", files={"file": ("x.png", b"<svg onload=alert(1)>", "image/png")})
    assert r.status_code == 422
    gif = io.BytesIO()
    Image.new("RGB", (10, 10)).save(gif, format="GIF")
    assert c.put("/api/v1/auth/me/photo", files={"file": ("x.gif", gif.getvalue(), "image/gif")}).status_code == 422


def test_needs_login_and_csrf():
    anon = new_client()
    assert anon.get("/api/v1/auth/me/photo").status_code == 401
    c = _user_client("csrf@example.org")
    del c.headers["X-CSRF-Token"]
    assert c.put("/api/v1/auth/me/photo", files={"file": ("me.png", _image(), "image/png")}).status_code == 403


def test_admin_has_own_photo(client):
    r = client.put("/api/v1/auth/me/photo", files={"file": ("me.png", _image(), "image/png")})
    assert r.status_code == 200 and r.json()["photo_url"]
    assert client.get("/api/v1/auth/me/photo?scope=admin").status_code == 200
    assert client.delete("/api/v1/auth/me/photo").json()["photo_url"] is None


def test_deleting_account_removes_photo():
    from app.database import SessionLocal
    from app.models import UserPhoto

    c = _user_client("gone@example.org")
    c.put("/api/v1/auth/me/photo", files={"file": ("me.png", _image(), "image/png")})
    assert c.post("/api/v1/auth/delete-account", json={"password": "correct-horse-battery"}).status_code == 204
    with SessionLocal() as db:
        assert db.query(UserPhoto).count() == 0


def test_admin_sees_user_photos_but_users_cannot(client):
    c = _user_client("seen@example.org")
    c.put("/api/v1/auth/me/photo", files={"file": ("me.png", _image(), "image/png")})
    rows = {r["email"]: r for r in client.get("/api/v1/admin/users", params={"q": "seen@"}).json()["items"]}
    url = rows["seen@example.org"]["photo_url"]
    assert url and url.startswith("/api/v1/admin/users/")
    r = client.get(url)
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    # A normal user cannot read other people's photos through the admin route.
    assert c.get(url).status_code in (401, 403)
    assert new_client().get(url).status_code == 401
    c.delete("/api/v1/auth/me/photo")
    rows = {r["email"]: r for r in client.get("/api/v1/admin/users", params={"q": "seen@"}).json()["items"]}
    assert rows["seen@example.org"]["photo_url"] is None
    assert client.get(url).status_code == 404
