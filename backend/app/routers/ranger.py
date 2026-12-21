"""Private ranger page data, reached only through the secret link in the Telegram alert (/r/<token>).

No login. Shows the one incident (exact location, so rangers can go there) and accepts a field report.
"""

from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import FieldReport, Incident
from app.routers.incidents import _local_time, _weather_for, report_out
from app.schemas import FieldReportOut
from app.security import limiter
from app.services.report_service import REPORT_KINDS, PhotoError, clean_photo, save_photo, save_media
from app.services.gemini_service import review_fire_media

router = APIRouter(prefix="/api/v1/ranger", tags=["ranger"])

LIMIT_REPORT = "10/minute"


def _by_token(db: Session, token: str) -> Incident:
    if not token or len(token) > 64:
        raise HTTPException(status_code=404, detail="Link not found.")
    inc = db.query(Incident).filter(Incident.ranger_token == token).first()
    if inc is None:
        raise HTTPException(status_code=404, detail="Link not found.")
    return inc


@router.get("/{token}")
def ranger_incident(token: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    inc = _by_token(db, token)
    w = _weather_for(db, inc)
    return {
        "incident_date": inc.incident_date,
        "local_time": _local_time(inc.incident_date, inc.last_time_utc),
        "latitude": inc.latitude,
        "longitude": inc.longitude,
        "radius_km": inc.radius_km,
        "detection_count": inc.detection_count,
        "max_frp": inc.max_frp,
        "max_score": inc.max_score,
        "risk_level": inc.risk_level,
        "protected_area_name": inc.protected_area_name,
        "status": inc.status,
        "wind_speed_kmh": w.wind_speed_kmh if w else None,
        "wind_toward_deg": round((w.wind_direction_deg + 180.0) % 360.0, 1) if w and w.wind_direction_deg is not None else None,
        "reports_count": len(inc.reports),
    }


@router.post("/{token}/reports", response_model=FieldReportOut, status_code=201)
@limiter.limit(LIMIT_REPORT)
async def ranger_report(
    request: Request,
    token: str,
    kind: str = Form(...),
    note: Optional[str] = Form(default=None, max_length=1000),
    reporter: str = Form(..., max_length=100),
    photo: Optional[UploadFile] = File(default=None),
    video: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
) -> FieldReportOut:
    """Field report from a ranger. Photos are cleaned of GPS/metadata."""
    if kind not in REPORT_KINDS:
        raise HTTPException(status_code=422, detail=f"kind must be one of {', '.join(REPORT_KINDS)}")
    if len(" ".join(reporter.split())) < 2:
        raise HTTPException(status_code=422, detail="Your name is required.")
    inc = _by_token(db, token)
    if photo is not None and photo.filename and video is not None and video.filename:
        raise HTTPException(status_code=422, detail="Send one photo or one video per report.")
    filename = video_filename = None
    gemini_review = None
    if photo is not None and photo.filename:
        raw = await photo.read(get_settings().max_photo_mb * 1024 * 1024 + 1)
        try:
            clean = clean_photo(raw)
            filename = save_photo(clean)
            gemini_review = await review_fire_media(clean, "image/jpeg")
        except PhotoError as exc:
            raise HTTPException(status_code=415, detail=str(exc)) from exc
    if video is not None and video.filename:
        raw = await video.read(get_settings().max_photo_mb * 1024 * 1024 + 1)
        if len(raw) > get_settings().max_photo_mb * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"Video must be {get_settings().max_photo_mb} MB or smaller.")
        if video.content_type != "video/mp4" or not raw[4:8] == b"ftyp":
            raise HTTPException(status_code=415, detail="Video must be an MP4 file.")
        video_filename = save_media(raw, ".mp4")
        gemini_review = await review_fire_media(raw, "video/mp4")
    report = FieldReport(incident_id=inc.id, kind=kind, note=(note or "").strip() or None,
                         reporter=" ".join(reporter.split()), photo_filename=filename,
                         video_filename=video_filename,
                         gemini_review=__import__("json").dumps(gemini_review, ensure_ascii=False) if gemini_review else None)
    db.add(report)
    if inc.status in ("assigned", "alerted"):
        inc.status = "reviewing"
    db.commit()
    db.refresh(report)
    return report_out(report)


VOICE_TYPES = ("audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/aac")
# Other names phones and browsers give the same formats (a recorder app's .m4a file, for example).
VOICE_ALIASES = {
    "audio/x-m4a": "audio/mp4", "audio/m4a": "audio/mp4", "video/mp4": "audio/mp4",
    "audio/mp3": "audio/mpeg", "audio/x-wav": "audio/wav", "audio/wave": "audio/wav",
    "audio/x-aac": "audio/aac", "video/webm": "audio/webm", "audio/opus": "audio/ogg",
}
# Used when the browser sends no type (some Android file pickers).
VOICE_EXTENSIONS = {
    "webm": "audio/webm", "ogg": "audio/ogg", "oga": "audio/ogg", "opus": "audio/ogg", "m4a": "audio/mp4",
    "mp4": "audio/mp4", "mp3": "audio/mpeg", "wav": "audio/wav", "aac": "audio/aac",
}


def _voice_mime(content_type: Optional[str], filename: Optional[str]) -> Optional[str]:
    mime = (content_type or "").split(";")[0].strip().lower()
    mime = VOICE_ALIASES.get(mime, mime)
    if mime in VOICE_TYPES:
        return mime
    ext = (filename or "").rsplit(".", 1)[-1].lower() if "." in (filename or "") else ""
    return VOICE_EXTENSIONS.get(ext)


@router.post("/{token}/transcribe")
@limiter.limit("20/minute")
async def ranger_voice_note(request: Request, token: str, audio: UploadFile = File(...),
                            db: Session = Depends(get_db)) -> Dict[str, str]:
    """Voice note (Khmer or English) -> text for the report note. The audio is not stored."""
    from app.services.report_lifecycle import transcribe

    _by_token(db, token)
    mime = _voice_mime(audio.content_type, audio.filename)
    if not mime:
        raise HTTPException(status_code=415, detail="Unsupported audio format.")
    raw = await audio.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="The voice note is too long (max about 2 minutes).")
    try:
        text = await transcribe(raw, mime)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=503, detail="Voice typing is not available right now. Please type the note.") from exc
    return {"text": text[:1000]}
