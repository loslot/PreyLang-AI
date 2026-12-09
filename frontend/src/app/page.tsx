"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, LocateFixed, Map as MapIcon, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchPublicCells, fetchPublicOverview, fetchTicker, type FireCell, type PublicOverview, type TickerItem } from "@/lib/api";
import { DUR, EASE, formatDay, usePrefs } from "@/lib/prefs";
import { P, SOURCES, STEPS } from "@/lib/publicStrings";
import { SCORE_MEANING } from "@/lib/scoreLabels";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { PublicHeader } from "@/components/public/PublicHeader";
import { Ticker } from "@/components/public/Ticker";

// The globe loads only on this page and the public map.
const CellMap = dynamic(() => import("@/components/map/CellMap"), { ssr: false, loading: () => <div className="h-full w-full bg-night" /> });

export default function Landing() {
  const { t, lang } = usePrefs();
  const [ov, setOv] = useState<PublicOverview | null>(null);
  const [cells, setCells] = useState<FireCell[] | null>(null);
  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [failed, setFailed] = useState(false);
  // Keep Cambodia clear of the hero text: left on wide screens, bottom on phones.
  const [fit, setFit] = useState<{ top: number; bottom: number; left: number; right: number } | null>(null);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)").matches;
    setFit(wide ? { top: 70, bottom: 30, left: Math.min(560, window.innerWidth * 0.45), right: 30 } : { top: 60, bottom: Math.round(window.innerHeight * 0.45), left: 12, right: 12 });
  }, []);

  useEffect(() => {
    Promise.all([fetchPublicOverview(), fetchPublicCells()])
      .then(([o, c]) => {
        setOv(o);
        setCells(c.cells);
      })
      .catch(() => {
        setFailed(true);
        setCells([]);
      });
    fetchTicker().then(setTicker).catch(() => undefined);
  }, []);

  const updated = ov?.last_import_finished_at ? `${ov.last_import_finished_at.slice(0, 16).replace("T", " ")} UTC` : null;

  return (
    <div className="min-h-dvh bg-night">
      <section className="relative h-[88dvh] min-h-[560px] overflow-hidden">
        <PublicHeader overlay />
        {cells && fit && <CellMap cells={cells} interactive={false} intro fitPadding={fit} className="absolute inset-0" />}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#050B0A_0%,rgba(5,11,10,0.85)_32%,rgba(5,11,10,0)_62%)] max-md:bg-[linear-gradient(0deg,#050B0A_0%,rgba(5,11,10,0.9)_45%,rgba(5,11,10,0)_75%)]" />
        <div className="absolute inset-x-0 bottom-0 px-4 pb-8 md:inset-y-0 md:left-0 md:right-auto md:flex md:w-[560px] md:flex-col md:justify-center md:px-10 md:pb-0">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.page, ease: EASE, delay: 0.2 }}>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-night/80 px-3 py-1.5">
              <span aria-hidden className="h-2 w-2 rounded-full bg-signal" />
              <span className="label-caps text-mist">{t(P.live)}</span>
              {ov?.fires_today != null ? (
                <span className="text-sm text-mist">
                  <span className="font-mono"><RollingNumber value={ov.fires_today} /></span> {t(P.firesToday)}
                </span>
              ) : (
                <span className="text-sm text-moss">{failed || ov ? t(P.noData) : "…"}</span>
              )}
            </p>
            <h1 className="mt-4 text-3xl font-semibold leading-tight text-mist md:text-5xl md:leading-tight">{t(P.heroTitle)}</h1>
            <p className="mt-3 max-w-md text-moss md:text-lg">{t(P.heroLead)}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/map" className="surface inline-flex min-h-12 items-center gap-2 rounded-md bg-signal px-5 font-medium text-night">
                <MapIcon aria-hidden className="h-4 w-4" /> {t(P.openMap)}
              </Link>
              <Link href="/map?near=1" className="surface inline-flex min-h-12 items-center gap-2 rounded-md border border-line bg-night/80 px-4 text-mist">
                <LocateFixed aria-hidden className="h-4 w-4 text-signal" /> {t(P.nearMe)}
              </Link>
              <Link href="/register" className="surface inline-flex min-h-12 items-center gap-2 rounded-md border border-line bg-night/80 px-4 text-mist">
                <Star aria-hidden className="h-4 w-4 text-signal" /> {t(P.follow)}
              </Link>
            </div>
            <p className="mt-4 text-xs text-moss">
              {ov?.latest_date && <>{t(P.forDay)} {formatDay(ov.latest_date, lang, "long")} · </>}
              {t(P.updated)}: <span className="font-mono">{updated ?? "—"}</span>
              {ov?.stale && <span className="text-[#F2C14E]"> · {t(P.old)}</span>}
            </p>
          </motion.div>
        </div>
      </section>

      <Ticker items={ticker} />

      {/* Real counters */}
      <section className="grid border-b border-line sm:grid-cols-3">
        {[
          { v: ov?.fires_today ?? null, l: P.firesToday },
          { v: ov?.cells_today ?? null, l: P.cells },
          { v: ov?.detections_7d ?? null, l: P.detections7 },
        ].map((k, i) => (
          <div key={i} className="border-line px-6 py-6 max-sm:border-b sm:border-r sm:last:border-r-0 md:px-10">
            <p className="text-4xl font-medium text-mist">
              <RollingNumber value={k.v} />
            </p>
            <p className="mt-1 text-sm text-moss">{k.v === null ? t(P.noData) : t(k.l)}</p>
          </div>
        ))}
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-14 md:px-10">
        <h2 className="text-2xl font-semibold text-mist">{t(P.howTitle)}</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-0">
          {STEPS.map((s, i) => (
            <li key={i} className="relative md:pr-10">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-signal font-mono text-signal">{i + 1}</span>
                {i < STEPS.length - 1 && <span aria-hidden className="hidden h-px flex-1 bg-line md:block" />}
              </div>
              <h3 className="mt-4 font-semibold text-mist">{t(s.title)}</h3>
              <p className="mt-1 text-moss">{t(s.body)}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10 border-l-2 border-signal pl-4 text-mist">
          {t(SCORE_MEANING)}. <span className="text-moss">{t(P.missNote)}</span>
        </p>
        <Link href="/about" className="mt-4 inline-flex min-h-11 items-center gap-1 text-signal hover:underline">
          {t(P.about)} <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </section>

      {/* Data sources */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-10 md:px-10">
          <h2 className="label-caps">{t(P.sourcesTitle)}</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {SOURCES.map((s) => (
              <li key={s.name} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                <a href={s.href} target="_blank" rel="noreferrer" className="text-mist hover:text-signal" lang="en">{s.name}</a>
                <span className="text-sm text-moss">{t(s.what)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-moss">PreyLang-AI · {t(P.updated)} <span className="font-mono">{updated ?? "—"}</span></p>
        </div>
      </section>
    </div>
  );
}
