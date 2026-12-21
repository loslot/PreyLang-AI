"use client";

import { num } from "@/lib/format";
import { AnimatePresence, motion } from "motion/react";
import type { Incident } from "@/lib/api";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { ReasonBar } from "@/components/ui/ReasonBar";
import { PriorityBadge } from "@/components/admin/IncidentBadges";

interface Props {
  items: Incident[];
  ranked: boolean;
  selectedId: number | null;
  onSelect: (id: number) => void;
}

export function placeName(i: Incident, t: (l: { km: string; en: string }) => string): string {
  return i.community_protected_area_name ?? i.protected_area_name ?? t(S.outsidePA);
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
    <ol aria-label={t(S.listOfFires)} className="flex flex-col">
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
              className="border-b border-edge last:border-b-0"
            >
              <button
                type="button"
                onClick={() => onSelect(i.id)}
                aria-current={selected ? "true" : undefined}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-raised ${
                  selected ? "bg-raised shadow-[inset_3px_0_0_var(--color-accent)]" : ""
                }`}
              >
                <span
                  className={`num grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg text-[14px] font-bold ${
                    selected ? "bg-accent text-on-accent" : "bg-raised text-accent"
                  }`}
                >
                  {ranked ? i.priority_rank : idx + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="line-clamp-2 text-sm font-medium leading-snug text-text">{placeName(i, t)}</span>
                  {i.management_zone_category && <span className="text-[13px] text-accent">{t({
                    km: i.management_zone_category.toLowerCase().includes("core") ? "តំបន់ស្នូល" : i.management_zone_category.toLowerCase().includes("conservation") ? "តំបន់អភិរក្ស" : i.management_zone_category.toLowerCase().includes("sustainable") ? "តំបន់ប្រើប្រាស់ដោយចីរភាព" : "តំបន់សហគមន៍",
                    en: i.management_zone_category,
                  })}</span>}
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted">
                    <PriorityBadge score={i.priority_score} showLabel />
                    <span className="num">
                      {localHHMM(i)} · {num(i.detection_count)} {detectionsWord(i.detection_count, t)}
                    </span>
                    {i.max_score !== null && (
                      <span>
                        {t(S.chanceTomorrow)} <span className="num text-text">{Math.round(i.max_score * 100)}%</span>
                      </span>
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
    <div aria-hidden className="flex flex-col">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex gap-3 border-b border-edge px-4 py-3">
          <div className="h-[26px] w-[26px] rounded-lg bg-raised" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-4 w-2/3 animate-pulse rounded bg-raised" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-raised/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
