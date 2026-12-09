"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ActivityItem } from "@/lib/api";
import { A, ACTIVITY_LABELS } from "@/lib/adminStrings";
import { DUR, EASE, usePrefs } from "@/lib/prefs";

function ago(iso: string, lang: "km" | "en"): string {
  const t = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`).getTime();
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 1) return lang === "km" ? "ឥឡូវ" : "now";
  if (min < 60) return lang === "km" ? `${min} នាទីមុន` : `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return lang === "km" ? `${h} ម៉ោងមុន` : `${h} h ago`;
  return lang === "km" ? `${Math.round(h / 24)} ថ្ងៃមុន` : `${Math.round(h / 24)} d ago`;
}

const DOT: Record<string, string> = {
  import_ok: "#5EEAD4",
  import_error: "#FF5147",
  report_received: "#EAF6F0",
  alert_sent: "#5EEAD4",
};

export function ActivityFeed({ items, onOpenIncident }: { items: ActivityItem[] | null; onOpenIncident?: (id: number) => void }) {
  const { t, lang } = usePrefs();
  return (
    <section aria-label={t(A.liveActivity)} className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span aria-hidden className="relative flex h-2 w-2">
          <span className="absolute inset-0 rounded-full bg-signal" />
        </span>
        <h2 className="text-sm font-semibold text-mist">{t(A.liveActivity)}</h2>
      </header>
      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        {items === null ? null : items.length === 0 ? (
          <p className="px-4 py-6 text-sm text-moss">{t(A.noActivity)}</p>
        ) : (
          <ol className="relative px-4 py-2">
            <span aria-hidden className="absolute bottom-3 left-[19px] top-3 w-px bg-line" />
            <AnimatePresence initial={false}>
              {items.map((a, i) => {
                const label = ACTIVITY_LABELS[a.kind] ?? { km: a.kind, en: a.kind };
                const clickable = a.incident_id !== null && onOpenIncident;
                const body = (
                  <>
                    <span
                      aria-hidden
                      className="relative z-10 mt-1.5 h-2 w-2 shrink-0 rounded-full border border-night"
                      style={{ background: DOT[a.kind] ?? "#94AEA4" }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-mist">{t(label)}</span>
                      {a.detail && <span className="block truncate text-xs text-moss">{a.detail}</span>}
                      <span className="block font-mono text-[11px] text-moss">
                        {ago(a.at, lang)}
                        {a.actor ? ` · ${a.actor}` : ""}
                        {a.incident_id ? ` · #${a.incident_id}` : ""}
                      </span>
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
                  >
                    {clickable ? (
                      <button
                        type="button"
                        onClick={() => onOpenIncident!(a.incident_id!)}
                        className="surface -mx-1 flex w-full gap-3 rounded-md px-1 py-2 text-left"
                      >
                        {body}
                      </button>
                    ) : (
                      <div className="flex gap-3 py-2">{body}</div>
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
