"use client";

import { AnimatePresence, motion } from "motion/react";
import type { Incident } from "@/lib/api";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { ReasonBar } from "@/components/ui/ReasonBar";
import { RiskBadge } from "@/components/ui/Risk";

interface Props {
  items: Incident[];
  ranked: boolean;
  selectedId: number | null;
  onSelect: (id: number) => void;
}

export function placeName(i: Incident, t: (l: { km: string; en: string }) => string): string {
  return i.protected_area_name ?? t(S.outsidePA);
}

export function detectionsWord(n: number, t: (l: { km: string; en: string }) => string): string {
  return n === 1 ? t(S.detection) : t(S.detections);
}

function localHHMM(i: Incident): string {
  return i.local_time.length > 10 ? i.local_time.slice(11) : i.local_time;
}

export function GoHereFirstList({ items, ranked, selectedId, onSelect }: Props) {
  const { t } = usePrefs();
  return (
    <ol aria-label={t(S.listOfFires)} className="flex flex-col gap-1 px-2 pb-3">
      <AnimatePresence initial={false}>
        {items.map((i, idx) => {
          const selected = i.id === selectedId;
          return (
            <motion.li
              key={i.id}
              layout="position"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DUR.panel, ease: EASE }}
            >
              <button
                type="button"
                onClick={() => onSelect(i.id)}
                aria-current={selected ? "true" : undefined}
                className={`surface flex w-full items-stretch gap-3 rounded-lg border px-3 py-3 text-left ${
                  selected ? "border-accent bg-raised" : "border-transparent"
                }`}
              >
                {ranked && (
                  <span
                    className={`w-7 shrink-0 pt-0.5 text-right font-mono text-lg font-medium ${
                      i.priority_rank <= 3 ? "text-text" : "text-muted"
                    }`}
                  >
                    {i.priority_rank}
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-medium text-text">{placeName(i, t)}</span>
                    <RiskBadge level={i.risk_level} />
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
                    <span className="font-mono">{localHHMM(i)}</span>
                    <span aria-hidden>·</span>
                    <span>
                      <span className="font-mono">{i.detection_count}</span> {detectionsWord(i.detection_count, t)}
                    </span>
                    {i.max_score !== null && (
                      <span>{t(S.chanceTomorrow)} <span className="font-mono text-text">{Math.round(i.max_score * 100)}%</span></span>
                    )}
                    {ranked && i.priority && (
                      <>
                        <span aria-hidden>·</span>
                        <span>
                          {t(S.priority)} <span className="font-mono text-text">{Math.round(i.priority.total)}</span>
                        </span>
                      </>
                    )}
                  </span>
                  {ranked && <ReasonBar priority={i.priority} delay={Math.min(idx, 8) * 0.04} />}
                </span>
              </button>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}

export function ListSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-2 px-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex gap-3 rounded-lg px-3 py-3">
          <div className="h-6 w-7 rounded bg-raised" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-4 w-2/3 rounded bg-raised" />
            <div className="h-3 w-1/2 rounded bg-raised/70" />
            <div className="h-1.5 w-full rounded bg-raised/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
