"use client";

import { num } from "@/lib/format";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Detection } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";
import { cambodiaTime } from "@/lib/time";

function dotColor(frp: number): string {
  if (frp >= 100) return "var(--color-fire-critical)";
  if (frp >= 40) return "var(--color-fire-high)";
  if (frp >= 12) return "var(--color-fire-medium)";
  return "var(--color-fire-low)";
}

/** Real latest public NASA detections marquee. Pauses on hover, focus, and off-screen; static with reduced motion. */
export function Ticker({ items }: { items: Detection[] }) {
  const { t, lang, reduceMotion } = usePrefs();
  const rootRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!items.length) return null;

  const row = (dup: boolean) =>
    items.map((it, i) => {
      const place = it.protected_area ?? ([it.commune, it.province].filter(Boolean).join(", ") || t(P.outside));
      return (
        <li key={`${dup ? "d" : "o"}-${it.id}-${i}`} className="flex shrink-0 items-center gap-2.5 px-5" aria-hidden={dup || undefined}>
          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: dotColor(it.frp) }} />
          <span className="num text-[15px] text-text">{cambodiaTime(it.time_utc, lang)}</span>
          <span className="text-[15px] text-muted" lang="en">{place}</span>
          <span className="rounded border border-edge px-1.5 py-0.5 font-mono text-[13px] text-muted">
            {it.satellite_label}
          </span>
          <span className="num text-[15px] text-text">{num(it.frp, 1)} MW</span>
        </li>
      );
    });

  return (
    <section
      ref={rootRef}
      aria-label={t(P.tickerLabel)}
      className="ticker group relative flex h-12 items-center overflow-hidden border-y border-edge bg-panel"
    >
      <Link href="/" className="label-caps z-10 flex h-full shrink-0 items-center border-r border-edge bg-panel px-4 hover:text-accent">
        {t(P.tickerLabel)}
      </Link>
      {reduceMotion ? (
        <ul tabIndex={0} className="scroll-quiet flex min-w-0 overflow-x-auto">{row(false)}</ul>
      ) : (
        <div className="min-w-0 flex-1 overflow-hidden" tabIndex={0}>
          <ul
            className="ticker-track flex w-max"
            style={{ animationPlayState: visible ? undefined : "paused" }}
          >
            {row(false)}
            {row(true)}
          </ul>
        </div>
      )}
    </section>
  );
}
