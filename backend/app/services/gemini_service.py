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
    protected_area_name: Optional[str],
) -> Dict[str, object]:
    """Deterministic Khmer & English advisory when GEMINI_API_KEY is missing or rate-limited."""
    area_en = protected_area_name or f"Cambodia Rural Grid ({latitude:.2f}°N, {longitude:.2f}°E)"
    area_kh = (
        f"តំបន់ការពារ {protected_area_name}"
        if protected_area_name
        else f"តំបន់គោលដៅ ({latitude:.2f}°N, {longitude:.2f}°E)"
    )
    risk_kh = _RISK_KHMER.get(risk_level, risk_level)
    pct = round(risk_score * 100)

    alert_khmer = (
        f"សេចក្តីជូនដំណឹងអគ្គិភ័យព្រៃឈើ [{risk_kh}]៖ ប្រព័ន្ធបានរកឃើញចំណុចក្តៅនៅ {area_kh} "
        f"ដែលមានប្រូបាប៊ីលីតេហានិភ័យ {pct}% (ថាមពលកំដៅ FRP {frp:.1f} MW)។ "
        f"សីតុណ្ហភាពអតិបរមា {temp_max_c:.1f}°C ខ្យល់បក់ល្បឿន {wind_speed_kmh:.1f} km/h "
        f"និងសំណើមដីទាប {soil_moisture:.2f} អាចបង្កឱ្យភ្លើងរាលដាលលឿន។"
    )

    alert_english = (
        f"[{risk_level} WILDFIRE ALERT] Active thermal anomaly detected in {area_en} "
        f"with ML risk probability {pct}% (FRP: {frp:.1f} MW). "
        f"High heat ({temp_max_c:.1f}°C), wind speed ({wind_speed_kmh:.1f} km/h), and dry soil "
        f"({soil_moisture:.2f} m³/m³) elevate rapid fire spread risk."
    )

    if risk_level in {"HIGH", "CRITICAL"}:
        actions_khmer = [
            f"បញ្ជូនក្រុមឧទ្យានុរក្ស និងអ្នកពន្លត់អគ្គិភ័យសហគមន៍ទៅត្រួតពិនិត្យបន្ទាន់នៅ {area_kh}។",
            "បង្កើតខ្សែការពារភ្លើង (Firebreak) នៅទិសដៅខ្យល់បក់ ដើម្បីទប់ស្កាត់ការរាលដាលចូលព្រៃក្រាស់។",
            "ផ្អាកការដុតកាកសំណល់កសិកម្ម ឬដុតព្រៃ និងជូនដំណឹងដល់អាជ្ញាធរមូលដ្ឋានជាបន្ទាន់។",
            "តាមដានទិន្នន័យផ្កាយរណប NASA FIRMS និងអាកាសធាតុរៀងរាល់ ៣ ម៉ោងម្តង។",
        ]
    else:
        actions_khmer = [
            f"បន្តតាមដានស្ថានភាពចំណុចក្តៅ និងល្បឿនខ្យល់នៅ {area_kh} ជាប្រចាំ។",
            "ណែនាំប្រជាពលរដ្ឋក្នុងសហគមន៍ឱ្យមានការប្រុងប្រយ័ត្នខ្ពស់ចំពោះការប្រើប្រាស់ភ្លើងនៅជិតព្រៃ។",
            "ត្រៀមឧបករណ៍ពន្លត់អគ្គិភ័យបឋម និងទឹកបម្រុងនៅទីស្នាក់ការឧទ្យានុរក្ស។",
            "រាយការណ៍ភ្លាមៗទៅអាជ្ញាធរព្រៃឈើ ប្រសិនបើសង្កេតឃើញផ្សែង ឬភ្លើងរាលដាលបន្ថែម។",
        ]

    return {
        "alert_khmer": alert_khmer,
        "alert_english": alert_english,
        "recommended_actions_khmer": actions_khmer,
        "model_used": "fallback-template-v1",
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
            protected_area_name=protected_area_name,
        )

    area_label = protected_area_name or "Unprotected / Rural Cambodian Landscape"
    prompt = f"""
You are a Cambodian environmental & wildfire early-warning specialist.
Generate a concise, accurate, actionable wildfire advisory in BOTH natural Khmer (ភាសាខ្មែរ) and English.

Telemetry:
- Coordinates: {latitude:.4f}°N, {longitude:.4f}°E
- Protected Area: {area_label}
- ML Wildfire Risk Score: {risk_score:.2f} ({risk_level})
- Fire Radiative Power (FRP): {frp:.1f} MW
- Max Temperature: {temp_max_c:.1f} °C
- Max Wind Speed: {wind_speed_kmh:.1f} km/h (direction {wind_direction_deg:.0f}°)
- Precipitation: {precip_mm:.1f} mm
- Soil Moisture (0-7cm): {soil_moisture:.3f} m³/m³

Requirements:
1. alert_khmer: 2-3 clear sentences in Khmer summarizing severity, location/protected area, and spread conditions.
2. alert_english: 2-3 clear sentences in English matching the Khmer summary.
3. recommended_actions_khmer: Exactly 4 concise, practical action items in Khmer for forest rangers and local communities.
""".strip()

    try:
        return await asyncio.to_thread(_call_gemini_sync, prompt, settings.gemini_model, api_key)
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
            protected_area_name=protected_area_name,
        )
