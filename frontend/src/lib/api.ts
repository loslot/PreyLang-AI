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

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store", signal });
  return handleJson<T>(res);
}

async function adminPost<T>(path: string, body?: BodyInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { method: "POST", headers: adminHeaders(), body });
  return handleJson<T>(res);
}

export async function runRiskPrediction(payload: PredictRequest): Promise<PredictResponse> {
  const res = await fetch(`${API_BASE}/api/v1/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<PredictResponse>(res);
}

// --------------------------------------------------------------------------- incidents

export interface PriorityPart {
  key: "model_score" | "protected_area" | "fire_power" | "detections";
  input: number | boolean | null;
  normalized: number;
  points: number;
  available: boolean;
}

export interface Priority {
  total: number;
  parts: PriorityPart[];
  formula: string;
}

export interface Incident {
  id: number;
  incident_date: string;
  latitude: number;
  longitude: number;
  radius_km: number;
  detection_count: number;
  max_frp: number;
  total_frp: number;
  /** Chance that NASA detects fire in the same 0.25° cell tomorrow (0–1), or null. */
  max_score: number | null;
  risk_level: RiskLevel | null;
  score_status: string;
  protected_area_name: string | null;
  satellites: string;
  first_time_utc: string;
  last_time_utc: string;
  local_time: string;
  priority_score: number;
  priority_rank: number;
  priority: Priority | null;
  weather: WeatherObservation | null;
  wind_toward_deg: number | null;
  explanation: ScoreExplanation | null;
  alert_status: string | null;
  reports_count: number;
  latest_report_kind: string | null;
}

export interface IncidentListResponse {
  date: string | null;
  latest_date: string | null;
  total: number;
  items: Incident[];
}

export interface DateCount {
  date: string;
  incidents: number;
  detections: number;
}

export interface ImportRun {
  id: number;
  trigger: string;
  source: string;
  status: string;
  message: string | null;
  rows_read: number;
  cambodia_rows: number;
  inserted: number;
  updated: number;
  scored: number;
  unscored: number;
  started_at: string;
  finished_at: string | null;
}

export interface StatusResponse {
  latest_data_date: string | null;
  latest_detection_utc: string | null;
  last_successful_import: ImportRun | null;
  last_import: ImportRun | null;
  stale: boolean;
  live_import_enabled: boolean;
  live_import_interval_hours: number;
  model_loaded: boolean;
  model_status: string;
  score_meaning: string;
  border_filter: string;
  telegram_configured: boolean;
  gemini_configured: boolean;
  replay_available: boolean;
  replay_busiest_day: string | null;
  totals: Record<string, number>;
}

export interface ModelMetricsResponse {
  metrics: {
    model: string;
    features: string[];
    target?: string;
    train_seasons?: number[];
    test_season?: number;
    test?: Record<string, number>;
    sources?: string[];
  } | null;
  status: string;
  detail: string;
  estimator: string | null;
  explanation_method: string | null;
  score_meaning: string;
}

export const fetchStatus = (signal?: AbortSignal) => get<StatusResponse>("/api/v1/status", signal);

export const fetchIncidentDates = (days = 7, signal?: AbortSignal) =>
  get<DateCount[]>(`/api/v1/incidents/dates?days=${days}`, signal);

export const fetchIncidents = (date?: string | null, signal?: AbortSignal) =>
  get<IncidentListResponse>(`/api/v1/incidents?limit=500${date ? `&date=${date}` : ""}`, signal);

export const fetchModelMetrics = () => get<ModelMetricsResponse>("/api/v1/model/metrics");

// --------------------------------------------------------------------------- admin

export interface ImportSummary {
  run_id: number | null;
  source: string;
  rows_read: number;
  cambodia_rows: number;
  outside_cambodia_rows: number;
  invalid_rows: number;
  inserted: number;
  duplicates_updated: number;
  score_status_counts: Record<string, number>;
  weather_cells_ok: number;
  weather_cells_missing: number;
  incidents: number;
  dates: string[];
  message: string | null;
}

export async function adminCheckKey(key: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/api/v1/admin/check`, { headers: { "X-Admin-Key": key }, cache: "no-store" });
  if (res.ok) return true;
  if (res.status === 401) return false;
  await handleJson(res);
  return false;
}

export const importLive = () => adminPost<ImportSummary>("/api/v1/admin/import/live");
export const importReplay = () => adminPost<ImportSummary>("/api/v1/admin/import/replay");
export const rescoreAll = () =>
  adminPost<{ cells: number; score_status_counts: Record<string, number> }>("/api/v1/admin/rescore");

export function importCsv(file: File): Promise<ImportSummary> {
  const form = new FormData();
  form.append("file", file);
  return adminPost<ImportSummary>("/api/v1/admin/import/csv", form);
}

export async function fetchImportRuns(): Promise<ImportRun[]> {
  const res = await fetch(`${API_BASE}/api/v1/admin/import/runs?limit=20`, {
    headers: adminHeaders(),
    cache: "no-store",
  });
  return handleJson<ImportRun[]>(res);
}

// --------------------------------------------------------------------------- alerts (Telegram)

export type AlertStatus = "draft" | "approved" | "sent" | "failed" | "discarded";

export interface Alert {
  id: number;
  incident_id: number | null;
  status: AlertStatus;
  summary_km: string;
  summary_en: string;
  actions_km: string[];
  actions_en: string[];
  message_text: string;
  writer: string;
  validation: Record<string, unknown> | null;
  error: string | null;
  created_at: string;
  approved_at: string | null;
  sent_at: string | null;
}

export async function fetchAlerts(limit = 30): Promise<Alert[]> {
  const res = await fetch(`${API_BASE}/api/v1/admin/alerts?limit=${limit}`, {
    headers: adminHeaders(),
    cache: "no-store",
  });
  return handleJson<Alert[]>(res);
}

export const draftAlert = (incidentId: number) => adminPost<Alert>(`/api/v1/admin/incidents/${incidentId}/alerts`);
export const approveAlert = (alertId: number) => adminPost<Alert>(`/api/v1/admin/alerts/${alertId}/approve`);
export const sendAlert = (alertId: number) => adminPost<Alert>(`/api/v1/admin/alerts/${alertId}/send`);
export const discardAlert = (alertId: number) => adminPost<Alert>(`/api/v1/admin/alerts/${alertId}/discard`);
