"""Field report photos: check type and size, remove all metadata (incl. GPS), store as JPEG."""

import io
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import BASE_DIR, get_settings

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_SIDE = 1600
REPORT_KINDS = ("fire", "farm_burning", "false_alarm", "put_out")

Image.MAX_IMAGE_PIXELS = 40_000_000  # refuse decompression bombs


class PhotoError(ValueError):
    pass


def upload_dir() -> Path:
    p = Path(get_settings().upload_dir)
    p = p if p.is_absolute() else BASE_DIR / p
    p.mkdir(parents=True, exist_ok=True)
    return p


def clean_photo(raw: bytes) -> bytes:
    """Return a new JPEG with no EXIF/GPS/metadata. Raises PhotoError if not a valid image."""
    if len(raw) > get_settings().max_photo_mb * 1024 * 1024:
        raise PhotoError(f"Photo larger than {get_settings().max_photo_mb} MB.")
    try:
        with Image.open(io.BytesIO(raw)) as probe:
            fmt = probe.format
            probe.verify()
        if fmt not in ALLOWED_FORMATS:
            raise PhotoError("Photo must be JPEG, PNG or WebP.")
        with Image.open(io.BytesIO(raw)) as img:
            img = ImageOps.exif_transpose(img)  # keep the visible orientation, then drop EXIF
            img = img.convert("RGB")
            img.thumbnail((MAX_SIDE, MAX_SIDE))
            clean = Image.new("RGB", img.size)
            clean.paste(img)  # copy pixels only: no info/exif/icc carried over
            out = io.BytesIO()
            clean.save(out, format="JPEG", quality=82, optimize=True)
            return out.getvalue()
    except PhotoError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise PhotoError("File is not a valid image.") from exc


AVATAR_SIDE = 512


def clean_avatar(raw: bytes) -> bytes:
    """Profile photo: centre-cropped square JPEG, no metadata. Raises PhotoError if not a valid image."""
    jpeg = clean_photo(raw)  # checks size, format and decompression bombs; strips EXIF/GPS
    with Image.open(io.BytesIO(jpeg)) as img:
        square = ImageOps.fit(img.convert("RGB"), (AVATAR_SIDE, AVATAR_SIDE), method=Image.Resampling.LANCZOS)
        out = io.BytesIO()
        square.save(out, format="JPEG", quality=85, optimize=True)
        return out.getvalue()


def save_photo(clean_jpeg: bytes) -> str:
    name = f"{secrets.token_hex(12)}.jpg"
    (upload_dir() / name).write_bytes(clean_jpeg)
    return name


def save_media(raw: bytes, suffix: str) -> str:
    """Store bounded report media under an unguessable name."""
    suffix = suffix.lower()
    if suffix not in {".jpg", ".mp4"}:
        raise PhotoError("Only JPEG photos and MP4 videos are supported.")
    name = f"{secrets.token_hex(12)}{suffix}"
    (upload_dir() / name).write_bytes(raw)
    return name


def photo_path(name: str) -> Path:
    if not name or "/" in name or "\\" in name or not name.endswith(".jpg"):
        raise FileNotFoundError(name)
    path = upload_dir() / name
    if not path.exists():
        raise FileNotFoundError(name)
    return path


def video_path(name: str) -> Path:
    if not name or "/" in name or "\\" in name or not name.endswith(".mp4"):
        raise FileNotFoundError(name)
    path = upload_dir() / name
    if not path.exists():
        raise FileNotFoundError(name)
    return path


def check_and_save_video(raw: bytes, content_type: str) -> str:
    """Short MP4 clip from a phone. Raises HTTP 413/415 for files that are too big or not MP4."""
    from fastapi import HTTPException

    limit = get_settings().max_photo_mb
    if len(raw) > limit * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"The video must be {limit} MB or smaller (a few seconds).")
    if content_type not in ("video/mp4", "video/quicktime") or raw[4:8] != b"ftyp":
        raise HTTPException(status_code=415, detail="The video must be an MP4 file.")
    return save_media(raw, ".mp4")


ICT = timezone(timedelta(hours=7))


def photo_taken_at(raw: bytes) -> Optional[datetime]:
    """Camera date from EXIF (DateTimeOriginal, else DateTime), read BEFORE clean_photo strips it.
    Phones write local time without a zone; in Cambodia that is UTC+7."""
    try:
        from PIL import Image

        exif = Image.open(io.BytesIO(raw)).getexif()
        value = exif.get_ifd(0x8769).get(36867) or exif.get(306)
        if not value:
            return None
        return datetime.strptime(str(value).strip()[:19], "%Y:%m:%d %H:%M:%S").replace(tzinfo=ICT).astimezone(timezone.utc)
    except Exception:  # noqa: BLE001 - no usable date is normal (screenshots, edited or forwarded photos)
        return None


def video_taken_at(raw: bytes) -> Optional[datetime]:
    """creation_time from the MP4 'mvhd' header (seconds since 1904-01-01 UTC). None when missing or zero."""
    i = raw.find(b"mvhd")
    if i < 0 or len(raw) < i + 20:
        return None
    version = raw[i + 4]
    secs = int.from_bytes(raw[i + 8:i + 16], "big") if version == 1 else int.from_bytes(raw[i + 8:i + 12], "big")
    if secs <= 0:
        return None
    try:
        when = datetime(1904, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=secs)
    except OverflowError:
        return None
    return when if datetime(2005, 1, 1, tzinfo=timezone.utc) < when < datetime.now(timezone.utc) + timedelta(days=1) else None
