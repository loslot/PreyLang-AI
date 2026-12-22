"use client";

import {
  BarChart3,
  Flame,
  MapPin,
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
import { LD, P } from "@/lib/publicStrings";
import { useNow } from "@/lib/useOnline";
import { BlurFade } from "@/components/ui/motion/BlurFade";
import { Reveal } from "@/components/ui/Reveal";
import { ForestBackground } from "@/components/ui/ForestBackground";
import { Ticker } from "@/components/public/Ticker";
import { SiteFooter } from "@/components/public/SiteFooter";
import {
  ActivityTable,
  Delta,
  MiniBars,
  Sparkline,
  StatCard,
  StrongestFires,
  type DayPoint,
} from "@/components/public/LandingParts";
import RiskSimulator from "@/components/RiskSimulator";
import { ModelResults } from "@/components/public/ModelResults";

const HOUR = 3_600_000;

/** The former landing page, shown under the live map on the home page (/). */
export function LandingContent() {
  const { t } = usePrefs();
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
    <div className="text-text">

      {/* Latest public fire detections ticker */}
      <BlurFade yOffset={0}>
        <Ticker items={detections.slice(0, 24)} />
      </BlurFade>

      <div className="relative">
        <ForestBackground clouds />
        <main className="relative mx-auto max-w-[1440px] px-5 pb-20 pt-2 md:px-10">
          {/* Key figures */}
          <section
            aria-label={t(P.firesToday)}
          >
            <Reveal stagger={0.1} className="grid gap-6 md:grid-cols-3">
            <div className="h-full"><div className="h-full [&>*]:h-full transition-transform duration-300 ease-forest hover:-translate-y-1">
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
            </div></div>
            <div className="h-full"><div className="h-full [&>*]:h-full transition-transform duration-300 ease-forest hover:-translate-y-1">
              <StatCard
                icon={MapPin}
                value={summary?.in_protected_areas ?? null}
                label={t(P.inProtected)}
                loading={loading && !summary}
                delta={
                  <p className="mt-2 text-[14px] text-muted">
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
            </div></div>
            <div className="h-full"><div className="h-full [&>*]:h-full transition-transform duration-300 ease-forest hover:-translate-y-1">
              <StatCard
                icon={BarChart3}
                value={ov?.detections_7d ?? null}
                label={t(P.detections7)}
                loading={loading && !ov}
                delta={<Delta diff={weekPct} pct label={t(LD.vsPrevWeek)} />}
                chart={<Sparkline values={last14} />}
              />
            </div></div>
            </Reveal>
          </section>

          {/* Recent activity + strongest fires */}
          <Reveal stagger={0.12} className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <div className="h-full min-w-0 [&>*]:h-full">
              <ActivityTable items={detections.slice(0, 6)} loading={loading} />
            </div>
            <div className="h-full min-w-0 [&>*]:h-full">
              <StrongestFires
                items={derived.strongest}
                stale={Boolean(ov?.stale)}
                now={ref}
              />
            </div>
          </Reveal>

          {/* What-If simulator (moved here from /about) */}
          <Reveal>
            <RiskSimulator />
          </Reveal>

          {/* Model test results (moved here from /about) */}
          <ModelResults />
        </main>

        {/* Inside the forest area, so the animation shows through the sky above the footer trees. */}
        <SiteFooter />
      </div>
    </div>
  );
}
