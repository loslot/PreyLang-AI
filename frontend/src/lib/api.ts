import type { Lesson, Observation, ObservationStatus } from "@/lib/mini/api";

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
  /** Inputs outside what the model saw in training (mean ± 3 sd). */
  outside_training: string[];
}

export type SimInputKey =
  | "fire_count" | "precip_mm" | "soil_moisture" | "temp_max_c"
  | "wind_speed_kmh" | "bright_ti4" | "bright_ti5" | "max_frp";
export interface SimulatorInput {
  key: SimInputKey;
  min: number;
  max: number;
  step: number;
  default: number;
  effect: { span: number | null; level: "strong" | "some" | "little" | "none" | "unknown"; direction: "up" | "down" | "flat" | null } | null;
}
export interface SimulatorConfig {
  model_loaded: boolean;
  model_backend: string | null;
  baseline_score?: number | null;
  inputs: SimulatorInput[];
}
export const fetchSimulatorConfig = () => get<SimulatorConfig>("/api/v1/simulator/config");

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

// Same origin: Next.js proxies /api/* to FastAPI (see next.config.ts), so the HttpOnly session
// cookie is sent automatically. Never store tokens or keys in the browser.
const API_BASE = "";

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
      else if (Array.isArray(parsed?.detail) && parsed.detail[0]?.msg) message = String(parsed.detail[0].msg).replace(/^Value error, /, "");
      else if (parsed?.detail) message = JSON.stringify(parsed.detail);
      else if (typeof parsed?.error === "string") message = parsed.error;
    } catch {
      /* keep raw text */
    }
    throw new ApiError(message || `Request failed with status ${res.status}`, res.status);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function authScope(): "admin" | "user" {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/admin") ? "admin" : "user";
}

/** Ask the API for this area's CSRF token; it also sets the cookie if the browser has none. */
async function freshCsrf(scope: "admin" | "user"): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/csrf?scope=${scope}`, { cache: "no-store", credentials: "same-origin" });
    const data = (await res.json()) as { csrf?: unknown };
    return typeof data.csrf === "string" ? data.csrf : null;
  } catch {
    return null;
  }
}

/** Double-submit CSRF: echo this area's CSRF cookie in a header on every change. */
async function csrfHeader(fresh = false): Promise<Record<string, string>> {
  const scope = authScope();
  const cookie = scope === "admin" ? "pl_admin_csrf" : "pl_user_csrf";
  // The value the server returns is the cookie it actually reads, so it also fixes a stale or duplicated cookie.
  const token = (!fresh && readCookie(cookie)) || (await freshCsrf(scope)) || readCookie(cookie);
  return token ? { "X-CSRF-Token": token } : {};
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store", signal, credentials: "same-origin", headers: { "X-Auth-Scope": authScope() } });
  return handleJson<T>(res);
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const attempt = async (fresh: boolean) => {
    const headers: Record<string, string> = { "X-Auth-Scope": authScope(), ...(await csrfHeader(fresh)) };
    if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
    return fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: "same-origin",
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  };
  let res = await attempt(false);
  // The CSRF cookie can change in another tab (login, logout); get the current token and try once more.
  if (res.status === 403 && (await res.clone().text()).includes("CSRF")) res = await attempt(true);
  return handleJson<T>(res);
}

const adminPost = <T,>(path: string, body?: unknown) => send<T>("POST", path, body);

export const runRiskPrediction = (payload: PredictRequest) => send<PredictResponse>("POST", "/api/v1/predict", payload);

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
  community_protected_area_name?: string | null;
  management_zone_name?: string | null;
  management_zone_category?: string | null;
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
  reports_unreviewed: number;
  latest_report_kind: string | null;
  status: IncidentStatus;
  team_id: number | null;
  team_name: string | null;
  assigned_at: string | null;
  closed_at: string | null;
}

export type IncidentStatus = "new" | "assigned" | "alerted" | "reviewing" | "closed";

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

export const importLive = () => adminPost<ImportSummary>("/api/v1/admin/import/live");
export const importReplay = () => adminPost<ImportSummary>("/api/v1/admin/import/replay");
export const rescoreAll = () =>
  adminPost<{ cells: number; score_status_counts: Record<string, number> }>("/api/v1/admin/rescore");

export function importCsv(file: File): Promise<ImportSummary> {
  const form = new FormData();
  form.append("file", file);
  return adminPost<ImportSummary>("/api/v1/admin/import/csv", form);
}

export const fetchImportRuns = () => get<ImportRun[]>("/api/v1/admin/import/runs?limit=20");

// --------------------------------------------------------------------------- alerts (Telegram)

export type AlertStatus = "draft" | "approved" | "sent" | "failed" | "discarded";

export interface Alert {
  id: number;
  incident_id: number | null;
  kind?: "incident" | "daily" | "urgent" | string;
  bulletin_date?: string | null;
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

export const fetchAlerts = (limit = 30) => get<Alert[]>(`/api/v1/admin/alerts?limit=${limit}`);

export const draftAlert = (incidentId: number) => adminPost<Alert>(`/api/v1/admin/incidents/${incidentId}/alerts`);
export const draftDailyBulletin = () => adminPost<Alert>("/api/v1/admin/alerts/daily");
export type EarlyWarningStatus = {
  enabled: boolean;
  min_score_pct: number;
  destination_configured: boolean;
  pending_areas: string[];
  message_text: string | null;
};
export const fetchEarlyWarning = () => get<EarlyWarningStatus>("/api/v1/admin/early-warning");
export const sendEarlyWarningNow = () =>
  adminPost<{ sent: boolean; reason?: string; areas?: string[] }>("/api/v1/admin/early-warning/send");
export const draftUrgentBulletin = (incidentId: number) => adminPost<Alert>(`/api/v1/admin/alerts/urgent/${incidentId}`);
export const approveAlert = (alertId: number) => adminPost<Alert>(`/api/v1/admin/alerts/${alertId}/approve`);
export const sendAlert = (alertId: number) => adminPost<Alert>(`/api/v1/admin/alerts/${alertId}/send`);
export const discardAlert = (alertId: number) => adminPost<Alert>(`/api/v1/admin/alerts/${alertId}/discard`);
/** Save edited Telegram text (**bold**, __italic__, `code`). The alert goes back to draft and must be approved again. */
export const editAlertMessage = (alertId: number, text: string) =>
  send<Alert>("PUT", `/api/v1/admin/alerts/${alertId}/message`, { text });

export interface TelegramQuestionRow {
  id: number;
  created_at: string;
  language: string;
  kind: string;
  question_text: string;
  writer: string;
  status: string;
  error_reason: string | null;
}

export interface TelegramBotStatus {
  bot_token_configured: boolean;
  channel_id_configured: boolean;
  alert_group_override_configured: boolean;
  webhook_secret_configured: boolean;
  bot_username: string | null;
  bot_url: string | null;
  channel_url: string | null;
  subscriber_count: number;
  recent_questions: TelegramQuestionRow[];
  failed_replies: TelegramQuestionRow[];
}

export const fetchTelegramStatus = () => get<TelegramBotStatus>("/api/v1/admin/telegram/status");

export interface RangerGroupRow {
  id: number;
  name: string;
  base_area: string | null;
  leader: string | null;
  active: boolean;
  telegram_linked: boolean;
  open_incidents: number;
  tasks_sent: number;
  last_task_at: string | null;
}

export interface TelegramTracking {
  subscribers: {
    total: number;
    new_7d: number;
    new_30d: number;
    with_area_subscriptions: number;
    by_language: Record<string, number>;
    top_areas: { area: string; count: number }[];
    growth_30d: { date: string; new: number; total: number }[];
  };
  ranger_groups: {
    total: number;
    active: number;
    telegram_linked: number;
    active_unlinked: number;
    groups: RangerGroupRow[];
  };
}

export const fetchTelegramTracking = () => get<TelegramTracking>("/api/v1/admin/telegram/tracking");

// --------------------------------------------------------------------------- accounts

export type Role = "MANAGER" | "USER";

export interface Me {
  id: number;
  name: string;
  email: string;
  role: Role;
  /** "Admin" for MANAGER, "User" for USER. */
  role_label: string;
  language: "km" | "en";
  /** Zone the website shows times in, e.g. "Asia/Phnom_Penh" (see lib/timezone.ts). */
  timezone: string;
  onboarded: boolean;
  village: string | null;
  commune: string | null;
  district: string | null;
  province: string | null;
  home: "/admin" | "/dashboard";
  /** Path of the profile photo (changes when the photo changes); null = no photo. */
  photo_url: string | null;
  /** false = made by Google sign-in, no password created yet (see /set-password). */
  password_set: boolean;
}

/** <img> cannot send X-Auth-Scope, so the photo URL names this area's session in ?scope=. */
export const profilePhotoSrc = (me: Pick<Me, "photo_url"> | null | undefined): string | null =>
  me?.photo_url ? `${API_BASE}${me.photo_url}&scope=${authScope()}` : null;
export const uploadProfilePhoto = (file: File) => {
  const form = new FormData();
  form.append("file", file);
  return send<Me>("PUT", "/api/v1/auth/me/photo", form);
};
export const deleteProfilePhoto = () => send<Me>("DELETE", "/api/v1/auth/me/photo");

export const fetchMe = () => get<Me>("/api/v1/auth/me");
export const login = (email: string, password: string) => send<Me>("POST", "/api/v1/auth/login", { email, password });
/** Emails a 6-digit code to the address; register() needs it. */
export const sendRegisterCode = (email: string) => send<void>("POST", "/api/v1/auth/email-code", { email });
/** Emails a 6-digit code to the new address; updateProfile() needs it to change the email. */
export const sendEmailChangeCode = (email: string, current_password: string) =>
  send<void>("POST", "/api/v1/auth/me/email-code", { email, current_password });
export const register = (data: { name: string; email: string; email_code: string; password: string; language: "km" | "en"; village: string; commune: string; district: string; province: string }) =>
  send<Me>("POST", "/api/v1/auth/register", data);
export const logout = () => send<void>("POST", "/api/v1/auth/logout");
export const updateProfile = (p: Partial<Pick<Me, "name" | "email" | "language" | "timezone" | "onboarded" | "village" | "commune" | "district" | "province">> & { current_password?: string; email_code?: string }) =>
  send<Me>("PATCH", "/api/v1/auth/me", p);
export const changePassword = (current_password: string, new_password: string) =>
  send<void>("POST", "/api/v1/auth/change-password", { current_password, new_password });
/** First password of an account made by Google sign-in, with the location if the account has none yet. */
export const setFirstPassword = (new_password: string, location?: { village: string; commune: string; district: string; province: string }) =>
  send<void>("POST", "/api/v1/auth/set-password", { new_password, ...location });
export const deleteAccount = (password: string) => send<void>("POST", "/api/v1/auth/delete-account", { password });
export const resetPassword = (token: string, new_password: string) =>
  send<void>("POST", "/api/v1/auth/reset-password", { token, new_password });
export const requestPasswordReset = (email: string) =>
  send<{ detail: string }>("POST", "/api/v1/auth/request-password-reset", { email });

// --------------------------------------------------------------------------- admin dashboard

export interface DayPoint {
  date: string;
  /** null = no NASA data that day (not zero). */
  fires: number | null;
  detections: number | null;
  high_critical: number | null;
}

export interface AdminOverview {
  latest_date: string | null;
  latest_detection_utc?: string | null;
  last_import_finished_at: string | null;
  reports_to_review: number;
  fires_today: number | null;
  detections_today: number | null;
  high_critical_today: number | null;
  waiting_for_team: number | null;
  fires_per_day: DayPoint[];
  fires_by_area: { area: string | null; fires: number }[];
  incidents_by_status: { status: IncidentStatus; count: number }[];
}

export interface ActivityItem {
  at: string;
  kind: string;
  incident_id: number | null;
  detail: string | null;
  actor: string | null;
}

export interface Team {
  id: number;
  name: string;
  base_area: string | null;
  contact: string | null;
  leader: string | null;
  phone: string | null;
  telegram_chat_id: string | null;
  base_lat: number | null;
  base_lon: number | null;
  active: boolean;
  open_incidents: number;
}

export interface UserRow {
  id: number;
  name: string;
  email: string;
  role: Role;
  role_label: string;
  is_blocked: boolean;
  created_at: string;
  last_login_at: string | null;
  followed_areas: number;
  /** Admin-only path of the user's profile photo; null = show initials. */
  photo_url: string | null;
}

export const fetchAdminOverview = (days = 7) => get<AdminOverview>(`/api/v1/admin/overview?days=${days}`);
export const fetchActivity = (limit = 30) => get<ActivityItem[]>(`/api/v1/admin/activity?limit=${limit}`);
export const fetchTeams = () => get<Team[]>("/api/v1/admin/teams");
export const fetchNearestTeam = (incidentId: number) =>
  get<{ team_id: number | null; team_name: string | null; distance_km: number | null }>(`/api/v1/admin/incidents/${incidentId}/nearest-team`);
export type TeamRanking = {
  ranked: {
    rank: number;
    team_id: number;
    team_name: string;
    base_area: string | null;
    distance_km: number;
    /** The team is based in the fire's protected area (ranked first, like automatic dispatch). */
    same_area: boolean;
    /** station = measured from the exact base location; area = from the edge of the base area. */
    basis: "station" | "area";
    has_telegram: boolean;
    is_assigned: boolean;
  }[];
  /** Active teams with no base location or area: their distance cannot be measured. */
  unranked: { team_id: number; team_name: string }[];
};
export const fetchTeamRanking = (incidentId: number) => get<TeamRanking>(`/api/v1/admin/incidents/${incidentId}/team-ranking`);
export type AutoAssignStatus = {
  enabled: boolean;
  min_score_pct: number;
  max_km: number;
  teams_with_location: number;
  pending: { incident_id: number; area: string; score_pct: number; team_id: number | null; team_name: string | null; distance_km: number | null; can_send: boolean }[];
};
export const fetchAutoAssign = () => get<AutoAssignStatus>("/api/v1/admin/auto-assign");
export const runAutoAssign = () =>
  send<{ assigned: number[]; sent: number[]; failed: number[]; no_team_in_range: number[] }>("POST", "/api/v1/admin/auto-assign/run");
export const createTeam = (t: Omit<Team, "id" | "open_incidents">) => send<Team>("POST", "/api/v1/admin/teams", t);
export const updateTeam = (id: number, t: Omit<Team, "id" | "open_incidents">) =>
  send<Team>("PUT", `/api/v1/admin/teams/${id}`, t);
export const setTeamActive = (id: number, active: boolean) =>
  send<Team>("POST", `/api/v1/admin/teams/${id}/active`, { active });
export const deleteTeam = (id: number, unassign = false) =>
  send<void>("DELETE", `/api/v1/admin/teams/${id}${unassign ? "?unassign=true" : ""}`);
export const assignTeam = (incidentId: number, teamId: number) =>
  send<Incident>("POST", `/api/v1/admin/incidents/${incidentId}/assign`, { team_id: teamId });
export const notifyTeam = (incidentId: number) =>
  send<{ sent: boolean; message_id: string; report_url: string }>("POST", `/api/v1/admin/incidents/${incidentId}/notify-team`);
export const fetchReportLink = (incidentId: number) =>
  send<{ report_url: string }>("POST", `/api/v1/admin/incidents/${incidentId}/report-link`);
/** Telegram bots can only post to numeric chat IDs (groups usually start with -100). */
export const isTelegramChatId = (v: string | null | undefined) => !!v && /^-?\d{5,20}$/.test(v.trim());
export const setIncidentStatus = (incidentId: number, status: IncidentStatus, note?: string) =>
  send<Incident>("POST", `/api/v1/admin/incidents/${incidentId}/status`, { status, note });
export const fetchUsers = (q = "", offset = 0) =>
  get<{ total: number; items: UserRow[] }>(`/api/v1/admin/users?limit=50&offset=${offset}&q=${encodeURIComponent(q)}`);
export const blockUser = (id: number, blocked: boolean) =>
  send<{ id: number; is_blocked: boolean }>("POST", `/api/v1/admin/users/${id}/${blocked ? "block" : "unblock"}`);
export const deleteUser = (id: number) => send<void>("DELETE", `/api/v1/admin/users/${id}`);
export const fetchIncidentDetail = (id: number) => get<IncidentDetail>(`/api/v1/incidents/${id}`);
export const fetchReports = (unreviewed = false) =>
  get<FieldReport[]>(`/api/v1/admin/reports?limit=200${unreviewed ? "&unreviewed=true" : ""}`);
export const reviewReport = (id: number) => send<FieldReport>("POST", `/api/v1/admin/reports/${id}/review`);
export const fetchAreaSummary = (date?: string | null) =>
  get<AreaSummary>(`/api/v1/areas/summary${date ? `?date=${date}` : ""}`);

export function exportIncidentsUrl(f: { date_from?: string; date_to?: string; status?: string; risk_level?: string; protected_area?: string }) {
  const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]);
  return `/api/v1/admin/export/incidents.xlsx${q.size ? `?${q}` : ""}`;
}

export interface FieldReport {
  id: number;
  incident_id: number | null;
  kind: "fire" | "farm_burning" | "false_alarm" | "put_out";
  note: string | null;
  reporter: string | null;
  has_photo: boolean;
  has_video: boolean;
  gemini_review: { classification: string; summary_en: string; summary_km: string; confidence: string } | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface IncidentDetail extends Incident {
  detections: { id: number; latitude: number; longitude: number; acq_time: string; frp: number; satellite: string; confidence: string; risk_score: number | null; score_status: string }[];
  alerts: Alert[];
  reports: FieldReport[];
}

export interface AreaSummary {
  as_of: string;
  days: string[];
  past_years_with_data: number[];
  areas: { name: string; category: string | null; province: string | null; incidents_today: number; incidents_7d: number; trend_7d: number[]; past_years: { year: number; incidents_same_dates: number | null }[] }[];
}

// --------------------------------------------------------------------------- public (0.25° cells only)

export interface Freshness {
  latest_date: string | null;
  latest_detection_utc: string | null;
  last_import_finished_at: string | null;
  stale: boolean;
  model_loaded: boolean;
  score_meaning: string;
  /** Public Telegram channel (https://t.me/...), or null when not set up. */
  telegram_channel_url: string | null;
  telegram_bot_url?: string | null;
}

export interface FireCell {
  lat: number;
  lon: number;
  detections: number;
  first_time_utc: string;
  last_time_utc: string;
  score: number | null;
  risk_level: RiskLevel | null;
  areas: string[];
  management_zone_name?: string | null;
  management_zone_category?: string | null;
}

export interface PublicOverview extends Freshness {
  cells_today: number | null;
  detections_today: number | null;
  fires_today: number | null;
  risk_cells: Record<string, number> | null;
  detections_7d: number | null;
}

export interface TickerItem {
  date: string;
  time_utc: string;
  lat: number;
  lon: number;
  area: string | null;
  detections: number;
  risk_level: RiskLevel | null;
}

export const fetchPublicOverview = () => get<PublicOverview>("/api/v1/public/overview");
export const fetchPublicCells = (date?: string | null) =>
  get<Freshness & { date: string | null; cells: FireCell[] }>(`/api/v1/public/cells${date ? `?date=${date}` : ""}`);
export const fetchPublicDays = (days = 7) =>
  get<{ date: string; detections: number | null; cells: number | null }[]>(`/api/v1/public/days?days=${days}`);
export const fetchTicker = () => get<TickerItem[]>("/api/v1/public/ticker");

// --------------------------------------------------------------------------- user dashboard

export interface MyOverview extends Freshness {
  followed: string[];
  previous_visit: string | null;
  status: "no_data" | "fires_detected" | "no_fires_detected";
  areas: { name: string; fires_today: number | null; trend_7d: (number | null)[] }[];
  days: string[];
  new_since_last_visit: number | null;
}

export const fetchMyOverview = () => get<MyOverview>("/api/v1/me/overview");
export const fetchMyAreas = () => get<{ followed: string[]; available: string[] }>("/api/v1/me/areas");
export const saveMyAreas = (areas: string[]) => send<{ followed: string[] }>("PUT", "/api/v1/me/areas", { areas });
export const markSeen = () => send<void>("POST", "/api/v1/me/seen");

// --------------------------------------------------------------------------- ranger (secret link)

export interface RangerIncident {
  incident_date: string;
  local_time: string | null;
  latitude: number;
  longitude: number;
  radius_km: number | null;
  detection_count: number;
  max_frp: number | null;
  max_score: number | null;
  risk_level: RiskLevel | null;
  protected_area_name: string | null;
  status: string;
  wind_speed_kmh: number | null;
  wind_toward_deg: number | null;
  reports_count: number;
}

export const fetchRanger = (token: string) => get<RangerIncident>(`/api/v1/ranger/${encodeURIComponent(token)}`);
export const sendRangerReport = (token: string, form: FormData) =>
  send<FieldReport>("POST", `/api/v1/ranger/${encodeURIComponent(token)}/reports`, form);

// --------------------------------------------------------------------------- NASA detections (NOAA-20 + NOAA-21)

export type SatelliteCode = "N20" | "N21";

/** One NASA FIRMS detection at the location NASA publishes. score only for NOAA-20 (model satellite). */
export interface Detection {
  id: number;
  lat: number;
  lon: number;
  time_utc: string;
  satellite: SatelliteCode;
  satellite_label: string;
  frp: number;
  confidence: string;
  daynight: string;
  protected_area: string | null;
  province: string | null;
  district: string | null;
  commune: string | null;
  score: number | null;
  risk_level: RiskLevel | null;
}

export interface DetectionsResponse {
  type: "FeatureCollection";
  features: { type: "Feature"; geometry: { type: "Point"; coordinates: [number, number] }; properties: Detection }[];
  latest_detection_utc: string | null;
  last_import_finished_at: string | null;
  stale: boolean;
}

export interface SummaryFilters {
  from?: string;
  to?: string;
  province?: string;
  district?: string;
  commune?: string;
  satellite?: SatelliteCode | "";
  protected_only?: boolean;
  hours?: number;
}

export interface RankedPlace {
  name: string;
  detections: number;
  frp: number;
  province?: string | null;
  district?: string | null;
}

export interface Summary {
  range: { start: string; end: string; date_from?: string; date_to?: string };
  total: number;
  total_frp: number;
  by_satellite: { satellite: SatelliteCode; label: string; detections: number }[];
  day_night: { day: number; night: number };
  timeline: { date: string; N20: number | null; N21: number | null }[];
  provinces_affected: number;
  districts_affected: number;
  communes_affected: number;
  top_provinces: RankedPlace[];
  top_districts: RankedPlace[];
  top_communes: RankedPlace[];
  in_protected_areas: number;
  top_protected_areas: RankedPlace[];
  largest: Detection | null;
  latest_detection_utc: string | null;
  last_import_utc: string | null;
  sources: string;
}

export interface WindCell {
  lat: number;
  lon: number;
  speed_kmh: number;
  direction_deg: number;
  toward_deg: number;
}

function qs(f: object): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const fetchSummary = (f: SummaryFilters = {}, signal?: AbortSignal) =>
  get<Summary>(`/api/v1/public/summary${qs(f)}`, signal);

export const exportDetectionsUrl = (f: SummaryFilters = {}) => `/api/v1/public/export.xlsx${qs(f)}`;

export const fetchDetections = (f: { hours?: number; from?: string; to?: string; province?: string; satellite?: string } = {}, signal?: AbortSignal) =>
  get<DetectionsResponse>(`/api/v1/public/detections${qs(f)}`, signal);

export const fetchWind = (date?: string | null) =>
  get<{ date: string | null; cells: WindCell[]; source: string }>(`/api/v1/public/wind${date ? `?date=${date}` : ""}`);

/** One administrative unit (MEF 2025 list) for the linked location dropdowns. */
export type AdminUnit = { code: string; en: string; km: string };
export type AdminUnitList = { available: boolean; parent: string; level: "province" | "district" | "commune" | "village" | null; items: AdminUnit[] };

/** Units under `parent`: "" = provinces, then a province's districts, a district's communes, a commune's villages. */
export function fetchAdminUnits(parent = "", signal?: AbortSignal): Promise<AdminUnitList> {
  return get<AdminUnitList>(`/api/v1/layers/admin-units?parent=${encodeURIComponent(parent)}`, signal);
}

// --------------------------------------------------------------------------- Telegram Mini App admin

export interface MiniStats {
  users: number;
  active_7d: number;
  lessons_completed: number;
  quizzes_taken: number;
  quiz_average: number | null;
  observations: number;
  to_review: number;
  notifications_on: number;
}
export interface MiniLessonForm {
  slug: string;
  category: "detection" | "education" | "reporting";
  icon: string;
  title_en: string;
  title_km: string;
  content_en: string;
  content_km: string;
  sort: number;
  published: boolean;
}
export interface MiniQuestionForm {
  question_en: string;
  question_km: string;
  options_en: string[];
  options_km: string[];
  correct_index: number;
  explanation_en: string;
  explanation_km: string;
  sort: number;
  published: boolean;
}
export type MiniQuestionRow = MiniQuestionForm & { id: number };

const MINI = "/api/v1/admin/mini";
export const miniAdmin = {
  stats: () => get<MiniStats>(`${MINI}/stats`),
  observations: () => get<Observation[]>(`${MINI}/observations`),
  review: (id: number, status: ObservationStatus, admin_note: string) => send<Observation>("PUT", `${MINI}/observations/${id}`, { status, admin_note }),
  removeObservation: (id: number) => send<void>("DELETE", `${MINI}/observations/${id}`),
  photoUrl: (id: number) => `${MINI}/observations/${id}/photo`,
  videoUrl: (id: number) => `${MINI}/observations/${id}/video`,
  analyze: (id: number) => send<Observation>("POST", `${MINI}/observations/${id}/analyze`),
  dispatch: (id: number, team_id?: number) => send<Observation & { team: string }>("POST", `${MINI}/observations/${id}/dispatch`, { team_id: team_id ?? null }),
  lessons: () => get<Lesson[]>(`${MINI}/lessons`),
  saveLesson: (id: number | null, f: MiniLessonForm) => send<Lesson>(id === null ? "POST" : "PUT", `${MINI}/lessons${id === null ? "" : `/${id}`}`, f),
  removeLesson: (id: number) => send<void>("DELETE", `${MINI}/lessons/${id}`),
  questions: () => get<MiniQuestionRow[]>(`${MINI}/questions`),
  saveQuestion: (id: number | null, f: MiniQuestionForm) => send<MiniQuestionRow>(id === null ? "POST" : "PUT", `${MINI}/questions${id === null ? "" : `/${id}`}`, f),
  removeQuestion: (id: number) => send<void>("DELETE", `${MINI}/questions/${id}`),
};

// --------------------------------------------------------------------------- notification bells

export interface AdminNotification {
  type: "user_report" | "ranger_report";
  id: number;
  at: string;
  title: string;
  who: string | null;
  kind: string;
  severity: string | null;
  checked: boolean;
  href: string;
}
export const fetchAdminNotifications = () =>
  get<{ user_reports: number; ranger_reports: number; items: AdminNotification[] }>("/api/v1/admin/notifications");

/** Alerts already posted to the public Telegram channel (tomorrow's early warnings, urgent and daily bulletins). */
export interface PublicAlert {
  id: number;
  kind: "early_warning" | "urgent" | "daily";
  sent_at: string;
  summary_km: string;
  summary_en: string;
  forecast_date: string | null;
  top_level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | "" | null;
}
export const fetchPublicAlerts = () => get<PublicAlert[]>("/api/v1/public/alerts-feed");
