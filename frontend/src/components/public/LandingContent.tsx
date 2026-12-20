"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Flame,
  MapPin,
  Send,
  Trees,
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
import { cambodiaTime } from "@/lib/time";
import { useNow } from "@/lib/useOnline";
import { BlurFade } from "@/components/ui/motion/BlurFade";
import { Ticker } from "@/components/public/Ticker";
import {
  ActivityTable,
  CARD,
  Delta,
  MiniBars,
  Sparkline,
  StatCard,
  StrongestFires,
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

/** The former landing page, shown under the live map on the home page (/). */
export function LandingContent() {
  const { t, lang } = usePrefs();
  const now = useNow();
  const [ov, setOv] = useState<PublicOverview | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [days, setDays] = useState<DayPoint[] | null>(null);
  const [loading, setLoading] = useState(true);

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
      })
      .catch(() => undefined)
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
    ov?.telegram_channel_url || ov?.telegram_bot_url || "/";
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

  return (
    <div className="bg-bg text-text">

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

          {/* Call to action */}
          <BlurFade className="mt-8">
            <section className="group flex flex-col items-center justify-center rounded-card border border-edge bg-raised px-8 py-12 text-center transition-colors hover:border-accent/50">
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
