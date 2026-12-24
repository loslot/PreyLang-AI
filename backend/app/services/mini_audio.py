"""Read-aloud audio for the Mini App, in Khmer and English.

Speech comes from Microsoft's neural voices through the edge-tts package. Each recording is made once
per voice + text and kept in the database (mini_audio), so a question is only sent out to be spoken
the first time anyone plays it, and again only after an admin changes its text.
"""

import asyncio
import hashlib
import logging
import re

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


async def speech(db: Session, text: str, lang: str) -> bytes:
    """MP3 bytes of `text` read in `lang` ("km" or "en")."""
    voice = VOICES[lang]
    text = " ".join(text.split())[:_MAX_CHARS]
    key = hashlib.sha256(f"{voice}\n{text}".encode("utf-8")).hexdigest()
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


async def warm_quiz_audio() -> None:
    """Make every quiz recording ahead of time, so nobody waits on first play. Runs once at startup."""
    from app.database import SessionLocal

    made = failed = in_a_row = 0
    with SessionLocal() as db:
        questions = db.query(MiniQuizQuestion).filter(MiniQuizQuestion.published.is_(True)).all()
        for q in questions:
            for lang in VOICES:
                for part in ("question", "answer"):
                    try:
                        await speech(db, quiz_text(q, lang, part), lang)
                        made += 1
                        in_a_row = 0
                    except AudioUnavailable:
                        failed += 1
                        in_a_row += 1
                        if in_a_row >= 4:
                            logger.warning("Quiz sound warm-up stopped: the voice service is not answering")
                            return
                    await asyncio.sleep(0.3)  # be gentle with the free voice service
    logger.info("Quiz sound ready: %d recordings (%d failed, made on first play instead)", made, failed)
