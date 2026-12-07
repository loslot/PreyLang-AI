"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Flame,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import type { Hotspot, RiskLevel } from "@/lib/api";
import WhyThisScore from "@/components/WhyThisScore";
import { SCORE_MEANING, UNAVAILABLE, fmt, scoreStatusLabel } from "@/lib/scoreLabels";

interface HotspotDrawerProps {
  hotspot: Hotspot | null;
  isRegenerating: boolean;
  onClose: () => void;
  onRegenerateAdvisory: (hotspotId: number) => void;
}

const BADGE_CLASSES: Record<RiskLevel, string> = {
  LOW: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  MEDIUM: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  HIGH: "bg-orange-500/15 text-orange-300 border-orange-500/40",
  CRITICAL: "bg-red-500/15 text-red-300 border-red-500/40",
};

const BAR_COLORS: Record<RiskLevel, string> = {
  LOW: "bg-emerald-500",
  MEDIUM: "bg-amber-500",
  HIGH: "bg-orange-500",
  CRITICAL: "bg-red-500",
};

export default function HotspotDrawer({
  hotspot,
  isRegenerating,
  onClose,
  onRegenerateAdvisory,
}: HotspotDrawerProps) {
  if (!hotspot) return null;

  const hasScore = hotspot.risk_score !== null && hotspot.risk_level !== null;
  const pct = hasScore ? Math.round((hotspot.risk_score as number) * 100) : null;
  const badgeClass = hotspot.risk_level
    ? BADGE_CLASSES[hotspot.risk_level]
    : "bg-slate-800 text-slate-300 border-slate-600";
  const barColor = hotspot.risk_level ? BAR_COLORS[hotspot.risk_level] : "bg-slate-600";
  const status = scoreStatusLabel(hotspot.score_status);
  const w = hotspot.weather;

  return (
    <aside className="fixed inset-y-0 right-0 z-[1000] flex w-full max-w-md flex-col border-l border-slate-800 bg-slate-950/95 shadow-2xl backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-start justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {hotspot.risk_level ?? `${status.km} · ${status.en}`}
            </span>
            <span className="text-xs text-slate-400">ID #{hotspot.id}</span>
          </div>
          <h2 className="mt-2 text-base font-semibold text-white">
            {hotspot.protected_area_name || "Outside protected areas"}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-amber-400" />
            {hotspot.latitude.toFixed(4)}°N, {hotspot.longitude.toFixed(4)}°E • {hotspot.acq_date}{" "}
            ({hotspot.acq_time})
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          aria-label="Close hotspot details"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* ML Probability Bar */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-300">
              {SCORE_MEANING.km}
              <span className="block text-xs font-normal text-slate-400">{SCORE_MEANING.en}</span>
            </span>
            <span className="text-lg font-bold text-white">
              {pct !== null ? `${pct}%` : UNAVAILABLE.en}
            </span>
          </div>
          {pct !== null ? (
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-400">
              {status.km} · {status.en}
            </p>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg bg-slate-950/70 p-2">
              <div className="text-slate-400">FRP</div>
              <div className="mt-0.5 font-semibold text-amber-300">{hotspot.frp.toFixed(1)} MW</div>
            </div>
            <div className="rounded-lg bg-slate-950/70 p-2">
              <div className="text-slate-400">Bright TI4</div>
              <div className="mt-0.5 font-semibold text-slate-100">
                {hotspot.bright_ti4.toFixed(1)} K
              </div>
            </div>
            <div className="rounded-lg bg-slate-950/70 p-2">
              <div className="text-slate-400">Confidence</div>
              <div className="mt-0.5 font-semibold capitalize text-slate-100">
                {hotspot.confidence} ({hotspot.daynight})
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <WhyThisScore explanation={hotspot.score_explanation} />
        </div>

        {/* Weather Telemetry */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Flame className="h-4 w-4 text-orange-400" />
            Open-Meteo weather that day
          </h3>
          {w ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex items-center gap-2.5 rounded-lg bg-slate-950/70 p-2.5">
                <Thermometer className="h-4 w-4 text-rose-400" />
                <div>
                  <div className="text-slate-400">Max Temp</div>
                  <div className="font-semibold text-white">
                    {fmt(w.temp_max_c, 1, " °C")}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg bg-slate-950/70 p-2.5">
                <Wind className="h-4 w-4 text-sky-400" />
                <div>
                  <div className="text-slate-400">Wind Speed</div>
                  <div className="font-semibold text-white">
                    {fmt(w.wind_speed_kmh, 1, " km/h")}
                    {w.wind_direction_deg !== null && ` (from ${w.wind_direction_deg.toFixed(0)}°)`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg bg-slate-950/70 p-2.5">
                <Droplets className="h-4 w-4 text-cyan-400" />
                <div>
                  <div className="text-slate-400">Soil Moisture</div>
                  <div className="font-semibold text-white">
                    {fmt(w.soil_moisture, 3, " m³/m³")}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg bg-slate-950/70 p-2.5">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                <div>
                  <div className="text-slate-400">Dry Heat Index</div>
                  <div className="font-semibold text-white">
                    {w.dry_heat_index !== null ? `${Math.round(w.dry_heat_index * 100)} / 100` : UNAVAILABLE.en}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              {UNAVAILABLE.km} · Weather unavailable for this area and day.
            </p>
          )}
        </div>

        {/* Gemini Khmer Advisory */}
        <div className="rounded-xl border border-amber-500/30 bg-gradient-to-b from-amber-500/10 to-slate-900/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-amber-200">
              ការព្រមានជាភាសាខ្មែរ (Khmer AI Alert)
            </h3>
            <button
              onClick={() => onRegenerateAdvisory(hotspot.id)}
              disabled={isRegenerating || !hasScore}
              title={hasScore ? "Admin key required" : "No model score: alert cannot be created"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/20 px-2.5 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-amber-500/30 disabled:opacity-50"
            >
              {isRegenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              New alert draft (admin)
            </button>
          </div>

          {hotspot.latest_advisory ? (
            <div className="mt-3 space-y-3">
              <p className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-sm leading-relaxed text-slate-100">
                {hotspot.latest_advisory.alert_khmer}
              </p>

              <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3 text-xs leading-relaxed text-slate-300">
                <span className="font-semibold text-slate-200">English Summary: </span>
                {hotspot.latest_advisory.alert_english}
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-200/90">
                  វិធានការណែនាំ (Recommended Actions)
                </div>
                <ul className="space-y-2">
                  {hotspot.latest_advisory.recommended_actions_khmer.map((action, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-lg bg-slate-950/70 px-3 py-2 text-xs leading-relaxed text-slate-200"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{action}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="text-[11px] text-slate-400">
                Written by:{" "}
                <code className="text-slate-300">
                  {hotspot.latest_advisory.model_used.startsWith("template")
                    ? `template (${hotspot.latest_advisory.model_used})`
                    : `Gemini (${hotspot.latest_advisory.model_used})`}
                </code>
              </div>
            </div>
          ) : (
            <div className="mt-3 rounded-lg border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
              {hasScore
                ? "No alert draft yet. An admin can create one."
                : "No alert: this detection has no model score."}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
