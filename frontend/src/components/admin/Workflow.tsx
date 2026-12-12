"use client";

import Link from "next/link";
import {
  Check,
  ClipboardCheck,
  ExternalLink,
  FilePenLine,
  Loader2,
  Megaphone,
  RotateCcw,
  Send,
  Trash2,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  approveAlert,
  assignTeam,
  discardAlert,
  draftAlert,
  fetchIncidentDetail,
  fetchTeams,
  notifyTeam,
  reviewReport,
  sendAlert,
  setIncidentStatus,
  type Incident,
  type IncidentDetail,
  type Team,
} from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";
import { StatusBadge } from "./IncidentBadges";

const REPORT_KIND: Record<string, BiLabel> = {
  fire: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" },
  farm_burning: { km: "ដុតចម្ការ", en: "Farm burning" },
  false_alarm: { km: "ការប្រកាសខុស", en: "False alarm" },
  put_out: { km: "បានពន្លត់", en: "Put out" },
};

type Step = { key: string; label: BiLabel; done: boolean };

const BTN = "surface inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY = `${BTN} bg-accent text-bg shadow-sm`;
const SECONDARY = `${BTN} border border-edge bg-panel text-text shadow-sm`;

/** Five-step progress: vertical in narrow containers (phones), horizontal once there is room. */
function Stepper({ steps, current }: { steps: Step[]; current: string | null }) {
  const { t } = usePrefs();
  return (
    <ol className="mt-5 flex flex-col @sm:flex-row">
      {steps.map((s, i) => {
        const isCurrent = s.key === current;
        const last = i === steps.length - 1;
        return (
          <li
            key={s.key}
            aria-current={isCurrent ? "step" : undefined}
            className="relative flex items-center gap-3 pb-4 last:pb-0 @sm:flex-1 @sm:flex-col @sm:items-center @sm:gap-2 @sm:pb-0 @sm:text-center"
          >
            {!last && (
              <span
                aria-hidden
                className={`absolute left-[11px] top-6 h-[calc(100%-24px)] w-0.5 @sm:left-[calc(50%+12px)] @sm:top-[11px] @sm:h-0.5 @sm:w-[calc(100%-24px)] ${
                  s.done ? "bg-accent" : "bg-edge"
                }`}
              />
            )}
            <span
              aria-hidden
              className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold transition-colors ${
                s.done
                  ? "bg-accent text-bg"
                  : isCurrent
                    ? "bg-accent text-bg ring-4 ring-accent/20"
                    : "border-[3px] border-edge bg-panel"
              }`}
            >
              {s.done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : isCurrent ? i + 1 : null}
            </span>
            <span className={`text-[13px] leading-tight ${isCurrent ? "font-semibold text-text" : s.done ? "font-medium text-text" : "text-text/80"}`}>
              {i + 1}. {t(s.label)}
              {s.done && <span className="sr-only"> ({t(A.done)})</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Card({ Icon, title, done, children }: { Icon: LucideIcon; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-edge bg-raised/40 p-4">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-panel text-accent shadow-sm">
          <Icon className="h-4 w-4" />
        </span>
        <h4 className="flex-1 text-sm font-semibold text-text">{title}</h4>
        {done && <Check aria-hidden className="h-4 w-4 text-success" strokeWidth={3} />}
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

/** Assign team -> approve alert -> send Telegram -> review report -> close. */
export function Workflow({ incident, onChanged }: { incident: Incident; onChanged: (i: Incident) => void }) {
  const { t } = usePrefs();
  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [teamId, setTeamId] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const load = useCallback(async () => {
    const d = await fetchIncidentDetail(incident.id);
    setDetail(d);
    return d;
  }, [incident.id]);

  useEffect(() => {
    setDetail(null);
    setError(null);
    setNotice(null);
    setTeamId("");
    setConfirmClose(false);
    load().catch((e) => setError(String(e?.message ?? e)));
    fetchTeams().then((ts) => setTeams(ts.filter((x) => x.active))).catch(() => setTeams([]));
  }, [load]);

  // Rangers submit from a separate private link, so refresh manager detail while this panel is open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) load().catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (id === "notify-team") setNotice(t({ km: "បានផ្ញើការងារទៅក្រុម Telegram", en: "Task sent to the team's Telegram group" }));
      const d = await load();
      onChanged(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const d = detail ?? (incident as IncidentDetail);
  const alerts = detail?.alerts ?? [];
  const reports = detail?.reports ?? [];
  const latest = alerts[0];
  const unreviewed = reports.filter((r) => !r.reviewed_at);
  const steps: Step[] = [
    { key: "assign", label: A.stepAssign, done: d.team_id !== null },
    { key: "approve", label: A.stepApprove, done: alerts.some((a) => a.status === "approved" || a.status === "sent") },
    { key: "send", label: A.stepSend, done: alerts.some((a) => a.status === "sent") },
    { key: "review", label: A.stepReview, done: reports.length > 0 && unreviewed.length === 0 },
    { key: "close", label: A.stepClose, done: d.status === "closed" },
  ];
  const current = steps.find((s) => !s.done)?.key ?? null;
  const spin = (id: string) => busy === id && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />;
  const assignedTeam = d.team_id ? teams?.find((tm) => tm.id === d.team_id) : undefined;
  const canDraft = !latest || latest.status === "discarded" || latest.status === "failed";

  return (
    <section className="@container mt-6" aria-label={t(A.workflow)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-bold text-text">
          <Zap aria-hidden className="h-5 w-5 text-accent" fill="currentColor" />
          {t(A.workflow)}
        </h3>
        <span className="flex items-center gap-2 text-xs text-muted">
          <span className="sr-only">{t(A.currentStatus)}</span>
          <StatusBadge status={d.status} className="uppercase tracking-wide" />
        </span>
      </div>

      <Stepper steps={steps} current={d.status === "closed" ? null : current} />

      {notice && (
        <p role="status" className="mt-4 rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-[#ef4444]/10 px-3 py-2 text-sm text-[#dc2626]">
          {error}
        </p>
      )}

      {!detail ? (
        <div className="mt-4 flex flex-col gap-3" aria-busy="true" aria-label={t(A.loading)}>
          {[0, 1, 2].map((k) => (
            <div key={k} className="h-24 animate-pulse rounded-xl border border-edge bg-raised/60" />
          ))}
        </div>
      ) : d.status === "closed" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-panel p-4 shadow-[var(--shadow-card)]">
          <p className="flex items-center gap-2 text-sm font-medium text-text">
            <Check aria-hidden className="h-4 w-4 text-success" strokeWidth={3} /> {t(A.status_closed)}
          </p>
          <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => act("reopen", () => setIncidentStatus(d.id, "new"))}>
            {spin("reopen") || <RotateCcw aria-hidden className="h-4 w-4" />} {t(A.reopen)}
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {/* 1. Team */}
          <Card Icon={Users} title={t(A.teamSection)} done={d.team_id !== null}>
            {d.team_name && (
              <p className="mb-3 text-sm text-text">
                {t(A.teams)}: <span className="font-semibold">{d.team_name}</span>
              </p>
            )}
            {teams === null ? (
              <Loader2 aria-hidden className="h-4 w-4 animate-spin text-muted" />
            ) : teams.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted">{t(A.noTeams)}</p>
                <Link href="/admin/teams" className={SECONDARY}>
                  <Users aria-hidden className="h-4 w-4" /> {t(A.manageTeams)}
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`team-${d.id}`}>
                  {t(A.chooseTeam)}
                </label>
                <select
                  id={`team-${d.id}`}
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="min-h-10 min-w-0 flex-1 rounded-lg border border-edge bg-panel px-2.5 text-sm text-text"
                >
                  <option value="">{t(A.chooseTeam)}</option>
                  {teams.map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      {tm.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={current === "assign" ? PRIMARY : SECONDARY}
                  disabled={!teamId || !!busy}
                  onClick={() => act("assign", () => assignTeam(d.id, Number(teamId)))}
                >
                  {spin("assign")} {t(A.assign)}
                </button>
              </div>
            )}
            {d.team_id &&
              teams &&
              (assignedTeam?.telegram_chat_id ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-edge pt-3">
                  <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => act("notify-team", () => notifyTeam(d.id))}>
                    {spin("notify-team") || <Send aria-hidden className="h-4 w-4" />}{" "}
                    {t({ km: "ផ្ញើទីតាំង និងតំណរាយការណ៍ទៅក្រុម", en: "Send private task to team" })}
                  </button>
                  <span className="text-xs text-muted">{assignedTeam.telegram_chat_id}</span>
                </div>
              ) : (
                <p className="mt-3 border-t border-edge pt-3 text-sm text-muted">
                  {t({ km: "បន្ថែម Telegram group chat ID ក្នុងទំព័រក្រុម ដើម្បីផ្ញើការងារ", en: "Add a Telegram group chat ID on Teams to send this task" })}{" "}
                  <Link href="/admin/teams" className="font-medium text-accent underline-offset-2 hover:underline">
                    {t(A.manageTeams)}
                  </Link>
                </p>
              ))}
          </Card>

          {/* 2-3. Alert */}
          <Card Icon={Megaphone} title={t(A.alertSection)} done={latest?.status === "sent"}>
            {canDraft ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted">{t(A.draftAlert)}</p>
                <button type="button" className={current === "approve" ? PRIMARY : SECONDARY} disabled={!!busy} onClick={() => act("draft", () => draftAlert(d.id))}>
                  {spin("draft") || <FilePenLine aria-hidden className="h-4 w-4" />} {latest ? t(A.redraft) : t(A.draftAlert)}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <pre className="scroll-quiet max-h-44 overflow-auto whitespace-pre-wrap rounded-lg border border-edge bg-bg p-3 font-sans text-[13px] leading-relaxed text-text">
                  {latest.message_text}
                </pre>
                <div className="flex flex-wrap items-center gap-2">
                  {latest.status === "draft" && (
                    <>
                      <button type="button" className={PRIMARY} disabled={!!busy} onClick={() => act("approve", () => approveAlert(latest.id))}>
                        {spin("approve") || <Check aria-hidden className="h-4 w-4" />} {t(A.approve)}
                      </button>
                      <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => act("discard", () => discardAlert(latest.id))}>
                        {spin("discard") || <Trash2 aria-hidden className="h-4 w-4" />} {t(A.discardDraft)}
                      </button>
                    </>
                  )}
                  {latest.status === "approved" && (
                    <button
                      type="button"
                      className={PRIMARY}
                      disabled={!!busy}
                      onClick={() => window.confirm(t(A.confirmSend)) && act("send", () => sendAlert(latest.id))}
                    >
                      {spin("send") || <Send aria-hidden className="h-4 w-4" />} {t(A.send)}
                    </button>
                  )}
                  {latest.status === "sent" && (
                    <p className="flex items-center gap-2 text-sm font-medium text-text">
                      <Check aria-hidden className="h-4 w-4 text-success" strokeWidth={3} /> {t(A.status_alerted)}
                    </p>
                  )}
                  <Link href="/admin/alerts" className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-accent underline-offset-2 hover:underline">
                    {t(A.openAlerts)} <ExternalLink aria-hidden className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </Card>

          {/* 4-5. Reports and close */}
          <Card Icon={ClipboardCheck} title={t(A.reportSection)} done={reports.length > 0 && unreviewed.length === 0}>
            {reports.length === 0 ? (
              <p className="text-sm text-muted">{t(A.waitingReport)}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {reports.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-2 rounded-lg bg-bg px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium text-text">{t(REPORT_KIND[r.kind] ?? { km: r.kind, en: r.kind })}</span>
                      {r.note && <span className="block text-muted">{r.note}</span>}
                      {r.has_photo && (
                        <a className="text-accent underline" href={`/api/v1/reports/${r.id}/photo`} target="_blank" rel="noreferrer">
                          photo
                        </a>
                      )}
                    </span>
                    {r.reviewed_at ? (
                      <Check aria-label={t(A.done)} className="mt-0.5 h-4 w-4 shrink-0 text-success" strokeWidth={3} />
                    ) : (
                      <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => act(`rev${r.id}`, () => reviewReport(r.id))}>
                        {spin(`rev${r.id}`)} {t(A.markReviewed)}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 border-t border-edge pt-3">
              {confirmClose ? (
                <div role="alertdialog" aria-label={t(A.close)} className="rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/5 p-3">
                  <p className="text-sm text-text">{t(A.confirmClose)}</p>
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => setConfirmClose(false)} autoFocus>
                      {t(A.cancel)}
                    </button>
                    <button
                      type="button"
                      className={`${BTN} bg-[#dc2626] text-white`}
                      disabled={!!busy}
                      onClick={() => act("close", () => setIncidentStatus(d.id, "closed")).then(() => setConfirmClose(false))}
                    >
                      {spin("close")} {t(A.confirmCloseYes)}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {unreviewed.length > 0 && <p className="text-xs text-muted">{t(A.closeNeedsReview)}</p>}
                  <button
                    type="button"
                    className={`${current === "close" ? PRIMARY : SECONDARY} ml-auto`}
                    disabled={!!busy || unreviewed.length > 0}
                    onClick={() => setConfirmClose(true)}
                  >
                    {t(A.close)}
                  </button>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </section>
  );
}
