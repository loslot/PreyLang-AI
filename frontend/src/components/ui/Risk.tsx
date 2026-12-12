"use client";

import { CircleAlert, CircleDashed, CircleDot, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import type { RiskLevel } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";

interface RiskStyle {
  color: string;
  label: BiLabel;
  Icon: LucideIcon;
}

/** Risk is always shown as colour + icon shape + word (never colour alone). */
export const RISK: Record<RiskLevel | "NONE", RiskStyle> = {
  CRITICAL: { color: "#EF4444", label: { km: "ធ្ងន់ធ្ងរ", en: "Critical" }, Icon: OctagonAlert },
  HIGH: { color: "#F97316", label: { km: "ខ្ពស់", en: "High" }, Icon: TriangleAlert },
  MEDIUM: { color: "#FB923C", label: { km: "មធ្យម", en: "Medium" }, Icon: CircleAlert },
  LOW: { color: "#FCD34D", label: { km: "ទាប", en: "Low" }, Icon: CircleDot },
  NONE: { color: "#A3ADBA", label: { km: "គ្មានពិន្ទុ", en: "No score" }, Icon: CircleDashed },
};

export function riskStyle(level: RiskLevel | null | undefined): RiskStyle {
  return RISK[level ?? "NONE"];
}

export function RiskBadge({ level, size = "sm" }: { level: RiskLevel | null; size?: "sm" | "md" }) {
  const { t } = usePrefs();
  const s = riskStyle(level);
  const Icon = s.Icon;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 font-medium ${
        size === "md" ? "py-1 text-base" : "py-0.5 text-sm"
      }`}
      style={{ borderColor: `${s.color}66`, color: s.color }}
    >
      <Icon aria-hidden className={size === "md" ? "h-4.5 w-4.5" : "h-4 w-4"} strokeWidth={2.2} />
      <span>{t(s.label)}</span>
    </span>
  );
}
