"""Step-by-step fire report in the Telegram bot.

📸 Report a fire → where (📍 send location, or pick province > district > commune > village)
→ when (buttons or typed "21/12 14:30") → photo / short video → saved for the admin (see
telegram_bot_service._subscriber_media_report, which also screens it with Gemini).
"""
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import BotReportDraft
from app.services.geography_service import children

ICT = timezone(timedelta(hours=7))
DRAFT_TTL = timedelta(hours=2)
LEVEL_KM = {2: "ស្រុក/ខណ្ឌ", 4: "ឃុំ/សង្កាត់", 6: "ភូមិ"}
LEVEL_EN = {2: "district", 4: "commune", 6: "village"}
NAME_KEYS = {2: "province", 4: "district", 6: "commune", 8: "village"}
TIMES: List[Tuple[int, str, str]] = [
    (0, "🔥 ឥឡូវនេះ", "🔥 Right now"), (1, "⏱ ប្រហែល ១ ម៉ោងមុន", "⏱ About 1 hour ago"),
    (3, "⏱ ប្រហែល ៣ ម៉ោងមុន", "⏱ About 3 hours ago"), (8, "🌅 ព្រឹកមិញ", "🌅 Earlier today"),
    (24, "📅 ម្សិលមិញ", "📅 Yesterday"),
]

Reply = Dict[str, Any]


def _t(lang: str, km: str, en: str) -> str:
    return km if lang == "km" else en


def _cancel_btn(lang: str) -> Dict[str, str]:
    return {"text": _t(lang, "❌ បោះបង់", "❌ Cancel"), "callback_data": "rep:x"}


def get_draft(db: Session, chat_id: str) -> Optional[BotReportDraft]:
    d = db.get(BotReportDraft, chat_id)
    if d is None:
        return None
    updated = d.updated_at if d.updated_at.tzinfo else d.updated_at.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) - updated > DRAFT_TTL:
        db.delete(d)
        db.commit()
        return None
    return d


def _save(db: Session, chat_id: str, step: str, data: Dict[str, Any]) -> None:
    d = db.get(BotReportDraft, chat_id)
    if d is None:
        d = BotReportDraft(chat_id=chat_id, step=step, data=data)
        db.add(d)
    d.step, d.data, d.updated_at = step, dict(data), datetime.now(timezone.utc)
    db.commit()


def clear(db: Session, chat_id: str) -> None:
    d = db.get(BotReportDraft, chat_id)
    if d is not None:
        db.delete(d)
        db.commit()


def _msg(chat_id: str, text: str, markup: Optional[Dict[str, Any]] = None) -> Reply:
    out: Reply = {"method": "sendMessage", "chat_id": chat_id, "text": text}
    if markup:
        out["reply_markup"] = markup
    return out


def start(db: Session, chat_id: str, lang: str) -> Reply:
    _save(db, chat_id, "where", {"lang": lang})
    return _msg(chat_id, _t(lang,
        "📸 <b>រាយការណ៍ភ្លើងព្រៃ</b>\n\nជំហានទី ១/៣ · <b>តើភ្លើងនៅឯណា?</b>\n"
        "ផ្ញើទីតាំងរបស់អ្នក (ល្អបំផុត) ឬជ្រើសរើស ខេត្ត ស្រុក ឃុំ និងភូមិ។\n⚠️ កុំចូលទៅជិតភ្លើង។",
        "📸 <b>Report a wildfire</b>\n\nStep 1/3 · <b>Where is the fire?</b>\n"
        "Send your location (best), or choose the province, district, commune and village.\n⚠️ Do not go near the fire."),
        {"inline_keyboard": [
            [{"text": _t(lang, "📍 ផ្ញើទីតាំងរបស់ខ្ញុំ", "📍 Send my location"), "callback_data": "rep:loc"}],
            [{"text": _t(lang, "🗺 ជ្រើសរើសខេត្ត ស្រុក ឃុំ ភូមិ", "🗺 Choose province, district, commune, village"), "callback_data": "rep:u:"}],
            [_cancel_btn(lang)],
        ]}) | {"parse_mode": "HTML"}


def _unit_list(chat_id: str, lang: str, parent: str) -> Reply:
    units = children(parent)[:90]  # Telegram allows 100 buttons in one message
    if not parent:
        title = _t(lang, "🗺 សូមជ្រើសរើស <b>ខេត្ត/រាជធានី</b>", "🗺 Choose the <b>province</b>")
    else:
        title = _t(lang, f"🗺 សូមជ្រើសរើស <b>{LEVEL_KM[len(parent)]}</b>", f"🗺 Choose the <b>{LEVEL_EN[len(parent)]}</b>")
    per_row = 3 if len(parent) < 4 else 2
    btns = [{"text": u["km"] if lang == "km" else u["en"], "callback_data": f"rep:u:{u['code']}"} for u in units]
    rows = [btns[i:i + per_row] for i in range(0, len(btns), per_row)]
    nav = []
    if parent:
        nav.append({"text": _t(lang, "⬅️ ថយក្រោយ", "⬅️ Back"), "callback_data": f"rep:u:{parent[:-2]}"})
        nav.append({"text": _t(lang, "⏭ មិនដឹង · រំលង", "⏭ Not sure · skip"), "callback_data": f"rep:ok:{parent}"})
    rows.append(nav + [_cancel_btn(lang)])
    return _msg(chat_id, title, {"inline_keyboard": rows}) | {"parse_mode": "HTML"}


def _names_for(code: str) -> Dict[str, Dict[str, str]]:
    """English and Khmer names of each level along a unit code, e.g. 0102 -> province + district."""
    out: Dict[str, Dict[str, str]] = {}
    for n in range(2, len(code) + 1, 2):
        unit = next((u for u in children(code[:n - 2]) if u["code"] == code[:n]), None)
        if unit:
            out[NAME_KEYS[n]] = {"en": unit["en"], "km": unit["km"]}
    return out


def _ask_time(db: Session, chat_id: str, data: Dict[str, Any]) -> Reply:
    lang = data.get("lang", "km")
    _save(db, chat_id, "time", data)
    rows = [[{"text": km if lang == "km" else en, "callback_data": f"rep:t:{h}"}] for h, km, en in TIMES]
    rows.append([_cancel_btn(lang)])
    return _msg(chat_id, _t(lang,
        f"✅ ទីតាំង៖ <b>{place_text(data, lang)}</b>\n\nជំហានទី ២/៣ · <b>តើអ្នកឃើញភ្លើងនៅពេលណា?</b>\n"
        "ចុចប៊ូតុង ឬសរសេរ ថ្ងៃ/ខែ ម៉ោង:នាទី (ឧ. 21/12 14:30)។",
        f"✅ Place: <b>{place_text(data, lang)}</b>\n\nStep 2/3 · <b>When did you see the fire?</b>\n"
        "Tap a button, or type day/month hour:minute (e.g. 21/12 14:30)."),
        {"inline_keyboard": rows}) | {"parse_mode": "HTML"}


def _ask_media(db: Session, chat_id: str, data: Dict[str, Any]) -> Reply:
    lang = data.get("lang", "km")
    _save(db, chat_id, "media", data)
    seen = datetime.fromisoformat(data["observed_at"]).astimezone(ICT).strftime("%d/%m/%Y %H:%M")
    return _msg(chat_id, _t(lang,
        f"✅ ពេលវេលា៖ <b>{seen}</b> (ម៉ោងកម្ពុជា)\n\nជំហានទី ៣/៣ · <b>សូមផ្ញើរូបថត ឬវីដេអូខ្លី</b> (តិចជាង 8 MB) "
        "ហើយអាចសរសេរពណ៌នាខ្លីៗជាមួយ។\n💡 ផ្ញើជា «ឯកសារ (File)» ដើម្បីឱ្យ AI ពិនិត្យថ្ងៃថតបាន។",
        f"✅ Time: <b>{seen}</b> (Cambodia time)\n\nStep 3/3 · <b>Send a photo or short video</b> (under 8 MB), "
        "with a short description if you like.\n💡 Send it as a \u201cFile\u201d so the AI can check the date it was taken."),
        {"inline_keyboard": [[_cancel_btn(lang)]]}) | {"parse_mode": "HTML"}


def place_text(data: Dict[str, Any], lang: str) -> str:
    if data.get("lat") is not None:
        return f"GPS {data['lat']:.5f}, {data['lon']:.5f}"
    names = data.get("names") or {}
    parts = [names[k][lang if lang in ("km", "en") else "en"] for k in ("village", "commune", "district", "province") if k in names]
    return ", ".join(parts) or "—"


def on_callback(db: Session, chat_id: str, lang: str, data: str) -> Optional[Reply]:
    """Handle a rep:* button. Returns the reply, or None when the draft has expired."""
    if data == "rep:x":
        clear(db, chat_id)
        return _msg(chat_id, _t(lang, "❌ បានបោះបង់ការរាយការណ៍។", "❌ Report cancelled."), {"remove_keyboard": True})
    draft = get_draft(db, chat_id)
    if draft is None:
        return start(db, chat_id, lang)
    d = dict(draft.data)
    d["lang"] = lang
    if data == "rep:loc":
        _save(db, chat_id, "loc", d)
        return _msg(chat_id, _t(lang,
            "📍 សូមចុចប៊ូតុង «ផ្ញើទីតាំង» ខាងក្រោម។\nឬចុច 📎 → ទីតាំង (Location) → «ចែករំលែកទីតាំងផ្ទាល់ (Live Location)»។",
            "📍 Tap “Send location” below.\nOr tap 📎 → Location → “Share Live Location”."),
            {"keyboard": [[{"text": _t(lang, "📍 ផ្ញើទីតាំង", "📍 Send location"), "request_location": True}],
                          [{"text": _t(lang, "❌ បោះបង់", "❌ Cancel")}]],
             "resize_keyboard": True, "one_time_keyboard": True})
    if data.startswith("rep:u:"):
        code = data[6:]
        if code and not code.isdigit():
            return None
        _save(db, chat_id, "pick", d)
        if len(code) < 8 and (not code or children(code)):
            return _unit_list(chat_id, lang, code)
        data = f"rep:ok:{code}"  # a village (or a unit with nothing under it): done
    if data.startswith("rep:ok:"):
        code = data[7:]
        if not code.isdigit():
            return None
        d.update(names=_names_for(code), code=code, lat=None, lon=None)
        return _ask_time(db, chat_id, d)
    if data.startswith("rep:t:") and data[6:].isdigit() and draft.step == "time":
        d["observed_at"] = (datetime.now(timezone.utc) - timedelta(hours=int(data[6:]))).isoformat()
        return _ask_media(db, chat_id, d)
    return None


def on_location(db: Session, chat_id: str, lat: float, lon: float, live: bool) -> Reply:
    draft = get_draft(db, chat_id)
    d = dict(draft.data) if draft else {}
    d.update(lat=round(lat, 6), lon=round(lon, 6), live=live, names={})
    reply = _ask_time(db, chat_id, d)
    # Remove the one-time "Send location" keyboard first, in the same message chain.
    reply["pre"] = {"text": "📍 ✓", "reply_markup": {"remove_keyboard": True}}
    return reply


_TYPED = re.compile(r"^\s*(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\s+(\d{1,2})[:h.](\d{2})\s*$")


def on_text(db: Session, chat_id: str, text: str) -> Optional[Reply]:
    """Typed answers while a report is open: Cancel, or a date/time in the time step."""
    draft = get_draft(db, chat_id)
    if draft is None:
        return None
    lang = draft.data.get("lang", "km")
    if text in ("❌ បោះបង់", "❌ Cancel"):
        return on_callback(db, chat_id, lang, "rep:x")
    if draft.step != "time":
        return None
    m = _TYPED.match(text)
    if not m:
        return _msg(chat_id, _t(lang, "⏰ សូមសរសេរដូចនេះ៖ 21/12 14:30 ឬចុចប៊ូតុងខាងលើ។",
                                "⏰ Please type it like this: 21/12 14:30, or tap a button above."))
    day, month, year, hour, minute = m.groups()
    now = datetime.now(ICT)
    y = int(year) + (2000 if year and len(year) == 2 else 0) if year else now.year
    try:
        when = datetime(y, int(month), int(day), int(hour), int(minute), tzinfo=ICT)
    except ValueError:
        when = None
    if when is None or when > now + timedelta(minutes=10) or now - when > timedelta(days=14):
        return _msg(chat_id, _t(lang, "⏰ កាលបរិច្ឆេទនេះមិនត្រឹមត្រូវ (ត្រូវតែក្នុង ១៤ ថ្ងៃចុងក្រោយ)។",
                                "⏰ That date is not valid (it must be within the last 14 days)."))
    d = dict(draft.data)
    d["observed_at"] = when.astimezone(timezone.utc).isoformat()
    return _ask_media(db, chat_id, d)
