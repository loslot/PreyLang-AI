"use client";

import { Check, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  approveAlert,
  assignTeam,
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
import { A, statusLabel } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";

const REPORT_KIND: Record<string, BiLabel> = {
  fire: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" },
  farm_burning: { km: "ដុតចម្ការ", en: "Farm burning" },
  false_alarm: { km: "ការប្រកាសខុស", en: "False alarm" },
  put_out: { km: "បានពន្លត់", en: "Put out" },
};

type Step = { key: string; label: BiLabel; done: boolean };

/** Assign team -> approve alert -> send Telegram -> review report -> close. */
export function Workflow({ incident, onChanged }: { incident: Incident; onChanged: (i: Incident) => void }) {
  const { t } = usePrefs();
  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [teamId, setTeamId] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const d = await fetchIncidentDetail(incident.id);
    setDetail(d);
    return d;
  }, [incident.id]);

  useEffect(() => {
    setDetail(null);
    setError(null);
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

  const btn = "surface inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium disabled:opacity-50";
  const primary = `${btn} bg-accent text-bg`;
  const secondary = `${btn} border border-edge text-text`;
  const spin = (id: string) => busy === id && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />;

  return (
    <section className="mt-5" aria-label={t(A.workflow)}>
      <div className="flex items-baseline justify-between">
        <h3 className="text-base font-semibold text-text">{t(A.workflow)}</h3>
        <span className="label-caps">{t(statusLabel(d.status))}</span>
      </div>
      <ol className="mt-3 grid grid-cols-5 gap-1">
        {steps.map((s, i) => (
          <li key={s.key} className="flex flex-col gap-1.5">
            <span
              aria-hidden
              className={`h-1 rounded-full ${s.done ? "bg-accent" : s.key === current ? "bg-text/60" : "bg-edge"}`}
            />
            <span className={`text-[13px] leading-tight ${s.done ? "text-text" : s.key === current ? "text-text" : "text-muted"}`}>
              <span className="font-mono">{i + 1}</span> {t(s.label)}
              {s.done && <span className="sr-only"> ({t(A.done)})</span>}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-3 rounded-lg border border-edge bg-bg p-3">
        {notice && <p role="status" className="mb-3 text-sm text-accent">{notice}</p>}
        {error && <p role="alert" className="mb-3 text-sm text-text">{error}</p>}
        {!detail ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin text-muted" />
        ) : d.status === "closed" ? (
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm text-text">
              <Check aria-hidden className="h-4 w-4 text-accent" /> {t(A.status_closed)}
            </p>
            <button type="button" className={secondary} disabled={!!busy} onClick={() => act("reopen", () => setIncidentStatus(d.id, "new"))}>
              {spin("reopen")} {t(A.reopen)}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {/* 1. Team */}
            <div className="flex flex-wrap items-center gap-2">
              {d.team_name && (
                <p className="mr-auto text-sm text-text">
                  {t(A.teams)}: <span className="font-medium">{d.team_name}</span>
                </p>
              )}
              {teams && teams.length === 0 ? (
                <p className="text-sm text-muted">{t(A.noTeams)}</p>
              ) : (
                <>
                  <label className="sr-only" htmlFor={`team-${d.id}`}>
                    {t(A.chooseTeam)}
                  </label>
                  <select
                    id={`team-${d.id}`}
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value)}
                    className="min-h-11 min-w-0 flex-1 rounded-md border border-edge bg-panel px-2 text-sm text-text"
                  >
                    <option value="">{t(A.chooseTeam)}</option>
                    {teams?.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={current === "assign" ? primary : secondary}
                    disabled={!teamId || !!busy}
                    onClick={() => act("assign", () => assignTeam(d.id, Number(teamId)))}
                  >
                    {spin("assign")} {t(A.assign)}
                  </button>
                </>
              )}
            </div>
            {d.team_id && (() => {
              const assignedTeam = teams?.find((tm) => tm.id === d.team_id);
              return assignedTeam?.telegram_chat_id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={secondary} disabled={!!busy} onClick={() => act("notify-team", () => notifyTeam(d.id))}>
                    {spin("notify-team")} {t({ km: "ផ្ញើទីតាំង និងតំណរាយការណ៍ទៅក្រុម", en: "Send private task to team" })}
                  </button>
                  <span className="text-xs text-muted">{assignedTeam.telegram_chat_id}</span>
                </div>
              ) : <p className="text-sm text-muted">{t({ km: "បន្ថែម Telegram group chat ID ក្នុងទំព័រក្រុម ដើម្បីផ្ញើការងារ", en: "Add a Telegram group chat ID on Teams to send this task" })}</p>;
            })()}

            {/* 2-3. Alert */}
            <div className="border-t border-edge pt-3">
              {!latest || latest.status === "discarded" || latest.status === "failed" ? (
                <button type="button" className={secondary} disabled={!!busy} onClick={() => act("draft", () => draftAlert(d.id))}>
                  {spin("draft")} {t(A.draftAlert)}
                </button>
              ) : (
                <div className="flex flex-col gap-2">
                  <pre className="scroll-quiet max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-panel p-2 text-[13px] leading-relaxed text-muted">
                    {latest.message_text}
                  </pre>
                  <div className="flex gap-2">
                    {latest.status === "draft" && (
                      <button type="button" className={primary} disabled={!!busy} onClick={() => act("approve", () => approveAlert(latest.id))}>
                        {spin("approve")} {t(A.approve)}
                      </button>
                    )}
                    {latest.status === "approved" && (
                      <button
                        type="button"
                        className={primary}
                        disabled={!!busy}
                        onClick={() => window.confirm(t(A.confirmSend)) && act("send", () => sendAlert(latest.id))}
                      >
                        {spin("send")} {t(A.send)}
                      </button>
                    )}
                    {latest.status === "sent" && (
                      <p className="flex items-center gap-2 text-sm text-text">
                        <Check aria-hidden className="h-4 w-4 text-accent" /> {t(A.status_alerted)}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 4. Reports */}
            <div className="border-t border-edge pt-3">
              {reports.length === 0 ? (
                <p className="text-sm text-muted">{t(A.waitingReport)}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {reports.map((r) => (
                    <li key={r.id} className="flex items-start justify-between gap-2 text-sm">
                      <span className="min-w-0">
                        <span className="text-text">{t(REPORT_KIND[r.kind] ?? { km: r.kind, en: r.kind })}</span>
                        {r.note && <span className="block text-muted">{r.note}</span>}
                        {r.has_photo && (
                          <a className="text-accent underline" href={`/api/v1/reports/${r.id}/photo`} target="_blank" rel="noreferrer">
                            photo
                          </a>
                        )}
                      </span>
                      {r.reviewed_at ? (
                        <Check aria-label={t(A.done)} className="h-4 w-4 shrink-0 text-accent" />
                      ) : (
                        <button type="button" className={secondary} disabled={!!busy} onClick={() => act(`rev${r.id}`, () => reviewReport(r.id))}>
                          {spin(`rev${r.id}`)} {t(A.markReviewed)}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 5. Close */}
            <div className="border-t border-edge pt-3">
              <button
                type="button"
                className={current === "close" ? primary : secondary}
                disabled={!!busy || unreviewed.length > 0}
                title={unreviewed.length ? t(A.stepReview) : undefined}
                onClick={() => act("close", () => setIncidentStatus(d.id, "closed"))}
              >
                {spin("close")} {t(A.close)}
              </button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-[#EF4444]">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
