"use client";

import { motion } from "motion/react";
import { Pause, Play } from "lucide-react";
import { useRef } from "react";
import { EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { A } from "@/lib/adminStrings";

export interface RiverDay {
  date: string;
  /** null = no data for this day (not the same as zero fires). */
  incidents: number | null;
}

interface Props {
  days: RiverDay[];
  selected: string | null;
  onSelect: (date: string) => void;
  playing: boolean;
  onTogglePlay: () => void;
}

/** 7-day bar: one bar per day (fires that day), keyboard + play. */
export function TimeRiver({ days, selected, onSelect, playing, onTogglePlay }: Props) {
  const { t, lang } = usePrefs();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const max = Math.max(1, ...days.map((d) => d.incidents ?? 0));
  const selectable = days.filter((d) => d.incidents !== null);

  function onKey(e: React.KeyboardEvent, idx: number) {
    const keys: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    let next: number | null = null;
    if (e.key in keys) {
      for (let j = idx + keys[e.key]; j >= 0 && j < days.length; j += keys[e.key]) {
        if (days[j].incidents !== null) {
          next = j;
          break;
        }
      }
    } else if (e.key === "Home") next = days.indexOf(selectable[0]);
    else if (e.key === "End") next = days.indexOf(selectable[selectable.length - 1]);
    else if (e.key === " " && !e.repeat) {
      e.preventDefault();
      onTogglePlay();
      return;
    }
    if (next !== null && next >= 0) {
      e.preventDefault();
      onSelect(days[next].date);
      refs.current[next]?.focus();
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5 border-b border-edge px-5 py-3">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={selectable.length < 2}
          aria-label={playing ? t(S.pause) : t(S.play)}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-edge bg-panel text-text transition-colors hover:bg-raised disabled:opacity-40"
        >
          {playing ? <Pause aria-hidden className="h-[18px] w-[18px]" /> : <Play aria-hidden className="h-[18px] w-[18px]" />}
        </button>
        <h2 className="text-base font-semibold text-text">{t(A.timeRiver)}</h2>
        <span className="ml-auto text-[14px] text-muted">{t(A.timeRiverHint)}</span>
      </div>
      <div
        role="radiogroup"
        aria-label={`${t(S.last7Days)} · ${t(S.chooseDay)}`}
        className="flex items-end gap-1.5 px-3 py-3.5 sm:gap-2.5 sm:px-5"
      >
        {days.map((d, idx) => {
          const isSel = d.date === selected;
          const noData = d.incidents === null;
          const h = noData ? 64 : 8 + ((d.incidents ?? 0) / max) * 56;
          const label = formatDay(d.date, lang, "short");
          return (
            <button
              key={d.date}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSel}
              aria-label={`${label}: ${noData ? t(S.noDataDay) : `${d.incidents} ${t(S.incidents)}`}`}
              disabled={noData}
              tabIndex={isSel || (!selected && idx === days.length - 1) ? 0 : -1}
              onClick={() => onSelect(d.date)}
              onKeyDown={(e) => onKey(e, idx)}
              className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-[10px] p-1 transition-colors hover:bg-raised disabled:cursor-not-allowed"
            >
              <span className={`num text-[14px] font-semibold ${isSel ? "text-text" : "text-muted"}`}>{noData ? "—" : d.incidents}</span>
              <motion.span
                className={`block w-full max-w-16 origin-bottom rounded-md ${
                  noData ? "no-data-hatch opacity-60" : isSel ? "bg-accent" : "bg-[color-mix(in_srgb,var(--color-accent)_25%,var(--color-edge))]"
                }`}
                style={{ height: h }}
                initial={false}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.28, ease: EASE }}
              />
              <span className={`max-w-full truncate text-[14px] ${isSel ? "font-semibold text-text" : "text-muted"}`}>{formatDay(d.date, lang, "tiny")}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
