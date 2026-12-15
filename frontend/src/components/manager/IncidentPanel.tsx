"use client";

import { num } from "@/lib/format";
import { motion } from "motion/react";
import { ArrowUp, Check, Copy, X } from "lucide-react";
import { useState } from "react";
import type { Incident } from "@/lib/api";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { SCORE_MEANING } from "@/lib/scoreLabels";
import { PRIORITY_PART_LABELS, S, SATELLITE_NAMES } from "@/lib/strings";
import { PART_COLORS } from "@/components/ui/ReasonBar";
import { RiskBadge, riskStyle } from "@/components/ui/Risk";
import WhyThisScore from "@/components/WhyThisScore";
import { detectionsWord, placeName } from "./GoHereFirst";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-edge/60 py-2 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right text-text">{children}</dd>
    </div>
  );
}

function Num({ children }: { children: React.ReactNode }) {
  return <span className="num">{children}</span>;
}

interface Props {
  incident: Incident;
  ranked: boolean;
  mobile: boolean;
  onClose: () => void;
  /** Admin workflow controls, shown under the score. */
  actions?: React.ReactNode;
  className?: string;
}

/** Why ranked here: the priority formula, part by part (needs incident.priority). */
export function RankBreakdown({ incident: i, className = "mt-5" }: { incident: Incident; className?: string }) {
  const { t } = usePrefs();
  if (!i.priority) return null;
  return (
    <section className={className}>
      <h3 className="flex items-baseline justify-between text-base font-semibold text-text">
        {t(S.whyRanked)}
        <span className="font-mono text-muted">
          <span className="text-text">{Math.round(i.priority.total)}</span>/100
        </span>
      </h3>
      <ul className="mt-2 flex flex-col gap-2.5">
        {i.priority.parts.map((p, idx) => {
          const max = { model_score: 50, protected_area: 20, fire_power: 15, detections: 15 }[p.key];
          return (
            <li key={p.key}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-text">{t(PRIORITY_PART_LABELS[p.key])}</span>
                <span className="font-mono text-muted">
                  {p.available ? p.points.toFixed(1) : "—"} / {max}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg">
                <motion.div
                  className="h-full origin-left rounded-full"
                  style={{ width: `${(p.points / max) * 100}%`, background: PART_COLORS[p.key] }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.6, ease: EASE, delay: 0.1 + idx * 0.06 }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-muted">{t(S.formulaNote)}</p>
    </section>
  );
}

/** What NASA saw: time, detections, fire power, satellite, copyable coordinates. */
export function NasaFacts({ incident: i, className = "mt-5" }: { incident: Incident; className?: string }) {
  const { t } = usePrefs();
  const [copied, setCopied] = useState(false);
  const coords = `${i.latitude.toFixed(5)}, ${i.longitude.toFixed(5)}`;
  const sats = i.satellites
    .split(",")
    .map((s) => SATELLITE_NAMES[s.trim()] ?? s.trim())
    .filter(Boolean)
    .join(", ");

  async function copy() {
    try {
      await navigator.clipboard.writeText(coords);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }
  return (
    <section className={className}>
      <h3 className="text-base font-semibold text-text">{t(S.whatNasaSaw)}</h3>
      <dl className="mt-1">
      <Row label={t(S.localTime)}>
        <Num>{i.local_time}</Num>
      </Row>
      <Row label={t(S.detections)}>
        <Num>{num(i.detection_count)}</Num>
      </Row>
      <Row label={t(S.strongestFire)}>
        <Num>{num(i.max_frp, 1)} MW</Num>
      </Row>
      <Row label={t(S.satellite)}>{sats || "—"}</Row>
      <Row label={t(S.coordinates)}>
        <span className="inline-flex items-center gap-1">
          <Num>{coords}</Num>
          <button
            type="button"
            onClick={copy}
            className="surface grid h-9 w-9 place-items-center rounded-md text-muted"
            aria-label={copied ? t(S.copied) : t(S.copy)}
          >
            {copied ? <Check aria-hidden className="h-4 w-4 text-accent" /> : <Copy aria-hidden className="h-4 w-4" />}
          </button>
        </span>
      </Row>
      </dl>
    </section>
  );
}

/** Weather on the day of the fire (Open-Meteo). */
export function WeatherFacts({ incident: i, className = "mt-5" }: { incident: Incident; className?: string }) {
  const { t } = usePrefs();
  const w = i.weather;
  return (
    <section className={className}>
      <h3 className="text-base font-semibold text-text">{t(S.weatherThatDay)}</h3>
      {w ? (
      <>
        <dl className="mt-1">
          <Row label={t(S.temperature)}>
            <Num>{w.temp_max_c !== null ? `${w.temp_max_c.toFixed(1)} °C` : "—"}</Num>
          </Row>
          <Row label={t(S.wind)}>
            <span className="inline-flex items-center gap-2">
              <Num>{w.wind_speed_kmh !== null ? `${w.wind_speed_kmh.toFixed(1)} km/h` : "—"}</Num>
              {i.wind_toward_deg !== null && (
                <span className="inline-flex items-center gap-1 text-muted">
                  {t(S.windToward)}
                  <ArrowUp
                    aria-hidden
                    className="h-4 w-4 text-text"
                    style={{ transform: `rotate(${i.wind_toward_deg}deg)` }}
                  />
                  <Num>{Math.round(i.wind_toward_deg)}°</Num>
                </span>
              )}
            </span>
          </Row>
          <Row label={t(S.rain)}>
            <Num>{w.precip_mm !== null ? `${w.precip_mm.toFixed(1)} mm` : "—"}</Num>
          </Row>
          <Row label={t(S.soil)}>
            <Num>{w.soil_moisture !== null ? `${w.soil_moisture.toFixed(3)} m³/m³` : "—"}</Num>
          </Row>
        </dl>
        <p className="mt-2 text-sm text-muted">
          {t(S.windNote)}. {t(S.weatherSource)}: Open-Meteo
        </p>
      </>
      ) : (
      <p className="mt-2 text-muted">{t(S.noDataDay)}</p>
      )}
    </section>
  );
}

const DEFAULT_PLACE =
  "absolute inset-x-0 bottom-0 top-[34vh] z-20 md:inset-x-auto md:right-0 md:top-0 md:bottom-[92px] md:w-[400px]";

export function IncidentPanel({ incident: i, ranked, mobile, onClose, actions, className = DEFAULT_PLACE }: Props) {
  const { t } = usePrefs();

  return (
    <motion.aside
      key="panel"
      aria-label={t(S.incidentDetails)}
      initial={mobile ? { y: "100%" } : { x: 32, opacity: 0 }}
      animate={mobile ? { y: 0 } : { x: 0, opacity: 1 }}
      exit={mobile ? { y: "100%" } : { x: 32, opacity: 0 }}
      transition={{ duration: DUR.panel, ease: EASE }}
      className={`${className} flex flex-col border-t border-edge bg-panel md:border-l md:border-t-0`}
    >
      <header className="flex items-start gap-3 border-b border-edge px-4 py-3">
        {ranked && (
          <span className="mt-0.5 rounded-md bg-text px-2 font-mono text-lg font-medium text-bg">
            {i.priority_rank}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-text">{placeName(i, t)}</h2>
          <p className="text-sm text-muted">
            <Num>{i.local_time}</Num> · <Num>{num(i.detection_count)}</Num> {detectionsWord(i.detection_count, t)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(S.close)}
          className="surface -mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted"
          autoFocus
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
      </header>

      <div className="scroll-quiet flex-1 overflow-y-auto px-4 py-4">
        {/* The score, with its exact meaning */}
        <section className="rounded-lg border border-edge bg-bg p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted">{t(S.chanceTomorrow)}</span>
            <RiskBadge level={i.risk_level} size="md" />
          </div>
          <p className="mt-1 font-mono text-3xl font-medium" style={{ color: riskStyle(i.risk_level).color }}>
            {i.max_score === null ? t(S.noScore) : `${Math.round(i.max_score * 100)}%`}
          </p>
          <p className="mt-1 text-sm text-muted">{t(SCORE_MEANING)}</p>
        </section>

        {actions}

        {ranked && <RankBreakdown incident={i} />}

        <div className="mt-5">
          <WhyThisScore explanation={i.explanation} />
        </div>

        <NasaFacts incident={i} />

        <WeatherFacts incident={i} />
      </div>
    </motion.aside>
  );
}
