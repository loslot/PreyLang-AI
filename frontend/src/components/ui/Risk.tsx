"use client";

import { CircleAlert, CircleDashed, CircleDot, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import type { RiskLevel } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";

interface RiskStyle {
  /** A CSS colour (theme variable), for text, borders and fills. Fire colours are only for fire / risk. */
  color: string;
  label: BiLabel;
  Icon: LucideIcon;
}

/** Risk is always shown as colour + icon shape + word (never colour alone). */
export const RISK: Record<RiskLevel | "NONE", RiskStyle> = {
  CRITICAL: { color: "var(--color-fire-critical)", label: { km: "ធ្ងន់ធ្ងរ", en: "Critical" }, Icon: OctagonAlert },
  HIGH: { color: "var(--color-fire-high)", label: { km: "ខ្ពស់", en: "High" }, Icon: TriangleAlert },
  MEDIUM: { color: "var(--color-fire-medium)", label: { km: "មធ្យម", en: "Medium" }, Icon: CircleAlert },
  LOW: { color: "var(--color-fire-low)", label: { km: "ទាប", en: "Low" }, Icon: CircleDot },
  NONE: { color: "var(--color-muted)", label: { km: "គ្មានពិន្ទុ", en: "No score" }, Icon: CircleDashed },
};

export function riskStyle(level: RiskLevel | null | undefined): RiskStyle {
  return RISK[level ?? "NONE"];
}

/** Soft fire tint behind a risk chip. */
export function riskTint(color: string): React.CSSProperties {
  return { color, background: `color-mix(in srgb, ${color} 14%, var(--color-panel))` };
}

/** Risk chip: triangle + optional number + word, e.g. "44 · Medium". */
export function RiskBadge({ level, size = "sm", score }: { level: RiskLevel | null; size?: "sm" | "md"; score?: number }) {
  const { t } = usePrefs();
  const s = riskStyle(level);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full font-medium ${
        size === "md" ? "px-3 py-1 text-sm" : "px-[9px] py-0.5 text-[13px]"
      }`}
      style={level ? riskTint(s.color) : { color: s.color, boxShadow: "inset 0 0 0 1px var(--color-edge)" }}
    >
      <TriangleAlert aria-hidden className={size === "md" ? "h-4 w-4" : "h-[13px] w-[13px]"} strokeWidth={2} />
      {score !== undefined && <span className="num">{Math.round(score)}</span>}
      {score !== undefined && <span aria-hidden>·</span>}
      <span>{t(s.label)}</span>
    </span>
  );
}
