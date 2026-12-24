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
import html
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from pydantic import BaseModel, Field

from app.config import get_settings
from app.models import Alert, Incident, TelegramSubscriber, WeatherObservation
from app.services.stats_service import Filters, summarize

logger = logging.getLogger(__name__)

KH_TZ = timezone(timedelta(hours=7))

RISK_DOT = {"CRITICAL": "🔴", "HIGH": "🟠", "MEDIUM": "🟡", "LOW": "🟢"}
# One large animated emoji sent just before each message, like a sticker.
STICKERS = {"incident": "🔥", "urgent": "🚨", "daily": "🛰", "early_warning": "⚠️", "ranger": "🚒"}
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
    from app.services.firms_service import find_community_protected_area
    cpa_name = find_community_protected_area(incident.latitude, incident.longitude)
    local_date, local_time = _local_time(incident.incident_date, incident.last_time_utc)
    pct = round(incident.max_score * 100) if incident.max_score is not None else None
    return {
        "incident_id": incident.id,
        "place_en": cpa_name or incident.protected_area_name or "outside protected areas",
        "protected_area": incident.protected_area_name,
        "community_protected_area": cpa_name,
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
        # Public channel alerts link to the rounded public map, never the ranger's exact point.
        "map_link": f"{settings.public_web_url.rstrip('/')}/map",
        # Private ranger page (no login): only people in the Telegram group get this link.
        "web_link": f"{settings.public_web_url.rstrip('/')}/r/{ensure_ranger_token(incident)}",
    }


def ensure_ranger_token(incident: Incident) -> str:
    if not incident.ranger_token:
        incident.ranger_token = secrets.token_urlsafe(24)
    return incident.ranger_token


def template_summary(f: Dict[str, Any]) -> Tuple[str, str]:
    label = f.get("community_protected_area") or f.get("protected_area")
    place_km = f"តំបន់ការពារ {label}" if label else "តំបន់ក្រៅតំបន់ការពារ"
    km = (f"ផ្កាយរណប NASA បានរកឃើញភ្លើង {f['detections']} ចំណុច នៅ{place_km} "
          f"នៅថ្ងៃទី {f['date']} (ថាមពលភ្លើងខ្លាំងបំផុត {f['max_frp']} MW)។")
    en = (f"NASA satellites detected {f['detections']} fire points in "
          f"{label or 'an area outside protected areas'} on {f['date']} "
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
    place = f.get("community_protected_area") or f["protected_area"]
    if place:
        checks["place_named"] = place.lower() in en.lower() and place.lower() in km.lower()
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
            km, en = await asyncio.to_thread(_call_gemini, _gemini_prompt(f), settings.active_gemini_model, key)
            checks = validate_summary(km, en, f)
            if checks["passed"]:
                return km, en, f"gemini:{settings.active_gemini_model}", checks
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
    """Channel fire alert (Telegram HTML): Khmer first, then English; key lines in bold."""
    e = html.escape
    level = f["risk_level"]
    dot = RISK_DOT.get(level or "", "⚪")
    place = f.get("community_protected_area") or f["protected_area"]
    place_km = e(place) if place else "ក្រៅតំបន់ការពារ"
    place_en = e(place) if place else "Outside protected areas"
    when = f"{f['date']} {f['time']}".strip()
    if level:
        risk = [f"{dot} <b>ឱកាសរកឃើញភ្លើងម្តងទៀតនៅថ្ងៃស្អែក៖ {RISK_KM[level]} ({f['score_pct']}%)</b>",
                f"{dot} <b>Chance of NASA detection tomorrow: {level.title()} ({f['score_pct']}%)</b>"]
    else:
        risk = ["⚪ <b>មិនទាន់មានការព្យាករណ៍សម្រាប់ថ្ងៃស្អែកទេ</b>", "⚪ <b>No forecast for tomorrow yet</b>"]
    lines = [
        "🔥 <b>ការជូនដំណឹងពីភ្លើងឆេះព្រៃ | Wildfire Alert</b>",
        *risk,
        "",
        f"📍 <b>ទីតាំង៖</b> {place_km}  |  <b>Place:</b> {place_en}",
        f"🕒 <b>ពេលវេលា / Time:</b> {when} (ម៉ោងកម្ពុជា / Cambodia time)",
        f"🛰 <b>ចំណុចភ្លើង / Fire points:</b> {f['detections']} · <b>{f['max_frp']} MW</b>",
        "",
        f"🇰🇭 {e(summary_km)}",
        "",
        "✅ <b>អ្វីដែលត្រូវធ្វើ</b>",
        *[f"{i}. {e(a)}" for i, a in enumerate(SAFE_ACTIONS_KM, 1)],
        "",
        f"🇬🇧 {e(summary_en)}",
        "",
        "✅ <b>What to do</b>",
        *[f"{i}. {e(a)}" for i, a in enumerate(SAFE_ACTIONS_EN, 1)],
        "",
        f"<i>ប្រភព / Source: NASA FIRMS ({e(f['satellites'] or 'VIIRS')}) · អត្ថបទ / Text: "
        f"{'Gemini (បានត្រួតពិនិត្យ / checked)' if writer.startswith('gemini') else 'គំរូស្តង់ដារ / template'}</i>",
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


def is_public_url(url: str) -> bool:
    """True if a phone outside this computer could open the URL (Telegram refuses localhost link buttons)."""
    from urllib.parse import urlparse

    host = (urlparse(url).hostname or "").lower()
    return urlparse(url).scheme in ("http", "https") and bool(host) and host not in ("localhost", "127.0.0.1", "0.0.0.0", "::1") \
        and not host.endswith(".local")


def alert_buttons(chat: bool = True) -> List[Tuple[str, str]]:
    """Tap buttons under an alert: the fire map, and (in the channel) a private chat with the bot."""
    settings = get_settings()
    buttons = [("🗺 មើលផែនទី / Open the map", f"{settings.public_web_url.rstrip('/')}/map")]
    if chat and settings.telegram_bot_url:
        buttons.append(("💬 សួរ bot / Chat with the bot", f"{settings.telegram_bot_url}?start=channel"))
    return [(label, url) for label, url in buttons if is_public_url(url)]


# "🗺 <b>ផែនទី / Map:</b> https://…" and "💬 … bot …: https://…" lines in alerts written before the buttons existed.
_LINK_LINE = re.compile(r"^\s*(?:🗺|💬)\ufe0f?\s.*https?://\S+\s*$")


def links_to_buttons(text: str) -> Tuple[str, List[Tuple[str, str]]]:
    """Channel alert text without its map / bot link lines, and the buttons that replace them."""
    lines = [ln for ln in text.split("\n") if not _LINK_LINE.match(ln)]
    while lines and not lines[-1].strip():
        lines.pop()
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)), alert_buttons()


async def send_telegram(text: str, chat_id: Optional[str] = None,
                        buttons: Optional[List[Tuple[str, str]]] = None,
                        html_mode: bool = False, sticker: Optional[str] = None,
                        chat_id_migrated: bool = False) -> str:
    """Send a message to the configured Telegram channel or a specific chat. Returns the message id.

    buttons: optional (label, url) link buttons shown under the message; they open in the phone's browser.
    html_mode: text uses Telegram HTML (<b>, <i>, <code>). If Telegram cannot read it, it is resent as plain text.
    sticker: one emoji sent alone first; Telegram shows it large and animated, like a sticker.
    """
    settings = get_settings()
    token = settings.telegram_bot_token.strip()
    chat = (chat_id or settings.effective_telegram_channel_id).strip()
    if not token or not chat:
        raise RuntimeError("Telegram is not configured (TELEGRAM_BOT_TOKEN / TELEGRAM_CHANNEL_ID).")
    if chat.startswith(("https://t.me/+", "http://t.me/+", "t.me/+")):
        raise RuntimeError(
            "Telegram invite links cannot receive bot messages. Use the group's numeric chat ID (usually starts with -100)."
        )
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload: Dict[str, Any] = {
        "chat_id": chat,
        "text": text[:4000],
        "disable_web_page_preview": True,
        **({"reply_markup": {"inline_keyboard": [[{"text": label, "url": u}] for label, u in buttons]}}
           if buttons else {}),
    }
    if html_mode:
        payload["parse_mode"] = "HTML"
    async with httpx.AsyncClient(timeout=20.0) as client:
        if sticker:
            try:
                await client.post(url, json={"chat_id": chat, "text": sticker})
            except httpx.HTTPError:
                pass  # the sticker is decoration; the alert itself still goes out
        resp = await client.post(url, json=payload)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        if html_mode and resp.status_code == 400 and "parse" in str(data.get("description", "")).lower():
            payload.pop("parse_mode")
            payload["text"] = html.unescape(re.sub(r"</?(b|i|u|s|code|pre|a)( [^>]*)?>", "", text))[:4000]
            resp = await client.post(url, json=payload)
            data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    new_chat = (data.get("parameters") or {}).get("migrate_to_chat_id")
    if resp.status_code == 400 and new_chat and not chat_id_migrated:
        # The group became a supergroup with a new ID: remember it for the team and send there.
        _remember_new_chat_id(chat, str(new_chat))
        return await send_telegram(text, chat_id=str(new_chat), buttons=buttons, html_mode=html_mode,
                                   sticker=sticker, chat_id_migrated=True)
    if resp.status_code != 200 or not data.get("ok"):
        raise RuntimeError(f"Telegram error {resp.status_code}: {data.get('description', resp.text[:200])}")
    return str(data["result"]["message_id"])


def editable_to_html(text: str) -> str:
    """Admin-edited text -> Telegram HTML. **bold**, __italic__ and `code` are the only formatting; the rest is escaped."""
    out = html.escape(text.replace("\r\n", "\n").strip())
    out = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", out, flags=re.S)
    out = re.sub(r"__(.+?)__", r"<i>\1</i>", out, flags=re.S)
    return re.sub(r"`([^`\n]+)`", r"<code>\1</code>", out)


def html_to_editable(text: str) -> str:
    """Telegram HTML -> the plain text with **bold** markers shown in the admin editor."""
    out = re.sub(r"</?b>", "**", text)
    out = re.sub(r"</?i>", "__", out)
    out = re.sub(r"</?code>", "`", out)
    return html.unescape(re.sub(r"</?(u|s|pre|a)( [^>]*)?>", "", out))


def _remember_new_chat_id(old: str, new: str) -> None:
    from app.database import SessionLocal
    from app.models import Team

    try:
        with SessionLocal() as db:
            for team in db.query(Team).filter(Team.telegram_chat_id == old):
                team.telegram_chat_id = new
                logger.info("Team %s: Telegram group upgraded, chat ID %s -> %s", team.name, old, new)
            db.commit()
    except Exception as exc:  # noqa: BLE001 - sending still works; the admin can update the ID by hand
        logger.warning("Could not save the new Telegram chat ID: %s", exc)


def build_daily_bulletin_facts(db) -> Dict[str, Any]:
    """Build real 24h + trend vs previous 24h facts for the 07:00 ICT daily news bulletin."""
    now_ict = datetime.now(KH_TZ)
    s24 = summarize(db, Filters(hours=24), top_n=5)
    s48 = summarize(db, Filters(hours=48), top_n=5)
    total_24 = int(s24["total"])
    prev_24 = max(0, int(s48["total"]) - total_24)
    diff = total_24 - prev_24
    n20 = next((s["detections"] for s in s24["by_satellite"] if s["satellite"] == "N20"), 0)
    n21 = next((s["detections"] for s in s24["by_satellite"] if s["satellite"] == "N21"), 0)
    return {
        "kind": "daily",
        "bulletin_date": now_ict.date().isoformat(),
        "time_ict": now_ict.strftime("%Y-%m-%d %H:%M ICT"),
        "total": total_24,
        "prev_24h": prev_24,
        "diff": diff,
        "n20": n20,
        "n21": n21,
        "in_protected_areas": int(s24["in_protected_areas"]),
        "provinces": [p["name"] for p in s24["top_provinces"][:3]],
        "top_provinces_detail": s24["top_provinces"][:3],
        "top_areas": [a["name"] for a in s24["top_protected_areas"][:3]],
        "largest": s24["largest"],
    }


def compose_news_bulletin(f: Dict[str, Any], kind: str = "daily") -> Tuple[str, str, str]:
    """Compose Khmer-first bilingual news bulletin. Returns (km, en, full_message).
    The map and the bot are tap buttons added when it is sent (see links_to_buttons)."""

    if kind == "urgent":
        place = f.get("protected_area") or "ក្រៅតំបន់ការពារ / outside protected areas"
        headline_km = f"🚨 ព័ត៌មានបន្ទាន់៖ រកឃើញភ្លើងព្រៃកម្រិតខ្ពស់បំផុតនៅ {f.get('protected_area') or 'កម្ពុជា'}"
        headline_en = f"🚨 URGENT: Critical fire detected in {f.get('protected_area') or 'Cambodia'}"
        km_facts = [
            f"• ទីកន្លែង៖ {place}",
            f"• ការរកឃើញ៖ {f['detections']} ចំណុច (ថាមពលភ្លើងខ្ពស់បំផុត {f['max_frp']} MW)",
            f"• ពេលវេលា៖ {f['date']} {f['time']} (ម៉ោងកម្ពុជា)",
        ]
        if f.get("score_pct") is not None:
            km_facts.append(f"• ឱកាសរកឃើញភ្លើងម្តងទៀតថ្ងៃស្អែក៖ {f['score_pct']}%")
        en_facts = [
            f"• Location: {f.get('protected_area') or 'Outside protected areas'}",
            f"• Detections: {f['detections']} (peak fire power {f['max_frp']} MW)",
            f"• Time: {f['date']} {f['time']} (Cambodia time)",
        ]
        if f.get("score_pct") is not None:
            en_facts.append(f"• Chance of NASA detection tomorrow: {f['score_pct']}%")
    else:
        total = f["total"]
        diff = f["diff"]
        trend_km = f"+{diff} ធៀបនឹងម្សិលមិញ" if diff > 0 else (f"{diff} ធៀបនឹងម្សិលមិញ" if diff < 0 else "ស្មើនឹងម្សិលមិញ")
        trend_en = f"+{diff} vs previous 24 h" if diff > 0 else (f"{diff} vs previous 24 h" if diff < 0 else "unchanged vs previous 24 h")
        provs = ", ".join(f["provinces"]) if f["provinces"] else "មិនមាន"
        provs_en = ", ".join(f["provinces"]) if f["provinces"] else "None"
        areas_km = ", ".join(f["top_areas"]) if f["top_areas"] else "មិនមាន"
        areas_en = ", ".join(f["top_areas"]) if f["top_areas"] else "None"
        largest = f.get("largest")
        largest_km = (
            f"{largest['frp']:.0f} MW នៅ {largest.get('commune') or largest.get('province') or 'កម្ពុជា'}"
            if largest else "មិនមាន"
        )
        largest_en = (
            f"{largest['frp']:.0f} MW in {largest.get('commune') or largest.get('province') or 'Cambodia'}"
            if largest else "None"
        )
        headline_km = f"🛰️ ព័ត៌មានភ្លើងព្រៃប្រចាំថ្ងៃ — {f['bulletin_date']}"
        headline_en = f"🛰 Daily Wildfire Bulletin — {f['bulletin_date']}"
        km_facts = [
            f"• សរុប ២៤ ម៉ោង៖ {total} ចំណុច (NOAA-20: {f['n20']}, NOAA-21: {f['n21']}) — {trend_km}",
            f"• ខេត្តច្រើនបំផុត៖ {provs}",
            f"• ក្នុងតំបន់ការពារ៖ {f['in_protected_areas']} ចំណុច ({areas_km})",
            f"• ភ្លើងធំបំផុត៖ {largest_km}",
        ]
        en_facts = [
            f"• Last 24 h: {total} detections (NOAA-20: {f['n20']}, NOAA-21: {f['n21']}) — {trend_en}",
            f"• Top provinces: {provs_en}",
            f"• In protected areas: {f['in_protected_areas']} ({areas_en})",
            f"• Largest fire: {largest_en}",
        ]

    safety_km = "សុវត្ថិភាព៖ កុំព្យាយាមពន្លត់ភ្លើងដោយខ្លួនឯង។ សូមជៀសវាងផ្សែង និងទាក់ទងអាជ្ញាធរមូលដ្ឋានបើមានអាសន្ន។"
    safety_en = "Safety: Do not try to fight fires yourself. Avoid smoke and contact local authorities in an emergency."
    src = "NASA FIRMS (NOAA-20/21), Open-Meteo, ODC"

    e = html.escape

    def bold_label(line: str) -> str:
        """'• Label: value' -> '• <b>Label:</b> value' (the label is what people scan for)."""
        head, sep, rest = line.partition("៖") if "៖" in line else line.partition(":")
        return f"<b>{e(head)}{sep}</b>{e(rest)}" if sep else e(line)

    lines = [
        f"<b>{e(headline_km)}</b>",
        f"🗓 {e(f.get('time_ict') or (f.get('date', '') + ' ' + f.get('time', '') + ' ICT').strip())}",
        "",
        *[bold_label(x) for x in km_facts],
        "",
        f"⚠️ <b>សុវត្ថិភាព៖</b> {e(safety_km.split('៖', 1)[1].strip())}",
        "",
        "━━━━━━━━━━━━",
        f"<b>{e(headline_en)}</b>",
        *[bold_label(x) for x in en_facts],
        "",
        f"⚠️ <b>Safety:</b> {e(safety_en.split(':', 1)[1].strip())}",
        "",
        f"<i>ប្រភព / Sources: {src}</i>",
    ]

    km_summary = "\n".join([headline_km, *km_facts])
    en_summary = "\n".join([headline_en, *en_facts])
    return km_summary, en_summary, "\n".join(lines)


def create_daily_bulletin_draft(db) -> Alert:
    """Create an unapproved daily news bulletin draft for admin review."""
    facts = build_daily_bulletin_facts(db)
    km, en, msg = compose_news_bulletin(facts, kind="daily")
    return Alert(
        incident_id=None,
        kind="daily",
        bulletin_date=datetime.now(KH_TZ).date(),
        status="draft",
        summary_km=km,
        summary_en=en,
        actions_km=[SAFE_ACTIONS_KM[1], SAFE_ACTIONS_KM[2]],
        actions_en=[SAFE_ACTIONS_EN[1], SAFE_ACTIONS_EN[2]],
        message_text=msg,
        writer="template",
        validation={"passed": True, "kind": "daily"},
        facts=facts,
    )


def create_urgent_bulletin_draft(incident: Incident, weather: Optional[WeatherObservation]) -> Alert:
    """Create an unapproved urgent news bulletin draft for a critical incident."""
    facts = build_facts(incident, weather)
    facts["kind"] = "urgent"
    km, en, msg = compose_news_bulletin(facts, kind="urgent")
    return Alert(
        incident_id=incident.id,
        kind="urgent",
        bulletin_date=datetime.now(KH_TZ).date(),
        status="draft",
        summary_km=km,
        summary_en=en,
        actions_km=list(SAFE_ACTIONS_KM),
        actions_en=list(SAFE_ACTIONS_EN),
        message_text=msg,
        writer="template",
        validation={"passed": True, "kind": "urgent"},
        facts=facts,
    )


async def notify_subscribers_for_broadcast(db, alert: Alert) -> int:
    """After admin approves and sends a daily/urgent broadcast, notify matching bot subscribers."""
    settings = get_settings()
    token = settings.telegram_bot_token.strip()
    if not token:
        return 0
    subs = db.query(TelegramSubscriber).all()
    sent = 0
    facts = alert.facts or {}
    affected_places = {
        str(x).lower()
        for x in [
            facts.get("protected_area"),
            *(facts.get("provinces") or []),
            *(facts.get("top_areas") or []),
        ]
        if x
    }
    for sub in subs:
        user_subs = [str(s).lower() for s in (sub.subscriptions or [])]
        if not user_subs:
            continue
        if affected_places and not any(s in p or p in s for s in user_subs for p in affected_places):
            # For daily bulletins with 0 fires, still send to subscribers if kind == 'daily'
            if alert.kind != "daily":
                continue
        text = alert.summary_km if sub.language == "km" else alert.summary_en
        text += "\n\nSources: NASA FIRMS (NOAA-20/21), Open-Meteo, ODC"
        try:
            await send_telegram(text, chat_id=sub.telegram_user_id, buttons=alert_buttons(chat=False))
            sent += 1
        except Exception as exc:  # noqa: BLE001
            logger.warning("Subscriber notify failed (%s): %s", sub.id, exc)
    return sent


# --------------------------------------------------------------------------- automatic early warning
# The one message kind that is sent WITHOUT admin approval (AUTO_EARLY_WARNING_ENABLED). It only
# repeats the model's "chance of NASA detection tomorrow" for named areas: no exact coordinates.

def _area_name(db, incident: Incident) -> str:
    if incident.protected_area_name:
        return incident.protected_area_name
    from app.models import WildfireHotspot

    top = db.get(WildfireHotspot, incident.top_detection_id) if incident.top_detection_id else None
    return (top.province if top and top.province else None) or "Cambodia"


def build_early_warning_facts(db, exclude_areas: Optional[set] = None) -> Optional[Dict[str, Any]]:
    """High-chance areas for tomorrow from the latest day of real detections. None when nothing qualifies."""
    from app.services.area_service import latest_data_date

    settings = get_settings()
    day = latest_data_date(db)
    if day is None:
        return None
    rows = (
        db.query(Incident)
        .filter(Incident.incident_date == day, Incident.max_score.isnot(None),
                Incident.max_score >= settings.auto_early_warning_min_score, Incident.status != "closed")
        .order_by(Incident.max_score.desc())
        .all()
    )
    areas: Dict[str, Dict[str, Any]] = {}
    for inc in rows:
        name = _area_name(db, inc)
        if exclude_areas and name.lower() in exclude_areas:
            continue
        a = areas.setdefault(name, {"name": name, "score_pct": round(inc.max_score * 100), "fires": 0,
                                    "risk_level": inc.risk_level, "protected": bool(inc.protected_area_name)})
        a["fires"] += inc.detection_count
    if not areas:
        return None
    top = list(areas.values())[: settings.auto_early_warning_max_areas]
    now_ict = datetime.now(KH_TZ)
    return {
        "kind": "early_warning",
        "data_date": day.isoformat(),
        "forecast_date": (day + timedelta(days=1)).isoformat(),
        "time_ict": now_ict.strftime("%Y-%m-%d %H:%M ICT"),
        "min_score_pct": round(settings.auto_early_warning_min_score * 100),
        "areas": top,
        "more_areas": len(areas) - len(top),
        "all_area_names": list(areas.keys()),  # every area counted as warned today, listed or not
    }


def compose_early_warning(f: Dict[str, Any]) -> Tuple[str, str, str]:
    headline_km = f"⚠️ ការព្រមានជាមុន៖ ហានិភ័យភ្លើងព្រៃខ្ពស់សម្រាប់ថ្ងៃ {f['forecast_date']}"
    headline_en = f"⚠️ EARLY WARNING: High wildfire chance for {f['forecast_date']}"
    km_rows = [f"• {a['name']} — ឱកាស {a['score_pct']}% ({RISK_KM.get(a['risk_level'] or '', '')})" for a in f["areas"]]
    en_rows = [f"• {a['name']} — {a['score_pct']}% chance ({(a['risk_level'] or '').title()})" for a in f["areas"]]
    if f.get("more_areas"):
        km_rows.append(f"• និងតំបន់ {f['more_areas']} ផ្សេងទៀត (មើលផែនទី)")
        en_rows.append(f"• and {f['more_areas']} more area(s) (see map)")
    e = html.escape
    km_html = [f"{RISK_DOT.get(a['risk_level'] or '', '⚪')} <b>{e(a['name'])}</b> — ឱកាស <b>{a['score_pct']}%</b>"
               f" (កម្រិត{RISK_KM.get(a['risk_level'] or '', '')})" for a in f["areas"]]
    en_html = [f"{RISK_DOT.get(a['risk_level'] or '', '⚪')} <b>{e(a['name'])}</b> — <b>{a['score_pct']}%</b> chance"
               f" ({(a['risk_level'] or '').title()})" for a in f["areas"]]
    if f.get("more_areas"):
        km_html.append(f"➕ និងតំបន់ {f['more_areas']} ផ្សេងទៀត (សូមមើលផែនទី)")
        en_html.append(f"➕ and {f['more_areas']} more area(s) (see the map)")
    lines = [
        f"<b>{e(headline_km)}</b>",
        f"🛰 ផ្អែកលើទិន្នន័យ NASA ថ្ងៃ {f['data_date']} · {f['time_ict']}",
        "",
        *km_html,
        "",
        "🙏 <b>សូមប្រុងប្រយ័ត្ន៖</b> កុំដុតសំរាម ឬដុតចម្ការនៅពេលនេះ។ <b>កុំព្យាយាមពន្លត់ភ្លើងដោយខ្លួនឯង។</b> "
        "បើឃើញភ្លើងនៅជិតភូមិ សូមទូរស័ព្ទទៅអាជ្ញាធរមូលដ្ឋានភ្លាមៗ។",
        "",
        "━━━━━━━━━━━━",
        f"<b>{e(headline_en)}</b>",
        f"🛰 Based on NASA detections from {f['data_date']}.",
        *en_html,
        "",
        "🙏 <b>Please be careful:</b> do not burn rubbish or fields now. <b>Do not try to fight fires yourself.</b> "
        "If you see fire near a village, call the local authorities right away.",
        "",
        "<i>ការព្យាករណ៍ដោយម៉ូដែល AI — មិនមែនការធានាទេ / AI model forecast, not a certainty.</i>",
    ]
    return "\n".join([headline_km, *km_rows]), "\n".join([headline_en, *en_rows]), "\n".join(lines)


def early_warning_areas_sent_today(db, slot: Optional[str] = None) -> set:
    """Areas already warned today. With `slot`, warnings from OTHER scheduled slots today are not counted
    (so a re-scheduled test time warns again); manual "send now" warnings always count."""
    today = datetime.now(KH_TZ).date()
    sent = (db.query(Alert).filter(Alert.kind == "early_warning", Alert.bulletin_date == today,
                                   Alert.status == "sent").all())
    names = set()
    for al in sent:
        f = al.facts or {}
        if slot is not None and f.get("slot") not in (None, slot):
            continue
        names.update(str(n).lower() for n in (f.get("all_area_names") or [a["name"] for a in f.get("areas") or []]))
    return names


def early_warning_sent_in_slot(db, slot: str) -> bool:
    today = datetime.now(KH_TZ).date()
    sent = (db.query(Alert).filter(Alert.kind == "early_warning", Alert.bulletin_date == today,
                                   Alert.status == "sent").all())
    return any((al.facts or {}).get("slot") == slot for al in sent)


async def run_early_warning(db, dry_run: bool = False, slot: Optional[str] = None) -> Dict[str, Any]:
    """Post one early warning for areas not yet warned today (or in this scheduled `slot`). Returns what happened."""
    facts = build_early_warning_facts(db, exclude_areas=early_warning_areas_sent_today(db, slot))
    if facts is None:
        return {"sent": False, "reason": "No new high-chance areas to warn about today."}
    if slot is not None:
        facts = {**facts, "slot": slot}
    km, en, msg = compose_early_warning(facts)
    if dry_run:
        return {"sent": False, "reason": "preview", "message_text": msg, "facts": facts}
    settings = get_settings()
    alert = Alert(incident_id=None, kind="early_warning", bulletin_date=datetime.now(KH_TZ).date(),
                  status="draft", summary_km=km, summary_en=en,
                  actions_km=[SAFE_ACTIONS_KM[1], SAFE_ACTIONS_KM[2]], actions_en=[SAFE_ACTIONS_EN[1], SAFE_ACTIONS_EN[2]],
                  message_text=msg, writer="template", validation={"passed": True, "kind": "early_warning", "auto": True},
                  facts=facts)
    db.add(alert)
    try:
        text, buttons = links_to_buttons(msg)
        alert.telegram_message_id = await send_telegram(text, chat_id=settings.effective_telegram_alert_chat_id,
                                                         html_mode=True, sticker=STICKERS["early_warning"],
                                                         buttons=buttons)
        alert.status, alert.sent_at, alert.error = "sent", datetime.now(timezone.utc), None
    except Exception as exc:  # noqa: BLE001
        alert.status, alert.error = "failed", str(exc)[:500]
    from app.services.audit import log_event

    log_event(db, None, "early_warning_sent" if alert.status == "sent" else "early_warning_failed",
              detail=", ".join(a["name"] for a in facts["areas"]))
    db.commit()
    return {"sent": alert.status == "sent", "alert_id": alert.id, "error": alert.error,
            "areas": [a["name"] for a in facts["areas"]], "message_text": msg}
