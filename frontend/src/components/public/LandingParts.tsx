"use client";

import { num } from "@/lib/format";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Flame, Minus, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Detection } from "@/lib/api";
import { formatDay, usePrefs } from "@/lib/prefs";
import { LD, P } from "@/lib/publicStrings";
import { ageText, cambodiaTime } from "@/lib/time";
import { RollingNumber } from "@/components/ui/RollingNumber";

/* ------------------------------------------------------------------ shared */

export type DayPoint = { date: string; detections: number | null };

/** Fire strength from FRP, same thresholds as the globe and ticker colours. */
export function fireLevel(frp: number): { key: "high" | "medium" | "low"; color: string } {
  if (frp >= 40) return { key: "high", color: "#EF4444" };
  if (frp >= 12) return { key: "medium", color: "#F97316" };
  return { key: "low", color: "#EAB308" };
}

export function placeOf(d: Detection, outside: string): string {
  return d.protected_area ?? ([d.province, d.district].filter(Boolean).join(" · ") || outside);
}

export const CARD = "rounded-card border border-edge bg-panel shadow-card";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function LevelChip({ frp }: { frp: number }) {
  const { t } = usePrefs();
  const lv = fireLevel(frp);
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium text-text"
      style={{ background: `color-mix(in srgb, ${lv.color} 14%, transparent)` }}
    >
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: lv.color }} />
      {t(LD[lv.key])}
    </span>
  );
}

function CardTitle({ icon: Icon, title, action }: { icon: LucideIcon; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-5 pt-5 sm:px-6 sm:pt-6 md:px-7 md:pt-7">
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-raised text-accent sm:h-12 sm:w-12">
        <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.9} />
      </span>
      <h2 className="min-w-0 flex-1 text-[18px] font-semibold text-text">{title}</h2>
      {action}
    </div>
  );
}

export function ViewAll({ href }: { href: string }) {
  const { t } = usePrefs();
  return (
    <Link
      href={href}
      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-edge px-3.5 text-[13px] font-medium text-accent transition-colors hover:bg-raised"
    >
      {t(LD.viewAll)} <ArrowRight aria-hidden className="h-3.5 w-3.5" />
    </Link>
  );
}

/* ------------------------------------------------------------- stat cards */

/** Tiny 2px line (no axes), brand green. Decorative: the number beside it carries the meaning. */
function Sparkline({ values }: { values: number[] }) {
  const W = 120;
  const H = 44;
  if (values.length < 2) return <div className="h-11 w-[120px]" />;
  const max = Math.max(1, ...values);
  const step = W / (values.length - 1);
  const pts = values.map((v, i) => [i * step, H - 3 - (v / max) * (H - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  return (
    <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="h-11 w-[120px] overflow-visible text-accent">
      <path d={`${line}L${W},${H}L0,${H}Z`} fill="currentColor" opacity={0.1} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Tiny bars with 2px gaps and rounded tops. */
function MiniBars({ values, labels }: { values: number[]; labels: string[] }) {
  if (!values.length) return <div className="h-11 w-[96px]" />;
  const max = Math.max(1, ...values);
  return (
    <div aria-hidden className="flex h-11 items-end gap-[3px]">
      {values.map((v, i) => (
        <span
          key={i}
          title={`${labels[i]}: ${v}`}
          className="w-3 rounded-t-[4px] bg-accent"
          style={{ height: `${Math.max(12, (v / max) * 100)}%`, opacity: 0.35 + (0.65 * (i + 1)) / values.length }}
        />
      ))}
    </div>
  );
}

function Delta({ diff, pct, label }: { diff: number | null; pct?: boolean; label: string }) {
  if (diff === null || !Number.isFinite(diff)) return <p className="mt-2 text-[13px] text-faint">{label}</p>;
  const Icon = diff > 0 ? ArrowUp : diff < 0 ? ArrowDown : Minus;
  const txt = `${diff > 0 ? "+" : ""}${pct ? `${Math.round(diff)}%` : diff}`;
  // Neutral ink: more fire is not "good", so no green-up / red-down signalling.
  return (
    <p className="mt-2 flex items-center gap-1 text-[13px] text-muted">
      <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2.2} />
      <span className="num font-medium text-text">{txt}</span> {label}
    </p>
  );
}

export function StatCard({
  icon: Icon,
  value,
  label,
  loading,
  delta,
  chart,
  hot = false,
}: {
  icon: LucideIcon;
  value: number | null;
  label: string;
  loading: boolean;
  delta: React.ReactNode;
  chart: React.ReactNode;
  hot?: boolean;
}) {
  return (
    <div className={`${CARD} flex items-center gap-5 p-6 md:p-7`}>
      <span
        aria-hidden
        className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${hot ? "bg-warn-soft text-fire" : "bg-raised text-accent"}`}
      >
        <Icon className="h-7 w-7" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        {loading ? (
          <span className="block h-9 w-20 animate-pulse rounded-lg bg-raised" />
        ) : (
          <p className="num text-[32px] font-semibold leading-none tracking-tight text-text">
            <RollingNumber value={value} />
          </p>
        )}
        <p className="mt-2 truncate text-[15px] font-semibold text-text">{label}</p>
        {delta}
      </div>
      <div className="hidden shrink-0 self-end sm:block md:hidden lg:block">{chart}</div>
    </div>
  );
}

export { Sparkline, MiniBars, Delta };

/* --------------------------------------------------------- activity table */

export function ActivityTable({ items, loading }: { items: Detection[]; loading: boolean }) {
  const { t, lang } = usePrefs();
  const TH = "whitespace-nowrap px-4 py-3.5 text-left text-[13px] font-semibold text-muted first:pl-6 last:pr-6 md:first:pl-7 md:last:pr-7";
  const TD = "px-4 py-4 align-middle first:pl-6 last:pr-6 md:first:pl-7 md:last:pr-7";
  return (
    <section className={`${CARD} flex min-w-0 flex-col overflow-hidden`} aria-labelledby="recent-activity">
      <div className="pb-5">
        <CardTitle icon={Flame} title={t(LD.recentActivity)} action={<ViewAll href="/map" />} />
      </div>

      {/* Mobile: compact card list */}
      <ul className="divide-y divide-edge border-t border-edge md:hidden">
        {loading && !items.length ? (
          Array.from({ length: 4 }, (_, k) => (
            <li key={k} className="flex flex-col gap-2 px-5 py-4">
              <span className="h-4 w-2/3 animate-pulse rounded bg-raised" />
              <span className="h-3.5 w-1/2 animate-pulse rounded bg-raised" />
            </li>
          ))
        ) : items.length === 0 ? (
          <li className="px-5 py-10 text-center text-[14px] text-muted">{t(LD.noRecent)}</li>
        ) : (
          items.map((d, i) => (
            <li key={d.id} className="min-w-0">
              <Link href={`/map?fire=${d.id}`} className="flex min-w-0 items-start justify-between gap-3 px-5 py-4 transition-colors active:bg-raised/40">
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="num shrink-0 text-[13px] text-muted">{i + 1}</span>
                    <span className="min-w-0 truncate font-medium text-text" lang="en">
                      {placeOf(d, t(P.outside))}
                    </span>
                  </div>
                  <p className="num mt-1 truncate text-[13px] text-muted">
                    {cambodiaTime(d.time_utc, lang)} ICT · <span className="font-mono">{d.satellite_label}</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <LevelChip frp={d.frp} />
                  <span className="num text-[13px] text-muted">{num(d.frp, 1)} MW</span>
                </div>
              </Link>
            </li>
          ))
        )}
      </ul>

      {/* Tablet & desktop: table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-[15px]">
          <caption id="recent-activity" className="sr-only">{t(LD.recentActivity)}</caption>
          <thead className="bg-raised/60">
            <tr>
              <th scope="col" className={TH}>#</th>
              <th scope="col" className={TH}>{t(LD.colPlace)}</th>
              <th scope="col" className={TH}>{t(LD.colTime)}</th>
              <th scope="col" className={TH}>{t(LD.colSatellite)}</th>
              <th scope="col" className={TH}>{t(LD.colPower)}</th>
            </tr>
          </thead>
          <tbody>
            {loading && !items.length
              ? Array.from({ length: 5 }, (_, k) => (
                  <tr key={k} className="border-t border-edge">
                    {Array.from({ length: 5 }, (_, c) => (
                      <td key={c} className={TD}>
                        <span className="block h-3.5 animate-pulse rounded bg-raised" style={{ width: `${45 + ((k + c) % 3) * 15}%` }} />
                      </td>
                    ))}
                  </tr>
                ))
              : items.map((d, i) => (
                  <tr key={d.id} className="border-t border-edge transition-colors hover:bg-raised/40">
                    <td className={`${TD} num text-muted`}>{i + 1}</td>
                    <td className={`${TD} max-w-[260px]`}>
                      <Link href={`/map?fire=${d.id}`} className="block truncate font-medium text-text hover:text-accent" lang="en">
                        {placeOf(d, t(P.outside))}
                      </Link>
                    </td>
                    <td className={`${TD} num whitespace-nowrap text-muted`}>{cambodiaTime(d.time_utc, lang)} ICT</td>
                    <td className={`${TD} whitespace-nowrap font-mono text-[14px] text-muted`}>{d.satellite_label}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      <span className="flex items-center gap-2.5">
                        <LevelChip frp={d.frp} />
                        <span className="num text-[14px] text-muted">{num(d.frp, 1)} MW</span>
                      </span>
                    </td>
                  </tr>
                ))}
            {!loading && !items.length && (
              <tr className="border-t border-edge">
                <td colSpan={5} className="px-6 py-12 text-center text-muted">{t(LD.noRecent)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ------------------------------------------------------ strongest fires */

export function StrongestFires({ items, stale, now }: { items: Detection[]; stale: boolean; now: number }) {
  const { t, lang } = usePrefs();
  return (
    <section className={`${CARD} flex min-w-0 flex-col overflow-hidden`} aria-label={t(LD.strongest)}>
      <CardTitle icon={TriangleAlert} title={t(LD.strongest)} action={<ViewAll href="/map" />} />
      <ul className="mt-4 min-w-0 flex-1 divide-y divide-edge px-5 pb-3 sm:px-6 md:px-7">
        {stale && (
          <li className="flex items-start gap-3 py-4 text-[14px] text-text">
            <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warn" />
            <span className="min-w-0">{t(LD.staleNote)}</span>
          </li>
        )}
        {items.map((d) => {
          const lv = fireLevel(d.frp);
          return (
            <li key={d.id} className="min-w-0">
              <Link href={`/map?fire=${d.id}`} className="group flex min-w-0 items-start gap-3.5 py-4 sm:gap-4">
                <span
                  aria-hidden
                  className="mt-5 grid h-11 w-11 shrink-0 place-items-center rounded-xl"
                  style={{ background: `color-mix(in srgb, ${lv.color} 14%, transparent)`, color: lv.color }}
                >
                  <Flame className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <LevelChip frp={d.frp} />
                  <span className="mt-1.5 block truncate font-medium text-text group-hover:text-accent" lang="en">
                    {placeOf(d, t(P.outside))}
                  </span>
                  <span className="num mt-0.5 block truncate text-[13px] text-muted">
                    {num(d.frp, 1)} MW · {ageText(d.time_utc, lang, now)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {!items.length && !stale && <li className="py-10 text-center text-[14px] text-muted">{t(LD.noRecent)}</li>}
      </ul>
    </section>
  );
}

/* ----------------------------------------------------------- daily chart */

/**
 * One-series area/line chart of real daily detections (public /days endpoint).
 * 2px line, recessive grid, crosshair + tooltip on hover/focus, screen-reader table.
 */
export function DailyChart({ days, width }: { days: DayPoint[] | null; width: number }) {
  const { t, lang } = usePrefs();
  const [hover, setHover] = useState<number | null>(null);
  const H = 240;
  const pad = { l: 40, r: 12, t: 12, b: 28 };

  const pts = useMemo(() => (days ?? []).filter((d) => d.detections !== null) as { date: string; detections: number }[], [days]);
  const known = pts.map((d) => d.detections);
  const total = known.reduce((a, b) => a + b, 0);
  const peak = pts.reduce<{ date: string; detections: number } | null>((a, b) => (!a || b.detections > a.detections ? b : a), null);

  if (days === null) return <div className="h-[240px] animate-pulse rounded-xl bg-raised/60" />;
  if (pts.length < 2) return <p className="grid h-[240px] place-items-center text-[14px] text-muted">{t(P.noData)}</p>;

  // Start at the first day that has data, so an empty history is not drawn as a long blank stretch.
  const first = days.findIndex((d) => d.detections !== null);
  const all = days.slice(Math.max(0, first));
  const w = Math.max(280, width);
  const max = Math.max(1, ...known);
  const niceMax = (() => {
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    const n = [1, 2, 2.5, 5, 10].find((m) => m * p >= max) ?? 10;
    return n * p;
  })();
  const iw = w - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (i: number) => pad.l + (all.length === 1 ? 0 : (i / (all.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / niceMax) * ih;

  // Line breaks at missing days instead of inventing values.
  let line = "";
  let area = "";
  let runStart: number | null = null;
  all.forEach((d, i) => {
    if (d.detections === null) {
      if (runStart !== null) area += `L${x(i - 1)},${pad.t + ih}L${x(runStart)},${pad.t + ih}Z`;
      runStart = null;
      return;
    }
    const cmd = runStart === null ? "M" : "L";
    if (runStart === null) runStart = i;
    line += `${cmd}${x(i).toFixed(1)},${y(d.detections).toFixed(1)}`;
    area += `${cmd}${x(i).toFixed(1)},${y(d.detections).toFixed(1)}`;
  });
  if (runStart !== null) area += `L${x(all.length - 1)},${pad.t + ih}L${x(runStart)},${pad.t + ih}Z`;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * niceMax);
  const xLabelIdx = [0, Math.round((all.length - 1) / 3), Math.round(((all.length - 1) * 2) / 3), all.length - 1];

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round(((px - pad.l) / iw) * (all.length - 1));
    setHover(Math.max(0, Math.min(all.length - 1, i)));
  };
  const h = hover !== null ? all[hover] : null;

  return (
    <div>
      <dl className="mb-6 grid grid-cols-3 gap-4">
        {[
          [t(LD.total30), total.toLocaleString("en-US")],
          [t(LD.dailyAvg), Math.round(total / pts.length).toLocaleString("en-US")],
          [t(LD.peakDay), peak ? `${peak.detections.toLocaleString("en-US")}` : "—"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-[15px] text-muted">{k}</dt>
            <dd className="num mt-1 text-[28px] font-semibold tracking-tight text-text">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="relative">
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={t(LD.dailyTitle)}
          className="block max-w-full touch-pan-y text-accent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke="var(--color-edge)" strokeWidth={1} strokeDasharray={v === 0 ? undefined : "3 4"} />
              <text x={pad.l - 10} y={y(v)} dy="0.32em" textAnchor="end" className="num fill-[var(--color-faint)] text-[13px]">
                {Math.round(v)}
              </text>
            </g>
          ))}
          {xLabelIdx.map((i) => (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === all.length - 1 ? "end" : "middle"} className="fill-[var(--color-faint)] text-[13px]">
              {formatDay(all[i].date, lang, "tiny")}
            </text>
          ))}
          <path d={area} fill="currentColor" opacity={0.1} />
          <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {h && h.detections !== null && hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--color-muted)" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(h.detections)} r={5} fill="currentColor" stroke="var(--color-panel)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-xl border border-edge bg-panel px-3 py-2 text-[13px] shadow-card"
            style={{ left: Math.min(Math.max(x(hover) - 70, 0), w - 150), width: 150 }}
          >
            <p className="text-muted">{formatDay(h.date, lang, "short")}</p>
            <p className="num font-semibold text-text">
              {h.detections === null ? t(P.noData) : `${h.detections.toLocaleString("en-US")} ${t(P.detections)}`}
            </p>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{t(LD.chartTable)}</caption>
        <thead>
          <tr>
            <th scope="col">{t(LD.date)}</th>
            <th scope="col">{t(P.detections)}</th>
          </tr>
        </thead>
        <tbody>
          {all.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.detections ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AnalyticsCard({ days }: { days: DayPoint[] | null }) {
  const { t } = usePrefs();
  const [ref, width] = useWidth<HTMLDivElement>();
  return (
    <section id="analytics" className={`${CARD} scroll-mt-24 p-6 md:p-7`} aria-labelledby="analytics-title">
      <h2 id="analytics-title" className="text-[24px] font-semibold tracking-tight text-text">{t(LD.analyticsTitle)}</h2>
      <p className="mb-7 mt-1.5 text-[16px] text-muted">{t(LD.dailyTitle)}</p>
      <div ref={ref}>
        <DailyChart days={days} width={width} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------ hero silhouette */

const GY = 200; // ground line of the drawing (viewBox 0 0 600 200)

/** Angkor-style tower standing on `baseY`: square base, then a pinecone body of stepped tiers ending in a point. */
function towerPath(cx: number, baseY: number, w: number, h: number, tiers = 7): string {
  const baseH = h * 0.18;
  const half = w / 2;
  const bodyBottom = baseY - baseH;
  const tierH = (h - baseH) / (tiers + 0.6);
  const left: string[] = [`M${cx - half},${baseY}`, `L${cx - half},${bodyBottom}`];
  const right: string[] = [];
  for (let k = 0; k < tiers; k++) {
    const y = bodyBottom - k * tierH;
    const f = k / tiers;
    // Swells a little above the base, then tapers to the tip like a lotus bud.
    const hw = half * 0.82 * (1 + 0.12 * Math.sin(Math.PI * Math.min(1, f * 1.6))) * (1 - Math.pow(f, 1.7));
    const bump = Math.max(0.6, hw * 0.14);
    left.push(`L${(cx - hw - bump).toFixed(1)},${y.toFixed(1)}`, `L${(cx - hw).toFixed(1)},${(y - tierH * 0.45).toFixed(1)}`);
    right.unshift(`L${(cx + hw).toFixed(1)},${(y - tierH * 0.45).toFixed(1)}`, `L${(cx + hw + bump).toFixed(1)},${y.toFixed(1)}`);
  }
  return `${left.join("")}L${cx},${(baseY - h).toFixed(1)}${right.join("")}L${cx + half},${bodyBottom}L${cx + half},${baseY}Z`;
}

/** Stepped (tiered) pediment roof: each step narrower, like Khmer gate roofs. */
function pediment(cx: number, baseY: number, w: number, steps: number, stepH: number): string {
  let d = "";
  for (let k = 0; k < steps; k++) {
    const hw = (w / 2) * (1 - k / (steps + 0.5));
    const y = baseY - k * stepH;
    d += `M${cx - hw},${y}L${cx - hw * 0.92},${y - stepH}L${cx + hw * 0.92},${y - stepH}L${cx + hw},${y}Z`;
  }
  // small finial
  const top = baseY - steps * stepH;
  return `${d}M${cx - 2.5},${top}L${cx},${top - 7}L${cx + 2.5},${top}Z`;
}

export const rect = (x: number, y: number, w: number, h: number) => `M${x},${y}h${w}v${h}h${-w}Z`;

/** Sugar palm: slim trunk and a fan crown of fronds. */
export function Palm({ x, h, s = 1 }: { x: number; h: number; s?: number }) {
  const top = GY - h;
  return (
    <g>
      <path d={`M${x - 1.8 * s},${GY} C${x - 2.4 * s},${GY - h * 0.5} ${x + 0.6 * s},${top + 10} ${x + 0.8 * s},${top + 4} L${x + 3.2 * s},${top + 4} C${x + 3 * s},${top + 10} ${x + 1.4 * s},${GY - h * 0.5} ${x + 2 * s},${GY} Z`} />
      {[-150, -120, -95, -70, -45, -20, 0, 20, 45, 70, 95, 120, 150, 180].map((a) => (
        <ellipse key={a} cx={x + 2} cy={top + 4} rx={12 * s} ry={2.6 * s} transform={`rotate(${a - 90} ${x + 2} ${top + 4}) translate(${11 * s} 0)`} />
      ))}
      <circle cx={x + 2} cy={top + 5} r={4.5 * s} />
    </g>
  );
}

/**
 * Faint Angkor-style temple for the hero: entrance gate with stairs, five towers (centre tallest),
 * galleries with windows, a side pavilion and gate tower, and sugar palms in front.
 * Original drawing in the brand green; purely decorative.
 */
export function TempleSkyline({ className = "" }: { className?: string }) {
  const maskId = `lv-holes-${useId().replace(/:/g, "")}`;
  // Openings cut out of the stone (windows, doors, stair treads) with a mask.
  const holes: string[] = [];
  for (let x = 30; x + 8 <= 570; x += 15) if (x < 244 || x > 348) holes.push(rect(x, 163, 8, 12));
  for (let x = 150; x + 7 <= 450; x += 14) if (x < 250 || x > 344) holes.push(rect(x, 129, 7, 9));
  holes.push(rect(291, 129, 18, 24)); // main door
  holes.push(rect(36, 128, 10, 16), rect(54, 128, 10, 16)); // side pavilion
  holes.push(rect(194, 122, 10, 14)); // gate tower door
  for (let y = 166; y < 196; y += 4.5) holes.push(rect(281 - (y - 160) * 0.3, y, 38 + (y - 160) * 0.6, 1.6)); // stair treads

  return (
    <svg aria-hidden viewBox="0 0 600 200" preserveAspectRatio="xMidYMax meet" className={`pointer-events-none text-accent ${className}`}>
      <defs>
        <mask id={maskId}>
          <rect width="600" height="200" fill="white" />
          <path d={holes.join("")} fill="black" />
        </mask>
      </defs>
      <g fill="currentColor">
        <g mask={`url(#${maskId})`}>
          {/* ground platform and outer gallery with its cornice */}
          <path d={rect(0, 192, 600, 8)} />
          <path d={rect(18, 154, 564, 38)} />
          <path d={rect(12, 148, 576, 7)} />
          {/* side pavilion (left) and gate tower */}
          <path d={rect(24, 118, 52, 30)} />
          <path d={pediment(50, 118, 58, 4, 6)} />
          <path d={rect(184, 112, 30, 36)} />
          <path d={pediment(199, 112, 34, 5, 6)} />
          {/* second level gallery */}
          <path d={rect(140, 118, 320, 30)} />
          <path d={rect(134, 114, 332, 6)} />
          {/* top level */}
          <path d={rect(190, 96, 220, 20)} />
          {/* five towers: outer, flanking, centre */}
          <path d={towerPath(165, 116, 30, 58, 6)} />
          <path d={towerPath(435, 116, 30, 58, 6)} />
          <path d={towerPath(232, 98, 40, 76, 7)} />
          <path d={towerPath(368, 98, 40, 76, 7)} />
          <path d={towerPath(300, 98, 52, 98, 8)} />
          {/* entrance gate with stepped roof, and the stairs */}
          <path d={rect(268, 118, 64, 42)} />
          <path d={pediment(300, 118, 80, 4, 7)} />
          <path d={`M281,160 L319,160 L333,192 L267,192 Z`} />
          <path d={`M262,160 L281,160 L267,192 L248,192 Z`} />
          <path d={`M319,160 L338,160 L352,192 L333,192 Z`} />
        </g>
        {/* sugar palms in front */}
        <Palm x={70} h={150} />
        <Palm x={222} h={96} s={0.95} />
        <Palm x={392} h={90} s={0.9} />
        <Palm x={512} h={112} />
        <Palm x={560} h={84} s={0.85} />
      </g>
    </svg>
  );
}

/**
 * Faint silhouette of a seated guardian statue on a round pedestal (inspired by Battambang's
 * Ta Dambong Kro Nhoung), in the same style as the temple: brand green, cut-out details, a palm beside it.
 * Original drawing; purely decorative.
 */
export function StatueSilhouette({ className = "" }: { className?: string }) {
  const maskId = `lv-statue-holes-${useId().replace(/:/g, "")}`;
  const C = 110; // centre line of the statue (viewBox 0 0 240 200)
  const holes: string[] = [];
  for (let x = 62; x + 7 <= 158; x += 12) holes.push(rect(x, 162, 7, 14)); // pedestal panels
  for (let y = 190; y < 199; y += 3.5) holes.push(rect(84, y, 52, 1.4)); // front steps
  holes.push(rect(C - 6, 43, 4, 2.2), rect(C + 2, 43, 4, 2.2)); // eyes

  return (
    <svg aria-hidden viewBox="0 0 240 200" preserveAspectRatio="xMidYMax meet" className={`pointer-events-none text-accent ${className}`}>
      <defs>
        <mask id={maskId}>
          <rect width="240" height="200" fill="white" />
          <path d={holes.join("")} fill="black" />
        </mask>
      </defs>
      <g fill="currentColor">
        <g mask={`url(#${maskId})`}>
          {/* ground, stepped base and round pedestal */}
          <path d={rect(0, 192, 240, 8)} />
          <path d={rect(76, 186, 68, 8)} />
          <path d={rect(54, 154, 112, 34)} />
          <path d="M42,154 C42,144 60,140 110,140 C160,140 178,144 178,154 Z" />
          {/* crossed legs with rounded knees */}
          <path d={`M58,140 C52,140 50,126 58,120 C68,113 90,112 ${C},112 C130,112 152,113 162,120 C170,126 168,140 162,140 Z`} />
          {/* torso */}
          <path d={`M${C - 24},66 C${C - 28},80 ${C - 22},100 ${C - 18},114 L${C + 18},114 C${C + 22},100 ${C + 28},80 ${C + 24},66 C${C + 12},60 ${C - 12},60 ${C - 24},66 Z`} />
          {/* neck and head */}
          <path d={rect(C - 5, 54, 10, 10)} />
          <ellipse cx={C} cy={44} rx={11} ry={13} />
          {/* tiered pointed crown */}
          <path d={`M${C - 12},36 L${C + 12},36 L${C + 10},30 L${C - 10},30 Z M${C - 9},30 L${C + 9},30 L${C + 7},24 L${C - 7},24 Z M${C - 6},24 L${C + 6},24 L${C + 4},18 L${C - 4},18 Z M${C - 3},18 L${C + 3},18 L${C},6 Z`} />
          {/* offering bowl held in both hands */}
          <path d={`M${C - 10},80 L${C + 10},80 L${C + 7},92 L${C - 7},92 Z M${C - 4},92 L${C + 4},92 L${C + 6},97 L${C - 6},97 Z`} />
        </g>
        {/* arms: shoulders out to the elbows, forearms in to the bowl */}
        <path
          d={`M${C - 22},70 L${C - 34},96 L${C - 10},94 M${C + 22},70 L${C + 34},96 L${C + 10},94`}
          fill="none"
          stroke="currentColor"
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* long staff held across the body */}
        <path d={rect(C - 72, 78, 144, 5)} />
        <path d={`${rect(C - 76, 77, 5, 7)}${rect(C + 71, 77, 5, 7)}`} />
        {/* palm beside the statue */}
        <Palm x={214} h={120} s={0.95} />
      </g>
    </svg>
  );
}

/**
 * Faint silhouette of a cliff-top Khmer gopura with a flame-shaped gable and a ruined colonnade
 * (inspired by Prasat Preah Vihear), in the same style as the temple and statue. Original drawing; purely decorative.
 */
export function PreahVihearSilhouette({ className = "" }: { className?: string }) {
  const maskId = `lv-vihear-holes-${useId().replace(/:/g, "")}`;
  // Flame-shaped gable over the gopura's front (bell outline with small flame finials along its edge).
  const gable = "M160,112 C160,92 172,72 187,50 C202,72 214,92 214,112 Z";
  const finials: string[] = [];
  for (const [x, y, a] of [[163, 96, -60], [168, 82, -50], [175, 68, -40], [199, 68, 40], [206, 82, 50], [211, 96, 60]] as const) {
    finials.push(`M${x},${y} l${(Math.cos(((a - 90) * Math.PI) / 180) * 7).toFixed(2)},${(Math.sin(((a - 90) * Math.PI) / 180) * 7).toFixed(2)} l3,3 Z`);
  }
  const holes: string[] = [
    rect(176, 128, 14, 40), // doorway
    rect(122, 128, 8, 18), // side windows
    rect(140, 128, 8, 18),
  ];
  for (const x of [128, 156, 182, 214, 236]) holes.push(rect(x, 183, 1.4, 9)); // stone block joints

  return (
    <svg aria-hidden viewBox="0 0 260 200" preserveAspectRatio="xMidYMax meet" className={`pointer-events-none text-accent ${className}`}>
      <defs>
        <mask id={maskId}>
          <rect width="260" height="200" fill="white" />
          <path d={holes.join("")} fill="black" />
          {/* carved inner outline of the gable */}
          <path d="M168,110 C168,94 178,79 187,66 C196,79 206,94 206,110 Z" fill="black" />
          <path d="M171.5,110 C171.5,96 180,83 187,72 C194,83 202.5,96 202.5,110 Z" fill="white" />
        </mask>
      </defs>
      <g fill="currentColor">
        <g mask={`url(#${maskId})`}>
          {/* ground and cliff-top stone steps */}
          <path d={rect(0, 192, 260, 8)} />
          <path d="M98,200 L98,186 L126,186 L126,180 L206,180 L206,184 L238,184 L238,190 L260,190 L260,200 Z" />
          {/* gopura: plinth, body, stepped side roof, flame gable */}
          <path d={rect(104, 170, 118, 10)} />
          <path d={rect(112, 112, 102, 60)} />
          <path d={rect(110, 102, 52, 10)} />
          <path d={rect(114, 96, 46, 6)} />
          <path d={rect(118, 92, 38, 4)} />
          <path d={gable} />
          <path d={finials.join("")} />
          {/* door columns */}
          <path d={`${rect(171, 124, 4, 46)}${rect(191, 124, 4, 46)}`} />
          {/* ruined colonnade: pillars with capitals, a broken beam, two pointed fragments */}
          <path d={`${rect(20, 146, 10, 46)}${rect(50, 150, 9, 42)}${rect(80, 146, 10, 46)}`} />
          <path d={`${rect(17, 140, 16, 7)}${rect(77, 140, 16, 7)}${rect(47, 145, 15, 6)}`} />
          <path d={rect(17, 136, 50, 5)} />
          <path d="M19,136 L25,118 L31,136 Z M79,140 L85,121 L91,140 Z" />
        </g>
        <Palm x={244} h={104} s={0.9} />
      </g>
    </svg>
  );
}
