"use client";

import { Loader2, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  approveAlert,
  discardAlert,
  draftAlert,
  fetchAlerts,
  fetchIncidents,
  fetchStatus,
  sendAlert,
  type Alert,
  type AlertStatus,
  type Incident,
} from "@/lib/api";
import { formatDay, usePrefs } from "@/lib/prefs";
import { RiskBadge } from "@/components/ui/Risk";

// Khmer strings: NEEDS REVIEW BY A NATIVE SPEAKER before the final.
const T = {
  title: { km: "ការប្រកាសអាសន្នតាម Telegram", en: "Telegram alerts" },
  howItWorks: {
    km: "១. បង្កើតសេចក្តីព្រាង  ២. ពិនិត្យ និងអនុម័ត  ៣. ផ្ញើទៅឆានែល។ គ្មានអ្វីត្រូវបានផ្ញើដោយស្វ័យប្រវត្តិទេ។",
    en: "1. Draft  2. Check and approve  3. Send to the channel. Nothing is sent automatically.",
  },
  notConfigured: {
    km: "Telegram មិនទាន់កំណត់ទេ — ដាក់ TELEGRAM_BOT_TOKEN និង TELEGRAM_CHAT_ID ក្នុង backend/.env",
    en: "Telegram is not set up — put TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in backend/.env",
  },
  topFires: { km: "ភ្លើងអាទិភាពខ្ពស់", en: "Top priority fires" },
  noFires: { km: "គ្មានភ្លើងសម្រាប់ថ្ងៃនេះទេ", en: "No fires for this day" },
  outside: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  detections: { km: "ចំណុច", en: "detections" },
  draft: { km: "បង្កើតសេចក្តីព្រាង", en: "Draft alert" },
  hasAlert: { km: "មានការប្រកាសរួចហើយ", en: "Alert exists" },
  alerts: { km: "ការប្រកាសថ្មីៗ", en: "Recent alerts" },
  noAlerts: { km: "មិនទាន់មានការប្រកាសទេ", en: "No alerts yet" },
  approve: { km: "អនុម័ត", en: "Approve" },
  send: { km: "ផ្ញើទៅ Telegram", en: "Send to Telegram" },
  discard: { km: "បោះបង់", en: "Discard" },
  confirmSend: {
    km: "ផ្ញើការប្រកាសនេះទៅឆានែល Telegram សាធារណៈមែនទេ? មិនអាចដកវិញបានទេ។",
    en: "Send this alert to the public Telegram channel? This cannot be undone.",
  },
  fire: { km: "ភ្លើង", en: "Fire" },
  writer: { km: "អ្នកសរសេរ", en: "Written by" },
  sentAt: { km: "បានផ្ញើ", en: "Sent" },
  error: { km: "កំហុស", en: "Error" },
};

const STATUS_LABEL: Record<AlertStatus, { km: string; en: string; color: string }> = {
  draft: { km: "សេចក្តីព្រាង", en: "Draft", color: "#9DB5A6" },
  approved: { km: "បានអនុម័ត", en: "Approved", color: "#F2C14E" },
  sent: { km: "បានផ្ញើ", en: "Sent", color: "#A8E6A1" },
  failed: { km: "បរាជ័យ", en: "Failed", color: "#FF5147" },
  discarded: { km: "បានបោះបង់", en: "Discarded", color: "#5F7D6E" },
};

const ACTIVE: AlertStatus[] = ["draft", "approved", "sent"];

export default function AlertsPanel() {
  const { t, lang } = usePrefs();
  const [telegramReady, setTelegramReady] = useState<boolean | null>(null);
  const [fires, setFires] = useState<Incident[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(() => {
    fetchAlerts().then(setAlerts).catch((e) => setError(e instanceof Error ? e.message : String(e)));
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
    loadAlerts();
  }, [loadAlerts]);

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      loadAlerts();
    }
  }

  const activeIncidents = new Set(
    alerts.filter((a) => ACTIVE.includes(a.status) && a.incident_id !== null).map((a) => a.incident_id),
  );
  const small = "surface inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-mist disabled:opacity-50";
  const spin = (key: string) => busy === key && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />;

  return (
    <section className="mt-10 border-t border-line pt-6">
      <h2 className="text-xl font-semibold text-mist">{t(T.title)}</h2>
      <p className="mt-1 text-sm text-moss">{t(T.howItWorks)}</p>
      {telegramReady === false && (
        <p role="alert" className="mt-3 rounded-lg border border-line bg-canopy px-3 py-2 text-mist">
          {t(T.notConfigured)}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-line bg-canopy px-3 py-2 text-mist">
          {t(T.error)}: {error}
        </p>
      )}

      <h3 className="mt-6 font-semibold text-mist">
        {t(T.topFires)}
        {day && <span className="ml-2 font-normal text-moss">· {formatDay(day, lang, "long")}</span>}
      </h3>
      {fires.length === 0 ? (
        <p className="mt-2 text-moss">{t(T.noFires)}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {fires.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <span className="font-mono text-mist">#{f.priority_rank}</span>
              <RiskBadge level={f.risk_level} />
              <span className="min-w-0 flex-1 text-mist">
                {f.protected_area_name ?? t(T.outside)}
                <span className="text-sm text-moss">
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
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 font-semibold text-mist">{t(T.alerts)}</h3>
      {alerts.length === 0 ? (
        <p className="mt-2 text-moss">{t(T.noAlerts)}</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {alerts.map((a) => {
            const st = STATUS_LABEL[a.status];
            return (
              <li key={a.id} className="rounded-lg border border-line bg-canopy p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-md border px-2 py-0.5 font-medium" style={{ borderColor: `${st.color}66`, color: st.color }}>
                    {st[lang]}
                  </span>
                  <span className="text-moss">
                    #{a.id} · {t(T.fire)} {a.incident_id ?? "—"} · {t(T.writer)}: {a.writer}
                  </span>
                  {a.sent_at && (
                    <span className="text-moss">
                      · {t(T.sentAt)} {a.sent_at.slice(0, 16).replace("T", " ")} UTC
                    </span>
                  )}
                </div>
                <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-night p-3 font-sans text-sm leading-relaxed text-mist">
                  {a.message_text}
                </pre>
                {a.error && (
                  <p className="mt-2 text-sm text-mist">
                    {t(T.error)}: {a.error}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {(a.status === "draft" || a.status === "failed") && (
                    <button type="button" className={small} disabled={!!busy} onClick={() => act(`approve-${a.id}`, () => approveAlert(a.id))}>
                      {spin(`approve-${a.id}`)}
                      {t(T.approve)}
                    </button>
                  )}
                  {a.status === "approved" && (
                    <button
                      type="button"
                      className={`${small} border-signal bg-signal font-medium text-night`}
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
    </section>
  );
}
