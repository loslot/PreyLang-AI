/** Mini App API. Identity = Telegram's signed initData on every request; website cookies are never sent. */
import { ApiError } from "@/lib/api";
import type { BiLabel } from "@/lib/scoreLabels";
import type { Lang } from "@/lib/prefs";
import { tg } from "./telegram";

export interface MiniConfig {
  ai_enabled: boolean;
  bot_url: string | null;
  channel_url: string | null;
  notifications_ready: boolean;
  dev_login: boolean;
}
export interface Lesson {
  id: number;
  slug: string;
  category: "detection" | "education" | "reporting";
  icon: string;
  title: BiLabel;
  content: BiLabel;
  sort: number;
  published: boolean;
}
export interface QuizQuestion {
  id: number;
  question: BiLabel;
  options: { en: string[]; km: string[] };
}
export interface QuizCheck {
  correct: boolean;
  correct_index: number;
  explanation: BiLabel;
}
export interface MiniMe {
  name: string;
  photo_url: string | null;
  language: Lang;
  created_at: string;
  completed_lessons: string[];
  quiz_results: { score: number; total: number; completed_at: string }[];
  observations: number;
}
export type ObservationKind = "smoke" | "flames" | "burnt" | "other";
export type ObservationStatus = "unverified" | "in_review" | "reviewed" | "rejected";
export interface Observation {
  id: number;
  province: string;
  district: string;
  place: string;
  kind: ObservationKind;
  description: string;
  observed_at: string;
  created_at: string;
  latitude: number | null;
  longitude: number | null;
  has_photo: boolean;
  status: ObservationStatus;
  admin_note: string | null;
  reviewed_at: string | null;
  user_name?: string;
  has_video?: boolean;
  source?: "miniapp" | "bot";
  severity?: Severity | null;
  risk_pct?: number | null;
  ai_result?: AiResult | null;
  ai_checked_at?: string | null;
  incident_id?: number | null;
  media_taken_at?: string | null;
  media_date_source?: "exif" | "video" | null;
}
export type Severity = "critical" | "high" | "medium" | "low" | "none";
/** Admin-run check: Gemini looks at the media, XGBoost gives the fire chance near the place. */
export interface AiResult {
  verdict: "true" | "false" | "unknown" | "old";
  freshness?: { status: "recent" | "old" | "unclear" | "unknown"; taken_at: string | null; age_hours: number | null; gemini_says: string | null; visible_date: string };
  severity: Severity | null;
  gemini: { looks_recent?: string; visible_date?: string; is_wildfire: boolean; incident_type: string; severity: Severity; confidence: number; summary_km: string; summary_en: string } | null;
  model: { score_pct: number; basis: "nearby" | "province"; distance_km?: number; date: string } | null;
}
export interface NotifyPref {
  enabled: boolean;
  province: string | null;
  language: Lang;
}
export interface ChatReply {
  reply: string;
  language: Lang;
  source: "ai" | "data" | "lesson" | "unavailable";
  emergency: boolean;
  lesson: string | null;
  open_map: boolean;
}

let devLogin = false;
export const setDevLogin = (on: boolean) => {
  devLogin = on;
};

export async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {};
  const initData = tg()?.initData;
  if (initData) headers.Authorization = `tma ${initData}`;
  else if (devLogin) headers.Authorization = "tma dev";
  const form = body instanceof FormData;
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  const res = await fetch(`/api/v1/mini${path}`, {
    method, headers, credentials: "omit", cache: "no-store",
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = "";
    try {
      const d = (await res.json()) as { detail?: unknown };
      if (typeof d.detail === "string") message = d.detail;
    } catch {
      /* not JSON: the status decides the text */
    }
    throw new ApiError(message, res.status);
  }
  return res;
}
const json = async <T,>(method: string, path: string, body?: unknown) => (await call(method, path, body)).json() as Promise<T>;

export const mini = {
  config: () => json<MiniConfig>("GET", "/config"),
  lessons: () => json<Lesson[]>("GET", "/lessons"),
  quiz: () => json<QuizQuestion[]>("GET", "/quiz"),
  check: (question_id: number, choice: number) => json<QuizCheck>("POST", "/quiz/check", { question_id, choice }),
  /** MP3 of the question and its choices, or of the right answer and why, read aloud. */
  quizAudioUrl: (id: number, lang: "km" | "en", part: "question" | "answer") => `/api/v1/mini/quiz/${id}/audio?lang=${lang}&part=${part}`,
  submitQuiz: (answers: Record<number, number>) => json<{ score: number; total: number; saved: boolean }>("POST", "/quiz/submit", { answers }),
  me: () => json<MiniMe>("GET", "/me"),
  setLanguage: (language: Lang) => json<MiniMe>("PUT", "/me", { language }),
  deleteMe: () => call("DELETE", "/me"),
  complete: (slug: string) => json<MiniMe>("POST", `/lessons/${slug}/complete`),
  observations: () => json<Observation[]>("GET", "/observations"),
  sendObservation: (form: FormData) => json<Observation>("POST", "/observations", form),
  photo: async (id: number) => URL.createObjectURL(await (await call("GET", `/observations/${id}/photo`)).blob()),
  notifications: () => json<NotifyPref>("GET", "/notifications"),
  saveNotifications: (p: NotifyPref) => json<NotifyPref>("PUT", "/notifications", p),
  chat: (message: string, language: Lang, history: { role: "user" | "bot"; text: string }[]) =>
    json<ChatReply>("POST", "/chat", { message, language, history }),
};
