"use client";

import { AlertMessage } from "@/components/admin/AlertMessage";

import Link from "next/link";
import {
  Check,
  Copy,
  ClipboardCheck,
  ExternalLink,
  FilePenLine,
  Loader2,
  Megaphone,
  RotateCcw,
  Send,
  Trash2,
  CircleCheckBig,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  approveAlert,
  assignTeam,
  discardAlert,
  draftAlert,
  fetchIncidentDetail,
  fetchNearestTeam,
  fetchReportLink,
  fetchTeams,
  isTelegramChatId,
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
import { PhotoViewer, reportPhotoUrl } from "@/components/admin/PhotoViewer";
import type { BiLabel } from "@/lib/scoreLabels";
import { btn, INPUT, SelectChevron } from "./PageHeader";
import { StatusBadge } from "./IncidentBadges";
import { NearestTeams } from "./NearestTeams";

const REPORT_KIND: Record<string, BiLabel> = {
  fire: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" },
  farm_burning: { km: "ដុតចម្ការ", en: "Farm burning" },
  false_alarm: { km: "ការប្រកាសខុស", en: "False alarm" },
  put_out: { km: "បានពន្លត់", en: "Put out" },
};

type Step = { key: string; label: BiLabel; done: boolean };

const PRIMARY = btn("primary");
const SECONDARY = btn("default");

/** Five-step vertical stepper: done = filled accent with a tick, current = accent outline, rest muted. */
function Stepper({ steps, current }: { steps: Step[]; current: string | null }) {
  const { t } = usePrefs();
  return (
    <ol className="mt-2">
      {steps.map((s, i) => {
        const isCurrent = s.key === current;
        const last = i === steps.length - 1;
        return (
          <li key={s.key} aria-current={isCurrent ? "step" : undefined} className="relative flex gap-3 py-2.5">
            {!last && (
              <span aria-hidden className={`absolute bottom-[-8px] left-[13px] top-[40px] w-0.5 ${s.done ? "bg-accent" : "bg-edge"}`} />
            )}
            <span
              aria-hidden
              className={`num relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-[14px] font-bold transition-colors ${
                s.done ? "border-accent bg-accent text-on-accent" : isCurrent ? "border-accent bg-panel text-accent" : "border-edge bg-panel text-muted"
              }`}
            >
              {s.done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={`pt-[3px] text-sm ${isCurrent ? "font-semibold text-text" : s.done ? "text-text" : "text-muted"}`}>
              {t(s.label)}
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
    <div className="rounded-[14px] border border-edge bg-panel p-4">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-raised text-accent">
          <Icon className="h-4 w-4" />
        </span>
        <h4 className="flex-1 text-[16px] font-semibold text-text">{title}</h4>
        {done && <Check aria-hidden className="h-4 w-4 text-accent" strokeWidth={3} />}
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
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [closeNote, setCloseNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [nearest, setNearest] = useState<{ team_name: string | null; distance_km: number | null } | null>(null);

  const load = useCallback(async () => {
    const d = await fetchIncidentDetail(incident.id);
    setDetail(d);
    return d;
  }, [incident.id]);

  useEffect(() => {
    setDetail(null);
    setError(null);
    setReportUrl(null);
    setNotice(null);
    setTeamId("");
    setConfirmClose(false);
    setCloseNote("");
    load().catch((e) => setError(String(e?.message ?? e)));
    fetchTeams().then((ts) => setTeams(ts.filter((x) => x.active))).catch(() => setTeams([]));
    setNearest(null);
    fetchNearestTeam(incident.id)
      .then((n) => {
        setNearest(n);
        if (n.team_id) setTeamId((cur) => cur || String(n.team_id)); // preselect the closest team
      })
      .catch(() => undefined);
  }, [load, incident.id]);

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
      const res = await fn();
      if (res && typeof res === "object" && "report_url" in res) setReportUrl(String((res as { report_url: string }).report_url));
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
    <section className="mt-5" aria-label={t(A.workflow)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-text">{t(A.workflow)}</h3>
        <span className="flex items-center gap-2 text-[14px] text-muted">
          <span className="sr-only">{t(A.currentStatus)}</span>
          <StatusBadge status={d.status} />
        </span>
      </div>

      <Stepper steps={steps} current={d.status === "closed" ? null : current} />

      {/* One full-width button for the next step */}
      {detail && (
        <div className="mt-4">
          {d.status === "closed" ? (
            <button type="button" className={`${SECONDARY} w-full`} disabled={!!busy} onClick={() => act("reopen", () => setIncidentStatus(d.id, "new"))}>
              {spin("reopen") || <RotateCcw aria-hidden className="h-4 w-4" />} {t(A.reopen)}
            </button>
          ) : current === "assign" ? (
            teams && teams.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                <label className="sr-only" htmlFor={`next-team-${d.id}`}>
                  {t(A.chooseTeam)}
                </label>
                <span className="relative block">
                  <select id={`next-team-${d.id}`} value={teamId} onChange={(e) => setTeamId(e.target.value)} className={`${INPUT} appearance-none pr-10`}>
                    <option value="">{t(A.chooseTeam)}</option>
                    {teams.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.name}
                      </option>
                    ))}
                  </select>
                  <SelectChevron />
                </span>
                {nearest?.team_name && (
                  <p className="text-[14px] text-muted">
                    {t({ km: `ក្រុមជិតបំផុត៖ ${nearest.team_name} (~${Math.round(nearest.distance_km ?? 0)} គ.ម)`, en: `Nearest team: ${nearest.team_name} (~${Math.round(nearest.distance_km ?? 0)} km)` })}
                  </p>
                )}
                <NearestTeams incidentId={d.id} selectedId={teamId} onPick={setTeamId} disabled={!!busy} />
                <button type="button" className={`${PRIMARY} w-full`} disabled={!teamId || !!busy} onClick={() => act("assign", () => assignTeam(d.id, Number(teamId)))}>
                  {spin("assign") || <UserPlus aria-hidden className="h-4 w-4" />} {t(A.stepAssign)}
                </button>
              </div>
            ) : (
              <Link href="/admin/teams" className={`${SECONDARY} w-full`}>
                <Users aria-hidden className="h-4 w-4" /> {t(A.manageTeams)}
              </Link>
            )
          ) : current === "approve" ? (
            canDraft ? (
              <button type="button" className={`${PRIMARY} w-full`} disabled={!!busy} onClick={() => act("draft", () => draftAlert(d.id))}>
                {spin("draft") || <FilePenLine aria-hidden className="h-4 w-4" />} {latest ? t(A.redraft) : t(A.draftAlert)}
              </button>
            ) : latest?.status === "draft" ? (
              <button type="button" className={`${PRIMARY} w-full`} disabled={!!busy} onClick={() => act("approve", () => approveAlert(latest.id))}>
                {spin("approve") || <Check aria-hidden className="h-4 w-4" />} {t(A.stepApprove)}
              </button>
            ) : null
          ) : current === "send" && latest?.status === "approved" ? (
            <button
              type="button"
              className={`${PRIMARY} w-full`}
              disabled={!!busy}
              onClick={() => window.confirm(t(A.confirmSend)) && act("send", () => sendAlert(latest.id))}
            >
              {spin("send") || <Send aria-hidden className="h-4 w-4" />} {t(A.sendTelegram)}
            </button>
          ) : current === "review" ? (
            unreviewed[0] ? (
              <button type="button" className={`${PRIMARY} w-full`} disabled={!!busy} onClick={() => act(`rev${unreviewed[0].id}`, () => reviewReport(unreviewed[0].id))}>
                {spin(`rev${unreviewed[0].id}`) || <ClipboardCheck aria-hidden className="h-4 w-4" />} {t(A.markReviewed)}
              </button>
            ) : (
              <p className="rounded-[10px] bg-raised px-3 py-2.5 text-center text-sm text-muted">{t(A.waitingReport)}</p>
            )
          ) : current === "close" && !confirmClose ? (
            <button type="button" className={`${PRIMARY} w-full`} disabled={!!busy} onClick={() => setConfirmClose(true)}>
              <CircleCheckBig aria-hidden className="h-4 w-4" /> {t(A.close)}
            </button>
          ) : null}
        </div>
      )}

      {notice && (
        <p role="status" className="mt-4 rounded-[10px] bg-raised px-3 py-2 text-sm text-accent">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-[10px] bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {!detail ? (
        <div className="mt-4 flex flex-col gap-3" aria-busy="true" aria-label={t(A.loading)}>
          {[0, 1, 2].map((k) => (
            <div key={k} className="h-24 animate-pulse rounded-[14px] border border-edge bg-raised/60" />
          ))}
        </div>
      ) : d.status === "closed" ? (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium text-text">
          <Check aria-hidden className="h-4 w-4 text-accent" strokeWidth={3} /> {t(A.status_closed)}
        </p>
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
            ) : d.team_id === null ? (
              <p className="text-sm text-muted">{t(A.unassigned)}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`team-${d.id}`}>
                  {t(A.chooseTeam)}
                </label>
                <select
                  id={`team-${d.id}`}
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="min-h-10 min-w-0 flex-1 rounded-[10px] border border-edge bg-panel px-2.5 text-sm text-text focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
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
                <div className="w-full">
                  <NearestTeams incidentId={d.id} selectedId={teamId} onPick={setTeamId} disabled={!!busy} />
                </div>
              </div>
            )}
            {d.team_id &&
              teams &&
              (() => {
                const chat = assignedTeam?.telegram_chat_id ?? null;
                const chatOk = isTelegramChatId(chat);
                return (
                  <div className="mt-3 flex flex-col gap-2 border-t border-edge pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {chatOk && (
                        <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => act("notify-team", () => notifyTeam(d.id))}>
                          {spin("notify-team") || <Send aria-hidden className="h-4 w-4" />}{" "}
                          {t({ km: "ផ្ញើទីតាំង និងតំណរាយការណ៍ទៅក្រុម", en: "Send private task to team" })}
                        </button>
                      )}
                      <button
                        type="button"
                        className={SECONDARY}
                        disabled={!!busy}
                        onClick={() =>
                          act("report-link", async () => {
                            const r = await fetchReportLink(d.id);
                            await navigator.clipboard?.writeText(r.report_url).catch(() => undefined);
                            setNotice(t({ km: "បានចម្លងតំណរាយការណ៍ — ផ្ញើវាទៅក្រុម", en: "Report link copied — send it to the team" }));
                            return r;
                          })
                        }
                      >
                        {spin("report-link") || <Copy aria-hidden className="h-4 w-4" />} {t({ km: "ចម្លងតំណរាយការណ៍", en: "Copy report link" })}
                      </button>
                      {chatOk && <span className="text-[14px] text-muted">{chat}</span>}
                    </div>
                    {!chatOk && (
                      <p className="text-sm text-muted">
                        {chat
                          ? t({ km: `Chat ID របស់ក្រុមនេះ (${chat}) មិនត្រឹមត្រូវ។ តំណអញ្ជើញ ឬ @username មិនអាចទទួលសារ bot បានទេ។ បន្ថែម bot ទៅក្រុម ផ្ញើ /chatid រួចកែលេខ ID (ចាប់ផ្តើមដោយ -100) ក្នុងទំព័រក្រុម។`, en: `This team's chat ID (${chat}) is not valid. Invite links and @usernames cannot receive bot messages. Add the bot to the group, send /chatid there, and save the numeric ID (usually starts with -100) on Teams.` })
                          : t({ km: "បន្ថែម Telegram group chat ID ក្នុងទំព័រក្រុម ដើម្បីផ្ញើការងារ ឬចម្លងតំណរាយការណ៍ខាងលើ", en: "Add a Telegram group chat ID on Teams to send this task, or copy the report link above" })}{" "}
                        <Link href="/admin/teams" className="font-medium text-accent underline-offset-2 hover:underline">
                          {t(A.manageTeams)}
                        </Link>
                      </p>
                    )}
                    {reportUrl && (
                      <input
                        readOnly
                        aria-label={t({ km: "តំណរាយការណ៍", en: "Report link" })}
                        value={reportUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full rounded-[10px] border border-edge bg-panel px-2.5 py-1.5 font-mono text-[14px] text-text"
                      />
                    )}
                  </div>
                );
              })()}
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
                <AlertMessage alert={latest} className="max-h-44" onSaved={() => { load().then(onChanged).catch(() => undefined); }} />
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
                      <Check aria-hidden className="h-4 w-4 text-accent" strokeWidth={3} /> {t(A.status_alerted)}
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
                  <li key={r.id} className="flex items-start justify-between gap-2 rounded-[10px] bg-raised px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium text-text">{t(REPORT_KIND[r.kind] ?? { km: r.kind, en: r.kind })}</span>
                      {r.note && <span className="block text-muted">{r.note}</span>}
                      {r.has_photo && (
                        <button type="button" className="mt-1.5 block w-fit cursor-zoom-in" onClick={() => setPhoto(reportPhotoUrl(r.id))}
                          aria-label={t({ km: "មើលរូបថត", en: "View photo" })}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- private, session-protected photo */}
                          <img src={reportPhotoUrl(r.id)} alt={t({ km: "រូបថតរបាយការណ៍", en: "Report photo" })} loading="lazy"
                            className="max-h-40 rounded-md border border-edge object-cover" />
                        </button>
                      )}
                    </span>
                    {r.reviewed_at ? (
                      <Check aria-label={t(A.done)} className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={3} />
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
                <div role="alertdialog" aria-label={t(A.close)} className="rounded-[10px] border border-danger/30 bg-danger-soft p-3">
                  <p className="text-sm text-text">{t(A.confirmClose)}</p>
                  <label className="mt-3 flex flex-col gap-1 text-sm text-text">
                    <span>
                      {t({ km: "កំណត់ចំណាំបិទករណី", en: "Closing note" })}
                      <span aria-hidden className="ml-0.5 text-danger">*</span>
                    </span>
                    <textarea
                      required
                      minLength={3}
                      maxLength={1000}
                      rows={2}
                      value={closeNote}
                      onChange={(e) => setCloseNote(e.target.value)}
                      placeholder={t({ km: "ឧ. ក្រុមបានពិនិត្យ — ដុតចម្ការ ភ្លើងរលត់ហើយ", en: "e.g. Team checked — farm burning, fire is out" })}
                      className="rounded-[10px] border border-edge bg-panel px-2.5 py-2 text-sm text-text focus:border-accent focus:outline-none"
                    />
                  </label>
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => setConfirmClose(false)} autoFocus>
                      {t(A.cancel)}
                    </button>
                    <button
                      type="button"
                      className={btn("danger")}
                      disabled={!!busy || closeNote.trim().length < 3}
                      title={closeNote.trim().length < 3 ? t({ km: "សូមសរសេរកំណត់ចំណាំបិទករណី", en: "Write a closing note first" }) : undefined}
                      onClick={() => act("close", () => setIncidentStatus(d.id, "closed", closeNote.trim())).then(() => { setConfirmClose(false); setCloseNote(""); })}
                    >
                      {spin("close")} {t(A.confirmCloseYes)}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {unreviewed.length > 0 && <p className="text-[14px] text-muted">{t(A.closeNeedsReview)}</p>}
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
      {photo && <PhotoViewer src={photo} onClose={() => setPhoto(null)} />}
    </section>
  );
}
