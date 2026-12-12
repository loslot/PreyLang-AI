"use client";

import { TriangleAlert } from "lucide-react";
import type { AdminOverview } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { RollingNumber } from "@/components/ui/RollingNumber";

function Readout({ label, value, accent, sub }: { label: string; value: number | null | undefined; accent?: string; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col justify-center gap-1 px-4 py-3">
      <span className="label-caps truncate">{label}</span>
      <span className="text-3xl font-medium text-text" style={accent ? { color: accent } : undefined}>
        <RollingNumber value={value} />
      </span>
      {sub && <span className="truncate text-[13px] text-muted">{sub}</span>}
    </div>
  );
}

/** "Fires today · High/critical · Waiting for a team · Reports to review · Last NASA update". */
export function StatusLine({ data, stale }: { data: AdminOverview | null; stale: boolean }) {
  const { t, lang } = usePrefs();
  const day = data?.latest_date ? formatDay(data.latest_date, lang, "short") : null;
  const imported = data?.last_import_finished_at
    ? `${data.last_import_finished_at.slice(0, 16).replace("T", " ")} UTC`
    : null;
  return (
    <section
      aria-label={t(A.overview)}
      className="grid grid-cols-2 border-b border-edge bg-panel sm:grid-cols-3 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.6fr)] [&>*]:border-edge [&>*]:border-b sm:[&>*]:border-r lg:[&>*]:border-b-0"
    >
      <Readout label={t(A.firesToday)} value={data?.fires_today} sub={day ? `${t(A.forDay)} ${day}` : t(S.noDataDay)} />
      <Readout label={t(A.highCritical)} value={data?.high_critical_today} accent={data?.high_critical_today ? "#F97316" : undefined} />
      <Readout label={t(A.waitingTeam)} value={data?.waiting_for_team} />
      <Readout label={t(A.toReview)} value={data?.reports_to_review} />
      <div className="col-span-2 flex min-w-0 flex-col justify-center gap-1 px-4 py-3 sm:col-span-2 lg:col-span-1">
        <span className="label-caps">{t(A.lastNasa)}</span>
        <span className="truncate font-mono text-lg text-text">{data?.latest_detection_utc ?? t(S.noData)}</span>
        <span className="flex items-center gap-1.5 truncate text-[13px] text-muted">
          {stale && <TriangleAlert aria-hidden className="h-3.5 w-3.5 shrink-0 text-[#FB923C]" />}
          {stale ? `${t(S.oldData)} · ` : ""}
          {imported ? `${t(A.imported)} ${imported}` : "—"}
        </span>
      </div>
    </section>
  );
}
