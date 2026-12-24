"""Telegram Mini App API (/api/v1/mini) and its admin tools (/api/v1/admin/mini).

Anyone can read lessons, take the quiz and chat. Saving progress, observations and notification choices needs
a Telegram user (see services/mini_auth.py). Live fire data comes from the existing /api/v1/public endpoints.
"""

import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Deque, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import (
    MiniLesson,
    MiniLessonProgress,
    MiniNotificationPref,
    MiniObservation,
    MiniQuizQuestion,
    MiniQuizResult,
    MiniUser,
    TelegramSubscriber,
    User,
)
from app.security import aware, client_ip, require_admin, utcnow
from app.services import mini_audio, mini_chat_service
from app.services.audit import log_event
from app.services.mini_auth import mini_user, mini_user_optional
from app.services.mini_chat_service import PROVINCES_KM
from app.services import report_lifecycle
from app.services.report_service import (PhotoError, check_and_save_video, clean_photo, photo_path, photo_taken_at,
                                         save_photo, video_path, video_taken_at)

router = APIRouter(prefix="/api/v1/mini", tags=["mini app"])
admin_router = APIRouter(prefix="/api/v1/admin/mini", tags=["mini app admin"], dependencies=[Depends(require_admin)])

Lang = Literal["km", "en"]
Kind = Literal["smoke", "flames", "burnt", "other"]
Status = Literal["unverified", "in_review", "reviewed", "rejected"]
MAX_OBSERVATIONS_PER_DAY = 10

# --------------------------------------------------------------------------- small rate limiter
# Per Telegram user, not per IP: behind the web proxy all visitors share one IP address.

_HITS: Dict[str, Deque[float]] = defaultdict(deque)


def _limit(request: Request, user: Optional[MiniUser], bucket: str, per_minute: int, guest_per_minute: int) -> None:
    if not get_settings().rate_limit_enabled:
        return
    who = f"u{user.id}" if user else f"ip{client_ip(request)}"
    q, now = _HITS[f"{bucket}:{who}"], time.monotonic()
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= (per_minute if user else guest_per_minute):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute.")
    q.append(now)
    if len(_HITS) > 5000:  # forget people who left
        for key in [k for k, v in _HITS.items() if not v or now - v[-1] > 60]:
            del _HITS[key]


# --------------------------------------------------------------------------- public content


@router.get("/config")
def config() -> Dict[str, Any]:
    s = get_settings()
    channel = s.telegram_public_url.strip()
    return {
        "ai_enabled": bool(s.gemini_api_key.strip()),
        "bot_url": s.telegram_bot_url or None,
        "channel_url": channel if channel.startswith("https://t.me/") else None,
        "notifications_ready": bool(s.telegram_bot_token.strip()),
        "dev_login": s.mini_dev_login_allowed,
        "provinces": [{"en": en, "km": km} for en, km in PROVINCES_KM.items()],
    }


def _lesson_out(les: MiniLesson) -> Dict[str, Any]:
    return {"id": les.id, "slug": les.slug, "category": les.category, "icon": les.icon,
            "title": {"en": les.title_en, "km": les.title_km}, "content": {"en": les.content_en, "km": les.content_km},
            "sort": les.sort, "published": les.published}


@router.get("/lessons")
def lessons(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = db.query(MiniLesson).filter(MiniLesson.published.is_(True)).order_by(MiniLesson.sort, MiniLesson.id).all()
    return [_lesson_out(r) for r in rows]


def _questions(db: Session) -> List[MiniQuizQuestion]:
    return (db.query(MiniQuizQuestion).filter(MiniQuizQuestion.published.is_(True))
            .order_by(MiniQuizQuestion.sort, MiniQuizQuestion.id).all())


@router.get("/quiz")
def quiz(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """Questions without the answers; /quiz/check gives the answer after the user chose."""
    return [{"id": q.id, "question": {"en": q.question_en, "km": q.question_km},
             "options": {"en": q.options_en, "km": q.options_km}} for q in _questions(db)]


@router.get("/quiz/{qid}/audio")
async def quiz_audio(qid: int, lang: Literal["km", "en"] = "km", part: Literal["question", "answer"] = "question",
                     db: Session = Depends(get_db)) -> Response:
    """The question with its choices (part=question), or the right answer and why (part=answer), read aloud."""
    q = db.get(MiniQuizQuestion, qid)
    if q is None or not q.published:
        raise HTTPException(status_code=404, detail="Question not found.")
    try:
        data = await mini_audio.speech(db, mini_audio.quiz_text(q, lang, part), lang)
    except mini_audio.AudioUnavailable as exc:
        raise HTTPException(status_code=503, detail="Sound is not available right now.") from exc
    return Response(content=data, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=86400"})


class SpeechIn(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
    lang: Lang


@router.post("/speech")
async def speech(body: SpeechIn, request: Request, db: Session = Depends(get_db)) -> Response:
    """What the robot says on a screen, read aloud. No account needed (an expired Telegram sign-in must not
    silence the robot). Saved recordings are free; new ones are limited per visitor."""
    text = mini_audio.clean(body.text, body.lang)
    if not text:
        raise HTTPException(status_code=422, detail="Nothing to read.")
    data = mini_audio.cached(db, text, body.lang)
    if data is None:
        _limit(request, None, "speech", 0, 40)
        try:
            data = await mini_audio.speech(db, text, body.lang)
        except mini_audio.AudioUnavailable as exc:
            raise HTTPException(status_code=503, detail="Sound is not available right now.") from exc
    return Response(content=data, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})


class CheckIn(BaseModel):
    question_id: int
    choice: int = Field(ge=0, le=9)


@router.post("/quiz/check")
def quiz_check(body: CheckIn, db: Session = Depends(get_db)) -> Dict[str, Any]:
    q = db.get(MiniQuizQuestion, body.question_id)
    if q is None or not q.published:
        raise HTTPException(status_code=404, detail="Question not found.")
    return {"correct": body.choice == q.correct_index, "correct_index": q.correct_index,
            "explanation": {"en": q.explanation_en, "km": q.explanation_km}}


class QuizIn(BaseModel):
    answers: Dict[int, int] = Field(max_length=200)


@router.post("/quiz/submit")
def quiz_submit(body: QuizIn, request: Request, user: Optional[MiniUser] = Depends(mini_user_optional),
                db: Session = Depends(get_db)) -> Dict[str, Any]:
    """The score is counted here, never taken from the app. Guests get a score that is not saved."""
    _limit(request, user, "quiz", 10, 120)
    qs = _questions(db)
    if not qs or set(body.answers) != {q.id for q in qs}:
        raise HTTPException(status_code=422, detail="Please answer every question. Start the quiz again if it was updated.")
    score = sum(body.answers[q.id] == q.correct_index for q in qs)
    if user:
        db.add(MiniQuizResult(user_id=user.id, score=score, total=len(qs)))
        db.commit()
    return {"score": score, "total": len(qs), "saved": user is not None}


# --------------------------------------------------------------------------- chat


class Turn(BaseModel):
    role: Literal["user", "bot"]
    text: str = Field(max_length=4000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    language: Lang = "km"
    history: List[Turn] = Field(default_factory=list, max_length=8)


@router.post("/chat")
async def chat(body: ChatIn, request: Request, user: Optional[MiniUser] = Depends(mini_user_optional),
               db: Session = Depends(get_db)) -> Dict[str, Any]:
    _limit(request, user, "chat", 12, 60)
    if not body.message.strip():
        raise HTTPException(status_code=422, detail="Please write a question.")
    history = [t.model_dump() for t in body.history]
    while history and history[0]["role"] != "user":  # Gemini conversations must start with the user
        history.pop(0)
    return await mini_chat_service.answer(db, body.message, history, body.language)


# --------------------------------------------------------------------------- my account


def _me(db: Session, user: MiniUser) -> Dict[str, Any]:
    done = (db.query(MiniLesson.slug).join(MiniLessonProgress, MiniLessonProgress.lesson_id == MiniLesson.id)
            .filter(MiniLessonProgress.user_id == user.id, MiniLesson.published.is_(True)).all())
    results = (db.query(MiniQuizResult).filter(MiniQuizResult.user_id == user.id)
               .order_by(MiniQuizResult.id.desc()).limit(10).all())
    return {
        "name": user.name, "photo_url": user.photo_url, "language": user.language, "created_at": aware(user.created_at),
        "completed_lessons": [s for (s,) in done],
        "quiz_results": [{"score": r.score, "total": r.total, "completed_at": aware(r.completed_at)} for r in results],
        "observations": db.query(func.count(MiniObservation.id)).filter(MiniObservation.user_id == user.id).scalar() or 0,
    }


@router.get("/me")
def me(user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> Dict[str, Any]:
    return _me(db, user)


class MeIn(BaseModel):
    language: Lang


@router.put("/me")
def update_me(body: MeIn, user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> Dict[str, Any]:
    user.language = body.language
    db.commit()
    return _me(db, user)


def _delete_photo(name: Optional[str]) -> None:
    if name:
        try:
            photo_path(name).unlink()
        except FileNotFoundError:
            pass


@router.delete("/me", status_code=204)
def delete_me(user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> None:
    """Delete everything stored about this Telegram user, including the bot's own subscription record."""
    photos = [p for (p,) in db.query(MiniObservation.photo_filename).filter(MiniObservation.user_id == user.id)]
    for model in (MiniLessonProgress, MiniQuizResult, MiniObservation, MiniNotificationPref):
        db.query(model).filter(model.user_id == user.id).delete()
    db.query(TelegramSubscriber).filter(TelegramSubscriber.telegram_user_id == user.telegram_id).delete()
    db.query(MiniUser).filter(MiniUser.id == user.id).delete()
    db.commit()
    for p in photos:
        _delete_photo(p)


@router.post("/lessons/{slug}/complete")
def complete_lesson(slug: str, user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> Dict[str, Any]:
    les = db.query(MiniLesson).filter(MiniLesson.slug == slug, MiniLesson.published.is_(True)).first()
    if les is None:
        raise HTTPException(status_code=404, detail="Lesson not found.")
    if not db.query(MiniLessonProgress.id).filter_by(user_id=user.id, lesson_id=les.id).first():
        db.add(MiniLessonProgress(user_id=user.id, lesson_id=les.id))
        db.commit()
    return _me(db, user)


# --------------------------------------------------------------------------- observations (private)


def _observation_out(o: MiniObservation) -> Dict[str, Any]:
    return {"id": o.id, "province": o.province, "district": o.district, "place": o.place, "kind": o.kind,
            "description": o.description, "observed_at": aware(o.observed_at), "created_at": aware(o.created_at),
            "latitude": o.latitude, "longitude": o.longitude, "has_photo": bool(o.photo_filename),
            "status": o.status, "admin_note": o.admin_note, "reviewed_at": aware(o.reviewed_at),
            "has_video": bool(o.video_filename), "source": o.source or "miniapp", "severity": o.severity,
            "risk_pct": o.risk_pct, "ai_result": o.ai_result, "ai_checked_at": aware(o.ai_checked_at),
            "incident_id": o.incident_id, "media_taken_at": aware(o.media_taken_at),
            "media_date_source": o.media_date_source}


def _text(value: str, field: str, lo: int, hi: int) -> str:
    v = " ".join(value.split())
    if not lo <= len(v) <= hi:
        raise HTTPException(status_code=422, detail=f"{field}: write {lo} to {hi} characters.")
    return v


@router.post("/observations", status_code=201)
async def create_observation(
    request: Request,
    province: str = Form(),
    district: str = Form(),
    place: str = Form(),
    kind: Kind = Form(),
    description: str = Form(),
    observed_at: datetime = Form(),
    gps_consent: bool = Form(default=False),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    photo: Optional[UploadFile] = File(default=None),
    video: Optional[UploadFile] = File(default=None),
    user: MiniUser = Depends(mini_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _limit(request, user, "observation", 4, 0)
    if province not in PROVINCES_KM:
        raise HTTPException(status_code=422, detail="Choose a province from the list.")
    now = utcnow()
    if observed_at.tzinfo is None:
        raise HTTPException(status_code=422, detail="The time must include a time zone.")
    observed_at = observed_at.astimezone(timezone.utc)
    if observed_at > now + timedelta(minutes=5) or observed_at < now - timedelta(days=30):
        raise HTTPException(status_code=422, detail="The time must be within the last 30 days.")
    if not gps_consent:
        latitude = longitude = None  # a location without consent is dropped, not stored
    elif latitude is None or longitude is None or not (9.5 <= latitude <= 15 and 102 <= longitude <= 108):
        raise HTTPException(status_code=422, detail="The GPS location must be in Cambodia.")
    row = MiniObservation(
        user_id=user.id, province=province, district=_text(district, "District", 2, 64), place=_text(place, "Place", 2, 200),
        kind=kind, description=_text(description, "Description", 10, 1500), observed_at=observed_at,
        latitude=latitude, longitude=longitude, status="unverified",
    )
    recent = (db.query(func.count(MiniObservation.id))
              .filter(MiniObservation.user_id == user.id, MiniObservation.created_at > now - timedelta(days=1)).scalar())
    if recent >= MAX_OBSERVATIONS_PER_DAY:
        raise HTTPException(status_code=429, detail="You can send 10 observations per day.")
    if photo is not None and photo.filename:
        limit = get_settings().max_photo_mb * 1024 * 1024
        try:
            raw_photo = await photo.read(limit + 1)
            row.media_taken_at = photo_taken_at(raw_photo)  # camera date, read before EXIF is removed
            row.media_date_source = "exif" if row.media_taken_at else None
            row.photo_filename = save_photo(clean_photo(raw_photo))  # removes EXIF / GPS
        except PhotoError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    if video is not None and video.filename:
        raw_video = await video.read(get_settings().max_photo_mb * 1024 * 1024 + 1)
        row.video_filename = check_and_save_video(raw_video, video.content_type or "")
        row.media_taken_at = row.media_taken_at or video_taken_at(raw_video)
        if row.media_taken_at and not row.media_date_source:
            row.media_date_source = "video"
    db.add(row)
    db.commit()
    return _observation_out(row)


@router.get("/observations")
def my_observations(user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = (db.query(MiniObservation).filter(MiniObservation.user_id == user.id)
            .order_by(MiniObservation.id.desc()).limit(100).all())
    return [_observation_out(r) for r in rows]


def _photo(o: Optional[MiniObservation]) -> FileResponse:
    try:
        if o is None or not o.photo_filename:
            raise FileNotFoundError
        return FileResponse(photo_path(o.photo_filename), media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Photo not found.") from exc


@router.get("/observations/{oid}/photo")
def my_photo(oid: int, user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> FileResponse:
    return _photo(db.query(MiniObservation).filter_by(id=oid, user_id=user.id).first())


# --------------------------------------------------------------------------- notifications (opt-in)


class NotifyIn(BaseModel):
    enabled: bool
    province: Optional[str] = None
    language: Lang = "km"


def _notify_out(p: Optional[MiniNotificationPref]) -> Dict[str, Any]:
    return {"enabled": bool(p and p.enabled), "province": p.province if p else None, "language": p.language if p else "km"}


@router.get("/notifications")
def get_notifications(user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> Dict[str, Any]:
    return _notify_out(db.get(MiniNotificationPref, user.id))


@router.put("/notifications")
def put_notifications(body: NotifyIn, user: MiniUser = Depends(mini_user), db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Messages are only sent by the existing alert sender, after an admin approves an alert."""
    if body.enabled and body.province not in PROVINCES_KM:
        raise HTTPException(status_code=422, detail="Choose a province from the list.")
    pref = db.get(MiniNotificationPref, user.id) or MiniNotificationPref(user_id=user.id, enabled=False)
    sub = db.query(TelegramSubscriber).filter(TelegramSubscriber.telegram_user_id == user.telegram_id).first()
    # Areas followed with the bot's /subscribe command stay; only this screen's own province changes.
    places = [p for p in (sub.subscriptions if sub else []) if not (pref.enabled and p == pref.province)]
    if body.enabled and body.province not in places:
        places.append(body.province)
    if sub is None and places:
        sub = TelegramSubscriber(telegram_user_id=user.telegram_id, subscriptions=[])
        db.add(sub)
    if sub is not None:
        sub.subscriptions, sub.language, sub.updated_at = places, body.language, utcnow()
    pref.enabled, pref.province, pref.language = body.enabled, body.province if body.enabled else None, body.language
    db.add(pref)
    db.commit()
    return _notify_out(pref)


# --------------------------------------------------------------------------- admin


@admin_router.get("/stats")
def admin_stats(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Totals only, no names."""
    n = lambda col, *f: db.query(func.count(col)).filter(*f).scalar() or 0  # noqa: E731
    avg = db.query(func.avg(MiniQuizResult.score * 100.0 / MiniQuizResult.total)).scalar()
    return {
        "users": n(MiniUser.id), "active_7d": n(MiniUser.id, MiniUser.last_seen_at > utcnow() - timedelta(days=7)),
        "lessons_completed": n(MiniLessonProgress.id), "quizzes_taken": n(MiniQuizResult.id),
        "quiz_average": round(float(avg)) if avg is not None else None,
        "observations": n(MiniObservation.id), "to_review": n(MiniObservation.id, MiniObservation.status == "unverified"),
        "notifications_on": n(MiniNotificationPref.user_id, MiniNotificationPref.enabled.is_(True)),
    }


@admin_router.get("/observations")
def admin_observations(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = (db.query(MiniObservation, MiniUser.name).join(MiniUser, MiniUser.id == MiniObservation.user_id)
            .order_by(MiniObservation.id.desc()).limit(300).all())
    return [{**_observation_out(o), "user_name": name} for o, name in rows]


class ReviewIn(BaseModel):
    status: Status
    admin_note: Optional[str] = Field(default=None, max_length=500)


def _obs(db: Session, oid: int) -> MiniObservation:
    o = db.get(MiniObservation, oid)
    if o is None:
        raise HTTPException(status_code=404, detail="Observation not found.")
    return o


@admin_router.put("/observations/{oid}")
def admin_review(oid: int, body: ReviewIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> Dict[str, Any]:
    o = _obs(db, oid)
    o.status, o.admin_note = body.status, (body.admin_note or "").strip() or None
    o.reviewed_at = None if body.status == "unverified" else utcnow()
    log_event(db, admin, "mini_observation_review", detail=f"#{oid} {body.status}")
    db.commit()
    return _observation_out(o)


@admin_router.delete("/observations/{oid}", status_code=204)
def admin_delete_observation(oid: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    o = _obs(db, oid)
    name = o.photo_filename
    db.delete(o)
    log_event(db, admin, "mini_observation_delete", detail=f"#{oid}")
    db.commit()
    _delete_photo(name)


@admin_router.post("/observations/{oid}/analyze")
async def admin_analyze(oid: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Gemini looks at the photo/video and XGBoost gives the fire chance near the place."""
    o = _obs(db, oid)
    await report_lifecycle.analyze(db, o)
    log_event(db, admin, "mini_observation_analyze", detail=f"#{oid} {o.ai_result.get('verdict')} {o.severity}")
    db.commit()
    return _observation_out(o)


class DispatchIn(BaseModel):
    team_id: Optional[int] = None  # empty = nearest active team


@admin_router.post("/observations/{oid}/dispatch")
async def admin_dispatch(oid: int, body: DispatchIn, admin: User = Depends(require_admin),
                         db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Send a confirmed report to a ranger team as a private task."""
    o = _obs(db, oid)
    try:
        sent = await report_lifecycle.dispatch(db, o, admin, body.team_id)
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    log_event(db, admin, "mini_observation_dispatch", sent["incident_id"], f"#{oid} -> {sent['team']}")
    db.commit()
    return {**_observation_out(o), "team": sent["team"]}


@admin_router.get("/observations/{oid}/video")
def admin_video(oid: int, db: Session = Depends(get_db)) -> FileResponse:
    o = _obs(db, oid)
    if not o.video_filename:
        raise HTTPException(status_code=404, detail="Video not found.")
    return FileResponse(video_path(o.video_filename), media_type="video/mp4", headers={"Cache-Control": "private, no-store"})


@admin_router.get("/observations/{oid}/photo")
def admin_photo(oid: int, db: Session = Depends(get_db)) -> FileResponse:
    return _photo(_obs(db, oid))


class LessonIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{1,62}$")
    category: Literal["detection", "education", "reporting"]
    icon: str = Field(min_length=1, max_length=16)
    title_en: str = Field(min_length=2, max_length=160)
    title_km: str = Field(min_length=2, max_length=160)
    content_en: str = Field(min_length=10, max_length=20000)
    content_km: str = Field(min_length=10, max_length=20000)
    sort: int = Field(default=100, ge=0, le=10000)
    published: bool = True


class QuestionIn(BaseModel):
    question_en: str = Field(min_length=5, max_length=400)
    question_km: str = Field(min_length=5, max_length=400)
    options_en: List[str] = Field(min_length=3, max_length=4)
    options_km: List[str] = Field(min_length=3, max_length=4)
    correct_index: int = Field(ge=0, le=3)
    explanation_en: str = Field(min_length=5, max_length=600)
    explanation_km: str = Field(min_length=5, max_length=600)
    sort: int = Field(default=100, ge=0, le=10000)
    published: bool = True

    @model_validator(mode="after")
    def _check(self) -> "QuestionIn":
        if len(self.options_en) != len(self.options_km):
            raise ValueError("Khmer and English need the same number of answers.")
        if self.correct_index >= len(self.options_en):
            raise ValueError("The correct answer must be one of the answers.")
        if any(not o.strip() or len(o) > 200 for o in [*self.options_en, *self.options_km]):
            raise ValueError("Every answer needs 1 to 200 characters.")
        return self


@admin_router.get("/lessons")
def admin_lessons(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    return [_lesson_out(x) for x in db.query(MiniLesson).order_by(MiniLesson.sort, MiniLesson.id)]


def _question_out(q: MiniQuizQuestion) -> Dict[str, Any]:
    return {"id": q.id, **{k: getattr(q, k) for k in QuestionIn.model_fields}}


@admin_router.get("/questions")
def admin_questions(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    return [_question_out(q) for q in db.query(MiniQuizQuestion).order_by(MiniQuizQuestion.sort, MiniQuizQuestion.id)]


def _save(db: Session, admin: User, model, rid: Optional[int], body: BaseModel, label: str):
    row = db.get(model, rid) if rid is not None else model()
    if row is None:
        raise HTTPException(status_code=404, detail="Not found.")
    if model is MiniLesson and db.query(MiniLesson.id).filter(MiniLesson.slug == body.slug, MiniLesson.id != (rid or 0)).first():
        raise HTTPException(status_code=409, detail="Another lesson already uses this short name.")
    for k, v in body.model_dump().items():
        setattr(row, k, v)
    db.add(row)
    db.flush()
    log_event(db, admin, f"mini_{label}_save", detail=f"#{row.id}")
    db.commit()
    return row


def _remove(db: Session, admin: User, model, rid: int, label: str) -> None:
    row = db.get(model, rid)
    if row is None:
        raise HTTPException(status_code=404, detail="Not found.")
    if model is MiniLesson:
        db.query(MiniLessonProgress).filter(MiniLessonProgress.lesson_id == rid).delete()
    db.delete(row)
    log_event(db, admin, f"mini_{label}_delete", detail=f"#{rid}")
    db.commit()


@admin_router.post("/lessons", status_code=201)
def add_lesson(body: LessonIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> Dict[str, Any]:
    return _lesson_out(_save(db, admin, MiniLesson, None, body, "lesson"))


@admin_router.put("/lessons/{rid}")
def edit_lesson(rid: int, body: LessonIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> Dict[str, Any]:
    return _lesson_out(_save(db, admin, MiniLesson, rid, body, "lesson"))


@admin_router.delete("/lessons/{rid}", status_code=204)
def delete_lesson(rid: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    _remove(db, admin, MiniLesson, rid, "lesson")


@admin_router.post("/questions", status_code=201)
def add_question(body: QuestionIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> Dict[str, Any]:
    return _question_out(_save(db, admin, MiniQuizQuestion, None, body, "question"))


@admin_router.put("/questions/{rid}")
def edit_question(rid: int, body: QuestionIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> Dict[str, Any]:
    return _question_out(_save(db, admin, MiniQuizQuestion, rid, body, "question"))


@admin_router.delete("/questions/{rid}", status_code=204)
def delete_question(rid: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    _remove(db, admin, MiniQuizQuestion, rid, "question")
