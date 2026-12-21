"use client";

import { Ban, Flame, TriangleAlert, type LucideIcon } from "lucide-react";
import type { IncidentStatus, RiskLevel } from "@/lib/api";
import { statusLabel } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { riskStyle, riskTint } from "@/components/ui/Risk";
import { Chip, type ChipVariant } from "./ui";

/** Workflow status chips: new = green, team assigned = teal, alert sent = indigo, reviewing = amber, closed = grey. */
const STATUS_VARIANT: Record<IncidentStatus, ChipVariant> = {
  new: "new",
  assigned: "team",
  alerted: "sent",
  reviewing: "reviewing",
  closed: "closed",
};

export function StatusBadge({ status, className = "" }: { status: IncidentStatus; className?: string }) {
  const { t } = usePrefs();
  return (
    <Chip variant={STATUS_VARIANT[status] ?? "closed"} className={className}>
      {t(statusLabel(status))}
    </Chip>
  );
}

/** Priority tiers (0–100) mapped onto the fire scale. The number is always shown. */
export function priorityTier(score: number): { color: string; label: { km: string; en: string } } {
  if (score >= 75) return { color: "var(--color-fire-critical)", label: { km: "បន្ទាន់", en: "Urgent" } };
  if (score >= 50) return { color: "var(--color-fire-high)", label: { km: "ខ្ពស់", en: "High" } };
  if (score >= 25) return { color: "var(--color-fire-medium)", label: { km: "មធ្យម", en: "Medium" } };
  return { color: "var(--color-fire-low)", label: { km: "ទាប", en: "Low" } };
}

/** "▲ 44 · Medium" */
export function PriorityBadge({ score, showLabel = false, sep = "·" }: { score: number; showLabel?: boolean; sep?: string }) {
  const { t } = usePrefs();
  const tier = priorityTier(score);
  const Icon = score >= 75 ? Flame : TriangleAlert; // flame for Urgent, warning triangle below
  return (
    <span
      className="inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-0.5 text-[14px] font-medium"
      style={riskTint(tier.color)}
      title={t(tier.label)}
    >
      <Icon aria-hidden className="h-[13px] w-[13px]" strokeWidth={2} />
      <span className="num">{Math.round(score)}</span>
      {showLabel ? (
        <>
          <span aria-hidden>{sep}</span>
          <span>{t(tier.label)}</span>
        </>
      ) : (
        <span className="sr-only"> ({t(tier.label)})</span>
      )}
    </span>
  );
}

/** Chance of fire tomorrow: risk word + percent, or a quiet outlined "No score". */
export function ScoreBadge({ level, score, icon }: { level: RiskLevel | null; score: number | null; icon?: LucideIcon }) {
  const { t } = usePrefs();
  const s = riskStyle(level);
  if (score === null || level === null) {
    return (
      <Chip variant="none" icon={Ban}>
        {t(s.label)}
      </Chip>
    );
  }
  const Icon = icon ?? s.Icon;
  return (
    <span className="inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-0.5 text-[14px] font-medium" style={riskTint(s.color)}>
      <Icon aria-hidden className="h-[13px] w-[13px]" strokeWidth={2} />
      {t(s.label)}
      <span className="num">{Math.round(score * 100)}%</span>
    </span>
  );
}
