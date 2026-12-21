"use client";

import {
  Activity,
  ArrowRight,
  Ban,
  Bot,
  Check,
  CircleAlert,
  CircleCheck,
  Clock3,
  ExternalLink,
  Flame,
  Inbox,
  KeyRound,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquareText,
  MessageSquareWarning,
  Newspaper,
  Send,
  TriangleAlert,
  Users,
  Webhook,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { num } from "@/lib/format";
import { useCallback, useEffect, useState } from "react";
import {
  approveAlert,
  discardAlert,
  draftAlert,
  draftDailyBulletin,
  draftUrgentBulletin,
  fetchAlerts,
  fetchEarlyWarning,
  fetchIncidents,
  fetchStatus,
  fetchTelegramStatus,
  sendAlert,
  sendEarlyWarningNow,
  type Alert,
  type EarlyWarningStatus,
  type AlertStatus,
  type Incident,
  type TelegramBotStatus,
} from "@/lib/api";
import { formatDay, usePrefs } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";
import { PriorityBadge, ScoreBadge } from "@/components/admin/IncidentBadges";
import { BTN_PRIMARY, btn } from "@/components/admin/PageHeader";
import { Banner, Card, CardHeader, Chip, EmptyState, Segmented, StatCard, TABLE, TD, TH, THEAD, TR, type ChipVariant } from "@/components/admin/ui";
import SubscriberTracker from "@/components/admin/SubscriberTracker";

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
  track: { km: "តាមដានអ្នកជាវ និងក្រុមអ្នកល្បាត", en: "Track subscribers & ranger groups" },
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

function ConfigCard({ Icon, name, ok, okText, badText, note }: { Icon: LucideIcon; name: string; ok: boolean | null; okText: string; badText: string; note?: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-edge p-3">
      <span aria-hidden className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] bg-raised text-muted">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate font-mono text-[14px] text-text" title={name}>{name}</p>
        <p className={`mt-0.5 inline-flex items-center gap-1.5 text-[14px] ${ok ? "text-accent" : ok === null ? "text-muted" : "text-warn"}`}>
          {ok === null ? "…" : ok ? <CircleCheck aria-hidden className="h-3.5 w-3.5" /> : <CircleAlert aria-hidden className="h-3.5 w-3.5" />}
          {ok === null ? "" : ok ? okText : badText}
        </p>
        {note && <p className="mt-0.5 text-[14px] text-muted">{note}</p>}
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<AlertStatus, { km: string; en: string; variant: ChipVariant }> = {
  draft: { km: "សេចក្តីព្រាង", en: "Draft", variant: "new" },
  approved: { km: "បានអនុម័ត", en: "Approved", variant: "team" },
  sent: { km: "បានផ្ញើ", en: "Sent", variant: "sent" },
  failed: { km: "បរាជ័យ", en: "Failed", variant: "bad" },
  discarded: { km: "បានបោះបង់", en: "Discarded", variant: "closed" },
};

const KIND_LABEL: Record<string, { km: string; en: string }> = {
  daily: { km: "ព័ត៌មានប្រចាំថ្ងៃ 07:00", en: "Daily bulletin" },
  urgent: { km: "ប្រកាសបន្ទាន់", en: "Urgent bulletin" },
  early_warning: { km: "ការព្រមានជាមុន (ស្វ័យប្រវត្តិ)", en: "Early warning (automatic)" },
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
  const [tracking, setTracking] = useState(false);
  const [early, setEarly] = useState<EarlyWarningStatus | null>(null);
  const [earlyNote, setEarlyNote] = useState<string | null>(null);

  const loadAll = useCallback(() => {
    fetchAlerts().then(setAlerts).catch((e) => setError(e instanceof Error ? e.message : String(e)));
    fetchTelegramStatus().then(setBotStatus).catch(() => undefined);
    fetchEarlyWarning().then(setEarly).catch(() => setEarly(null));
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
  const icon = "h-4 w-4";

  return (
    <section className="admin-stagger flex flex-col gap-6">
      {/* How it works + daily bulletin */}
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-text">{t(T.title)}</h2>
          <ol className="mt-2.5 flex flex-wrap items-center gap-2" aria-label={t(T.howTitle)}>
            {steps.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-edge py-1 pl-1 pr-3 text-[14px] text-text">
                  <span aria-hidden className="num grid h-[22px] w-[22px] place-items-center rounded-full bg-accent text-[14px] text-on-accent">
                    {i + 1}
                  </span>
                  {t(s)}
                </span>
                {i < steps.length - 1 && <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-muted" />}
              </li>
            ))}
          </ol>
          <p className="sr-only">{t(T.howItWorks)}</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <button type="button" aria-expanded={tracking} onClick={() => setTracking((v) => !v)} className={btn(tracking ? "outline" : "default")}>
            <Activity aria-hidden className="h-[18px] w-[18px]" />
            {t(T.track)}
          </button>
          <button type="button" disabled={!!busy} onClick={() => act("daily", () => draftDailyBulletin())} className={BTN_PRIMARY}>
            {spin("daily") || <Newspaper aria-hidden className="h-[18px] w-[18px]" />}
            {t(T.draftDaily)}
          </button>
        </div>
      </Card>

      {tracking && <SubscriberTracker onClose={() => setTracking(false)} />}

      {/* Automatic early warning */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-text">
              <Zap aria-hidden className="h-[18px] w-[18px] text-accent" />
              {lang === "km" ? "ការព្រមានជាមុនស្វ័យប្រវត្តិ" : "Automatic early warning"}
              {early === null ? (
                <Chip variant="closed">…</Chip>
              ) : early.enabled ? (
                <Chip variant="new">{lang === "km" ? "បើក" : "On"}</Chip>
              ) : (
                <Chip variant="closed">{lang === "km" ? "បិទ" : "Off"}</Chip>
              )}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {lang === "km"
                ? `រៀងរាល់ថ្ងៃម៉ោង ១៨:០០ (ក្រោយទិន្នន័យ NASA រសៀលមកដល់) តំបន់ដែលមានឱកាសភ្លើងថ្ងៃស្អែក ≥ ${early?.min_score_pct ?? 55}% ត្រូវបានផ្ញើទៅឆានែលដោយស្វ័យប្រវត្តិ — តំបន់នីមួយៗម្តងក្នុងមួយថ្ងៃ។`
                : `Every day at 18:00 Cambodia time (after the afternoon NASA data arrives), areas with a ≥ ${early?.min_score_pct ?? 55}% chance of fire tomorrow are posted to the channel automatically, without approval — once a day. Nothing is sent 20:00–06:00.`}
              {early && !early.enabled && (lang === "km" ? " បើកដោយដាក់ AUTO_EARLY_WARNING_ENABLED=true ក្នុង backend/.env។" : " Turn on with AUTO_EARLY_WARNING_ENABLED=true in backend/.env.")}
            </p>
          </div>
          <button
            type="button"
            disabled={!!busy || !early?.pending_areas.length || !early?.destination_configured}
            onClick={() => {
              if (!window.confirm(lang === "km" ? "ផ្ញើការព្រមានជាមុនទៅឆានែលឥឡូវនេះ?" : "Send the early warning to the channel now?")) return;
              act("early", async () => {
                const r = await sendEarlyWarningNow();
                setEarlyNote(r.sent ? (lang === "km" ? "បានផ្ញើ" : "Sent") + `: ${(r.areas ?? []).join(", ")}` : r.reason ?? null);
              });
            }}
            className={btn("outline")}
          >
            {spin("early") || <MessageSquareWarning aria-hidden className="h-4 w-4" />}
            {lang === "km" ? "ផ្ញើឥឡូវនេះ" : "Send now"}
          </button>
        </div>
        {earlyNote && <p role="status" className="mt-2 text-sm text-accent">{earlyNote}</p>}
        {early && early.pending_areas.length === 0 && (
          <p className="mt-2 text-sm text-muted">{lang === "km" ? "គ្មានតំបន់ហានិភ័យខ្ពស់ថ្មីសម្រាប់ព្រមានថ្ងៃនេះទេ។" : "No new high-chance areas to warn about today."}</p>
        )}
        {early?.message_text && (
          <details className="mt-2">
            <summary className="cursor-pointer text-sm text-text">
              {lang === "km" ? "មើលសារដែលនឹងផ្ញើ" : "Preview next message"} ({early.pending_areas.join(", ")})
            </summary>
            <pre className="scroll-quiet mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-md bg-bg p-2 text-[14px] leading-relaxed text-muted">{early.message_text}</pre>
          </details>
        )}
      </Card>

      {/* Stats + config */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)]">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <StatCard label={t(T.subscribers)} value={botStatus ? botStatus.subscriber_count.toLocaleString("en-US") : "—"} icon={Users} tone="green" />
          <StatCard
            label="Bot"
            icon={Bot}
            tone="teal"
            value={
              botStatus?.bot_url ? (
                <a href={botStatus.bot_url} target="_blank" rel="noreferrer" lang="en" className="inline-flex items-center gap-1 font-sans text-sm font-semibold text-text underline-offset-2 hover:underline">
                  @{botStatus.bot_username} <ExternalLink aria-hidden className="h-3.5 w-3.5 text-muted" />
                </a>
              ) : (
                <span className="font-sans text-sm font-semibold">{t(T.missing)}</span>
              )
            }
          />
        </div>

        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2.5">
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-[9px] bg-raised text-accent">
              <KeyRound className="h-[18px] w-[18px]" />
            </span>
            <h2 className="text-base font-semibold text-text">{t(T.setup)}</h2>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <ConfigCard Icon={KeyRound} name="TELEGRAM_BOT_TOKEN" ok={botStatus && botStatus.bot_token_configured} okText={t(T.configured)} badText={t(T.missing)} />
            <ConfigCard Icon={Megaphone} name="TELEGRAM_CHANNEL_ID" ok={botStatus && botStatus.channel_id_configured} okText={t(T.configured)} badText={t(T.missing)} />
            <ConfigCard Icon={Users} name="TELEGRAM_ALERT_CHAT_ID" ok={botStatus && botStatus.alert_group_override_configured} okText={t(T.configured)} badText={t(T.defaultChannel)} note={t(T.numericId)} />
            <ConfigCard Icon={Webhook} name="TELEGRAM_WEBHOOK_SECRET" ok={botStatus && botStatus.webhook_secret_configured} okText={t(T.configured)} badText={t(T.missing)} />
          </div>
        </Card>
      </div>

      {telegramReady === false && <Banner>{t(T.notConfigured)}</Banner>}
      {error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {t(T.error)}: {error}
        </p>
      )}

      {/* Priority fires to draft incident alerts or urgent bulletins */}
      <Card className="overflow-hidden">
        <CardHeader
          icon={Flame}
          iconClass="bg-warn-soft text-fire"
          title={t(T.topFires)}
          right={day && <Chip variant="closed">{formatDay(day, lang, "long")}</Chip>}
        />
        {fires.length === 0 ? (
          <EmptyState icon={Flame} title={t(T.noFires)} />
        ) : (
          <div className="overflow-x-auto">
            <table className={`${TABLE} min-w-[820px]`}>
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className={`${TH} w-12`}>#</th>
                  <th scope="col" className={TH}>{t(T.place)}</th>
                  <th scope="col" className={TH}>{t(T.chance)}</th>
                  <th scope="col" className={TH}>{t(T.priority)}</th>
                  <th scope="col" className={TH}>{t(T.time)}</th>
                  <th scope="col" className={`${TH} text-right`}>{t(T.actions)}</th>
                </tr>
              </thead>
              <tbody>
                {fires.map((f) => {
                  const has = activeIncidents.has(f.id);
                  return (
                    <tr key={f.id} className={TR}>
                      <td className={`${TD} num`}>{f.priority_rank}</td>
                      <td className={TD}>
                        <span className="flex items-center gap-1.5">
                          <MapPin aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                          <span>
                            {f.protected_area_name ?? <span className="text-muted">{t(T.outside)}</span>}
                            <span className="block text-[14px] text-muted">
                              <span className="num">{num(f.detection_count)}</span> {t(T.detections)}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className={TD}><ScoreBadge level={f.risk_level} score={f.max_score} /></td>
                      <td className={TD}><PriorityBadge score={f.priority_score} showLabel /></td>
                      <td className={`${TD} num text-muted`}>{f.local_time.length > 10 ? f.local_time.slice(11, 16) : f.local_time}</td>
                      <td className={TD}>
                        <span className="flex items-center justify-end gap-1.5">
                          {f.risk_level === "CRITICAL" && (
                            <button type="button" className={btn("danger", "sm")} disabled={!!busy} onClick={() => act(`urgent-${f.id}`, () => draftUrgentBulletin(f.id))}>
                              {spin(`urgent-${f.id}`) || <Zap aria-hidden className={icon} />}
                              {t(T.draftUrgent)}
                            </button>
                          )}
                          {has ? (
                            <Chip variant="new" icon={Check}>{t(T.hasAlert)}</Chip>
                          ) : (
                            <button type="button" className={btn("outline", "sm")} disabled={!!busy} onClick={() => act(`draft-${f.id}`, () => draftAlert(f.id))}>
                              {spin(`draft-${f.id}`) || <Megaphone aria-hidden className={icon} />}
                              {t(T.draft)}
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Broadcasts & drafts */}
      <Card>
        <CardHeader icon={Megaphone} title={t(T.alerts)} right={<Chip variant="closed"><span className="num">{alerts.length}</span></Chip>} />
        <div className="p-5">
          <Segmented<AlertStatus | "">
            label={t(T.alerts)}
            value={filter}
            onChange={setFilter}
            options={(["", "draft", "approved", "sent", "failed", "discarded"] as const).map((k) => ({
              value: k,
              label: k ? STATUS_LABEL[k][lang] : t(T.all),
              count: k ? counts[k] ?? 0 : alerts.length,
            }))}
          />
          {shownAlerts.length === 0 ? (
            <EmptyState icon={Inbox} title={t(T.noAlerts)} />
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
              {shownAlerts.map((a) => {
                const st = STATUS_LABEL[a.status];
                const kindLabel = KIND_LABEL[a.kind ?? "incident"] ?? KIND_LABEL.incident;
                const KindIcon = a.kind === "daily" ? Newspaper : a.kind === "urgent" ? Zap : Flame;
                return (
                  <li key={a.id} className="flex flex-col rounded-xl border border-l-[3px] border-edge border-l-accent p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip variant={st.variant}>{st[lang]}</Chip>
                      <Chip variant="none" icon={KindIcon}>{t(kindLabel)}</Chip>
                      <span className="num ml-auto text-[14px] text-muted">#{a.id}</span>
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-muted">
                      {a.incident_id && (
                        <span className="inline-flex items-center gap-1"><Flame aria-hidden className="h-3.5 w-3.5" /> {t(T.fire)} <span className="num">{a.incident_id}</span></span>
                      )}
                      <span>{t(T.writer)}: {a.writer}</span>
                      <span className="num">{cambodiaTime(a.created_at, lang)} ICT</span>
                      {a.sent_at && (
                        <span className="inline-flex items-center gap-1 text-accent"><Send aria-hidden className="h-3.5 w-3.5" /> {t(T.sentAt)} <span className="num">{cambodiaTime(a.sent_at, lang)} ICT</span></span>
                      )}
                    </p>
                    <pre className="scroll-quiet mt-2.5 max-h-52 overflow-auto whitespace-pre-wrap rounded-xl bg-raised px-3.5 py-3 font-sans text-[14px] leading-relaxed text-text">
                      {a.message_text}
                    </pre>
                    {a.error && (
                      <p className="mt-2 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                        <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                        {t(T.error)}: {a.error}
                      </p>
                    )}
                    {(a.status === "draft" || a.status === "failed" || a.status === "approved") && (
                      <div className="mt-3 flex flex-wrap justify-end gap-2">
                        <button type="button" className={btn("danger", "sm")} disabled={!!busy} onClick={() => act(`discard-${a.id}`, () => discardAlert(a.id))}>
                          {spin(`discard-${a.id}`) || <Ban aria-hidden className={icon} />}
                          {t(T.discard)}
                        </button>
                        {(a.status === "draft" || a.status === "failed") && (
                          <button type="button" className={btn("primary", "sm")} disabled={!!busy} onClick={() => act(`approve-${a.id}`, () => approveAlert(a.id))}>
                            {spin(`approve-${a.id}`) || <Check aria-hidden className={icon} />}
                            {t(T.approve)}
                          </button>
                        )}
                        {a.status === "approved" && (
                          <button
                            type="button"
                            className={btn("primary", "sm")}
                            disabled={!!busy || telegramReady === false}
                            onClick={() => {
                              if (window.confirm(t(T.confirmSend))) act(`send-${a.id}`, () => sendAlert(a.id));
                            }}
                          >
                            {spin(`send-${a.id}`) || <Send aria-hidden className={icon} />}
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
      </Card>

      {/* Bot Q&A monitoring (no personal data) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-text">
            <MessageSquareText aria-hidden className="h-[18px] w-[18px] text-accent" /> {t(T.recentQ)}
          </h2>
          {!botStatus || botStatus.recent_questions.length === 0 ? (
            <p className="mt-2 text-[14px] text-muted">{t(T.noQuestions)}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {botStatus.recent_questions.map((q) => (
                <li key={q.id} className="rounded-xl border border-edge px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 aria-hidden className="h-3.5 w-3.5" />
                      <span className="num">{cambodiaTime(q.created_at, lang)} ICT</span>
                      <Chip variant="closed">{q.language.toUpperCase()}</Chip>
                    </span>
                    <span>{q.writer} · {q.status}</span>
                  </div>
                  <p className="mt-1 text-sm text-text">{q.question_text}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-text">
            <MessageSquareWarning aria-hidden className="h-[18px] w-[18px] text-accent" /> {t(T.failedQ)}
          </h2>
          {!botStatus || botStatus.failed_replies.length === 0 ? (
            <p className="mt-2 flex items-center gap-1.5 text-[14px] text-accent">
              <CircleCheck aria-hidden className="h-4 w-4" /> {t(T.noFailed)}
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {botStatus.failed_replies.map((q) => (
                <li key={q.id} className="rounded-xl border border-warn/30 bg-warn-soft px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 aria-hidden className="h-3.5 w-3.5" />
                      <span className="num">{cambodiaTime(q.created_at, lang)} ICT</span>
                    </span>
                    <Chip variant="warn">{q.status}</Chip>
                  </div>
                  <p className="mt-1 text-sm text-text">{q.question_text}</p>
                  {q.error_reason && <p className="mt-1 text-[14px] text-muted">{q.error_reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </section>
  );
}
