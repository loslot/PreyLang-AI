"use client";

import Link from "next/link";
import { ArrowRight, LocateFixed, Map as MapIcon, RotateCw, Send, TriangleAlert, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  fetchDetections,
  fetchPublicOverview,
  fetchSummary,
  type Detection,
  type PublicOverview,
  type Summary,
} from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { P, SOURCES, STEPS } from "@/lib/publicStrings";
import { ageText, cambodiaTime } from "@/lib/time";
import { useNow, useOnline } from "@/lib/useOnline";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { BlurFade } from "@/components/ui/motion/BlurFade";
import { BorderBeam } from "@/components/ui/motion/BorderBeam";
import { DotPattern } from "@/components/ui/motion/DotPattern";
import { DottedGlobe } from "@/components/live/DottedGlobe";
import { PublicHeader } from "@/components/public/PublicHeader";
import { Ticker } from "@/components/public/Ticker";

export default function Landing() {
  const { t, lang } = usePrefs();
  const online = useOnline();
  const now = useNow();
  const [ov, setOv] = useState<PublicOverview | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      fetchPublicOverview(),
      fetchSummary({ hours: 24 }),
      fetchDetections({ hours: 48 }),
    ])
      .then(([o, s, d]) => {
        setOv(o);
        setSummary(s);
        // Newest detections first for the ticker
        const sorted = [...d.features.map((f) => f.properties)].sort((a, b) =>
          b.time_utc.localeCompare(a.time_utc),
        );
        setDetections(sorted);
        setFailed(false);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const count24h = summary ? summary.total : null;
  const lastUpdate = summary?.last_import_utc ?? ov?.last_import_finished_at ?? null;
  const telegramHref = ov?.telegram_channel_url || ov?.telegram_bot_url || "/map#follow";
  const telegramExternal = Boolean(ov?.telegram_channel_url || ov?.telegram_bot_url);

  return (
    <div className="min-h-dvh bg-bg text-text">
      <PublicHeader />

      {!online && (
        <div role="status" className="flex items-center justify-center gap-2 border-b border-edge bg-panel px-4 py-2 text-[14px] text-muted">
          <WifiOff aria-hidden className="h-4 w-4" />
          <span>{lang === "km" ? "អ្នកកំពុងក្រៅបណ្តាញ។ ទិន្នន័យអាចចាស់។" : "You are offline. Data shown may be outdated."}</span>
        </div>
      )}

      {/* Hero: Calamity-style dotted globe + LIVE counter + clean headline + 3 buttons */}
      <section className="relative overflow-hidden border-b border-edge">
        <DotPattern />

        <div className="relative mx-auto grid max-w-[1440px] items-center gap-6 px-4 py-10 md:px-10 md:py-16 lg:min-h-[640px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          {/* Left column: LIVE badge, headline, lead, CTAs, freshness */}
          <div className="relative z-10 max-w-2xl">
            <BlurFade delay={0.02}>
              <div className="inline-flex flex-wrap items-center gap-2.5 rounded-full border border-edge bg-panel/90 px-3.5 py-1.5 shadow-[var(--shadow-card)]">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold tracking-wider text-text">
                  <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-success" />
                  {t(P.live)}
                </span>
                <span aria-hidden className="h-3.5 w-px bg-edge" />
                {loading && !summary ? (
                  <span className="inline-block h-4 w-28 animate-pulse rounded bg-raised" />
                ) : failed && !summary ? (
                  <span className="text-[14px] text-muted">{t(P.noData)}</span>
                ) : (
                  <span className="text-[14px] text-text">
                    <span className="num font-semibold"><RollingNumber value={count24h} /></span>{" "}
                    <span className="text-muted">{t(P.firesToday)}</span>
                  </span>
                )}
                {ov?.telegram_bot_url && (
                  <a href={`${ov.telegram_bot_url}?start=website`} target="_blank" rel="noreferrer"
                    className="surface inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-edge bg-panel px-4 text-[15px] text-text hover:border-accent/60">
                    <Send aria-hidden className="h-4 w-4 text-accent" />
                    {lang === "km" ? "ជជែកឯកជនជាមួយ Bot" : "Chat privately with bot"}
                  </a>
                )}
              </div>
            </BlurFade>

            <BlurFade delay={0.08}>
              <h1 className="mt-5 text-[36px] font-semibold leading-[1.15] tracking-tight text-text md:text-[56px] xl:text-[64px]">
                {t(P.heroTitle)}
              </h1>
            </BlurFade>

            <BlurFade delay={0.14}>
              <p className="mt-4 max-w-xl text-[16px] text-muted md:text-[18px]">
                {t(P.heroLead)}
              </p>
            </BlurFade>

            <BlurFade delay={0.2}>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/map"
                  className="surface relative inline-flex min-h-12 items-center gap-2 rounded-[12px] bg-accent px-5 text-[15px] font-medium text-bg shadow-[var(--shadow-card)]"
                >
                  <BorderBeam />
                  <MapIcon aria-hidden className="h-4 w-4" />
                  {t(P.openMap)}
                </Link>
                <Link
                  href="/map?near=1"
                  className="surface inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-edge bg-panel px-4 text-[15px] text-text hover:border-accent/60"
                >
                  <LocateFixed aria-hidden className="h-4 w-4 text-accent" />
                  {t(P.nearMe)}
                </Link>
                {telegramExternal ? (
                  <a
                    href={telegramHref}
                    target="_blank"
                    rel="noreferrer"
                    className="surface inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-edge bg-panel px-4 text-[15px] text-text hover:border-accent/60"
                  >
                    <Send aria-hidden className="h-4 w-4 text-accent" />
                    {t(P.followTelegram)}
                  </a>
                ) : (
                  <Link
                    href={telegramHref}
                    className="surface inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-edge bg-panel px-4 text-[15px] text-text hover:border-accent/60"
                  >
                    <Send aria-hidden className="h-4 w-4 text-accent" />
                    {t(P.followTelegram)}
                  </Link>
                )}
              </div>
            </BlurFade>

            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
              <span>
                {t(P.updated)}:{" "}
                <span className="num text-text">
                  {lastUpdate ? `${cambodiaTime(lastUpdate, lang)} ICT` : "—"}
                </span>
                {lastUpdate && now ? ` (${ageText(lastUpdate, lang, now)})` : ""}
              </span>
              {ov?.stale && <span className="text-fire-medium">· {t(P.old)}</span>}
              {failed && (
                <button
                  type="button"
                  onClick={load}
                  className="inline-flex items-center gap-1.5 text-accent hover:underline"
                >
                  <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
                  <RotateCw aria-hidden className="h-3.5 w-3.5" />
                  {lang === "km" ? "ព្យាយាមម្តងទៀត" : "Retry"}
                </button>
              )}
            </div>
          </div>

          {/* Right column: Glowing dotted globe turning to Cambodia */}
          <div className="relative flex items-center justify-center">
            <DottedGlobe
              detections={detections}
              className="aspect-square w-full max-w-[340px] sm:max-w-[440px] lg:max-w-[540px]"
            />
          </div>
        </div>
      </section>

      {/* Latest public fire detections ticker */}
      <Ticker items={detections.slice(0, 24)} />

      {/* Real counters strip */}
      <section className="border-b border-edge bg-panel/40">
        <div className="mx-auto grid max-w-[1440px] sm:grid-cols-3">
          {[
            { v: summary?.total ?? null, l: P.firesToday },
            { v: summary?.in_protected_areas ?? null, l: P.inProtected },
            { v: ov?.detections_7d ?? null, l: P.detections7 },
          ].map((k, i) => (
            <div key={i} className="border-edge px-5 py-6 max-sm:border-b sm:border-r sm:last:border-r-0 md:px-10">
              {loading && !summary ? (
                <div className="h-12 w-28 animate-pulse rounded-[8px] bg-raised" />
              ) : (
                <p className="num text-[40px] font-semibold leading-none text-text md:text-[48px]">
                  <RollingNumber value={k.v} />
                </p>
              )}
              <p className="mt-2 text-[14px] text-muted">{k.v === null && !loading ? t(P.noData) : t(k.l)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works (3 steps) */}
      <section className="mx-auto max-w-[1440px] px-4 py-14 md:px-10">
        <BlurFade>
          <h2 className="text-[28px] font-semibold text-text md:text-[34px]">{t(P.howTitle)}</h2>
        </BlurFade>
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={i} className="rounded-[12px] border border-edge bg-panel p-6 shadow-[var(--shadow-card)]">
              <span className="num inline-grid h-9 w-9 place-items-center rounded-full border border-accent text-[15px] font-medium text-accent">
                {i + 1}
              </span>
              <h3 className="mt-4 text-[18px] font-semibold text-text">{t(s.title)}</h3>
              <p className="mt-2 text-[15px] text-muted">{t(s.body)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Data sources & honest limits */}
      <section className="border-t border-edge bg-panel/40">
        <div className="mx-auto max-w-[1440px] px-4 py-12 md:px-10">
          <h2 className="label-caps">{t(P.sourcesTitle)}</h2>
          <p className="mt-3 max-w-4xl border-l-2 border-accent pl-4 text-[15px] text-muted">
            {t(P.limitsLead)}
          </p>
          <ul className="mt-6 divide-y divide-edge rounded-[12px] border border-edge bg-panel">
            {SOURCES.map((s) => (
              <li key={s.name} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3.5">
                <a href={s.href} target="_blank" rel="noreferrer" className="text-[15px] font-medium text-text hover:text-accent" lang="en">
                  {s.name}
                </a>
                <span className="text-[14px] text-muted">{t(s.what)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-faint">
            <span>
              PreyLang-AI · {t(P.updated)}{" "}
              <span className="num text-muted">{lastUpdate ? `${cambodiaTime(lastUpdate, lang)} ICT` : "—"}</span>
            </span>
            <Link href="/about" className="inline-flex min-h-10 items-center gap-1 text-[14px] text-accent hover:underline">
              {t(P.about)} <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
