"use client";

import type { TickerItem } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";
import { riskStyle } from "@/components/ui/Risk";
import { hhmm } from "@/lib/time";

/** Real latest detections. Scrolls slowly; pauses on hover and keyboard focus; static with reduced motion. */
export function Ticker({ items }: { items: TickerItem[] }) {
  const { t, reduceMotion } = usePrefs();
  if (!items.length) return null;
  const row = (dup: boolean) =>
    items.map((it, i) => (
      <li key={`${dup ? "d" : "o"}${i}`} className="flex shrink-0 items-center gap-2 px-5" aria-hidden={dup || undefined}>
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: riskStyle(it.risk_level).color }} />
        <span className="font-mono text-sm text-mist">{hhmm(it.time_utc)} UTC</span>
        <span className="text-sm text-moss">{it.area ?? t(P.outside)}</span>
        <span className="font-mono text-sm text-moss">
          {it.lat.toFixed(2)}, {it.lon.toFixed(2)}
        </span>
        <span className="text-sm text-moss">· <span className="font-mono text-mist">{it.detections}</span> {t(P.detections)}</span>
      </li>
    ));
  return (
    <section aria-label={t(P.tickerLabel)} className="ticker group relative flex h-12 items-center overflow-hidden border-y border-line bg-canopy">
      <span className="label-caps z-10 flex h-full shrink-0 items-center border-r border-line bg-canopy px-4">{t(P.tickerLabel)}</span>
      {reduceMotion ? (
        <ul tabIndex={0} className="scroll-quiet flex min-w-0 overflow-x-auto">{row(false)}</ul>
      ) : (
        <div className="min-w-0 flex-1 overflow-hidden" tabIndex={0}>
          <ul className="ticker-track flex w-max">
            {row(false)}
            {row(true)}
          </ul>
        </div>
      )}
    </section>
  );
}
