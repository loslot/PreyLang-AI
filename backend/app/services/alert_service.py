"""Telegram alerts for incidents: draft -> admin approves -> admin sends. Never automatic.

Gemini writes only the short summary text. It receives fixed facts and may not change numbers
or places. The output is checked; on any failure the labelled template is used instead.
The three safe actions are fixed text (never written by AI) and never ask untrained people
to fight a fire. Khmer wording: NEEDS REVIEW BY A NATIVE SPEAKER.
"""

import asyncio
import secrets
import json
import logging
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from pydantic import BaseModel, Field

from app.config import get_settings
from app.models import Alert, Incident, WeatherObservation

logger = logging.getLogger(__name__)

KH_TZ = timezone(timedelta(hours=7))

RISK_KM = {
    "LOW": "ទាប",
    "MEDIUM": "មធ្យម",
    "HIGH": "ខ្ពស់",
    "CRITICAL": "ខ្ពស់បំផុត",
}

# Fixed safe actions (3). Trained rangers check; community members never fight fire.
SAFE_ACTIONS_KM = [
    "ឧទ្យានុរក្សដែលបានទទួលការបណ្តុះបណ្តាល៖ សូមទៅពិនិត្យទីតាំងនេះ ហើយរាយការណ៍ក្នុង PreyLang-AI។",
    "ប្រជាពលរដ្ឋ៖ កុំព្យាយាមពន្លត់ភ្លើងដោយខ្លួនឯង។ សូមនៅឱ្យឆ្ងាយពីផ្សែង និងភ្លើង។",
    "បើភ្លើងខិតជិតភូមិ ឬផ្ទះសម្បែង សូមទូរស័ព្ទទៅអាជ្ញាធរមូលដ្ឋានភ្លាមៗ។",
]
SAFE_ACTIONS_EN = [
    "Trained rangers: go and check this location, then report back in PreyLang-AI.",
    "Community members: do not try to put out the fire yourself. Stay away from smoke and fire.",
    "If the fire comes near a village or homes, call the local authorities right away.",
]

# Words that must never appear in AI-written summaries
FORBIDDEN_EN = ["extinguish", "put out", "fight the fire", "fight fire", "firebreak", "cause", "caused",
                "because of the weather", "wildfire risk"]
FORBIDDEN_KM = ["ពន្លត់", "បង្កឱ្យ", "បណ្តាលឱ្យ"]

KHMER_DIGITS = str.maketrans("០១២៣៤៥៦៧៨៩", "0123456789")


class _GeminiSummary(BaseModel):
    summary_km: str = Field(description="1-2 short sentences in Khmer.")
    summary_en: str = Field(description="1-2 short sentences in English with the same meaning.")


def _local_time(day: date, hhmm: str) -> Tuple[str, str]:
    if not hhmm:
        return day.isoformat(), ""
    t = datetime(day.year, day.month, day.day, int(hhmm[:2]), int(hhmm[2:]), tzinfo=timezone.utc).astimezone(KH_TZ)
    return t.date().isoformat(), t.strftime("%H:%M")


def build_facts(incident: Incident, weather: Optional[WeatherObservation]) -> Dict[str, Any]:
    settings = get_settings()
    local_date, local_time = _local_time(incident.incident_date, incident.last_time_utc)
    pct = round(incident.max_score * 100) if incident.max_score is not None else None
    return {
        "incident_id": incident.id,
        "place_en": incident.protected_area_name or "outside protected areas",
        "protected_area": incident.protected_area_name,
        "lat": round(incident.latitude, 4),
        "lon": round(incident.longitude, 4),
        "date": local_date,
        "time": local_time,
        "detections": incident.detection_count,
        "max_frp": round(incident.max_frp, 1),
        "score_pct": pct,
        "risk_level": incident.risk_level,
        "satellites": incident.satellites,
        "wind_from_deg": weather.wind_direction_deg if weather else None,
        "map_link": f"https://maps.google.com/?q={incident.latitude:.5f},{incident.longitude:.5f}",
        # Private ranger page (no login): only people in the Telegram group get this link.
        "web_link": f"{settings.public_web_url.rstrip('/')}/r/{ensure_ranger_token(incident)}",
    }


def ensure_ranger_token(incident: Incident) -> str:
    if not incident.ranger_token:
        incident.ranger_token = secrets.token_urlsafe(24)
    return incident.ranger_token


def template_summary(f: Dict[str, Any]) -> Tuple[str, str]:
    place_km = f"តំបន់ការពារ {f['protected_area']}" if f["protected_area"] else "តំបន់ក្រៅតំបន់ការពារ"
    km = (f"ផ្កាយរណប NASA បានរកឃើញភ្លើង {f['detections']} ចំណុច នៅ{place_km} "
          f"នៅថ្ងៃទី {f['date']} (ថាមពលភ្លើងខ្លាំងបំផុត {f['max_frp']} MW)។")
    en = (f"NASA satellites detected {f['detections']} fire points in "
          f"{f['protected_area'] or 'an area outside protected areas'} on {f['date']} "
          f"(strongest fire power {f['max_frp']} MW).")
    if f["score_pct"] is not None:
        km += f" ឱកាសដែល NASA រកឃើញភ្លើងនៅតំបន់នេះម្តងទៀតនៅថ្ងៃស្អែក៖ {f['score_pct']}%។"
        en += f" Chance that NASA detects fire in this area again tomorrow: {f['score_pct']}%."
    else:
        km += " មិនមានពិន្ទុគំរូសម្រាប់ថ្ងៃស្អែកទេ។"
        en += " No model score is available for tomorrow."
    return km, en


def _numbers(text: str) -> List[str]:
    return re.findall(r"\d+(?:[.,]\d+)?", text.translate(KHMER_DIGITS))


def allowed_numbers(f: Dict[str, Any]) -> set:
    allowed = {str(f["detections"]), str(f["max_frp"]), str(int(round(f["max_frp"]))), "0.25", "25", "100"}
    if f["score_pct"] is not None:
        allowed.add(str(f["score_pct"]))
    y, m, d = f["date"].split("-")
    allowed |= {y, m, d, str(int(m)), str(int(d)), f["date"]}
    if f["time"]:
        hh, mm = f["time"].split(":")
        allowed |= {hh, mm, str(int(hh)), str(int(mm))}
    for v in (f["lat"], f["lon"]):
        allowed |= {f"{v:.2f}", f"{v:.3f}", f"{v:.4f}", str(v)}
    return allowed


def validate_summary(km: str, en: str, f: Dict[str, Any]) -> Dict[str, Any]:
    allowed = allowed_numbers(f)
    checks: Dict[str, Any] = {}
    bad_numbers = sorted({n.replace(",", ".") for n in _numbers(km) + _numbers(en)} - allowed)
    checks["numbers_match_facts"] = not bad_numbers
    if bad_numbers:
        checks["unexpected_numbers"] = bad_numbers
    if f["protected_area"]:
        checks["place_named"] = f["protected_area"].lower() in en.lower() and f["protected_area"].lower() in km.lower()
    else:
        checks["place_named"] = True
    low = en.lower()
    checks["no_forbidden_words"] = not any(w in low for w in FORBIDDEN_EN) and not any(w in km for w in FORBIDDEN_KM)
    checks["score_meaning_kept"] = f["score_pct"] is None or ("tomorrow" in low and "ស្អែក" in km)
    checks["not_empty"] = bool(km.strip()) and bool(en.strip()) and len(km) < 600 and len(en) < 600
    checks["passed"] = all(v for k, v in checks.items() if k not in ("unexpected_numbers",))
    return checks


def _gemini_prompt(f: Dict[str, Any]) -> str:
    facts = {k: f[k] for k in ("place_en", "date", "time", "detections", "max_frp", "score_pct")}
    return f"""
You write very short field alerts for PreyLang-AI (Cambodia).
Write 1-2 plain sentences in Khmer (summary_km) and the same meaning in English (summary_en).

FACTS (use exactly; do not add, change, round or convert any number, date or place):
{json.dumps(facts, ensure_ascii=False)}

Meaning of score_pct: the chance that NASA satellites detect fire in this same area again tomorrow.
If score_pct is null, say that no score is available. Never call it "wildfire risk".
Rules:
- Say what NASA detected, where and when. Keep the place name exactly as given (English).
- Do not say what caused the fire. Do not mention weather.
- Do not give any instructions or actions (they are added separately).
- Simple words that a villager understands. No emoji.
""".strip()


def _call_gemini(prompt: str, model: str, api_key: str) -> Tuple[str, str]:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    resp = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.2, response_mime_type="application/json", response_schema=_GeminiSummary
        ),
    )
    parsed = _GeminiSummary(**json.loads((resp.text or "").strip()))
    return parsed.summary_km.strip(), parsed.summary_en.strip()


async def write_summary(f: Dict[str, Any]) -> Tuple[str, str, str, Dict[str, Any]]:
    """Returns (summary_km, summary_en, writer, validation)."""
    settings = get_settings()
    key = settings.gemini_api_key.strip()
    if key:
        try:
            km, en = await asyncio.to_thread(_call_gemini, _gemini_prompt(f), settings.gemini_model, key)
            checks = validate_summary(km, en, f)
            if checks["passed"]:
                return km, en, f"gemini:{settings.gemini_model}", checks
            reason = {"gemini_rejected": checks}
        except Exception as exc:  # noqa: BLE001
            logger.warning("Gemini failed: %s", exc)
            reason = {"gemini_error": str(exc)[:300]}
    else:
        reason = {"gemini": "not configured"}
    km, en = template_summary(f)
    checks = validate_summary(km, en, f)
    checks.update(reason)
    return km, en, "template", checks


def compose_message(f: Dict[str, Any], summary_km: str, summary_en: str, writer: str) -> str:
    level = f["risk_level"]
    risk_line_km = f"{RISK_KM[level]} ({f['score_pct']}%)" if level else "មិនមាន"
    risk_line_en = f"{level} ({f['score_pct']}%)" if level else "unavailable"
    place = f["protected_area"] or "ក្រៅតំបន់ការពារ / outside protected areas"
    when = f"{f['date']} {f['time']}".strip()
    lines = [
        "PreyLang-AI ការជូនដំណឹងភ្លើង / Fire alert",
        f"ទីកន្លែង / Place: {place} ({f['lat']}, {f['lon']})",
        f"ពេលវេលា / Time: {when} (ម៉ោងកម្ពុជា / Cambodia time)",
        f"ឱកាសរកឃើញភ្លើងថ្ងៃស្អែក / Chance of NASA detection tomorrow: {risk_line_km} / {risk_line_en}",
        "",
        summary_km,
        "",
        "អ្វីដែលត្រូវធ្វើ៖",
        *[f"{i}. {a}" for i, a in enumerate(SAFE_ACTIONS_KM, 1)],
        "",
        f"ផែនទី / Map: {f['map_link']}",
        f"ព័ត៌មានលម្អិត / Details: {f['web_link']}",
        "",
        f"EN: {summary_en}",
        "Actions: " + " ".join(f"{i}) {a}" for i, a in enumerate(SAFE_ACTIONS_EN, 1)),
        "",
        f"Text written by: {'Gemini (checked)' if writer.startswith('gemini') else 'template'}. "
        f"Data: NASA FIRMS ({f['satellites'] or 'VIIRS'}).",
    ]
    return "\n".join(lines)


async def create_draft(incident: Incident, weather: Optional[WeatherObservation]) -> Alert:
    facts = build_facts(incident, weather)
    km, en, writer, checks = await write_summary(facts)
    return Alert(
        incident_id=incident.id,
        status="draft",
        summary_km=km,
        summary_en=en,
        actions_km=list(SAFE_ACTIONS_KM),
        actions_en=list(SAFE_ACTIONS_EN),
        message_text=compose_message(facts, km, en, writer),
        writer=writer,
        validation=checks,
        facts=facts,
    )


async def send_telegram(text: str) -> str:
    """Send a message to the configured Telegram group. Returns the message id."""
    settings = get_settings()
    token, chat = settings.telegram_bot_token.strip(), settings.telegram_chat_id.strip()
    if not token or not chat:
        raise RuntimeError("Telegram is not configured (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID).")
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            json={"chat_id": chat, "text": text[:4000], "disable_web_page_preview": True},
        )
    data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    if resp.status_code != 200 or not data.get("ok"):
        raise RuntimeError(f"Telegram error {resp.status_code}: {data.get('description', resp.text[:200])}")
    return str(data["result"]["message_id"])
