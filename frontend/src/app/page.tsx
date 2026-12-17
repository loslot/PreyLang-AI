"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Flame,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  RotateCw,
  Send,
  Trees,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchDetections,
  fetchPublicDays,
  fetchPublicOverview,
  fetchSummary,
  type Detection,
  type PublicOverview,
  type Summary,
} from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { LD, P, SOURCES } from "@/lib/publicStrings";
import { ageText, cambodiaTime } from "@/lib/time";
import { useNow, useOnline } from "@/lib/useOnline";
import { BlurFade } from "@/components/ui/motion/BlurFade";
import { DotPattern } from "@/components/ui/motion/DotPattern";
import { SatelliteGlobe } from "@/components/live/SatelliteGlobe";
import { PublicHeader } from "@/components/public/PublicHeader";
import { AuroraBackdrop } from "@/components/ui/motion/AuroraBackdrop";
import { Ticker } from "@/components/public/Ticker";
import {
  ActivityTable,
  AnalyticsCard,
  CARD,
  Delta,
  MiniBars,
  Sparkline,
  StatCard,
  StrongestFires,
  PreahVihearSilhouette,
  StatueSilhouette,
  TempleSkyline,
  type DayPoint,
} from "@/components/public/LandingParts";
import {
  BantengStatue,
  DurianMonument,
  ElephantTigers,
  HighlandCouple,
  PursatUrn,
  StungTrengSign,
  SvayRiengSpire,
  VattanacTower,
  FarmerCouple,
  HookStatue,
  HorseArcher,
  IndependenceMonument,
  RoyalCouple,
  SugarPalms,
  WaterCarrier,
  GarudaNagaMonument,
  KratieGaruda,
  LokeshvaraStatue,
} from "@/components/public/Landmarks";
import { Logo } from "@/components/ui/TopBar";
import RiskSimulator from "@/components/RiskSimulator";
import { HowItWorks } from "@/components/public/HowItWorks";
import { ModelResults } from "@/components/public/ModelResults";

const HOUR = 3_600_000;

/** Hero skyline, left to right: only what fits in the left half, clear of the globe. The rest are in the footer skyline. */
const HERO_LANDMARKS: React.ComponentType<{ className?: string }>[] = [TempleSkyline, StatueSilhouette, PreahVihearSilhouette];

export default function Landing() {
  const { t, lang } = usePrefs();
  const online = useOnline();
  const now = useNow();
  const [ov, setOv] = useState<PublicOverview | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [days, setDays] = useState<DayPoint[] | null>(null);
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
        // Newest detections first
        const sorted = [...d.features.map((f) => f.properties)].sort((a, b) =>
          b.time_utc.localeCompare(a.time_utc),
        );
        setDetections(sorted);
        setFailed(false);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
    // Daily counts for the charts (existing public endpoint); the page works without them.
    fetchPublicDays(30)
      .then((rows) =>
        setDays([...rows].sort((a, b) => a.date.localeCompare(b.date))),
      )
      .catch(() => setDays([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const lastUpdate =
    summary?.last_import_utc ?? ov?.last_import_finished_at ?? null;
  const telegramHref =
    ov?.telegram_channel_url || ov?.telegram_bot_url || "/map#follow";
  const telegramExternal = Boolean(
    ov?.telegram_channel_url || ov?.telegram_bot_url,
  );

  // ---- Figures derived only from data already loaded ----
  const ref = now || (lastUpdate ? Date.parse(lastUpdate) : 0);
  const derived = useMemo(() => {
    const ts = detections.map((d) => Date.parse(d.time_utc));
    const prev24 = ref
      ? ts.filter((x) => ref - x > 24 * HOUR && ref - x <= 48 * HOUR).length
      : null;
    // Last 24 h in 2-hour bins for the "today" sparkline
    const bins = Array.from({ length: 12 }, () => 0);
    if (ref)
      for (const x of ts) {
        const age = ref - x;
        if (age >= 0 && age < 24 * HOUR)
          bins[11 - Math.floor(age / (2 * HOUR))]++;
      }
    const last24 = ref
      ? detections.filter((d) => ref - Date.parse(d.time_utc) <= 24 * HOUR)
      : [];
    const strongest = [...last24].sort((a, b) => b.frp - a.frp).slice(0, 3);
    return { prev24, bins, strongest };
  }, [detections, ref]);

  const known = (days ?? []).filter((d) => d.detections !== null) as {
    date: string;
    detections: number;
  }[];
  const last14 = known.slice(-14).map((d) => d.detections);
  const weekPct = (() => {
    if (known.length < 14) return null;
    const a = known.slice(-7).reduce((s, d) => s + d.detections, 0);
    const b = known.slice(-14, -7).reduce((s, d) => s + d.detections, 0);
    return b > 0 ? ((a - b) / b) * 100 : null;
  })();
  const topPA = summary?.top_protected_areas.slice(0, 5) ?? [];

  const outlineBtn =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-accent/40 bg-panel px-5 text-[15px] font-medium text-accent transition-colors hover:bg-raised";

  return (
    <div className="min-h-dvh bg-bg text-text">
      <PublicHeader />

      {!online && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-b border-edge bg-panel px-4 py-2.5 text-[14px] text-muted"
        >
          <WifiOff aria-hidden className="h-4 w-4" />
          <span>
            {lang === "km"
              ? "អ្នកកំពុងក្រៅបណ្តាញ។ ទិន្នន័យអាចចាស់។"
              : "You are offline. Data shown may be outdated."}
          </span>
        </div>
      )}

      {/* Hero: headline on the left, satellite globe (unchanged) on the right */}
      <section className="relative overflow-hidden border-b border-edge">
        <AuroraBackdrop />
        <DotPattern />
        <div
          aria-hidden
          className="hero-stars pointer-events-none absolute inset-0"
        />

        <div className="relative mx-auto grid max-w-[1440px] items-center gap-10 px-5 py-10 md:px-10 md:py-14 lg:min-h-[580px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="relative z-10 max-w-2xl lg:pb-20 xl:pb-24">
            {/* Freshness pill + refresh */}
            <BlurFade delay={0.02}>
              <div className="inline-flex flex-wrap items-center gap-3 rounded-full border border-edge bg-panel py-1.5 pl-4 pr-1.5 shadow-card">
                <span
                  aria-hidden
                  className="live-dot h-2 w-2 rounded-full bg-success"
                />
                <span className="text-[13px] text-muted">
                  {t(LD.dataAsOf)}:{" "}
                  <span className="num text-text">
                    {lastUpdate ? `${cambodiaTime(lastUpdate, lang)} ICT` : "—"}
                  </span>
                  {lastUpdate && now ? (
                    <span className="text-faint">
                      {" "}
                      · {ageText(lastUpdate, lang, now)}
                    </span>
                  ) : null}
                  {ov?.stale && (
                    <span className="text-fire-medium"> · {t(P.old)}</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={load}
                  aria-label={t(LD.refresh)}
                  title={t(LD.refresh)}
                  className="grid h-8 w-8 place-items-center rounded-full border border-edge text-muted transition-colors hover:bg-raised hover:text-text"
                >
                  <RotateCw
                    aria-hidden
                    className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </BlurFade>

            <BlurFade delay={0.08}>
              <h1 className="mt-6 text-[28px] font-semibold leading-[1.15] tracking-tight text-text md:text-[36px] xl:text-[40px] [&:lang(km)]:leading-[1.5]">
                {t(P.heroTitle)}
              </h1>
            </BlurFade>

            <BlurFade delay={0.14}>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted md:text-[17px]">
                {t(P.heroLead)}
              </p>
            </BlurFade>

            <BlurFade delay={0.2}>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/map"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-6 text-[15px] font-medium text-on-accent shadow-card transition-[filter] hover:brightness-110"
                >
                  <MapIcon aria-hidden className="h-4 w-4" />
                  {t(P.openMap)}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
                <Link href="/map?near=1" className={outlineBtn}>
                  <LocateFixed aria-hidden className="h-4 w-4" />
                  {t(P.nearMe)}
                </Link>
                {telegramExternal ? (
                  <a
                    href={telegramHref}
                    target="_blank"
                    rel="noreferrer"
                    className={outlineBtn}
                  >
                    <Send aria-hidden className="h-4 w-4" />
                    {t(P.followTelegram)}
                  </a>
                ) : (
                  <Link href={telegramHref} className={outlineBtn}>
                    <Send aria-hidden className="h-4 w-4" />
                    {t(P.followTelegram)}
                  </Link>
                )}
                {ov?.telegram_bot_url && (
                  <a
                    href={`${ov.telegram_bot_url}?start=website`}
                    target="_blank"
                    rel="noreferrer"
                    className={outlineBtn}
                  >
                    <Bot aria-hidden className="h-4 w-4" />
                    {t(LD.chatBot)}
                  </a>
                )}
              </div>
            </BlurFade>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
              {failed && (
                <button
                  type="button"
                  onClick={load}
                  className="inline-flex min-h-10 items-center gap-1.5 text-accent hover:underline"
                >
                  <TriangleAlert aria-hidden className="h-4 w-4" />
                  {lang === "km" ? "ព្យាយាមម្តងទៀត" : "Retry"}
                </button>
              )}
            </div>
          </div>

          {/* Cambodia skyline along the bottom of the hero, left half only (the globe covers the right half): every
              landmark the same height, packed shoulder to shoulder (slightly overlapping) on one ground line. The
              opacity sits on the whole row so overlaps merge into one shape. */}
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 left-10 hidden w-[calc(50%-40px)] flex-col overflow-hidden opacity-[0.08] lg:flex"
          >
            <div className="flex items-end [&>svg]:-ml-3 [&>svg]:block [&>svg]:h-[84px] [&>svg]:w-auto [&>svg]:shrink-0 xl:pl-[3%] xl:[&>svg]:h-[118px] [&>svg:first-child]:ml-0">
              {HERO_LANDMARKS.map((Mark, i) => (
                <Mark key={i} />
              ))}
            </div>
            <div className="h-[3px] bg-accent" />
          </div>

          {/* Right column (mobile / tablet): globe in the flow */}
          <div className="relative flex items-center justify-center lg:hidden">
            <BlurFade delay={0.15} yOffset={16} className="flex w-full justify-center">
              <SatelliteGlobe
                detections={detections}
                className="aspect-square w-full max-w-[440px]"
              />
            </BlurFade>
          </div>
        </div>

        {/* Desktop: interactive globe on the right, the whole sphere in view */}
        <div className="absolute inset-y-0 right-[-1vw] hidden w-[50vw] max-w-[900px] lg:block">
          <BlurFade delay={0.15} yOffset={0} className="h-full w-full">
            <SatelliteGlobe
              detections={detections}
              className="h-full w-full"
            />
          </BlurFade>
        </div>

        {/* Fire level key for the markers */}
        <div className="pointer-events-none relative z-10 mx-auto flex max-w-[1440px] justify-end px-5 pb-6 md:px-10 lg:absolute lg:bottom-8 lg:right-10 lg:p-0">
          <BlurFade delay={0.3}>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full border border-edge bg-panel px-4 py-2 text-[13px] text-text shadow-card">
            {(
              [
                // Same four tiers as fireColor() in components/live/DottedGlobe.tsx.
                ["#EF4444", LD.critical],
                ["#F97316", LD.high],
                ["#FB923C", LD.medium],
                ["#FCD34D", LD.low],
              ] as const
            ).map(([c, l]) => (
              <span key={c} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: c }}
                />
                {t(l)}
              </span>
            ))}
          </p>
          </BlurFade>
        </div>
      </section>

      {/* Latest public fire detections ticker */}
      <BlurFade yOffset={0}>
        <Ticker items={detections.slice(0, 24)} />
      </BlurFade>

      <div className="relative">
        <main className="relative mx-auto max-w-[1440px] px-5 pb-20 pt-2 md:px-10">
          {/* Key figures */}
          <section
            aria-label={t(P.firesToday)}
            className="grid gap-6 md:grid-cols-3"
          >
            <BlurFade delay={0.00} className="h-full [&>*]:h-full transition-transform duration-300 ease-forest hover:-translate-y-1">
              <StatCard
                icon={Flame}
                hot
                value={summary?.total ?? null}
                label={t(P.firesToday)}
                loading={loading && !summary}
                delta={
                  <Delta
                    diff={
                      summary && derived.prev24 !== null
                        ? summary.total - derived.prev24
                        : null
                    }
                    label={t(LD.vsPrevDay)}
                  />
                }
                chart={<Sparkline values={derived.bins} />}
              />
            </BlurFade>
            <BlurFade delay={0.08} className="h-full [&>*]:h-full transition-transform duration-300 ease-forest hover:-translate-y-1">
              <StatCard
                icon={MapPin}
                value={summary?.in_protected_areas ?? null}
                label={t(P.inProtected)}
                loading={loading && !summary}
                delta={
                  <p className="mt-2 text-[13px] text-muted">
                    <span className="num font-medium text-text">
                      {summary?.provinces_affected ?? "—"}
                    </span>{" "}
                    {t(LD.acrossProvinces)}
                  </p>
                }
                chart={
                  <MiniBars
                    values={topPA.map((p) => p.detections)}
                    labels={topPA.map((p) => p.name)}
                  />
                }
              />
            </BlurFade>
            <BlurFade delay={0.16} className="h-full [&>*]:h-full transition-transform duration-300 ease-forest hover:-translate-y-1">
              <StatCard
                icon={BarChart3}
                value={ov?.detections_7d ?? null}
                label={t(P.detections7)}
                loading={loading && !ov}
                delta={<Delta diff={weekPct} pct label={t(LD.vsPrevWeek)} />}
                chart={<Sparkline values={last14} />}
              />
            </BlurFade>
          </section>

          {/* Recent activity + strongest fires */}
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <BlurFade className="h-full min-w-0 [&>*]:h-full">
              <ActivityTable items={detections.slice(0, 6)} loading={loading} />
            </BlurFade>
            <BlurFade delay={0.1} className="h-full min-w-0 [&>*]:h-full">
              <StrongestFires
                items={derived.strongest}
                stale={Boolean(ov?.stale)}
                now={ref}
              />
            </BlurFade>
          </div>

          {/* Analytics + call to action */}
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <BlurFade className="h-full min-w-0 [&>*]:h-full">
              <AnalyticsCard days={days} />
            </BlurFade>
            <BlurFade delay={0.1} className="h-full min-w-0">
            <section className="group flex h-full flex-col items-center justify-center rounded-card border border-edge bg-raised px-8 py-12 text-center transition-colors hover:border-accent/50">
              <span
                aria-hidden
                className="grid h-20 w-20 place-items-center rounded-2xl bg-panel text-accent shadow-card transition-transform duration-500 ease-forest group-hover:-rotate-6 group-hover:scale-110"
              >
                <Trees className="h-10 w-10" strokeWidth={1.8} />
              </span>
              <h2 className="mt-7 text-[28px] font-semibold tracking-tight text-text">
                {t(LD.protectTitle)}
              </h2>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-muted">
                {t(LD.protectBody)}
              </p>
              <Link
                href="/about"
                className="mt-9 inline-flex min-h-13 items-center gap-2 rounded-xl bg-accent px-8 text-[17px] font-medium text-on-accent transition-[filter] hover:brightness-110"
              >
                {t(LD.learnMore)} <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </section>
            </BlurFade>
          </div>

          {/* What-If simulator (moved here from /about) */}
          <BlurFade yOffset={16}>
            <RiskSimulator />
          </BlurFade>

          {/* How it works */}
          <HowItWorks />

          {/* Model test results (moved here from /about) */}
          <ModelResults />

          {/* Data sources & honest limits */}
          <section className="mt-20 md:mt-24" aria-labelledby="sources-title">
            <BlurFade>
              <h2
                id="sources-title"
                className="text-[26px] font-semibold tracking-tight text-text md:text-[30px]"
              >
                {t(P.sourcesTitle)}
              </h2>
              <p className="mt-4 max-w-4xl border-l-2 border-accent pl-4 text-[15px] leading-relaxed text-muted">
                {t(P.limitsLead)}
              </p>
            </BlurFade>
            <ul className={`${CARD} mt-8 divide-y divide-edge overflow-hidden`}>
              {SOURCES.map((s, i) => (
                <BlurFade
                  key={s.name}
                  as="li"
                  delay={i * 0.05}
                  yOffset={6}
                  className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-6 py-4 transition-colors hover:bg-raised/60 md:px-7"
                >
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[15px] font-medium text-text hover:text-accent"
                    lang="en"
                  >
                    {s.name}
                  </a>
                  <span className="shrink-0 text-[14px] text-muted">
                    {t(s.what)}
                  </span>
                </BlurFade>
              ))}
            </ul>
          </section>
        </main>

      {/* Cambodia skyline above the footer: the 18 landmarks not in the hero skyline */}
      <BlurFade yOffset={24}>
      <section aria-hidden className="relative overflow-hidden">
        {/* Same city-skyline treatment as the hero: every landmark the same height, packed shoulder to shoulder
            (slightly overlapping, one solid colour so overlaps merge) on the ground line. Centred; on narrow screens
            the two ends run off the edges like a panorama. */}
        <div className="mx-auto flex max-w-[1440px] items-end justify-center px-5 pt-6 md:px-10 [&>svg]:-ml-3 [&>svg]:block [&>svg]:h-[84px] [&>svg]:w-auto [&>svg]:shrink-0 [&>svg]:text-[color:color-mix(in_srgb,var(--color-accent)_16%,var(--color-bg))] md:[&>svg]:h-[96px] xl:[&>svg]:h-[108px] [&>svg:first-child]:ml-0">
          <SugarPalms />
          <IndependenceMonument />
          <VattanacTower />
          <BantengStatue />
          <HookStatue />
          <DurianMonument />
          <HorseArcher />
          <FarmerCouple />
          <SvayRiengSpire />
          <ElephantTigers />
          <WaterCarrier />
          <PursatUrn />
          <GarudaNagaMonument />
          <HighlandCouple />
          <LokeshvaraStatue />
          <KratieGaruda />
          <StungTrengSign />
          <RoyalCouple />
        </div>
        <div aria-hidden className="h-[3px] bg-[color:color-mix(in_srgb,var(--color-accent)_16%,var(--color-bg))]" />
      </section>
      </BlurFade>
      </div>

      <footer className="relative overflow-hidden border-t border-edge bg-panel">
        <BlurFade className="relative mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-8 gap-y-5 px-5 py-8 md:px-10">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo className="h-8 w-8" />
            <span className="text-[16px] font-semibold text-text" lang="en">
              PreyLang-AI
            </span>
          </Link>
          <span aria-hidden className="hidden h-8 w-px bg-edge md:block" />
          <p className="min-w-0 flex-1 text-[13px] text-muted" lang="en">
            {t(LD.footerData)}: NASA FIRMS · NOAA-20 &amp; NOAA-21 VIIRS ·
            Open-Meteo · ODC · geoBoundaries
          </p>
          <p className="flex items-center gap-2 text-[13px] text-muted">
            <span aria-hidden className="h-2 w-2 rounded-full bg-success" />
            {t(LD.lastUpdate)}:{" "}
            <span className="num text-text">
              {lastUpdate ? `${cambodiaTime(lastUpdate, lang)} ICT` : "—"}
            </span>
          </p>
          <nav aria-label="Footer" className="flex items-center gap-1">
            <Link
              href="/about"
              className="inline-flex min-h-10 items-center rounded-lg px-3 text-[14px] text-muted hover:bg-raised hover:text-text"
            >
              {t(P.about)}
            </Link>
            {telegramExternal && (
              <a
                href={telegramHref}
                target="_blank"
                rel="noreferrer"
                aria-label={t(P.followTelegram)}
                title={t(P.followTelegram)}
                className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text"
              >
                <Send aria-hidden className="h-[18px] w-[18px]" />
              </a>
            )}
          </nav>
        </BlurFade>
      </footer>
    </div>
  );
}
