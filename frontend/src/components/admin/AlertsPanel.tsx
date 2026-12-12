"use client";

import {
  Ban,
  Bot,
  Check,
  CircleCheck,
  CircleHelp,
  Clock3,
  ExternalLink,
  Flame,
  KeyRound,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquareText,
  MessageSquareWarning,
  Newspaper,
  Send,
  ShieldCheck,
  TriangleAlert,
  Users,
  Webhook,
  Zap,
  type LucideIcon,
} from "lucide-react";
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
import { PriorityBadge, ScoreBadge } from "@/components/admin/IncidentBadges";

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
  stepDraft: { km: "បង្កើតសេចក្តីព្រាង", en: "Draft" },
  stepApprove: { km: "ពិនិត្យ និងអនុម័ត", en: "Preview & approve" },
  stepSend: { km: "ផ្ញើទៅ Telegram", en: "Send to Telegram" },
  howTitle: { km: "របៀបដំណើរការ", en: "How it works" },
  setup: { km: "ការកំណត់ Telegram", en: "Telegram setup" },
  all: { km: "ទាំងអស់", en: "All" },
  priority: { km: "អាទិភាព", en: "Priority" },
  place: { km: "ទីតាំង", en: "Place" },
  chance: { km: "ឱកាសភ្លើងថ្ងៃស្អែក", en: "Chance of fire" },
  time: { km: "ម៉ោង", en: "Time" },
  actions: { km: "សកម្មភាព", en: "Actions" },
  defaultChannel: { km: "ប្រើឆានែលលំនាំដើម", en: "Using default channel" },
  numericId: { km: "ត្រូវការ chat ID ជាលេខ មិនមែនតំណ invite", en: "Numeric chat ID required, not an invite link" },
};

const BLUE = "#2563eb";
const TG = "#229ED9";
const CARD = "rounded-2xl border border-edge bg-panel shadow-[var(--shadow-card)]";
const BTN = "surface inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45";

function tint(color: string) {
  return { color: `color-mix(in srgb, ${color} 78%, var(--color-text))`, background: `${color}1a` };
}

function Pill({ color, children, dot = false }: { color: string; children: React.ReactNode; dot?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold" style={tint(color)}>
      {dot && <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  );
}

function SectionTitle({ Icon, color = BLUE, children, right }: { Icon: LucideIcon; color?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
      <h3 className="flex items-center gap-3 text-lg font-bold text-text">
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${color}1a`, color }}>
          <Icon className="h-5 w-5" />
        </span>
        {children}
      </h3>
      {right}
    </div>
  );
}

function ConfigCard({ Icon, name, ok, okText, badText, note }: { Icon: LucideIcon; name: string; ok: boolean | null; okText: string; badText: string; note?: string }) {
  const color = ok === null ? "#64748b" : ok ? "#16a34a" : "#ea580c";
  return (
    <div className="flex items-start gap-3 rounded-xl border border-edge bg-raised/30 p-3.5">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-panel text-muted shadow-sm">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate font-mono text-[12px] text-muted" title={name}>{name}</p>
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: `color-mix(in srgb, ${color} 85%, var(--color-text))` }}>
          {ok === null ? "…" : ok ? <CircleCheck aria-hidden className="h-4 w-4" /> : <CircleHelp aria-hidden className="h-4 w-4" />}
          {ok === null ? "" : ok ? okText : badText}
        </p>
        {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<AlertStatus, { km: string; en: string; color: string }> = {
  draft: { km: "សេចក្តីព្រាង", en: "Draft", color: "#2563eb" },
  approved: { km: "បានអនុម័ត", en: "Approved", color: "#ea580c" },
  sent: { km: "បានផ្ញើ", en: "Sent", color: "#16a34a" },
  failed: { km: "បរាជ័យ", en: "Failed", color: "#dc2626" },
  discarded: { km: "បានបោះបង់", en: "Discarded", color: "#64748b" },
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
  const spin = (key: string) => busy === key && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />;
  const [filter, setFilter] = useState<AlertStatus | "">("");
  const counts = alerts.reduce<Record<string, number>>((m, a) => ({ ...m, [a.status]: (m[a.status] ?? 0) + 1 }), {});
  const shownAlerts = filter ? alerts.filter((a) => a.status === filter) : alerts;
  const steps = [T.stepDraft, T.stepApprove, T.stepSend];
  const th = "whitespace-nowrap px-4 py-3.5 text-[15px] font-semibold text-text";

  return (
    <section className="flex flex-col gap-4 md:gap-5">
      {/* How it works + daily bulletin */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-5`}>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-text">{t(T.title)}</h2>
          <ol className="mt-3 flex flex-wrap items-center gap-2" aria-label={t(T.howTitle)}>
            {steps.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-edge bg-raised/40 py-1 pl-1 pr-3 text-sm font-medium text-text">
                  <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full text-xs font-bold text-white" style={{ background: BLUE }}>
                    {i + 1}
                  </span>
                  {t(s)}
                </span>
                {i < steps.length - 1 && <span aria-hidden className="h-0.5 w-5 rounded bg-edge" />}
              </li>
            ))}
          </ol>
          <p className="sr-only">{t(T.howItWorks)}</p>
        </div>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => act("daily", () => draftDailyBulletin())}
          className="surface inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[15px] font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
          style={{ background: BLUE }}
        >
          {spin("daily") || <Newspaper aria-hidden className="h-5 w-5" />}
          {t(T.draftDaily)}
        </button>
      </div>

      {/* Stats + config */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
          <div className="relative overflow-hidden rounded-2xl border px-5 py-4 shadow-[var(--shadow-card)]" style={{ borderColor: `${BLUE}26`, background: `linear-gradient(120deg, ${BLUE}0d, ${BLUE}1f)` }}>
            <Users aria-hidden className="absolute right-5 top-1/2 h-14 w-14 -translate-y-1/2 opacity-[0.16]" style={{ color: BLUE }} strokeWidth={1.75} />
            <div className="relative flex items-center gap-4">
              <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ background: `${BLUE}22`, color: BLUE }}>
                <Users className="h-6 w-6" strokeWidth={2.4} />
              </span>
              <div>
                <p className="text-sm font-medium" style={{ color: `color-mix(in srgb, ${BLUE} 70%, var(--color-text))` }}>{t(T.subscribers)}</p>
                <p className="text-2xl font-bold leading-tight text-text">{botStatus ? botStatus.subscriber_count.toLocaleString("en-US") : "—"}</p>
              </div>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-2xl border px-5 py-4 shadow-[var(--shadow-card)]" style={{ borderColor: `${TG}33`, background: `linear-gradient(120deg, ${TG}0d, ${TG}1f)` }}>
            <Bot aria-hidden className="absolute right-5 top-1/2 h-14 w-14 -translate-y-1/2 opacity-[0.16]" style={{ color: TG }} strokeWidth={1.75} />
            <div className="relative flex items-center gap-4">
              <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ background: `${TG}22`, color: TG }}>
                <Bot className="h-6 w-6" strokeWidth={2.4} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium" style={{ color: `color-mix(in srgb, ${TG} 70%, var(--color-text))` }}>Bot</p>
                <p className="truncate text-lg font-bold leading-tight" lang="en">
                  {botStatus?.bot_url ? (
                    <a href={botStatus.bot_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-text underline-offset-2 hover:underline">
                      @{botStatus.bot_username} <ExternalLink aria-hidden className="h-3.5 w-3.5 text-muted" />
                    </a>
                  ) : (
                    <span className="text-base font-medium text-muted">{t(T.missing)}</span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className={CARD}>
          <SectionTitle Icon={KeyRound} color="#7c3aed">{t(T.setup)}</SectionTitle>
          <div className="grid grid-cols-1 gap-3 px-5 pb-5 sm:grid-cols-2">
            <ConfigCard Icon={KeyRound} name="TELEGRAM_BOT_TOKEN" ok={botStatus && botStatus.bot_token_configured} okText={t(T.configured)} badText={t(T.missing)} />
            <ConfigCard Icon={Megaphone} name="TELEGRAM_CHANNEL_ID" ok={botStatus && botStatus.channel_id_configured} okText={t(T.configured)} badText={t(T.missing)} />
            <ConfigCard Icon={Users} name="TELEGRAM_ALERT_CHAT_ID" ok={botStatus && botStatus.alert_group_override_configured} okText={t(T.configured)} badText={t(T.defaultChannel)} note={t(T.numericId)} />
            <ConfigCard Icon={Webhook} name="TELEGRAM_WEBHOOK_SECRET" ok={botStatus && botStatus.webhook_secret_configured} okText={t(T.configured)} badText={t(T.missing)} />
          </div>
        </div>
      </div>

      {telegramReady === false && (
        <p role="alert" className="flex items-start gap-3 rounded-xl border border-[#ea580c]/30 bg-[#ea580c]/10 px-4 py-3 text-sm text-text">
          <TriangleAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-[#ea580c]" />
          {t(T.notConfigured)}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-[#ef4444]/10 px-4 py-3 text-sm text-[#dc2626]">
          {t(T.error)}: {error}
        </p>
      )}

      {/* Priority fires to draft incident alerts or urgent bulletins */}
      <div className={`${CARD} overflow-hidden`}>
        <SectionTitle
          Icon={Flame}
          color="#dc2626"
          right={day && <span className="rounded-lg bg-raised px-3 py-1.5 text-sm text-text">{formatDay(day, lang, "long")}</span>}
        >
          {t(T.topFires)}
        </SectionTitle>
        {fires.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-muted">{t(T.noFires)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-raised/50">
                <tr className="border-y border-edge">
                  <th scope="col" className={`${th} w-14`}>#</th>
                  <th scope="col" className={th}>{t(T.place)}</th>
                  <th scope="col" className={`${th} text-center`}>{t(T.chance)}</th>
                  <th scope="col" className={`${th} text-center`}>{t(T.priority)}</th>
                  <th scope="col" className={th}>{t(T.time)}</th>
                  <th scope="col" className={`${th} text-right`}>{t(T.actions)}</th>
                </tr>
              </thead>
              <tbody>
                {fires.map((f) => {
                  const has = activeIncidents.has(f.id);
                  return (
                    <tr key={f.id} className="border-b border-edge/60 text-[15px] last:border-0 hover:bg-raised/40">
                      <td className="px-4 py-3 font-semibold text-text">{f.priority_rank}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-2 text-text">
                          <MapPin aria-hidden className="h-4 w-4 shrink-0" fill="currentColor" stroke="var(--color-panel)" />
                          {f.protected_area_name ?? <span className="text-muted">{t(T.outside)}</span>}
                        </span>
                        <span className="block pl-6 text-xs text-muted">
                          {f.detection_count} {t(T.detections)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center"><ScoreBadge level={f.risk_level} score={f.max_score} /></td>
                      <td className="px-4 py-3 text-center"><PriorityBadge score={f.priority_score} showLabel /></td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-2 font-mono text-text">
                          <Clock3 aria-hidden className="h-4 w-4 text-muted" />
                          {f.local_time.length > 10 ? f.local_time.slice(11, 16) : f.local_time}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center justify-end gap-2">
                          {f.risk_level === "CRITICAL" && (
                            <button
                              type="button"
                              className={`${BTN} border-[#ef4444]/40 bg-[#ef4444]/10 text-[#dc2626] hover:bg-[#ef4444]/15`}
                              disabled={!!busy}
                              onClick={() => act(`urgent-${f.id}`, () => draftUrgentBulletin(f.id))}
                            >
                              {spin(`urgent-${f.id}`) || <Zap aria-hidden className="h-4 w-4" />}
                              {t(T.draftUrgent)}
                            </button>
                          )}
                          <button
                            type="button"
                            className={has ? `${BTN} border-[#16a34a]/30 bg-[#16a34a]/10 text-[#15803d]` : `${BTN} border-accent/40 text-accent hover:bg-accent/10`}
                            disabled={!!busy || has}
                            onClick={() => act(`draft-${f.id}`, () => draftAlert(f.id))}
                          >
                            {spin(`draft-${f.id}`) || (has ? <Check aria-hidden className="h-4 w-4" /> : <Megaphone aria-hidden className="h-4 w-4" />)}
                            {has ? t(T.hasAlert) : t(T.draft)}
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Broadcasts & drafts */}
      <div className={CARD}>
        <SectionTitle Icon={Megaphone} right={<span className="rounded-lg bg-raised px-3 py-1.5 text-sm text-text">{alerts.length}</span>}>
          {t(T.alerts)}
        </SectionTitle>
        <div role="tablist" aria-label={t(T.alerts)} className="flex flex-wrap gap-2 px-5 pb-4">
          {(["", "draft", "approved", "sent", "failed", "discarded"] as const).map((k) => {
            const on = filter === k;
            const n = k ? counts[k] ?? 0 : alerts.length;
            return (
              <button
                key={k || "all"}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFilter(k)}
                className={`surface inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors ${
                  on ? "border-accent bg-accent text-bg" : "border-edge bg-panel text-text hover:bg-raised"
                }`}
              >
                {k ? STATUS_LABEL[k][lang] : t(T.all)}
                <span className={`rounded-full px-1.5 text-xs ${on ? "bg-bg/20" : "bg-raised text-muted"}`}>{n}</span>
              </button>
            );
          })}
        </div>
        {shownAlerts.length === 0 ? (
          <p className="px-5 pb-8 pt-2 text-center text-sm text-muted">{t(T.noAlerts)}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 px-5 pb-5 xl:grid-cols-2">
            {shownAlerts.map((a) => {
              const st = STATUS_LABEL[a.status];
              const kindLabel = KIND_LABEL[a.kind ?? "incident"] ?? KIND_LABEL.incident;
              const KindIcon = a.kind === "daily" ? Newspaper : a.kind === "urgent" ? Zap : Flame;
              return (
                <li key={a.id} className="flex flex-col rounded-2xl border border-edge bg-raised/25 p-4" style={{ boxShadow: `inset 3px 0 0 ${st.color}` }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill color={st.color} dot>{st[lang]}</Pill>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-panel px-2.5 py-1 text-xs font-medium text-text">
                      <KindIcon aria-hidden className="h-3.5 w-3.5 text-muted" />
                      {t(kindLabel)}
                    </span>
                    <span className="ml-auto font-mono text-xs text-muted">#{a.id}</span>
                  </div>
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {a.incident_id && (
                      <span className="inline-flex items-center gap-1"><Flame aria-hidden className="h-3.5 w-3.5" /> {t(T.fire)} {a.incident_id}</span>
                    )}
                    <span className="inline-flex items-center gap-1"><ShieldCheck aria-hidden className="h-3.5 w-3.5" /> {t(T.writer)}: {a.writer}</span>
                    <span className="inline-flex items-center gap-1"><Clock3 aria-hidden className="h-3.5 w-3.5" /> {cambodiaTime(a.created_at, lang)} ICT</span>
                    {a.sent_at && (
                      <span className="inline-flex items-center gap-1 text-[#15803d]"><Send aria-hidden className="h-3.5 w-3.5" /> {t(T.sentAt)} {cambodiaTime(a.sent_at, lang)} ICT</span>
                    )}
                  </p>
                  {/* Telegram-style preview */}
                  <div className="mt-3 flex items-start gap-2.5">
                    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white" style={{ background: TG }}>
                      <Bot className="h-4 w-4" />
                    </span>
                    <pre
                      className="scroll-quiet max-h-64 min-w-0 flex-1 overflow-auto whitespace-pre-wrap rounded-2xl rounded-tl-md border p-3 font-sans text-[14px] leading-relaxed text-text"
                      style={{ borderColor: `${TG}33`, background: `${TG}12` }}
                    >
                      {a.message_text}
                    </pre>
                  </div>
                  {a.error && (
                    <p className="mt-2 flex items-start gap-2 rounded-lg bg-[#ef4444]/10 px-3 py-2 text-sm text-[#dc2626]">
                      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                      {t(T.error)}: {a.error}
                    </p>
                  )}
                  {(a.status === "draft" || a.status === "failed" || a.status === "approved") && (
                    <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-edge pt-3">
                      <button
                        type="button"
                        className={`${BTN} border-[#ef4444]/40 bg-panel text-[#dc2626] hover:bg-[#ef4444]/10`}
                        disabled={!!busy}
                        onClick={() => act(`discard-${a.id}`, () => discardAlert(a.id))}
                      >
                        {spin(`discard-${a.id}`) || <Ban aria-hidden className="h-4 w-4" />}
                        {t(T.discard)}
                      </button>
                      {(a.status === "draft" || a.status === "failed") && (
                        <button
                          type="button"
                          className={`${BTN} border-[#16a34a]/40 bg-[#16a34a]/10 text-[#15803d] hover:bg-[#16a34a]/15`}
                          disabled={!!busy}
                          onClick={() => act(`approve-${a.id}`, () => approveAlert(a.id))}
                        >
                          {spin(`approve-${a.id}`) || <Check aria-hidden className="h-4 w-4" />}
                          {t(T.approve)}
                        </button>
                      )}
                      {a.status === "approved" && (
                        <button
                          type="button"
                          className={`${BTN} border-transparent text-white shadow-sm hover:brightness-110`}
                          style={{ background: TG }}
                          disabled={!!busy || telegramReady === false}
                          onClick={() => {
                            if (window.confirm(t(T.confirmSend))) act(`send-${a.id}`, () => sendAlert(a.id));
                          }}
                        >
                          {spin(`send-${a.id}`) || <Send aria-hidden className="h-4 w-4" />}
                          {t(T.send)}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bot Q&A monitoring (no personal data) */}
      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <div className={CARD}>
          <SectionTitle Icon={MessageSquareText} color={TG}>{t(T.recentQ)}</SectionTitle>
          {!botStatus || botStatus.recent_questions.length === 0 ? (
            <p className="px-5 pb-6 text-sm text-muted">{t(T.noQuestions)}</p>
          ) : (
            <ul className="flex flex-col gap-2 px-5 pb-5">
              {botStatus.recent_questions.map((q) => (
                <li key={q.id} className="rounded-xl border border-edge bg-raised/25 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 aria-hidden className="h-3.5 w-3.5" />
                      <span className="num">{cambodiaTime(q.created_at, lang)} ICT</span>
                      <span className="rounded bg-panel px-1.5 py-0.5 font-semibold text-text">{q.language.toUpperCase()}</span>
                    </span>
                    <span>{q.writer} · {q.status}</span>
                  </div>
                  <p className="mt-1 text-[14px] text-text">{q.question_text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={CARD}>
          <SectionTitle Icon={MessageSquareWarning} color="#ea580c">{t(T.failedQ)}</SectionTitle>
          {!botStatus || botStatus.failed_replies.length === 0 ? (
            <p className="flex items-center gap-2 px-5 pb-6 text-sm text-muted">
              <CircleCheck aria-hidden className="h-4 w-4 text-success" /> {t(T.noFailed)}
            </p>
          ) : (
            <ul className="flex flex-col gap-2 px-5 pb-5">
              {botStatus.failed_replies.map((q) => (
                <li key={q.id} className="rounded-xl border border-[#ea580c]/25 bg-[#ea580c]/[0.06] px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 aria-hidden className="h-3.5 w-3.5" />
                      <span className="num">{cambodiaTime(q.created_at, lang)} ICT</span>
                    </span>
                    <Pill color="#ea580c">{q.status}</Pill>
                  </div>
                  <p className="mt-1 text-[14px] text-text">{q.question_text}</p>
                  {q.error_reason && <p className="mt-1 text-xs text-muted">{q.error_reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
