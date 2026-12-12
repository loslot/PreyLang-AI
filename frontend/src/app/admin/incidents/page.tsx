"use client";

import { AnimatePresence } from "motion/react";
import { Download } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { exportIncidentsUrl, fetchIncidentDates, fetchIncidents, fetchStatus, type DateCount, type Incident } from "@/lib/api";
import { A, STATUS_ORDER, statusLabel } from "@/lib/adminStrings";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { BTN_GHOST, INPUT, PageHeader } from "@/components/admin/PageHeader";
import { Workflow } from "@/components/admin/Workflow";
import { IncidentPanel } from "@/components/manager/IncidentPanel";
import { placeName } from "@/components/manager/GoHereFirst";
import { RiskBadge } from "@/components/ui/Risk";

const RISKS = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "NONE"] as const;

export default function IncidentsPage() {
  const { t, lang } = usePrefs();
  const [dates, setDates] = useState<DateCount[]>([]);
  const [day, setDay] = useState<string>("");
  const [status, setStatus] = useState("");
  const [risk, setRisk] = useState("");
  const [area, setArea] = useState("");
  const [items, setItems] = useState<Incident[] | null>(null);
  const [ranked, setRanked] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    fetchIncidentDates(30).then((d) => {
      setDates(d);
      if (d[0]) setDay(d[0].date);
      else setItems([]);
    });
    fetchStatus().then((s) => setRanked(s.model_loaded)).catch(() => setRanked(false));
  }, []);

  const load = useCallback(() => {
    if (!day) return;
    fetchIncidents(day).then((r) => setItems(r.items));
  }, [day]);
  useEffect(load, [load]);

  const areas = useMemo(() => [...new Set((items ?? []).map((i) => i.protected_area_name).filter(Boolean) as string[])].sort(), [items]);
  const shown = useMemo(
    () =>
      (items ?? []).filter(
        (i) =>
          (!status || i.status === status) &&
          (!risk || (risk === "NONE" ? i.risk_level === null : i.risk_level === risk)) &&
          (!area || i.protected_area_name === area),
      ),
    [items, status, risk, area],
  );
  const selected = shown.find((i) => i.id === selectedId) ?? null;
  const isRanked = ranked && (items ?? []).some((i) => i.max_score !== null);

  return (
    <div className="relative min-h-full">
      <PageHeader title={t(A.incidents)} sub={day ? formatDay(day, lang, "long") : t(S.noData)}>
        <a
          className={BTN_GHOST}
          href={exportIncidentsUrl({ date_from: day, date_to: day, status, risk_level: risk, protected_area: area })}
          download
        >
          <Download aria-hidden className="h-4 w-4" /> {t(A.exportExcel)}
        </a>
      </PageHeader>
      <div className="flex flex-wrap gap-2 border-b border-edge px-4 py-3 md:px-6">
        <select aria-label={t(S.chooseDay)} className={INPUT} value={day} onChange={(e) => setDay(e.target.value)}>
          {dates.map((d) => (
            <option key={d.date} value={d.date}>
              {formatDay(d.date, lang, "short")} · {d.incidents}
            </option>
          ))}
        </select>
        <select aria-label="Status" className={INPUT} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{lang === "km" ? "ស្ថានភាពទាំងអស់" : "All statuses"}</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {t(statusLabel(s))}
            </option>
          ))}
        </select>
        <select aria-label="Risk" className={INPUT} value={risk} onChange={(e) => setRisk(e.target.value)}>
          <option value="">{lang === "km" ? "កម្រិតទាំងអស់" : "All risk levels"}</option>
          {RISKS.map((r) => (
            <option key={r} value={r}>
              {r === "NONE" ? t(S.noScore) : r}
            </option>
          ))}
        </select>
        <select aria-label={t(A.areas)} className={`${INPUT} max-w-[16rem]`} value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">{lang === "km" ? "តំបន់ទាំងអស់" : "All areas"}</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto px-0 md:px-6">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-muted">
            <tr className="border-b border-edge">
              <th className="px-3 py-2 font-medium">{t(S.rank)}</th>
              <th className="px-3 py-2 font-medium">{lang === "km" ? "ទីតាំង" : "Place"}</th>
              <th className="px-3 py-2 font-medium">{t(S.chanceTomorrow)}</th>
              <th className="px-3 py-2 font-medium">{t(S.priority)}</th>
              <th className="px-3 py-2 font-medium">{t(S.localTime)}</th>
              <th className="px-3 py-2 font-medium">{t(A.teams)}</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {items === null ? null : shown.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-muted">
                  {items.length === 0 ? t(S.noFiresDay) : t(S.noDataDay)}
                </td>
              </tr>
            ) : (
              shown.map((i) => (
                <tr
                  key={i.id}
                  onClick={() => setSelectedId(i.id)}
                  className={`cursor-pointer border-b border-edge/60 hover:bg-raised ${i.id === selectedId ? "bg-raised" : ""}`}
                >
                  <td className="px-3 py-2.5 font-mono text-text">{isRanked ? i.priority_rank : "—"}</td>
                  <td className="px-3 py-2.5">
                    <button type="button" className="text-left text-text underline-offset-2 hover:underline" onClick={() => setSelectedId(i.id)}>
                      {placeName(i, t)}
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <RiskBadge level={i.risk_level} />
                      <span className="font-mono text-text">{i.max_score === null ? "" : `${Math.round(i.max_score * 100)}%`}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-text">{Math.round(i.priority_score)}</td>
                  <td className="px-3 py-2.5 font-mono text-muted">{i.local_time.slice(11) || i.local_time}</td>
                  <td className="px-3 py-2.5 text-muted">{i.team_name ?? "—"}</td>
                  <td className="px-3 py-2.5 text-text">{t(statusLabel(i.status))}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {selected && (
          <IncidentPanel
            key="p"
            incident={selected}
            ranked={isRanked}
            mobile={false}
            onClose={() => setSelectedId(null)}
            className="fixed bottom-16 right-0 top-14 z-30 w-full max-w-[440px] md:bottom-0"
            actions={<Workflow incident={selected} onChanged={(u) => setItems((xs) => xs?.map((x) => (x.id === u.id ? { ...x, ...u } : x)) ?? xs)} />}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
