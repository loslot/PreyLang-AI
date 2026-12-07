export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

/** The model score means: chance that NASA detects fire in the same 0.25° cell tomorrow. */
export const SCORE_MEANING_EN =
  "Chance that NASA detects fire in the same 0.25° area tomorrow";

export type ScoreStatus =
  | "ok"
  | "pending"
  | "needs_rescore"
  | "model_unavailable"
  | "weather_unavailable"
  | "missing_inputs"
  | "error";

export interface WeatherObservation {
  id?: number | null;
  obs_date: string;
  lat_grid: number;
  lon_grid: number;
  temp_max_c: number | null;
  wind_speed_kmh: number | null;
  wind_direction_deg: number | null;
  precip_mm: number | null;
  soil_moisture: number | null;
  dry_heat_index: number | null;
  source?: string | null;
  fetched_at?: string | null;
}

export interface ExplanationFactor {
  feature: string;
  value: number;
  /** Log-odds contribution. Never show as a percentage. */
  contribution: number;
  direction: "raises" | "lowers" | "neutral";
}

export interface ScoreExplanation {
  method: string;
  scale: string;
  base_value: number;
  raw_output: number;
  probability: number;
  contributions: ExplanationFactor[];
  top_factors: ExplanationFactor[];
}

export interface AIAdvisory {
  id: number;
  hotspot_id: number;
  risk_level: RiskLevel | string;
  alert_khmer: string;
  alert_english: string;
  recommended_actions_khmer: string[];
  model_used: string;
  created_at: string;
}

export interface Hotspot {
  id: number;
  acq_date: string;
  acq_time: string;
  latitude: number;
  longitude: number;
  lat_grid: number;
  lon_grid: number;
  bright_ti4: number;
  bright_ti5: number;
  frp: number;
  confidence: string;
  daynight: string;
  satellite: string;
  protected_area_name: string | null;
  risk_score: number | null;
  risk_level: RiskLevel | null;
  score_status: ScoreStatus | string;
  score_explanation: ScoreExplanation | null;
  model_version: string | null;
  created_at: string;
  weather: WeatherObservation | null;
  latest_advisory: AIAdvisory | null;
}

export interface HotspotListResponse {
  /** All matching detections (not the page size). */
  total: number;
  /** Items in this response (at most `limit`). */
  returned: number;
  limit: number;
  risk_counts: Record<RiskLevel, number>;
  unscored_count: number;
  avg_temp_max_c: number | null;
  avg_wind_speed_kmh: number | null;
  active_alerts_count: number;
  items: Hotspot[];
}

export interface IngestSummaryResponse {
  source: string;
  total_rows_read: number;
  cambodia_rows_matched: number;
  filtered_out_rows: number;
  invalid_rows: number;
  outside_cambodia_rows: number;
  inserted: number;
  duplicates_updated: number;
  weather_grid_cells_used: number;
  weather_unavailable_cells: number;
  risk_breakdown: Record<RiskLevel, number>;
  score_status_counts: Record<string, number>;
  border_filter: string;
  advisories_generated: number;
  hotspots: Hotspot[];
}

export interface PredictRequest {
  fire_count: number;
  max_frp: number;
  bright_ti4: number;
  bright_ti5: number;
  temp_max_c: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
  soil_moisture: number;
  precip_mm: number;
  lat: number;
  lon: number;
  protected_area_name?: string | null;
  generate_advisory: boolean;
}

/** What-If simulator result. Never stored as a hotspot. */
export interface PredictResponse {
  risk_score: number;
  risk_level: RiskLevel;
  score_meaning: string;
  dry_heat_index: number;
  protected_area_name: string | null;
  model_backend: string;
  explanation: ScoreExplanation | null;
  advisory: AIAdvisory | null;
}

export interface HealthResponse {
  status: string;
  database: string;
  ml_model_loaded: boolean;
  model_status: string;
  model_detail: string;
  model_type: string | null;
  explanation_method: string | null;
  score_meaning: string;
  border_filter: string;
  protected_areas_loaded: number;
  gemini_configured: boolean;
  admin_enabled: boolean;
  timestamp: string;
}

export interface ProtectedAreaFeature {
  type: "Feature";
  /** Open Development Cambodia properties. Treat every value as untrusted text. */
  properties: {
    name: string;
    map_id?: string;
    category?: string | null;
    categor_en?: string | null;
    province?: string | null;
    size_ha?: string | null;
    type_area?: string | null;
    issuedate?: string | null;
  };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
}

export interface ProtectedAreasGeoJSON {
  type: "FeatureCollection";
  name?: string;
  features: ProtectedAreaFeature[];
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8002";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed?.detail === "string") message = parsed.detail;
      else if (parsed?.detail) message = JSON.stringify(parsed.detail);
      else if (typeof parsed?.error === "string") message = parsed.error;
    } catch {
      /* keep raw text */
    }
    throw new ApiError(message || `Request failed with status ${res.status}`, res.status);
  }
  return res.json() as Promise<T>;
}

// Admin key: kept only for this browser tab (sessionStorage), sent as X-Admin-Key.
const ADMIN_KEY_STORAGE = "preylang_admin_key";

export function getAdminKey(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(ADMIN_KEY_STORAGE);
}

export function setAdminKey(key: string | null): void {
  if (typeof window === "undefined") return;
  if (key) window.sessionStorage.setItem(ADMIN_KEY_STORAGE, key);
  else window.sessionStorage.removeItem(ADMIN_KEY_STORAGE);
}

function adminHeaders(): HeadersInit {
  const key = getAdminKey();
  return key ? { "X-Admin-Key": key } : {};
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/health`, { cache: "no-store" });
  return handleJson<HealthResponse>(res);
}

export async function fetchHotspots(params?: {
  risk_level?: string;
  start_date?: string;
  end_date?: string;
  protected_area?: string;
}): Promise<HotspotListResponse> {
  const query = new URLSearchParams();
  if (params?.risk_level && params.risk_level !== "ALL") {
    query.set("risk_level", params.risk_level);
  }
  if (params?.start_date) query.set("start_date", params.start_date);
  if (params?.end_date) query.set("end_date", params.end_date);
  if (params?.protected_area) query.set("protected_area", params.protected_area);

  const qs = query.toString();
  const res = await fetch(`${API_BASE}/api/v1/hotspots${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  return handleJson<HotspotListResponse>(res);
}

export async function ingestSampleFirms(): Promise<IngestSummaryResponse> {
  const res = await fetch(
    `${API_BASE}/api/v1/ingest/firms-csv?use_sample=true&generate_advisories=true`,
    { method: "POST", headers: adminHeaders() }
  );
  return handleJson<IngestSummaryResponse>(res);
}

export async function ingestFirmsCsv(file: File): Promise<IngestSummaryResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(
    `${API_BASE}/api/v1/ingest/firms-csv?generate_advisories=true`,
    {
      method: "POST",
      body: formData,
      headers: adminHeaders(),
    }
  );
  return handleJson<IngestSummaryResponse>(res);
}

export async function runRiskPrediction(
  payload: PredictRequest
): Promise<PredictResponse> {
  const res = await fetch(`${API_BASE}/api/v1/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<PredictResponse>(res);
}

export async function regenerateAdvisory(hotspotId: number): Promise<AIAdvisory> {
  const res = await fetch(`${API_BASE}/api/v1/advisories/generate/${hotspotId}`, {
    method: "POST",
    headers: adminHeaders(),
  });
  return handleJson<AIAdvisory>(res);
}

export async function fetchProtectedAreas(): Promise<ProtectedAreasGeoJSON> {
  const res = await fetch(`${API_BASE}/api/v1/layers/protected-areas`, {
    cache: "no-store",
  });
  return handleJson<ProtectedAreasGeoJSON>(res);
}
