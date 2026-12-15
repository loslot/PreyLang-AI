/**
 * Plain-language labels for the model score and its explanation factors.
 * Khmer strings: NEEDS REVIEW BY A NATIVE SPEAKER (see list in Phase 1 report).
 * Phase 3 moves these into the full translation files.
 */
import type { ExplanationFactor, Hotspot, RiskLevel } from "@/lib/api";

export interface BiLabel {
  en: string;
  km: string;
}

export const SCORE_MEANING: BiLabel = {
  en: "Chance that NASA detects fire in the same 0.25° area tomorrow",
  km: "ឱកាសដែល NASA រកឃើញភ្លើងក្នុងតំបន់ 0.25° ដដែលនៅថ្ងៃស្អែក",
};

export const FEATURE_LABELS: Record<string, BiLabel> = {
  fire_count: { en: "NASA fire detections in this area that day", km: "ចំនួនចំណុចភ្លើងដែល NASA រកឃើញក្នុងតំបន់នេះថ្ងៃនោះ" },
  max_frp: { en: "Strongest fire power (FRP)", km: "ថាមពលភ្លើងខ្លាំងបំផុត (FRP)" },
  bright_ti4: { en: "Satellite heat reading (I4 band)", km: "កម្តៅដែលផ្កាយរណបវាស់បាន (I4)" },
  bright_ti5: { en: "Satellite heat reading (I5 band)", km: "កម្តៅដែលផ្កាយរណបវាស់បាន (I5)" },
  temp_max_c: { en: "Highest temperature that day", km: "សីតុណ្ហភាពខ្ពស់បំផុតថ្ងៃនោះ" },
  wind_speed_kmh: { en: "Wind speed", km: "ល្បឿនខ្យល់" },
  soil_moisture: { en: "Soil moisture", km: "សំណើមដី" },
  precip_mm: { en: "Rain", km: "ទឹកភ្លៀង" },
  dry_heat_index: { en: "Dry-heat index", km: "សន្ទស្សន៍ក្តៅស្ងួត" },
  in_protected_area: { en: "Inside a protected area", km: "ស្ថិតក្នុងតំបន់ការពារ" },
};

export const DIRECTION_LABELS: Record<ExplanationFactor["direction"], BiLabel> = {
  raises: { en: "raises the score", km: "បង្កើនពិន្ទុ" },
  lowers: { en: "lowers the score", km: "បន្ថយពិន្ទុ" },
  neutral: { en: "no effect", km: "គ្មានឥទ្ធិពល" },
};

export const UNAVAILABLE: BiLabel = { en: "Unavailable", km: "មិនមាន" };

export const SCORE_STATUS_LABELS: Record<string, BiLabel> = {
  model_unavailable: { en: "Model unavailable", km: "គំរូមិនអាចប្រើបាន" },
  weather_unavailable: { en: "Weather unavailable", km: "មិនមានទិន្នន័យអាកាសធាតុ" },
  needs_rescore: { en: "Waiting to be re-scored", km: "កំពុងរង់ចាំគណនាឡើងវិញ" },
  pending: { en: "Not scored yet", km: "មិនទាន់គណនា" },
  missing_inputs: { en: "Inputs missing", km: "ខ្វះទិន្នន័យបញ្ចូល" },
  error: { en: "Scoring error", km: "កំហុសក្នុងការគណនា" },
};

export function featureLabel(feature: string): BiLabel {
  return FEATURE_LABELS[feature] ?? { en: feature, km: feature };
}

export function scoreStatusLabel(status: string): BiLabel {
  return SCORE_STATUS_LABELS[status] ?? UNAVAILABLE;
}

/** "62%" or null when the model gave no score. */
export function formatScore(hotspot: Pick<Hotspot, "risk_score">): string | null {
  return hotspot.risk_score === null ? null : `${Math.round(hotspot.risk_score * 100)}%`;
}

export const RISK_LEVELS: RiskLevel[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

/** Format a nullable number, or return the "Unavailable" label. */
export function fmt(value: number | null | undefined, digits: number, unit = ""): string {
  if (value === null || value === undefined || Number.isNaN(value)) return UNAVAILABLE.en;
  return `${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${unit}`;
}
