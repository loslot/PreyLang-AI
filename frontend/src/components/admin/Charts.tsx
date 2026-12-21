"use client";

import { num } from "@/lib/format";
import { motion } from "motion/react";
import { useState } from "react";
import type { AdminOverview } from "@/lib/api";
import { A, statusLabel } from "@/lib/adminStrings";
import { EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";

// Accent for counts, secondary for areas; the latest day (today) is the only fire-orange bar. "No data" days are hatched.
const ACCENT = "var(--color-accent)";
const SECONDARY = "var(--color-secondary)";

function ChartFrame({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <figure className="m-0 flex min-w-0 flex-col rounded-card border border-edge bg-panel p-6 shadow-card md:p-7">
      <figcaption className="mb-4 flex items-baseline justify-between gap-2">
        <span className="text-[19px] font-semibold text-text">{title}</span>
        {sub && <span className="text-[14px] text-muted">{sub}</span>}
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
      <p className="mb-2 h-5 truncate text-[14px] text-muted" aria-live="polite">
        {cur && (
          <>
            {formatDay(cur.date, lang, "short")} ·{" "}
            {cur.fires === null ? (
              t(S.noDataDay)
            ) : (
              <>
                <span className="num text-text">{num(cur.fires)}</span> {t(S.incidents)} ·{" "}
                <span className="num text-text">{num(cur.detections)}</span> {t(S.detections)}
              </>
            )}
          </>
        )}
      </p>
      <div className="relative flex h-36 items-end gap-2 border-b border-edge" onMouseLeave={() => setHover(null)}>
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
                className={`block w-full origin-bottom rounded-t-md rounded-b-[2px] ${noData ? "no-data-hatch opacity-50" : ""}`}
                style={{
                  height: `${h}%`,
                  background: noData ? undefined : i === data.length - 1 ? "var(--color-fire)" : ACCENT,
                  opacity: noData ? undefined : hover === null || hover === i ? 1 : 0.45,
                }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.4, ease: EASE, delay: i * 0.04 }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex gap-2">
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
function HBars({ rows, color }: { rows: { key: string; label: string; value: number }[]; color: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col">
      {rows.map((r, i) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)_44px] items-center gap-2.5 py-[5px] text-[14px]">
          <span className="truncate text-text" title={r.label}>
            {r.label}
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-raised">
            <motion.span
              className="block h-full origin-left rounded-full"
              style={{ width: `${(r.value / max) * 100}%`, background: color, opacity: r.value ? 1 : 0 }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.4, ease: EASE, delay: i * 0.04 }}
            />
          </span>
          <span className="num text-right text-text">{r.value}</span>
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
  if (rest) rows.push({ key: "_other", label: t(A.otherAreas), value: rest });
  return (
    <ChartFrame title={t(A.firesByArea)} sub={t(A.last7)}>
      <HBars rows={rows} color={SECONDARY} />
    </ChartFrame>
  );
}

export function StatusChart({ data }: { data: AdminOverview["incidents_by_status"] }) {
  const { t } = usePrefs();
  return (
    <ChartFrame title={t(A.byStatus)} sub={t(A.last7)}>
      <HBars rows={data.map((r) => ({ key: r.status, label: t(statusLabel(r.status)), value: r.count }))} color={ACCENT} />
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
  if (!charts) return <p className="mt-4 text-sm text-muted">{t(A.chartsHidden)}</p>;
  return (
    <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-6">
      {perDay && <FiresPerDayChart data={perDay} />}
      {byArea && <FiresByAreaChart data={byArea} />}
      {byStatus && <StatusChart data={byStatus} />}
    </div>
  );
}
