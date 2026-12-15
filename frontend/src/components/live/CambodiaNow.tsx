"use client";

import { num } from "@/lib/format";
import Link from "next/link";
import { AlertTriangle, Bot, Flame, Send, TreePine, UserPlus } from "lucide-react";
import type { RankedPlace, Summary } from "@/lib/api";
import { L } from "@/lib/liveStrings";
import { usePrefs } from "@/lib/prefs";
import { ageText, cambodiaTime } from "@/lib/time";
import { useNow } from "@/lib/useOnline";

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-lg bg-raised ${className}`} />;
}

/** Aursee-style "Cambodia right now" block, from /public/summary?hours=24 (real NASA data only). */
export function CambodiaNow({ summary, loading, error, onRetry, onLargest, onProvince, telegramUrl, botUrl, stale }: {
  summary: Summary | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onLargest?: () => void;
  onProvince?: (p: RankedPlace) => void;
  telegramUrl?: string | null;
  botUrl?: string | null;
  stale?: boolean;
}) {
  const { t, lang } = usePrefs();
  const now = useNow();

  if (error && !summary) {
    return (
      <section className="py-2">
        <p className="flex items-center gap-2 text-text"><AlertTriangle aria-hidden className="h-4 w-4 text-muted" /> {t(L.error)}</p>
        <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-xl border border-edge px-4 text-[15px] text-accent hover:bg-raised">
          {t(L.retry)}
        </button>
      </section>
    );
  }

  const n20 = summary?.by_satellite.find((s) => s.satellite === "N20")?.detections ?? 0;
  const n21 = summary?.by_satellite.find((s) => s.satellite === "N21")?.detections ?? 0;
  const maxProv = Math.max(1, ...(summary?.top_provinces.map((p) => p.detections) ?? [1]));

  const card = "rounded-xl border border-edge bg-raised";
  const barColor = (i: number) => (i === 0 ? "bg-fire-medium" : i < 3 ? "bg-[#F59E0B]" : "bg-fire-low");

  return (
    <>
      {/* Live summary */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-edge bg-raised px-2.5 py-1">
            <span aria-hidden className="live-dot h-2 w-2 shrink-0 rounded-full bg-success" />
            <span className="text-[12px] font-semibold uppercase tracking-wide text-accent">{t(L.live)}</span>
            <h1 className="truncate text-[13px] font-medium text-text">{t(L.rightNow)}</h1>
          </span>
          <span className="num shrink-0 text-[12px] text-muted">{now ? `${cambodiaTime(now, lang, false)} ICT` : ""}</span>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {loading && !summary ? (
              <Skeleton className="h-11 w-24" />
            ) : (
              <p className="num text-[44px] font-bold leading-none tracking-tight text-text">{(summary?.total ?? 0).toLocaleString("en-US")}</p>
            )}
            <p className="mt-1.5 text-[12px] text-muted">{t(L.fires24)}</p>
          </div>
          <div className="shrink-0 text-right text-[12px] leading-normal text-muted">
            <p title={summary?.last_import_utc ? cambodiaTime(summary.last_import_utc, lang) : undefined}>
              {t(L.lastUpdate)}{" "}
              <span className={`num ${stale ? "text-fire-medium" : "text-text"}`}>{now ? ageText(summary?.last_import_utc, lang, now) : "—"}</span>
            </p>
            <p title={summary?.latest_detection_utc ? cambodiaTime(summary.latest_detection_utc, lang) : undefined}>
              {t(L.latestPass)}{" "}
              <span className="num text-text">{summary?.latest_detection_utc ? `${cambodiaTime(summary.latest_detection_utc, lang, false)} ICT` : "—"}</span>
            </p>
          </div>
        </div>
        {summary && summary.total === 0 && <p className="text-[14px] text-text">{t(L.noneDetected)}</p>}
        {stale && <p className="text-[13px] text-fire-medium">{t(L.stale)}</p>}

        <dl className="grid grid-cols-2 gap-2">
          <Stat label={t(L.totalFrp)} loading={loading && !summary} value={summary ? `${Math.round(summary.total_frp).toLocaleString("en-US")} MW` : "—"} />
          <Stat label={t(L.inProtected)} loading={loading && !summary} value={summary ? summary.in_protected_areas.toLocaleString("en-US") : "—"} accent icon={<TreePine aria-hidden className="h-3.5 w-3.5 text-success" />} />
          <Stat label="NOAA-20" loading={loading && !summary} value={summary ? n20.toLocaleString("en-US") : "—"} inline />
          <Stat label="NOAA-21" loading={loading && !summary} value={summary ? n21.toLocaleString("en-US") : "—"} inline />
        </dl>

        {summary?.largest && (
          <button type="button" onClick={onLargest}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-edge bg-bg p-3 text-left transition-colors hover:border-accent">
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-fire-critical/15 text-fire-critical">
                <Flame className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0">
                <span className="label-caps block text-[12px]!">{t(L.largest)}</span>
                <span className="block truncate text-[14px] font-medium text-text" lang="en">
                  {[summary.largest.commune, summary.largest.province].filter(Boolean).join(", ") || "—"}
                </span>
              </span>
            </span>
            <span className="num shrink-0 text-[14px] font-semibold text-fire-medium">{num(summary.largest.frp)} MW</span>
          </button>
        )}
      </section>

      {/* Top provinces */}
      <section className="flex flex-col gap-2 border-t border-edge pt-4">
        <div className="flex items-center justify-between">
          <h2 className="label-caps">{t(L.topProvinces)}</h2>
          <span className="num text-[12px] text-muted">24 h</span>
        </div>
        {loading && !summary ? (
          <div className="flex flex-col gap-1.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : summary && summary.top_provinces.length === 0 ? (
          <p className="text-[14px] text-muted">{t(L.noneDetected)}</p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {summary?.top_provinces.slice(0, 6).map((p, i) => (
              <li key={p.name}>
                <button type="button" onClick={() => onProvince?.(p)}
                  className="flex w-full flex-col gap-1.5 rounded-[10px] border border-edge bg-raised px-3 py-2.5 text-left transition-colors hover:border-accent">
                  <span className="flex w-full items-baseline justify-between gap-2">
                    <span className="truncate text-[14px] font-medium text-text" lang="en"><span className="num">{i + 1}.</span> {p.name}</span>
                    <span className="num text-[13px] font-medium text-text">{num(p.detections)}</span>
                  </span>
                  <span aria-hidden className="block h-1.5 w-full overflow-hidden rounded-full bg-edge">
                    <span className={`bar-grow block h-full rounded-full ${barColor(i)}`} style={{ width: `${(p.detections / maxProv) * 100}%` }} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Follow an area */}
      <section className={`${card} flex flex-col gap-3 p-4`}>
        <div>
          <h2 className="label-caps">{t(L.followTitle)}</h2>
          <p className="mt-1 text-[13px] text-muted">{t(L.followText)}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/register" className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 text-[14px] font-medium text-bg hover:bg-accent/90">
            <UserPlus aria-hidden className="h-4 w-4" /> {t(L.followAccount)}
          </Link>
          {(telegramUrl || botUrl) && (
            <a href={(telegramUrl || botUrl)!} target="_blank" rel="noreferrer" className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-edge bg-panel px-4 text-[14px] text-text hover:border-accent">
              <Send aria-hidden className="h-4 w-4 text-accent" /> {t(L.followTelegram)}
            </a>
          )}
          {botUrl && (
            <a href={`${botUrl}?start=map`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-edge bg-panel px-4 text-[14px] text-text hover:border-accent">
              <Bot aria-hidden className="h-4 w-4 text-muted" /> {lang === "km" ? "ជជែកឯកជនជាមួយ Bot" : "Chat privately with bot"}
            </a>
          )}
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, loading, icon, accent, inline }: { label: string; value: string; loading: boolean; icon?: React.ReactNode; accent?: boolean; inline?: boolean }) {
  if (inline) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-[10px] border border-edge bg-raised px-3 py-2.5">
        <dt className="num text-[12px] text-muted">{label}</dt>
        <dd className="num text-[15px] font-semibold text-text">{loading ? <Skeleton className="h-4 w-10" /> : value}</dd>
      </div>
    );
  }
  return (
    <div className="rounded-[10px] border border-edge bg-raised px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-[12px] text-muted">{icon}{label}</dt>
      <dd className={`num mt-1 text-[18px] font-semibold ${accent ? "text-accent" : "text-text"}`}>{loading ? <Skeleton className="mt-1 h-5 w-14" /> : value}</dd>
    </div>
  );
}
