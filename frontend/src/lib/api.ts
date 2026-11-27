export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface WeatherObservation {
  id?: number | null;
  obs_date: string;
  lat_grid: number;
  lon_grid: number;
  temp_max_c: number;
  wind_speed_kmh: number;
  wind_direction_deg: number;
  precip_mm: number;
  soil_moisture: number;
  dry_heat_index: number;
  fetched_at?: string | null;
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
  protected_area_name: string | null;
  risk_score: number;
  risk_level: RiskLevel;
  created_at: string;
  weather: WeatherObservation | null;
  latest_advisory: AIAdvisory | null;
}

export interface HotspotListResponse {
  total: number;
  risk_counts: Record<RiskLevel, number>;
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
  weather_grid_cells_used: number;
  risk_breakdown: Record<RiskLevel, number>;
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
  save_to_db: boolean;
}

export interface PredictResponse {
  risk_score: number;
  risk_level: RiskLevel;
  dry_heat_index: number;
  protected_area_name: string | null;
  model_backend: string;
  hotspot_id: number | null;
  advisory: AIAdvisory | null;
  feature_importance_summary: Record<string, number>;
}

export interface HealthResponse {
  status: string;
  database: string;
  ml_model_loaded: boolean;
  gemini_configured: boolean;
  timestamp: string;
}

export interface ProtectedAreaFeature {
  type: "Feature";
  properties: {
    name: string;
    name_kh?: string;
    designation?: string;
    provinces?: string;
    area_ha?: number;
    biome?: string;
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
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed with status ${res.status}`);
  }
  return res.json() as Promise<T>;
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
    { method: "POST" }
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
  });
  return handleJson<AIAdvisory>(res);
}

export async function fetchProtectedAreas(): Promise<ProtectedAreasGeoJSON> {
  const res = await fetch(`${API_BASE}/api/v1/layers/protected-areas`, {
    cache: "no-store",
  });
  return handleJson<ProtectedAreasGeoJSON>(res);
}
