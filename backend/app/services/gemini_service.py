import asyncio
import json
from typing import Dict, List, Optional

from pydantic import BaseModel, Field

from app.config import get_settings


class _GeminiAdvisorySchema(BaseModel):
    alert_khmer: str = Field(description="Concise wildfire early warning alert written in Khmer.")
    alert_english: str = Field(description="Concise wildfire early warning alert written in English.")
    recommended_actions_khmer: List[str] = Field(
        description="List of 4 actionable community and ranger response steps in Khmer."
    )


class _MediaReviewSchema(BaseModel):
    classification: str = Field(description="One of apparent_fire, apparent_smoke, no_clear_fire, or uncertain")
    summary_en: str = Field(description="Short visual observation in English, without inferring location or cause")
    summary_km: str = Field(description="Short Khmer translation of the visual observation")
    confidence: str = Field(description="One of low, medium, high")


async def review_fire_media(raw: bytes, mime_type: str) -> Dict[str, str]:
    """Gemini visual triage; never presents the result as a forecast or confirmed fire."""
    settings = get_settings()
    if not settings.gemini_api_key.strip():
        return {"classification": "uncertain", "summary_en": "Gemini is not configured; manual review required.",
                "summary_km": "មិនទាន់កំណត់ Gemini ទេ។ ត្រូវពិនិត្យដោយមនុស្ស។", "confidence": "low"}

    def call() -> Dict[str, str]:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key.strip())
        part = types.Part.from_bytes(data=raw, mime_type=mime_type)
        response = client.models.generate_content(
            model=settings.active_gemini_model,
            contents=["Assess only whether this media visibly shows wildfire flame or smoke. Return uncertain if unclear. Do not infer location, cause, danger, or make a forecast. This is a preliminary visual observation for human review.", part],
            config=types.GenerateContentConfig(temperature=0, response_mime_type="application/json", response_schema=_MediaReviewSchema),
        )
        parsed = _MediaReviewSchema(**json.loads((response.text or "").strip()))
        if parsed.classification not in {"apparent_fire", "apparent_smoke", "no_clear_fire", "uncertain"}:
            raise ValueError("Unexpected media classification")
        return parsed.model_dump()

    try:
        return await asyncio.wait_for(asyncio.to_thread(call), timeout=45)
    except Exception:
        return {"classification": "uncertain", "summary_en": "Visual review unavailable; manual review required.",
                "summary_km": "មិនអាចពិនិត្យរូបភាពបានទេ។ ត្រូវពិនិត្យដោយមនុស្ស។", "confidence": "low"}


_RISK_KHMER = {
    "LOW": "កម្រិតទាប (LOW)",
    "MEDIUM": "កម្រិតមធ្យម (MEDIUM)",
    "HIGH": "កម្រិតខ្ពស់ (HIGH)",
    "CRITICAL": "កម្រិតគ្រោះថ្នាក់ធ្ងន់ធ្ងរ (CRITICAL)",
}


def _fallback_advisory(
    *,
    latitude: float,
    longitude: float,
    risk_score: float,
    risk_level: str,
    frp: float,
    temp_max_c: float,
    wind_speed_kmh: float,
    soil_moisture: float,
    precip_mm: float,
    protected_area_name: Optional[str],
) -> Dict[str, object]:
    """Labelled template advisory used when Gemini is not configured or fails."""
    area_en = protected_area_name or f"Cambodia Rural Grid ({latitude:.2f}°N, {longitude:.2f}°E)"
    area_kh = (
        f"តំបន់ការពារ {protected_area_name}"
        if protected_area_name
        else f"តំបន់គោលដៅ ({latitude:.2f}°N, {longitude:.2f}°E)"
    )
    risk_kh = _RISK_KHMER.get(risk_level, risk_level)
    pct = round(risk_score * 100)

    # Score meaning: chance that NASA detects fire in the same 0.25° cell tomorrow.
    # Weather is reported as context only, never as a cause. Khmer wording: needs native review.
    alert_khmer = (
        f"ការជូនដំណឹងចំណុចក្តៅ [{risk_kh}]៖ ផ្កាយរណប NASA បានរកឃើញចំណុចក្តៅនៅ {area_kh} "
        f"(ថាមពលកំដៅ FRP {frp:.1f} MW)។ "
        f"PreyLang-AI ប៉ាន់ស្មានថា ឱកាសដែល NASA រកឃើញភ្លើងក្នុងក្រឡា 0.25° ដដែលនៅថ្ងៃស្អែក គឺ {pct}%។ "
        f"អាកាសធាតុថ្ងៃនោះ៖ សីតុណ្ហភាពអតិបរមា {temp_max_c:.1f}°C ខ្យល់ {wind_speed_kmh:.1f} km/h "
        f"ទឹកភ្លៀង {precip_mm:.1f} mm។"
    )

    alert_english = (
        f"[{risk_level}] NASA satellites detected a hotspot in {area_en} (FRP {frp:.1f} MW). "
        f"PreyLang-AI estimates a {pct}% chance that NASA detects fire in the same 0.25° cell tomorrow. "
        f"Weather that day: max {temp_max_c:.1f}°C, wind {wind_speed_kmh:.1f} km/h, rain {precip_mm:.1f} mm."
    )

    # Safe actions only: trained rangers check; community members never fight fire.
    if risk_level in {"HIGH", "CRITICAL"}:
        actions_khmer = [
            f"ឧទ្យានុរក្សដែលបានបណ្តុះបណ្តាល ត្រួតពិនិត្យទីតាំងនេះ ហើយរាយការណ៍ទៅអ្នកគ្រប់គ្រង{area_kh}។",
            "ប្រជាពលរដ្ឋ៖ កុំព្យាយាមពន្លត់ភ្លើងដោយខ្លួនឯង។ សូមចាកចេញពីផ្សែង និងភ្លើង។",
            "ផ្អាកការដុតកាកសំណល់កសិកម្មនៅជិតព្រៃ។",
            "ប្រសិនបើឃើញភ្លើង ឬផ្សែង សូមរាយការណ៍ទៅឧទ្យានុរក្ស ឬអាជ្ញាធរមូលដ្ឋានភ្លាមៗ។",
        ]
    else:
        actions_khmer = [
            f"បន្តតាមដានទិន្នន័យចំណុចក្តៅនៅ {area_kh}។",
            "ផ្អាកការដុតកាកសំណល់កសិកម្មនៅជិតព្រៃ។",
            "ប្រសិនបើឃើញភ្លើង ឬផ្សែង សូមរាយការណ៍ទៅឧទ្យានុរក្ស ឬអាជ្ញាធរមូលដ្ឋានភ្លាមៗ។",
        ]

    return {
        "alert_khmer": alert_khmer,
        "alert_english": alert_english,
        "recommended_actions_khmer": actions_khmer,
        "model_used": "template-v2",
    }


def _call_gemini_sync(prompt: str, model_name: str, api_key: str) -> Dict[str, object]:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model=model_name,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.3,
            response_mime_type="application/json",
            response_schema=_GeminiAdvisorySchema,
        ),
    )
    raw_text = (response.text or "").strip()
    parsed = json.loads(raw_text)
    validated = _GeminiAdvisorySchema(**parsed)
    return {
        "alert_khmer": validated.alert_khmer,
        "alert_english": validated.alert_english,
        "recommended_actions_khmer": validated.recommended_actions_khmer[:5],
        "model_used": model_name,
    }


async def generate_khmer_advisory(
    *,
    latitude: float,
    longitude: float,
    risk_score: float,
    risk_level: str,
    frp: float,
    temp_max_c: float,
    wind_speed_kmh: float,
    wind_direction_deg: float,
    soil_moisture: float,
    precip_mm: float,
    protected_area_name: Optional[str],
) -> Dict[str, object]:
    """Generate structured Khmer & English wildfire advisory via Gemini API with safe fallback."""
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        return _fallback_advisory(
            latitude=latitude,
            longitude=longitude,
            risk_score=risk_score,
            risk_level=risk_level,
            frp=frp,
            temp_max_c=temp_max_c,
            wind_speed_kmh=wind_speed_kmh,
            soil_moisture=soil_moisture,
            precip_mm=precip_mm,
            protected_area_name=protected_area_name,
        )

    area_label = protected_area_name or "Unprotected / Rural Cambodian Landscape"
    prompt = f"""
You write early-warning messages for PreyLang-AI, a Cambodian forest-fire monitoring tool.
Generate a concise, accurate, actionable wildfire advisory in BOTH natural Khmer (ភាសាខ្មែរ) and English.

Telemetry:
- Coordinates: {latitude:.4f}°N, {longitude:.4f}°E
- Protected Area: {area_label}
- Model score: {risk_score:.2f} ({risk_level}). Meaning: the chance that NASA satellites detect fire in the same 0.25-degree grid cell tomorrow. It is NOT the chance of a wildfire.
- Fire Radiative Power (FRP): {frp:.1f} MW
- Max Temperature: {temp_max_c:.1f} °C
- Max Wind Speed: {wind_speed_kmh:.1f} km/h (direction {wind_direction_deg:.0f}°)
- Precipitation: {precip_mm:.1f} mm
- Soil Moisture (0-7cm): {soil_moisture:.3f} m³/m³

Requirements:
1. alert_khmer: 2-3 clear sentences in Khmer: what NASA detected, where, and the model score with its exact meaning above.
2. alert_english: 2-3 clear sentences in English matching the Khmer text.
3. recommended_actions_khmer: Exactly 4 short, safe actions in Khmer. Trained rangers check and report.
   Community members must NEVER be told to fight or put out a fire; tell them to stay away from smoke and fire and report it.
4. Use the numbers and place names exactly as given. Do not add numbers, places, or causes.
   Do not say weather causes fire; present weather only as conditions that day.
""".strip()

    try:
        return await asyncio.to_thread(_call_gemini_sync, prompt, settings.active_gemini_model, api_key)
    except Exception:
        return _fallback_advisory(
            latitude=latitude,
            longitude=longitude,
            risk_score=risk_score,
            risk_level=risk_level,
            frp=frp,
            temp_max_c=temp_max_c,
            wind_speed_kmh=wind_speed_kmh,
            soil_moisture=soil_moisture,
            precip_mm=precip_mm,
            protected_area_name=protected_area_name,
        )
