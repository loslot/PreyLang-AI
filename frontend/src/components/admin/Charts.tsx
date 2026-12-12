"use client";

import { motion } from "motion/react";
import { useState } from "react";
import type { AdminOverview } from "@/lib/api";
import { A, statusLabel } from "@/lib/adminStrings";
import { EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";

// One series per chart -> one hue (action), never a risk colour. "No data" days are hatched.
const BAR = "#7DD3FC";

function ChartFrame({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <figure className="flex min-w-0 flex-col border-edge p-4 md:border-r md:last:border-r-0">
      <figcaption className="mb-3 flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-text">{title}</span>
        {sub && <span className="text-[13px] text-muted">{sub}</span>}
      </figcaption>
      {children}
    </figure>
  );
}

/** Fires per day: vertical bars, hover for the exact numbers. */
export function FiresPerDayChart({ data }: { data: AdminOverview["fires_per_day"] }) {
  const { t, lang } = usePrefs();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.fires ?? 0));
  const shown = hover ?? data.length - 1;
  const cur = data[shown];
  return (
    <ChartFrame title={t(A.firesPerDay)} sub={t(A.last7)}>
      <p className="mb-2 h-5 text-[13px] text-muted" aria-live="polite">
        {cur && (
          <>
            {formatDay(cur.date, lang, "short")} ·{" "}
            {cur.fires === null ? (
              t(S.noDataDay)
            ) : (
              <>
                <span className="font-mono text-text">{cur.fires}</span> {t(S.incidents)} ·{" "}
                <span className="font-mono text-text">{cur.detections}</span> {t(S.detections)}
              </>
            )}
          </>
        )}
      </p>
      <div className="relative flex h-36 items-end gap-1.5 border-b border-edge" onMouseLeave={() => setHover(null)}>
        {[0.5, 1].map((f) => (
          <span key={f} aria-hidden className="absolute inset-x-0 border-t border-dashed border-edge/60" style={{ bottom: `${f * 100}%` }} />
        ))}
        {data.map((d, i) => {
          const noData = d.fires === null;
          const h = noData ? 100 : Math.max(2, ((d.fires ?? 0) / max) * 100);
          return (
            <button
              key={d.date}
              type="button"
              className="relative flex h-full flex-1 items-end focus-visible:outline-offset-0"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${formatDay(d.date, lang, "short")}: ${noData ? t(S.noDataDay) : `${d.fires} ${t(S.incidents)}`}`}
            >
              <motion.span
                className={`block w-full origin-bottom rounded-t ${noData ? "no-data-hatch opacity-50" : ""}`}
                style={{ height: `${h}%`, background: noData ? undefined : BAR, opacity: noData ? undefined : hover === null || hover === i ? 0.9 : 0.4 }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.4, ease: EASE, delay: i * 0.04 }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5">
        {data.map((d) => (
          <span key={d.date} className="flex-1 truncate text-center text-[13px] text-muted">
            {formatDay(d.date, lang, "tiny")}
          </span>
        ))}
      </div>
    </ChartFrame>
  );
}

/** Horizontal bars with the label on the left and the value on the right. */
function HBars({ rows }: { rows: { key: string; label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-2 text-sm">
          <span className="truncate text-muted" title={r.label}>
            {r.label}
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-bg">
            <motion.span
              className="block h-full origin-left rounded-full"
              style={{ width: `${(r.value / max) * 100}%`, background: BAR, opacity: r.value ? 0.85 : 0 }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.4, ease: EASE, delay: i * 0.04 }}
            />
          </span>
          <span className="text-right font-mono text-text">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function FiresByAreaChart({ data }: { data: AdminOverview["fires_by_area"] }) {
  const { t } = usePrefs();
  const top = data.slice(0, 7);
  const rest = data.slice(7).reduce((n, r) => n + r.fires, 0);
  const rows = top.map((r) => ({ key: r.area ?? "_none", label: r.area ?? t(A.noArea), value: r.fires }));
  if (rest) rows.push({ key: "_other", label: t({ km: "ផ្សេងទៀត", en: "Other areas" }), value: rest });
  return (
    <ChartFrame title={t(A.firesByArea)} sub={t(A.last7)}>
      <HBars rows={rows} />
    </ChartFrame>
  );
}

export function StatusChart({ data }: { data: AdminOverview["incidents_by_status"] }) {
  const { t } = usePrefs();
  return (
    <ChartFrame title={t(A.byStatus)} sub={t(A.last7)}>
      <HBars rows={data.map((r) => ({ key: r.status, label: t(statusLabel(r.status)), value: r.count }))} />
    </ChartFrame>
  );
}

/** The three charts; any chart without data is left out. */
export function OverviewCharts({ data }: { data: AdminOverview | null }) {
  const { t } = usePrefs();
  if (!data) return null;
  const perDay = data.fires_per_day.some((d) => d.fires !== null) ? data.fires_per_day : null;
  const byArea = data.fires_by_area.length ? data.fires_by_area : null;
  const byStatus = data.incidents_by_status.some((s) => s.count > 0) ? data.incidents_by_status : null;
  const charts = [perDay, byArea, byStatus].filter(Boolean).length;
  if (!charts) return <p className="px-4 py-6 text-sm text-muted">{t(A.chartsHidden)}</p>;
  return (
    <div className={`grid border-t border-edge ${charts === 3 ? "lg:grid-cols-3" : charts === 2 ? "md:grid-cols-2" : ""}`}>
      {perDay && <FiresPerDayChart data={perDay} />}
      {byArea && <FiresByAreaChart data={byArea} />}
      {byStatus && <StatusChart data={byStatus} />}
    </div>
  );
}
