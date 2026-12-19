"""Field report photos: check type and size, remove all metadata (incl. GPS), store as JPEG."""

import io
import secrets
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
