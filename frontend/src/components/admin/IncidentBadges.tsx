"use client";

import { Ban, TriangleAlert } from "lucide-react";
import type { IncidentStatus, RiskLevel } from "@/lib/api";
import { statusLabel } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { riskStyle } from "@/components/ui/Risk";

const PILL = "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold leading-none";

/** Workflow status: green = new, blue = team assigned, orange = alert sent, violet = reviewing, grey = closed. */
const STATUS_COLOR: Record<IncidentStatus, string> = {
  new: "#16a34a",
  assigned: "#2563eb",
  alerted: "#ea580c",
  reviewing: "#7c3aed",
  closed: "#64748b",
};

function tint(color: string) {
  // Text is pulled toward the theme's text colour so pale hues (e.g. yellow) stay readable on white.
  return {
    color: `color-mix(in srgb, ${color} 72%, var(--color-text))`,
    background: `${color}1f`,
    boxShadow: `inset 0 0 0 1px ${color}33`,
  };
}

export function StatusBadge({ status, className = "" }: { status: IncidentStatus; className?: string }) {
  const { t } = usePrefs();
  const color = STATUS_COLOR[status] ?? STATUS_COLOR.closed;
  return (
    <span className={`${PILL} ${className}`} style={tint(color)}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {t(statusLabel(status))}
    </span>
  );
}

/** Priority tiers (0–100): red ≥ 75, orange ≥ 50, blue ≥ 25, green below. The number is always shown. */
export function priorityTier(score: number): { color: string; label: { km: string; en: string } } {
  if (score >= 75) return { color: "#dc2626", label: { km: "បន្ទាន់", en: "Urgent" } };
  if (score >= 50) return { color: "#ea580c", label: { km: "ខ្ពស់", en: "High" } };
  if (score >= 25) return { color: "#2563eb", label: { km: "មធ្យម", en: "Medium" } };
  return { color: "#16a34a", label: { km: "ទាប", en: "Low" } };
}

export function PriorityBadge({ score, showLabel = false }: { score: number; showLabel?: boolean }) {
  const { t } = usePrefs();
  const tier = priorityTier(score);
  return (
    <span className={`${PILL} min-w-[4.25rem] justify-center rounded-lg px-3 py-1.5 font-mono text-sm`} style={tint(tier.color)} title={t(tier.label)}>
      <TriangleAlert aria-hidden className="h-4 w-4" strokeWidth={2.4} style={{ color: tier.color }} fill={tier.color} stroke="white" />
      {Math.round(score)}
      {showLabel ? (
        <span className="font-sans font-semibold">· {t(tier.label)}</span>
      ) : (
        <span className="sr-only"> ({t(tier.label)})</span>
      )}
    </span>
  );
}

/** Chance of fire tomorrow: risk word + percent, or a quiet grey "No score". */
export function ScoreBadge({ level, score }: { level: RiskLevel | null; score: number | null }) {
  const { t } = usePrefs();
  const s = riskStyle(level);
  const Icon = s.Icon;
  if (score === null || level === null) {
    return (
      <span className={`${PILL} border border-edge bg-raised/60 px-3 py-1.5 font-medium text-muted`}>
        <Ban aria-hidden className="h-3.5 w-3.5" />
        {t(s.label)}
      </span>
    );
  }
  return (
    <span className={PILL} style={tint(s.color)}>
      <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2.4} />
      {t(s.label)}
      <span className="font-mono">{Math.round(score * 100)}%</span>
    </span>
  );
}
