"use client";

import { motion } from "motion/react";
import { CalendarDays, CircleHelp, Clock3, MapPin, TriangleAlert, Trophy, Users, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Incident } from "@/lib/api";
import type { District } from "@/lib/places";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { SCORE_MEANING } from "@/lib/scoreLabels";
import { S } from "@/lib/strings";
import { riskStyle } from "@/components/ui/Risk";
import WhyThisScore from "@/components/WhyThisScore";
import { NasaFacts, RankBreakdown, WeatherFacts } from "@/components/manager/IncidentPanel";
import { detectionsWord, placeName } from "@/components/manager/GoHereFirst";
import { PriorityBadge, ScoreBadge, priorityTier } from "./IncidentBadges";
import { Workflow } from "./Workflow";

/** Elements marked with this attribute (incident rows) may be clicked without closing the drawer. */
export const KEEP_DRAWER_OPEN = "data-keep-drawer";

const CARD = "rounded-2xl border border-edge bg-panel p-5 shadow-[var(--shadow-card)]";

interface Props {
  incident: Incident;
  ranked: boolean;
  place: District | null;
  onClose: () => void;
  onChanged: (i: Incident) => void;
}

/**
 * Right-side incident detail drawer. Non-modal: the table stays visible and clickable,
 * so picking another row swaps the drawer's content. Closes on X, Escape, or a click elsewhere.
 */
export function IncidentDrawer({ incident: i, ranked, place, onClose, onChanged }: Props) {
  const { t, reduceMotion } = usePrefs();
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) closeRef.current();
    };
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || !el.isConnected) return;
      if (ref.current?.contains(el) || el.closest(`[${KEEP_DRAWER_OPEN}]`)) return;
      closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);

  // A new incident: bring the drawer back to the top.
  useEffect(() => {
    ref.current?.querySelector("[data-drawer-scroll]")?.scrollTo({ top: 0 });
  }, [i.id]);

  const hhmm = i.local_time.length > 10 ? i.local_time.slice(11, 16) : i.local_time;
  const risk = riskStyle(i.risk_level);
  const tier = priorityTier(i.priority_score);

  return (
    <>
      {/* Phones: a dim layer behind the full-screen sheet */}
      <motion.div
        aria-hidden
        className="fixed inset-0 z-40 bg-[#0f172a]/40 md:hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.aside
        ref={ref}
        role="dialog"
        aria-modal="false"
        aria-labelledby="incident-drawer-title"
        initial={reduceMotion ? { opacity: 0 } : { x: "100%" }}
        animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { x: "100%" }}
        transition={{ duration: DUR.panel + 0.04, ease: EASE }}
        className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-panel shadow-[-24px_0_48px_-24px_rgb(15_23_42/0.35)] sm:w-[min(560px,92vw)] sm:rounded-l-2xl sm:border-l sm:border-edge"
      >
        <header className="flex items-start gap-4 px-6 pb-4 pt-6">
          <span
            aria-hidden
            className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl"
            style={{ background: `${tier.color}1f` }}
            title={ranked ? `#${i.priority_rank}` : undefined}
          >
            <TriangleAlert className="h-8 w-8" fill={tier.color} stroke="white" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="incident-drawer-title" className="text-xl font-bold leading-snug text-text">
              {placeName(i, t)}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
              <span className="inline-flex items-center gap-1">
                <CalendarDays aria-hidden className="h-3.5 w-3.5" />
                <span>{i.incident_date}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock3 aria-hidden className="h-3.5 w-3.5" />
                <span>{hhmm}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Users aria-hidden className="h-3.5 w-3.5" fill="currentColor" />
                <span>{i.detection_count}</span> {detectionsWord(i.detection_count, t)}
              </span>
              {ranked && <span className="font-medium text-text">#{i.priority_rank}</span>}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <PriorityBadge score={i.priority_score} showLabel />
              {place && (
                <p className="inline-flex items-center gap-1 text-sm text-muted">
                  <MapPin aria-hidden className="h-3.5 w-3.5" /> {place.name}, {place.province}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(S.close)}
            className="surface -mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-text hover:bg-raised"
            autoFocus
          >
            <X aria-hidden className="h-6 w-6" strokeWidth={2.2} />
          </button>
        </header>

        <div data-drawer-scroll className="scroll-quiet flex-1 overflow-y-auto px-6 pb-6 pt-1">
          {/* Fire prediction */}
          <section className="rounded-2xl bg-[#ef4444]/[0.08] p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-1.5 text-base font-semibold text-text">
                {t(S.chanceTomorrow)}
                <CircleHelp aria-hidden className="h-4 w-4 text-muted" />
              </h3>
              <ScoreBadge level={i.risk_level} score={i.max_score} />
            </div>
            <p
              className="mt-3 text-3xl font-bold tracking-tight"
              style={{ color: i.max_score === null ? "#dc2626" : risk.color }}
            >
              {i.max_score === null ? t(S.noScore) : `${Math.round(i.max_score * 100)}%`}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t(SCORE_MEANING)}</p>
          </section>

          <Workflow incident={i} onChanged={onChanged} />

          <div className={`${CARD} mt-5`}>
            <WhyThisScore explanation={i.explanation} icon={<Trophy aria-hidden className="h-5 w-5 text-[#f59e0b]" fill="currentColor" />} />
          </div>

          {ranked && i.priority && <RankBreakdown incident={i} className={`${CARD} mt-5`} />}
          <NasaFacts incident={i} className={`${CARD} mt-5`} />
          <WeatherFacts incident={i} className={`${CARD} mt-5`} />
        </div>
      </motion.aside>
    </>
  );
}
