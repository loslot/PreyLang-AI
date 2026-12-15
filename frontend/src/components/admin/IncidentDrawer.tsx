"use client";

import { num } from "@/lib/format";
import dynamic from "next/dynamic";
import { motion } from "motion/react";
import { Flame, Trophy, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Incident } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import type { District } from "@/lib/places";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { SCORE_MEANING } from "@/lib/scoreLabels";
import { S, SATELLITE_NAMES } from "@/lib/strings";
import { riskStyle } from "@/components/ui/Risk";
import WhyThisScore from "@/components/WhyThisScore";
import { NasaFacts, RankBreakdown, WeatherFacts } from "@/components/manager/IncidentPanel";
import { placeName } from "@/components/manager/GoHereFirst";
import type { MapPadding } from "@/components/manager/MapView";
import { PriorityBadge, ScoreBadge, StatusBadge } from "./IncidentBadges";
import { Workflow } from "./Workflow";

// MapLibre loads only when a drawer opens.
const MapView = dynamic(() => import("@/components/manager/MapView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-raised" />,
});
const MINI_PADDING: MapPadding = { top: 12, bottom: 12, left: 12, right: 12 };

/** Elements marked with this attribute (incident rows) may be clicked without closing the drawer. */
export const KEEP_DRAWER_OPEN = "data-keep-drawer";

const SUB_CARD = "rounded-[14px] border border-edge bg-panel p-4";

interface Props {
  incident: Incident;
  ranked: boolean;
  place: District | null;
  onClose: () => void;
  onChanged: (i: Incident) => void;
}

/** Right-side incident drawer (440px) over a dim backdrop. Closes on X, Escape or a backdrop click. */
export function IncidentDrawer({ incident: i, ranked, place, onClose, onChanged }: Props) {
  const { t, reduceMotion } = usePrefs();
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // A new incident: bring the drawer back to the top.
  useEffect(() => {
    ref.current?.querySelector("[data-drawer-scroll]")?.scrollTo({ top: 0 });
  }, [i.id]);

  const hhmm = i.local_time.length > 10 ? i.local_time.slice(11, 16) : i.local_time;
  const risk = riskStyle(i.risk_level);
  const sats = i.satellites
    .split(",")
    .map((s) => SATELLITE_NAMES[s.trim()] ?? s.trim())
    .filter(Boolean)
    .join(", ");
  const facts: [string, React.ReactNode, boolean][] = [
    [t(A.incidentWord), `#${i.id}`, true],
    [t(A.detected), `${i.incident_date}, ${hhmm}`, true],
    [t(A.detectionsLabel), i.detection_count, true],
    [t(A.firePower), `${num(i.max_frp, 1)} MW`, true],
    [t(S.satellite), sats || "—", false],
    [t(A.teams), i.team_name ?? t(A.unassigned), false],
  ];

  return (
    <div className="fixed inset-0 z-50" {...{ [KEEP_DRAWER_OPEN]: "" }}>
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-[rgb(10_20_15/0.4)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />
      <motion.aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="incident-drawer-title"
        initial={reduceMotion ? { opacity: 0 } : { x: 40, opacity: 0 }}
        animate={reduceMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { x: 40, opacity: 0 }}
        transition={{ duration: DUR.panel, ease: EASE }}
        className="absolute inset-y-0 right-0 flex w-full flex-col border-l border-edge bg-panel sm:w-[440px]"
      >
        <header className="flex items-center gap-2.5 border-b border-edge px-5 py-4">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-warn-soft text-fire">
            <Flame className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="incident-drawer-title" className="truncate text-base font-semibold text-text">
              {place?.name ?? placeName(i, t)}
            </h2>
            <p className="truncate text-[13px] text-muted">
              {place ? placeName(i, t) : `${i.latitude.toFixed(3)}, ${i.longitude.toFixed(3)}`}
              {ranked && <span className="num"> · #{i.priority_rank}</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(S.close)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-edge bg-panel text-text transition-colors hover:bg-raised"
            autoFocus
          >
            <X aria-hidden className="h-[18px] w-[18px]" />
          </button>
        </header>

        <div data-drawer-scroll className="scroll-quiet flex-1 overflow-y-auto p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            <PriorityBadge score={i.priority_score} showLabel />
            <StatusBadge status={i.status} />
            <ScoreBadge level={i.risk_level} score={i.max_score} />
          </div>

          <div className="relative h-[180px] overflow-hidden rounded-[14px] border border-edge bg-raised">
            <MapView incidents={[i]} ranked={ranked} selectedId={i.id} onSelect={() => undefined} padding={MINI_PADDING} />
          </div>

          <dl className="my-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {facts.map(([k, v, mono]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className={`m-0 font-medium text-text ${mono ? "num" : ""}`}>{v}</dd>
              </div>
            ))}
          </dl>

          <Workflow incident={i} onChanged={onChanged} />

          {/* Fire prediction, with its exact meaning */}
          <section className={`${SUB_CARD} mt-5`}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[15px] font-semibold text-text">{t(S.chanceTomorrow)}</h3>
              <ScoreBadge level={i.risk_level} score={i.max_score} />
            </div>
            <p className="num mt-2 text-[26px] font-bold leading-tight" style={{ color: i.max_score === null ? "var(--color-muted)" : risk.color }}>
              {i.max_score === null ? t(S.noScore) : `${Math.round(i.max_score * 100)}%`}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{t(SCORE_MEANING)}</p>
          </section>

          <div className={`${SUB_CARD} mt-4`}>
            <WhyThisScore explanation={i.explanation} icon={<Trophy aria-hidden className="h-5 w-5 text-accent" />} />
          </div>
          {ranked && i.priority && <RankBreakdown incident={i} className={`${SUB_CARD} mt-4`} />}
          <NasaFacts incident={i} className={`${SUB_CARD} mt-4`} />
          <WeatherFacts incident={i} className={`${SUB_CARD} mt-4`} />
        </div>
      </motion.aside>
    </div>
  );
}
