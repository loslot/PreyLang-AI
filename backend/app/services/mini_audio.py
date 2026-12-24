"""Read-aloud audio for the Mini App, in Khmer and English.

Speech comes from Microsoft's neural voices through the edge-tts package. Each recording is made once
per voice + text and kept in the database (mini_audio), so a question is only sent out to be spoken
the first time anyone plays it, and again only after an admin changes its text.
"""

import asyncio
import hashlib
import json
import logging
import re
from pathlib import Path

from sqlalchemy.orm import Session

from app.models import MiniAudio, MiniQuizQuestion

logger = logging.getLogger(__name__)

VOICES = {"km": "km-KH-SreymomNeural", "en": "en-US-JennyNeural"}
_MAX_CHARS = 3000
_locks: dict[str, asyncio.Lock] = {}


class AudioUnavailable(RuntimeError):
    """The speech service could not be reached or returned nothing."""


async def _synthesize(text: str, voice: str) -> bytes:
    import edge_tts  # imported here so the app still starts if the package is missing

    out = bytearray()
    async for chunk in edge_tts.Communicate(text, voice, rate="-5%").stream():
        if chunk.get("type") == "audio":
            out.extend(chunk["data"])
    return bytes(out)


def _sentences(text: str) -> list[str]:
    """Split after ។ ? ! . so each request to the voice service is one short sentence."""
    parts = [p.strip() for p in re.split(r"(?<=[។?!.])\s+", text) if p.strip()]
    return parts or [text]


async def _synthesize_with_retry(text: str, voice: str, tries: int = 5) -> bytes:
    # The voice service now and then closes the connection before sending audio; a new try usually works.
    for attempt in range(1, tries + 1):
        try:
            return await asyncio.wait_for(_synthesize(text, voice), timeout=20)
        except Exception as exc:  # noqa: BLE001 - network, service or package problems all mean "no sound now"
            logger.warning("Read-aloud try %d/%d failed (%s)", attempt, tries, type(exc).__name__)
            if attempt == tries:
                raise AudioUnavailable from exc
            await asyncio.sleep(0.5 * attempt)
    raise AudioUnavailable


# Emoji, pictographs and arrows are not read aloud (the voice would say their names or stumble).
_SYMBOLS = re.compile("[\u2190-\u21ff\u2300-\u27bf\u2b00-\u2bff\ufe0f\u200d\U0001f000-\U0001faff]")
_NAME_KM = re.compile(r"PreyLang\s*AI|PreyLang", re.IGNORECASE)


def clean(text: str, lang: str) -> str:
    """Screen text made ready to be spoken: no emoji, no bullet marks, the app name said the Khmer way."""
    text = _SYMBOLS.sub(" ", text)
    text = re.sub(r"(^|\s)[-•!#]+\s", " ", text)
    if lang == "km":
        text = _NAME_KM.sub("ព្រៃឡង់ អេអាយ", text)
    return " ".join(text.split())


def _key(text: str, lang: str) -> tuple[str, str]:
    voice = VOICES[lang]
    text = " ".join(text.split())[:_MAX_CHARS]
    return hashlib.sha256(f"{voice}\n{text}".encode("utf-8")).hexdigest(), text


def cached(db: Session, text: str, lang: str) -> bytes | None:
    """The saved recording, or None if it has not been made yet."""
    row = db.get(MiniAudio, _key(text, lang)[0])
    return row.data if row else None


async def speech(db: Session, text: str, lang: str) -> bytes:
    """MP3 bytes of `text` read in `lang` ("km" or "en")."""
    voice = VOICES[lang]
    key, text = _key(text, lang)
    row = db.get(MiniAudio, key)
    if row:
        return row.data
    async with _locks.setdefault(key, asyncio.Lock()):  # two people pressing play at once make it once
        row = db.get(MiniAudio, key)
        if row:
            return row.data
        try:
            # Short pieces fail far less often than one long text; MP3 frames can simply be joined.
            data = b"".join([await _synthesize_with_retry(part, voice) for part in _sentences(text)])
        finally:
            _locks.pop(key, None)
        if not data:
            raise AudioUnavailable("empty audio")
        db.merge(MiniAudio(key=key, data=data))
        db.commit()
        return data


LETTERS = {"en": "ABCD", "km": "កខគឃ"}


def quiz_text(q: MiniQuizQuestion, lang: str, part: str) -> str:
    """What is read aloud: the question and its choices, or the right answer and why."""
    opts = q.options_km if lang == "km" else q.options_en
    letters = LETTERS[lang]
    if part == "answer":
        i = q.correct_index
        if lang == "km":
            return f"ចម្លើយត្រឹមត្រូវគឺ {letters[i]}៖ {opts[i]}។ {q.explanation_km}"
        return f"The right answer is {letters[i]}: {opts[i]}. {q.explanation_en}"
    sep, end = ("៖ ", "។") if lang == "km" else (": ", ".")
    choices = " ".join(f"{letters[i]}{sep}{o}{end}" for i, o in enumerate(opts[: len(letters)]))
    return f"{q.question_km if lang == 'km' else q.question_en} {choices}"


def screen_lines() -> list[tuple[str, str]]:
    """What the robot says on the first screens (copied from frontend/src/lib/mini/strings.ts).
    If the website text changes and this copy does not, that line is simply made on first play."""
    path = Path(__file__).with_name("mini_screen_lines.json")
    return [(clean(x["text"], x["lang"]), x["lang"]) for x in json.loads(path.read_text(encoding="utf-8"))]


async def warm_quiz_audio() -> None:
    """Make the first screens' lines and every quiz recording ahead of time, so nobody waits on first play.
    Runs once at startup."""
    from app.database import SessionLocal

    made = failed = in_a_row = 0
    with SessionLocal() as db:
        questions = db.query(MiniQuizQuestion).filter(MiniQuizQuestion.published.is_(True)).all()
        jobs = screen_lines() + [(quiz_text(q, lang, part), lang) for q in questions for lang in VOICES
                                 for part in ("question", "answer")]
        for text, lang in jobs:
            try:
                await speech(db, text, lang)
                made += 1
                in_a_row = 0
            except AudioUnavailable:
                failed += 1
                in_a_row += 1
                if in_a_row >= 4:
                    logger.warning("Robot voice warm-up stopped: the voice service is not answering")
                    return
            await asyncio.sleep(0.3)  # be gentle with the free voice service
    logger.info("Robot voice ready: %d recordings (%d failed, made on first play instead)", made, failed)
