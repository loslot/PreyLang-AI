"use client";

import { ClipboardCheck, Flame, Satellite, TriangleAlert, Users } from "lucide-react";
import type { AdminOverview } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { Kpi } from "./ui";

/** KPI row: Fires today · High/critical · Waiting for a team · Reports to review · Last NASA update. */
export function StatusLine({ data, stale }: { data: AdminOverview | null; stale: boolean }) {
  const { t, lang } = usePrefs();
  const day = data?.latest_date ? formatDay(data.latest_date, lang, "short") : null;
  const imported = data?.last_import_finished_at
    ? `${data.last_import_finished_at.slice(0, 16).replace("T", " ")} UTC`
    : null;
  const latest = data?.latest_detection_utc ?? null;
  const latestTime = latest && latest.length > 10 ? latest.slice(11, 16) : latest;
  const loading = data === null;
  return (
    <section aria-label={t(A.overview)} className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
      <Kpi look="home" label={t(A.firesToday)} value={<RollingNumber value={data?.fires_today} />} sub={day ? `${t(A.forDay)} ${day}` : t(S.noDataDay)} icon={Flame} hot loading={loading} />
      <Kpi look="home" label={t(A.highCritical)} value={<RollingNumber value={data?.high_critical_today} />} icon={TriangleAlert} loading={loading} />
      <Kpi look="home" label={t(A.waitingTeam)} value={<RollingNumber value={data?.waiting_for_team} />} sub={t(A.incidentsWord)} icon={Users} loading={loading} />
      <Kpi look="home" label={t(A.toReview)} value={<RollingNumber value={data?.reports_to_review} />} icon={ClipboardCheck} loading={loading} />
      <Kpi
        look="home"
        label={t(A.lastNasa)}
        value={<span title={latest ?? undefined}>{latestTime ?? "—"}</span>}
        sub={
          <span className="inline-flex max-w-full items-center gap-1">
            {stale && <TriangleAlert aria-hidden className="h-3.5 w-3.5 shrink-0 text-warn" />}
            <span className="truncate">
              {stale ? `${t(S.oldData)} · ` : ""}
              {imported ? `${t(A.imported)} ${imported}` : t(S.noData)}
            </span>
          </span>
        }
        icon={Satellite}
        loading={loading}
        className="sm:col-span-2 lg:col-span-1"
      />
    </section>
  );
}
