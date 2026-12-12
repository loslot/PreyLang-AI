"use client";

import Link from "next/link";
import { AlertTriangle, Flame, Send, TreePine, UserPlus } from "lucide-react";
import type { RankedPlace, Summary } from "@/lib/api";
import { L } from "@/lib/liveStrings";
import { usePrefs } from "@/lib/prefs";
import { ageText, cambodiaTime } from "@/lib/time";
import { useNow } from "@/lib/useOnline";

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-[8px] bg-raised ${className}`} />;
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
      <section className="px-5 py-6">
        <p className="flex items-center gap-2 text-text"><AlertTriangle aria-hidden className="h-4 w-4 text-muted" /> {t(L.error)}</p>
        <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-[12px] border border-edge px-4 text-[15px] text-accent hover:bg-raised">
          {t(L.retry)}
        </button>
      </section>
    );
  }

  const n20 = summary?.by_satellite.find((s) => s.satellite === "N20")?.detections ?? 0;
  const n21 = summary?.by_satellite.find((s) => s.satellite === "N21")?.detections ?? 0;
  const maxProv = Math.max(1, ...(summary?.top_provinces.map((p) => p.detections) ?? [1]));

  return (
    <>
      <section className="border-b border-edge px-5 pb-5 pt-5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-edge px-2 py-0.5 text-[13px] font-medium text-text">
            <span aria-hidden className="live-dot h-1.5 w-1.5 rounded-full bg-success" />
            {t(L.live)}
          </span>
          <h1 className="text-[15px] font-semibold text-text">{t(L.rightNow)}</h1>
          <span className="num ml-auto text-[13px] text-muted">{now ? `${cambodiaTime(now, lang, false)} ICT` : ""}</span>
        </div>

        <div className="mt-4">
          {loading && !summary ? (
            <Skeleton className="h-12 w-28" />
          ) : (
            <p className="num text-[48px] font-semibold leading-none text-text">{(summary?.total ?? 0).toLocaleString("en-US")}</p>
          )}
          <p className="mt-2 text-[14px] text-muted">{t(L.fires24)}</p>
          {summary && summary.total === 0 && <p className="mt-1 text-[14px] text-text">{t(L.noneDetected)}</p>}
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[12px] border border-edge bg-edge">
          <Stat label={t(L.totalFrp)} loading={loading && !summary} value={summary ? `${Math.round(summary.total_frp).toLocaleString("en-US")} MW` : "—"} />
          <Stat label={t(L.inProtected)} loading={loading && !summary} value={summary ? summary.in_protected_areas.toLocaleString("en-US") : "—"} icon={<TreePine aria-hidden className="h-3.5 w-3.5 text-success" />} />
          <Stat label="NOAA-20" loading={loading && !summary} value={summary ? n20.toLocaleString("en-US") : "—"} />
          <Stat label="NOAA-21" loading={loading && !summary} value={summary ? n21.toLocaleString("en-US") : "—"} />
        </dl>

        {summary?.largest && (
          <button type="button" onClick={onLargest}
            className="mt-3 flex w-full items-center justify-between gap-3 rounded-[12px] border border-edge bg-bg px-3 py-2.5 text-left transition-colors hover:border-accent">
            <span className="min-w-0">
              <span className="block text-[13px] text-muted">{t(L.largest)}</span>
              <span className="block truncate text-[15px] text-text" lang="en">
                {[summary.largest.commune, summary.largest.province].filter(Boolean).join(", ") || "—"}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <Flame aria-hidden className="h-4 w-4 text-fire-high" />
              <span className="num text-[15px] text-text">{summary.largest.frp.toFixed(0)} MW</span>
            </span>
          </button>
        )}

        <p className="mt-3 text-[13px] text-muted">
          {t(L.lastUpdate)}: <span className="num text-text">{summary?.last_import_utc ? cambodiaTime(summary.last_import_utc, lang) : "—"}</span>{" "}
          <span className={stale ? "text-fire-medium" : ""}>({now ? ageText(summary?.last_import_utc, lang, now) : ""})</span>
          <br />
          {t(L.latestPass)}: <span className="num text-text">{summary?.latest_detection_utc ? cambodiaTime(summary.latest_detection_utc, lang) : "—"}</span>{" "}
          ({now ? ageText(summary?.latest_detection_utc, lang, now) : ""})
          {stale && <span className="mt-1 block text-fire-medium">{t(L.stale)}</span>}
        </p>
      </section>

      <section className="border-b border-edge px-5 py-4">
        <h2 className="label-caps">{t(L.topProvinces)}</h2>
        {loading && !summary ? (
          <div className="mt-3 flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : summary && summary.top_provinces.length === 0 ? (
          <p className="mt-2 text-[14px] text-muted">{t(L.noneDetected)}</p>
        ) : (
          <ol className="mt-2 flex flex-col">
            {summary?.top_provinces.slice(0, 6).map((p, i) => (
              <li key={p.name}>
                <button type="button" onClick={() => onProvince?.(p)} className="group flex min-h-11 w-full items-center gap-3 rounded-[8px] px-1 text-left hover:bg-raised">
                  <span className="num w-4 text-[13px] text-faint">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[15px] text-text" lang="en">{p.name}</span>
                      <span className="num text-[14px] text-text">{p.detections}</span>
                    </span>
                    <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-edge">
                      <span className="bar-grow block h-full rounded-full bg-fire-medium" style={{ width: `${(p.detections / maxProv) * 100}%` }} />
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="border-b border-edge px-5 py-4">
        <h2 className="label-caps">{t(L.followTitle)}</h2>
        <p className="mt-1.5 text-[14px] text-muted">{t(L.followText)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/register" className="inline-flex min-h-11 items-center gap-2 rounded-[12px] bg-accent px-4 text-[15px] font-medium text-bg hover:bg-accent/90">
            <UserPlus aria-hidden className="h-4 w-4" /> {t(L.followAccount)}
          </Link>
          {(telegramUrl || botUrl) && (
            <a href={(telegramUrl || botUrl)!} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-edge px-4 text-[15px] text-text hover:border-accent">
              <Send aria-hidden className="h-4 w-4 text-accent" /> {t(L.followTelegram)}
            </a>
          )}
          {botUrl && (
            <a href={`${botUrl}?start=map`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-edge px-4 text-[15px] text-text hover:border-accent">
              <Send aria-hidden className="h-4 w-4 text-accent" /> {lang === "km" ? "ជជែកឯកជនជាមួយ Bot" : "Chat privately with bot"}
            </a>
          )}
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, loading, icon }: { label: string; value: string; loading: boolean; icon?: React.ReactNode }) {
  return (
    <div className="bg-panel px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-[13px] text-muted">{icon}{label}</dt>
      <dd className="num mt-0.5 text-[18px] text-text">{loading ? <Skeleton className="mt-1 h-5 w-14" /> : value}</dd>
    </div>
  );
}
