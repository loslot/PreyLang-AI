"use client";

import { AnimatePresence, motion } from "motion/react";
import { Activity } from "lucide-react";
import type { ActivityItem } from "@/lib/api";
import { A, ACTIVITY_LABELS } from "@/lib/adminStrings";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { CardHeader } from "./ui";

function ago(iso: string, lang: "km" | "en"): string {
  const t = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`).getTime();
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 1) return lang === "km" ? "ឥឡូវ" : "now";
  if (min < 60) return lang === "km" ? `${min} នាទីមុន` : `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return lang === "km" ? `${h} ម៉ោងមុន` : `${h} h ago`;
  return lang === "km" ? `${Math.round(h / 24)} ថ្ងៃមុន` : `${Math.round(h / 24)} d ago`;
}

/** Hollow timeline dots: teal by default, red for a failed import. */
const DOT: Record<string, string> = {
  import_error: "border-danger",
};

export function ActivityFeed({ items, onOpenIncident }: { items: ActivityItem[] | null; onOpenIncident?: (id: number) => void }) {
  const { t, lang } = usePrefs();
  return (
    <section aria-label={t(A.liveActivity)} className="flex min-h-0 flex-1 flex-col">
      <CardHeader size="lg" icon={Activity} title={t(A.liveActivity)} />
      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        {items === null ? null : items.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted">{t(A.noActivity)}</p>
        ) : (
          <ol className="px-4 pb-4 pt-2">
            <AnimatePresence initial={false}>
              {items.map((a, i) => {
                const label = ACTIVITY_LABELS[a.kind] ?? { km: a.kind, en: a.kind };
                const clickable = a.incident_id !== null && onOpenIncident;
                const body = (
                  <>
                    <span
                      aria-hidden
                      className={`absolute -left-1.5 top-[15px] h-2.5 w-2.5 rounded-full border-2 bg-panel ${DOT[a.kind] ?? "border-secondary"}`}
                    />
                    <span className="block text-[14px] font-semibold text-text">{t(label)}</span>
                    {(a.detail || a.actor) && (
                      <span className="block truncate text-[14px] text-muted">
                        {a.detail}
                        {a.detail && a.actor ? " · " : ""}
                        {a.actor}
                      </span>
                    )}
                    <span className="num block text-[14px] text-muted">
                      {ago(a.at, lang)}
                      {a.incident_id ? ` · #${a.incident_id}` : ""}
                    </span>
                  </>
                );
                return (
                  <motion.li
                    key={`${a.kind}-${a.at}-${i}`}
                    layout="position"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: DUR.panel, ease: EASE }}
                    className="relative ml-1 border-l-2 border-edge"
                  >
                    {clickable ? (
                      <button
                        type="button"
                        onClick={() => onOpenIncident!(a.incident_id!)}
                        className="block w-full rounded-r-lg py-2.5 pl-[18px] pr-1 text-left transition-colors hover:bg-raised"
                      >
                        {body}
                      </button>
                    ) : (
                      <div className="py-2.5 pl-[18px]">{body}</div>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ol>
        )}
      </div>
    </section>
  );
}
