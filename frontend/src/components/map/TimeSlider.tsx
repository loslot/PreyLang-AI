"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef } from "react";
import { L } from "@/lib/liveStrings";
import { usePrefs } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";

export type WindowHours = 24 | 72 | 168;
export const WINDOWS: WindowHours[] = [24, 72, 168];

/**
 * Time window (24 h / 3 days / 7 days) and a cursor inside it. Play moves the cursor from the
 * start of the window to now (about 8 s), showing detections as they were seen.
 */
export function TimeSlider({ windowHours, setWindowHours, cursor, setCursor, end, playing, setPlaying, shown }: {
  windowHours: WindowHours;
  setWindowHours: (w: WindowHours) => void;
  cursor: number;
  setCursor: (t: number) => void;
  end: number;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  shown: number;
}) {
  const { t, lang, reduceMotion } = usePrefs();
  const start = end - windowHours * 3_600_000;
  const raf = useRef(0);
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;

  useEffect(() => {
    if (!playing) return;
    const span = end - start;
    const durationMs = reduceMotion ? 0 : 8000;
    if (durationMs === 0) {
      setCursor(end);
      setPlaying(false);
      return;
    }
    let from = cursorRef.current >= end ? start : cursorRef.current;
    let last = performance.now();
    const step = (ts: number) => {
      const dt = ts - last;
      last = ts;
      // Pause while the tab is hidden.
      if (!document.hidden) from = Math.min(end, from + (span * dt) / durationMs);
      setCursor(from);
      if (from >= end) {
        setPlaying(false);
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, start, end, reduceMotion]);

  const atNow = cursor >= end - 60_000;
  const labels: Record<WindowHours, { km: string; en: string }> = { 24: L.h24, 72: L.d3, 168: L.d7 };

  return (
    <div className="flex w-full flex-col gap-1 rounded-[12px] border border-edge bg-panel/95 p-1.5 shadow-[var(--shadow-card)] backdrop-blur">
      <div className="flex items-center gap-2">
        <div role="radiogroup" aria-label={t(L.window)} className="flex rounded-[8px] border border-edge p-0.5">
          {WINDOWS.map((w) => (
            <button key={w} type="button" role="radio" aria-checked={windowHours === w}
              onClick={() => { setPlaying(false); setWindowHours(w); setCursor(Date.now()); }}
              className={`min-h-6 whitespace-nowrap rounded-[6px] px-1.5 text-[11px] transition-colors ${windowHours === w ? "bg-raised text-text" : "text-muted hover:text-text"}`}>
              {t(labels[w])}
            </button>
          ))}
        </div>
        <p className="ml-auto whitespace-nowrap text-right text-[12px] text-muted" aria-live="polite">
          <span className="num text-text">{shown.toLocaleString("en-US")}</span> {t(L.shown)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setPlaying(!playing)} aria-label={playing ? t(L.pause) : t(L.play)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-edge text-accent transition-colors hover:bg-raised">
          {playing ? <Pause aria-hidden className="h-3.5 w-3.5" /> : <Play aria-hidden className="h-3.5 w-3.5 translate-x-[1px]" />}
        </button>
        <input type="range" min={start} max={end} step={60_000} value={Math.min(Math.max(cursor, start), end)}
          onChange={(e) => { setPlaying(false); setCursor(Number(e.target.value)); }}
          aria-label={t(L.window)} aria-valuetext={cambodiaTime(cursor, lang)}
          className="time-range h-7 min-w-0 flex-1" />
        <span className="num shrink-0 whitespace-nowrap text-right text-[11px] text-text">
          {atNow ? t(L.now) : cambodiaTime(cursor, lang)}
        </span>
      </div>
    </div>
  );
}
