"use client";

import { CalendarDays, Crosshair, Flame, Trees } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchAreaSummary, type AreaSummary } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, EmptyState, Kpi, TABLE, TD, TH, THEAD, TR, TableSkeleton } from "@/components/admin/ui";

/** 7-day sparkline: small teal bars; days with no fires are short grey stubs. */
function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <span aria-hidden className="flex h-7 w-28 items-end gap-[3px]" title={values.join(", ")}>
      {values.map((v, i) => (
        <span
          key={i}
          className={`min-h-0.5 flex-1 rounded-t-[3px] rounded-b-[1px] ${v ? "bg-secondary opacity-85" : "bg-edge"}`}
          style={{ height: v ? `${Math.max(18, (v / max) * 100)}%` : "8%" }}
        />
      ))}
    </span>
  );
}

export default function AreasPage() {
  const { t, lang } = usePrefs();
  const [data, setData] = useState<AreaSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    fetchAreaSummary()
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const areas = data?.areas ?? [];
  const rows = showAll ? areas : areas.filter((a) => a.incidents_7d > 0);
  const max7 = Math.max(1, ...areas.map((a) => a.incidents_7d));
  const busiest = areas.reduce<(typeof areas)[number] | null>((b, a) => (a.incidents_7d > (b?.incidents_7d ?? 0) ? a : b), null);
  const loading = !data && !failed;

  return (
    <>
      <PageHeader icon={Trees} title={t(A.areas)} sub={data ? `${t(S.last7Days)} · ${formatDay(data.as_of, lang, "long")}` : t(S.noData)}>
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-edge bg-panel px-4 text-sm font-medium text-text transition-colors hover:bg-raised">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
          {t(A.showAllAreas)}
        </label>
      </PageHeader>

      <div className="fade-up mb-4 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <Kpi label={t(A.areasWithFires)} value={areas.filter((a) => a.incidents_today > 0).length} icon={Trees} loading={loading} />
        <Kpi label={t(A.firesInAreasToday)} value={areas.reduce((n, a) => n + a.incidents_today, 0)} icon={Flame} loading={loading} />
        <Kpi label={t(A.firesInAreas7d)} value={areas.reduce((n, a) => n + a.incidents_7d, 0)} icon={CalendarDays} loading={loading} />
        <Kpi
          label={t(A.busiestArea)}
          value={<span title={busiest?.name}>{busiest?.name ?? "—"}</span>}
          valueClass="!font-sans !text-[15px] sm:!text-base !font-semibold !leading-snug !whitespace-normal line-clamp-2 pr-12 sm:pr-16 mt-1.5 min-h-[2.75em]"
          icon={Crosshair}
          loading={loading}
        />
      </div>

      <Card className="fade-up overflow-hidden">
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[720px]`}>
            <thead className={THEAD}>
              <tr>
                <th scope="col" className={TH}>{t(A.protectedArea)}</th>
                <th scope="col" className={`${TH} text-right`}>{t(A.firesToday)}</th>
                <th scope="col" className={`${TH} text-right`}>{t(A.days7)}</th>
                <th scope="col" className={`${TH} w-[30%]`}>{t(A.share7d)}</th>
                <th scope="col" className={TH}>{t(S.last7Days)}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={5} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState icon={Trees} title={failed ? t(S.noData) : t(A.noAreaFires)} />
                  </td>
                </tr>
              ) : (
                rows.map((a) => (
                  <tr key={a.name} className={TR}>
                    <td className={TD}>
                      <span className="font-medium text-text">{a.name}</span>
                      <span className="block text-xs text-muted">{[a.category, a.province].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={`${TD} num text-right ${a.incidents_today ? "font-semibold text-fire" : "text-muted"}`}>{a.incidents_today}</td>
                    <td className={`${TD} num text-right text-text`}>{a.incidents_7d}</td>
                    <td className={TD}>
                      <span className="block h-2 overflow-hidden rounded-full bg-raised">
                        <span className="bar-grow block h-full rounded-full bg-accent" style={{ width: `${(a.incidents_7d / max7) * 100}%` }} />
                      </span>
                    </td>
                    <td className={TD}>
                      <Spark values={a.trend_7d} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {data && (
          <p className="border-t border-edge px-4 py-3 text-[13px] text-muted">
            <span className="num">{rows.length}</span> {t(A.of)} <span className="num">{areas.length}</span> {t(A.areasWord)}
          </p>
        )}
      </Card>
    </>
  );
}
