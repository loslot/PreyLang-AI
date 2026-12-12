"use client";

import { Bot, Loader2, MessageSquareWarning, Newspaper, Send, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  approveAlert,
  discardAlert,
  draftAlert,
  draftDailyBulletin,
  draftUrgentBulletin,
  fetchAlerts,
  fetchIncidents,
  fetchStatus,
  fetchTelegramStatus,
  sendAlert,
  type Alert,
  type AlertStatus,
  type Incident,
  type TelegramBotStatus,
} from "@/lib/api";
import { formatDay, usePrefs } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";
import { RiskBadge } from "@/components/ui/Risk";

const T = {
  title: { km: "ការប្រកាស និង Bot Telegram", en: "Telegram broadcasts & news bot" },
  howItWorks: {
    km: "១. បង្កើតសេចក្តីព្រាង  ២. ពិនិត្យ និងអនុម័ត  ៣. ផ្ញើទៅឆានែលលំនាំដើម ឬក្រុមដែលកំណត់ក្នុង TELEGRAM_ALERT_CHAT_ID។",
    en: "1. Draft  2. Preview and approve  3. Send to the default channel or the group configured in TELEGRAM_ALERT_CHAT_ID.",
  },
  notConfigured: {
    km: "មិនទាន់កំណត់ទេ — ដាក់ TELEGRAM_BOT_TOKEN និង TELEGRAM_CHANNEL_ID ក្នុង backend/.env",
    en: "Not configured — set TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID, and TELEGRAM_WEBHOOK_SECRET in backend/.env",
  },
  draftDaily: { km: "បង្កើតព្រាងព័ត៌មានប្រចាំថ្ងៃ", en: "Draft daily news bulletin" },
  draftUrgent: { km: "ព្រាងប្រកាសបន្ទាន់", en: "Draft urgent bulletin" },
  topFires: { km: "ភ្លើងអាទិភាពខ្ពស់", en: "Top priority fires" },
  noFires: { km: "គ្មានភ្លើងសម្រាប់ថ្ងៃនេះទេ", en: "No fires for this day" },
  outside: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  detections: { km: "ចំណុច", en: "detections" },
  draft: { km: "បង្កើតសេចក្តីព្រាង", en: "Draft alert" },
  hasAlert: { km: "មានការប្រកាសរួចហើយ", en: "Alert exists" },
  alerts: { km: "ការប្រកាស និងព្រាងថ្មីៗ", en: "Broadcasts & drafts" },
  noAlerts: { km: "មិនទាន់មានការប្រកាសទេ", en: "No broadcasts yet" },
  approve: { km: "អនុម័ត", en: "Approve" },
  send: { km: "ផ្ញើទៅ Telegram", en: "Send to Telegram" },
  discard: { km: "បោះបង់", en: "Discard" },
  confirmSend: {
    km: "ផ្ញើការប្រកាសនេះទៅ Telegram មែនទេ? មិនអាចដកវិញបានទេ។",
    en: "Send this alert to the configured Telegram destination? This cannot be undone.",
  },
  fire: { km: "ភ្លើង", en: "Fire" },
  writer: { km: "អ្នកសរសេរ", en: "Written by" },
  sentAt: { km: "បានផ្ញើ", en: "Sent" },
  error: { km: "កំហុស", en: "Error" },
  botSection: { km: "Bot សន្ទនា PreyLang-AI (ឯកជន)", en: "PreyLang-AI news bot" },
  subscribers: { km: "អ្នកជាវសរុប", en: "Subscribers" },
  recentQ: { km: "សំណួរថ្មីៗ (គ្មានទិន្នន័យផ្ទាល់ខ្លួន)", en: "Recent questions (no personal data)" },
  failedQ: { km: "ចម្លើយបរាជ័យ / ប្រើគំរូជំនួស", en: "Failed / fallback replies" },
  noQuestions: { km: "មិនទាន់មានសំណួរទេ", en: "No questions logged yet" },
  noFailed: { km: "គ្មានកំហុសទេ", en: "No failed replies" },
  botConfig: { km: "ស្ថានភាពការកំណត់", en: "Configuration status" },
  configured: { km: "បានកំណត់", en: "Configured" },
  missing: { km: "មិនទាន់កំណត់", en: "Not configured" },
};

const STATUS_LABEL: Record<AlertStatus, { km: string; en: string; color: string }> = {
  draft: { km: "សេចក្តីព្រាង", en: "Draft", color: "#A3ADBA" },
  approved: { km: "បានអនុម័ត", en: "Approved", color: "#FB923C" },
  sent: { km: "បានផ្ញើ", en: "Sent", color: "#7DD3FC" },
  failed: { km: "បរាជ័យ", en: "Failed", color: "#EF4444" },
  discarded: { km: "បានបោះបង់", en: "Discarded", color: "#6B7686" },
};

const KIND_LABEL: Record<string, { km: string; en: string }> = {
  daily: { km: "ព័ត៌មានប្រចាំថ្ងៃ 07:00", en: "Daily bulletin" },
  urgent: { km: "ប្រកាសបន្ទាន់", en: "Urgent bulletin" },
  incident: { km: "ការប្រកាសករណី", en: "Incident alert" },
};

const ACTIVE: AlertStatus[] = ["draft", "approved", "sent"];

export default function AlertsPanel() {
  const { t, lang } = usePrefs();
  const [telegramReady, setTelegramReady] = useState<boolean | null>(null);
  const [botStatus, setBotStatus] = useState<TelegramBotStatus | null>(null);
  const [fires, setFires] = useState<Incident[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(() => {
    fetchAlerts().then(setAlerts).catch((e) => setError(e instanceof Error ? e.message : String(e)));
    fetchTelegramStatus().then(setBotStatus).catch(() => undefined);
  }, []);

  useEffect(() => {
    fetchStatus()
      .then((s) => setTelegramReady(s.telegram_configured))
      .catch(() => setTelegramReady(null));
    fetchIncidents()
      .then((r) => {
        setDay(r.date ?? r.latest_date);
        setFires([...r.items].sort((a, b) => a.priority_rank - b.priority_rank).slice(0, 10));
      })
      .catch(() => setFires([]));
    loadAll();
  }, [loadAll]);

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      loadAll();
    }
  }

  const activeIncidents = new Set(
    alerts.filter((a) => ACTIVE.includes(a.status) && a.incident_id !== null && (a.kind ?? "incident") === "incident").map((a) => a.incident_id),
  );
  const small = "surface inline-flex min-h-10 items-center gap-1.5 rounded-[12px] border border-edge px-3 text-[14px] text-text disabled:opacity-50";
  const spin = (key: string) => busy === key && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />;

  return (
    <section className="pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold text-text">{t(T.title)}</h2>
          <p className="mt-1 text-[14px] text-muted">{t(T.howItWorks)}</p>
        </div>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => act("daily", () => draftDailyBulletin())}
          className="surface inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-edge bg-panel px-4 text-[14px] font-medium text-accent hover:border-accent disabled:opacity-50"
        >
          {spin("daily") || <Newspaper aria-hidden className="h-4 w-4" />}
          {t(T.draftDaily)}
        </button>
      </div>

      {/* Config status */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="rounded-[12px] border border-edge bg-panel p-3.5">
          <p className="text-[13px] text-muted">TELEGRAM_BOT_TOKEN</p>
          <p className={`mt-1 text-[15px] font-medium ${botStatus?.bot_token_configured ? "text-success" : "text-muted"}`}>
            {botStatus === null ? "…" : botStatus.bot_token_configured ? t(T.configured) : t(T.missing)}
          </p>
        </div>
        <div className="rounded-[12px] border border-edge bg-panel p-3.5">
          <p className="text-[13px] text-muted">TELEGRAM_CHANNEL_ID</p>
          <p className={`mt-1 text-[15px] font-medium ${botStatus?.channel_id_configured ? "text-success" : "text-muted"}`}>
            {botStatus === null ? "…" : botStatus.channel_id_configured ? t(T.configured) : t(T.missing)}
          </p>
        </div>
        <div className="rounded-[12px] border border-edge bg-panel p-3.5">
          <p className="text-[13px] text-muted">TELEGRAM_ALERT_CHAT_ID</p>
          <p className={`mt-1 text-[15px] font-medium ${botStatus?.alert_group_override_configured ? "text-success" : "text-muted"}`}>
            {botStatus === null ? "…" : botStatus.alert_group_override_configured ? t(T.configured) : (lang === "km" ? "ប្រើឆានែលលំនាំដើម" : "Using default channel")}
          </p>
          <p className="mt-1 text-[13px] text-muted">{lang === "km" ? "ត្រូវការ chat ID ជាលេខ មិនមែនតំណ invite" : "Numeric chat ID required, not an invite link"}</p>
        </div>
        <div className="rounded-[12px] border border-edge bg-panel p-3.5">
          <p className="text-[13px] text-muted">TELEGRAM_WEBHOOK_SECRET</p>
          <p className={`mt-1 text-[15px] font-medium ${botStatus?.webhook_secret_configured ? "text-success" : "text-muted"}`}>
            {botStatus === null ? "…" : botStatus.webhook_secret_configured ? t(T.configured) : t(T.missing)}
          </p>
        </div>
        <div className="rounded-[12px] border border-edge bg-panel p-3.5">
          <p className="flex items-center gap-1.5 text-[13px] text-muted"><Users aria-hidden className="h-3.5 w-3.5" /> {t(T.subscribers)}</p>
          <p className="num mt-1 text-[22px] font-semibold text-text">
            {botStatus ? botStatus.subscriber_count.toLocaleString("en-US") : "—"}
          </p>
        </div>
        <div className="rounded-[12px] border border-edge bg-panel p-3.5">
          <p className="flex items-center gap-1.5 text-[13px] text-muted"><Bot aria-hidden className="h-3.5 w-3.5" /> Bot</p>
          <p className="mt-1 truncate text-[15px] text-text" lang="en">
            {botStatus?.bot_url ? (
              <a href={botStatus.bot_url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                @{botStatus.bot_username}
              </a>
            ) : (
              <span className="text-muted">{t(T.missing)}</span>
            )}
          </p>
        </div>
      </div>

      {telegramReady === false && (
        <p role="alert" className="mt-3 rounded-[12px] border border-edge bg-panel px-4 py-2.5 text-[14px] text-text">
          {t(T.notConfigured)}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-[12px] border border-edge bg-panel px-4 py-2.5 text-[14px] text-fire-critical">
          {t(T.error)}: {error}
        </p>
      )}

      {/* Priority fires to draft incident alerts or urgent bulletins */}
      <h3 className="mt-6 text-[16px] font-semibold text-text">
        {t(T.topFires)}
        {day && <span className="ml-2 font-normal text-muted">· {formatDay(day, lang, "long")}</span>}
      </h3>
      {fires.length === 0 ? (
        <p className="mt-2 text-[14px] text-muted">{t(T.noFires)}</p>
      ) : (
        <ul className="mt-2 divide-y divide-edge rounded-[12px] border border-edge bg-panel">
          {fires.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="num text-text">#{f.priority_rank}</span>
              <RiskBadge level={f.risk_level} />
              <span className="min-w-0 flex-1 text-[15px] text-text">
                {f.protected_area_name ?? t(T.outside)}
                <span className="text-[13px] text-muted">
                  {" "}
                  · {f.detection_count} {t(T.detections)} · {f.local_time}
                </span>
              </span>
              <button
                type="button"
                className={small}
                disabled={!!busy || activeIncidents.has(f.id)}
                onClick={() => act(`draft-${f.id}`, () => draftAlert(f.id))}
              >
                {spin(`draft-${f.id}`)}
                {activeIncidents.has(f.id) ? t(T.hasAlert) : t(T.draft)}
              </button>
              {f.risk_level === "CRITICAL" && (
                <button
                  type="button"
                  className={small}
                  disabled={!!busy}
                  onClick={() => act(`urgent-${f.id}`, () => draftUrgentBulletin(f.id))}
                >
                  {spin(`urgent-${f.id}`)}
                  {t(T.draftUrgent)}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Broadcasts & drafts */}
      <h3 className="mt-7 text-[16px] font-semibold text-text">{t(T.alerts)}</h3>
      {alerts.length === 0 ? (
        <p className="mt-2 text-[14px] text-muted">{t(T.noAlerts)}</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {alerts.map((a) => {
            const st = STATUS_LABEL[a.status];
            const kindLabel = KIND_LABEL[a.kind ?? "incident"] ?? KIND_LABEL.incident;
            return (
              <li key={a.id} className="rounded-[12px] border border-edge bg-panel p-4">
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  <span className="rounded-md border px-2 py-0.5 font-medium" style={{ borderColor: `${st.color}66`, color: st.color }}>
                    {st[lang]}
                  </span>
                  <span className="rounded-md border border-edge bg-bg px-2 py-0.5 text-muted">
                    {t(kindLabel)}
                  </span>
                  <span className="text-muted">
                    #{a.id} {a.incident_id ? `· ${t(T.fire)} ${a.incident_id}` : ""} · {t(T.writer)}: {a.writer}
                  </span>
                  {a.sent_at && (
                    <span className="num text-muted">
                      · {t(T.sentAt)} {cambodiaTime(a.sent_at, lang)} ICT
                    </span>
                  )}
                </div>
                <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-[8px] border border-edge bg-bg p-3 font-sans text-[14px] leading-relaxed text-text">
                  {a.message_text}
                </pre>
                {a.error && (
                  <p className="mt-2 text-[14px] text-fire-critical">
                    {t(T.error)}: {a.error}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {(a.status === "draft" || a.status === "failed") && (
                    <button type="button" className={small} disabled={!!busy} onClick={() => act(`approve-${a.id}`, () => approveAlert(a.id))}>
                      {spin(`approve-${a.id}`)}
                      {t(T.approve)}
                    </button>
                  )}
                  {a.status === "approved" && (
                    <button
                      type="button"
                      className={`${small} border-accent bg-accent font-medium text-bg`}
                      disabled={!!busy || telegramReady === false}
                      onClick={() => {
                        if (window.confirm(t(T.confirmSend))) act(`send-${a.id}`, () => sendAlert(a.id));
                      }}
                    >
                      {spin(`send-${a.id}`) || <Send aria-hidden className="h-4 w-4" />}
                      {t(T.send)}
                    </button>
                  )}
                  {a.status !== "sent" && a.status !== "discarded" && (
                    <button type="button" className={small} disabled={!!busy} onClick={() => act(`discard-${a.id}`, () => discardAlert(a.id))}>
                      {spin(`discard-${a.id}`)}
                      {t(T.discard)}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Bot Q&A monitoring (no personal data) */}
      <h3 className="mt-8 text-[16px] font-semibold text-text">{t(T.botSection)}</h3>
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        <div className="rounded-[12px] border border-edge bg-panel p-4">
          <h4 className="text-[14px] font-semibold text-text">{t(T.recentQ)}</h4>
          {!botStatus || botStatus.recent_questions.length === 0 ? (
            <p className="mt-3 text-[14px] text-muted">{t(T.noQuestions)}</p>
          ) : (
            <ul className="mt-3 divide-y divide-edge text-[13px]">
              {botStatus.recent_questions.map((q) => (
                <li key={q.id} className="py-2">
                  <div className="flex items-center justify-between gap-2 text-muted">
                    <span className="num">{cambodiaTime(q.created_at, lang)} ICT · {q.language.toUpperCase()}</span>
                    <span>{q.writer} · {q.status}</span>
                  </div>
                  <p className="mt-0.5 text-[14px] text-text">{q.question_text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-[12px] border border-edge bg-panel p-4">
          <h4 className="flex items-center gap-1.5 text-[14px] font-semibold text-text">
            <MessageSquareWarning aria-hidden className="h-4 w-4 text-fire-medium" />
            {t(T.failedQ)}
          </h4>
          {!botStatus || botStatus.failed_replies.length === 0 ? (
            <p className="mt-3 text-[14px] text-muted">{t(T.noFailed)}</p>
          ) : (
            <ul className="mt-3 divide-y divide-edge text-[13px]">
              {botStatus.failed_replies.map((q) => (
                <li key={q.id} className="py-2">
                  <div className="flex items-center justify-between gap-2 text-muted">
                    <span className="num">{cambodiaTime(q.created_at, lang)} ICT</span>
                    <span className="text-fire-medium">{q.status}</span>
                  </div>
                  <p className="mt-0.5 text-[14px] text-text">{q.question_text}</p>
                  {q.error_reason && <p className="text-[12px] text-faint">{q.error_reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
