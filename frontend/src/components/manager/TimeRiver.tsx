"use client";

import { motion } from "motion/react";
import { Pause, Play } from "lucide-react";
import { useRef } from "react";
import { EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";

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
    <div className="flex h-[92px] items-stretch gap-2 border-t border-edge bg-bg px-2 md:gap-4 md:px-4">
      <div className="flex flex-col justify-center">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={selectable.length < 2}
          aria-label={playing ? t(S.pause) : t(S.play)}
          className="surface grid h-12 w-12 place-items-center rounded-full border border-edge text-text disabled:opacity-40"
        >
          {playing ? <Pause aria-hidden className="h-5 w-5" /> : <Play aria-hidden className="ml-0.5 h-5 w-5" />}
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <div
          role="radiogroup"
          aria-label={`${t(S.last7Days)} · ${t(S.chooseDay)}`}
          className="flex h-full items-end gap-1 py-1.5 md:gap-2"
        >
          {days.map((d, idx) => {
            const isSel = d.date === selected;
            const noData = d.incidents === null;
            const h = noData ? 100 : Math.max(8, ((d.incidents ?? 0) / max) * 100);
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
                className="surface group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-md pb-1 pt-1.5 disabled:cursor-not-allowed"
              >
                <span className={`font-mono text-[13px] ${isSel ? "text-text" : "text-muted"}`}>
                  {noData ? "—" : d.incidents}
                </span>
                <span className="relative flex h-8 w-full max-w-16 items-end">
                  <motion.span
                    className={`block w-full origin-bottom rounded-sm ${
                      noData ? "no-data-hatch" : isSel ? "bg-accent" : "bg-edge"
                    }`}
                    style={{ height: `${h}%` }}
                    initial={false}
                    animate={{ scaleY: 1, opacity: noData ? 0.6 : 1 }}
                    transition={{ duration: 0.28, ease: EASE }}
                  />
                </span>
                <span className={`max-w-full truncate text-sm leading-tight ${isSel ? "text-text" : "text-muted"}`}>
                  {formatDay(d.date, lang, "tiny")}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
