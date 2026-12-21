"use client";

import { Bot, Loader2, Send, Siren } from "lucide-react";
import { useState } from "react";
import { miniAdmin } from "@/lib/api";
import type { Observation, Severity } from "@/lib/mini/api";
import { usePrefs, type Lang } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";
import { btn } from "@/components/admin/PageHeader";

const T = {
  analyze: { km: "វិភាគជាមួយ AI", en: "Analyze with AI" },
  again: { km: "វិភាគម្តងទៀត", en: "Analyze again" },
  analyzing: { km: "កំពុងវិភាគ…", en: "Analyzing…" },
  real: { km: "ជាភ្លើងព្រៃពិតប្រាកដ", en: "Real wildfire" },
  fake: { km: "មិនមែនភ្លើងព្រៃទេ", en: "Not a wildfire" },
  unknown: { km: "AI មិនអាចសម្រេចបាន · សូមមើលដោយខ្លួនឯង", en: "AI could not decide · check it yourself" },
  old: { km: "រូបភាព/វីដេអូចាស់ · មិនមែនពេលវេលាជាក់ស្តែងទេ", en: "Old photo/video · not real-time" },
  taken: { km: "ថតនៅ", en: "Taken" },
  before: { km: "មុនពេលផ្ញើ", en: "before it was sent" },
  fresh: { km: "ថ្មី (ពេលវេលាជាក់ស្តែង)", en: "recent (real-time)" },
  noDate: { km: "ឯកសារគ្មានកាលបរិច្ឆេទថត · AI វិនិច្ឆ័យពីរូបភាព", en: "No camera date in the file · AI judged from the picture" },
  geminiOld: { km: "AI គិតថាជារូបចាស់ ឬចែករំលែកឡើងវិញ", en: "AI thinks it is old or re-shared" },
  geminiRecent: { km: "AI គិតថាជារូបថ្មី", en: "AI thinks it is recent" },
  printed: { km: "កាលបរិច្ឆេទលើរូប", en: "Date printed on it" },
  confidence: { km: "ទំនុកចិត្ត", en: "confidence" },
  model: { km: "ម៉ូដែល XGBoost: ឱកាសភ្លើងនៅថ្ងៃស្អែក", en: "XGBoost model: chance of fire tomorrow" },
  nearby: { km: "ពីភ្លើងក្បែរ", en: "from a fire" },
  province: { km: "ខ្ពស់បំផុតក្នុងខេត្ត", en: "highest in the province" },
  noModel: { km: "គ្មានពិន្ទុម៉ូដែលនៅក្បែរនោះទេ", en: "No model score near this place" },
  dispatch: { km: "បញ្ជូនទៅក្រុមឧទ្យានុរក្ស", en: "Send to ranger team" },
  sent: { km: "បានបញ្ជូនទៅក្រុម", en: "Sent to team" },
  incident: { km: "ហេតុការណ៍", en: "Incident" },
  needGps: { km: "គ្មាន GPS · មិនអាចបញ្ជូនទៅក្រុមបានទេ", en: "No GPS · cannot be sent to a team" },
  confirm: { km: "បញ្ជូនរបាយការណ៍នេះទៅក្រុមឧទ្យានុរក្សដែលនៅជិតបំផុត?", en: "Send this report to the nearest ranger team?" },
};
const SEV: Record<Severity, { km: string; en: string; color: string }> = {
  critical: { km: "ធ្ងន់ធ្ងរខ្លាំង", en: "Critical", color: "var(--color-fire-critical)" },
  high: { km: "ខ្ពស់", en: "High", color: "var(--color-fire-high)" },
  medium: { km: "មធ្យម", en: "Medium", color: "var(--color-fire-medium)" },
  low: { km: "ទាប", en: "Low", color: "var(--color-fire-low)" },
  none: { km: "គ្មាន", en: "None", color: "var(--color-muted)" },
};

function hoursText(h: number, lang: Lang): string {
  const abs = Math.abs(h);
  if (abs < 1) return lang === "km" ? `${Math.round(abs * 60)} នាទី` : `${Math.round(abs * 60)} min`;
  if (abs < 48) return lang === "km" ? `${Math.round(abs)} ម៉ោង` : `${Math.round(abs)} h`;
  return lang === "km" ? `${Math.round(abs / 24)} ថ្ងៃ` : `${Math.round(abs / 24)} days`;
}

/** Step 2-3 of the report life cycle: AI verdict, then send real high/critical reports to rangers. */
export function ReportAiCheck({ o, onDone, onError }: { o: Observation; onDone: () => void; onError: (e: string) => void }) {
  const { t, lang } = usePrefs();
  const [busy, setBusy] = useState<"analyze" | "dispatch" | null>(null);
  const r = o.ai_result;
  const sev = o.severity ? SEV[o.severity] : null;
  const hasGps = o.latitude !== null && o.longitude !== null;
  const run = (kind: "analyze" | "dispatch") => {
    if (kind === "dispatch" && !window.confirm(t(T.confirm))) return;
    setBusy(kind);
    (kind === "analyze" ? miniAdmin.analyze(o.id) : miniAdmin.dispatch(o.id))
      .then(onDone)
      .catch((e) => onError(String((e as Error).message)))
      .finally(() => setBusy(null));
  };
  return (
    <div className="rounded-xl border border-edge bg-raised/40 p-3">
      {r && (
        <div className="mb-3 space-y-1.5 text-sm">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            <Bot aria-hidden className="h-4 w-4 text-accent" />
            <span className={r.verdict === "true" ? "text-danger" : r.verdict === "false" ? "text-muted" : "text-warn"}>
              {t(r.verdict === "true" ? T.real : r.verdict === "false" ? T.fake : r.verdict === "old" ? T.old : T.unknown)}
            </span>
            {sev && o.severity !== "none" && (
              <span className="rounded-full px-2 py-0.5 text-[13px]" style={{ color: sev.color, background: `color-mix(in srgb, ${sev.color} 14%, var(--color-panel))` }}>
                {t(sev)}{o.risk_pct !== null && o.risk_pct !== undefined ? ` · ${o.risk_pct}%` : ""}
              </span>
            )}
            {r.gemini && <span className="num font-normal text-muted">Gemini {t(T.confidence)} {Math.round(r.gemini.confidence * 100)}%</span>}
          </p>
          {r.gemini && <p className="text-text">{lang === "km" ? r.gemini.summary_km : r.gemini.summary_en}</p>}
          {r.freshness && (
            <p className={`text-[13px] ${r.freshness.status === "old" ? "font-medium text-warn" : "text-muted"}`}>
              🕒 {r.freshness.taken_at
                ? `${t(T.taken)} ${cambodiaTime(r.freshness.taken_at, lang)} · ${hoursText(r.freshness.age_hours ?? 0, lang)} ${t(T.before)}${r.freshness.status === "recent" ? ` · ${t(T.fresh)}` : ""}`
                : `${t(T.noDate)}: ${t(r.freshness.gemini_says === "old" ? T.geminiOld : r.freshness.gemini_says === "recent" ? T.geminiRecent : T.unknown)}`}
              {r.freshness.visible_date ? ` · ${t(T.printed)}: ${r.freshness.visible_date}` : ""}
            </p>
          )}
          <p className="text-[13px] text-muted">
            {r.model
              ? `${t(T.model)}: ${r.model.score_pct}% (${r.model.basis === "nearby" ? `${t(T.nearby)} ${r.model.distance_km} km` : t(T.province)})`
              : t(T.noModel)}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn(r ? "default" : "primary", "sm")} disabled={busy !== null} onClick={() => run("analyze")}>
          {busy === "analyze" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Bot aria-hidden className="h-4 w-4" />}
          {busy === "analyze" ? t(T.analyzing) : t(r ? T.again : T.analyze)}
        </button>
        {o.incident_id ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent">
            <Send aria-hidden className="h-4 w-4" /> {t(T.sent)} · {t(T.incident)} #{o.incident_id}
          </span>
        ) : r?.verdict === "true" && (o.severity === "high" || o.severity === "critical") ? (
          hasGps ? (
            <button type="button" className={btn("danger", "sm")} disabled={busy !== null} onClick={() => run("dispatch")}>
              {busy === "dispatch" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Siren aria-hidden className="h-4 w-4" />} {t(T.dispatch)}
            </button>
          ) : (
            <span className="text-[13px] text-warn">{t(T.needGps)}</span>
          )
        ) : null}
      </div>
    </div>
  );
}
