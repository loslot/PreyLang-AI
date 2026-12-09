"use client";

import { motion } from "motion/react";
import type { Priority } from "@/lib/api";
import { EASE } from "@/lib/prefs";

/** Neutral forest shades for the four parts of the priority formula (never risk colours). */
export const PART_COLORS: Record<string, string> = {
  model_score: "#EAF3EC",
  protected_area: "#A8E6A1",
  fire_power: "#9DB5A6",
  detections: "#4F7A66",
};

const ORDER = ["model_score", "protected_area", "fire_power", "detections"] as const;

/**
 * One stacked bar out of 100 showing how each formula part adds to the priority.
 * Grows in with transform (scaleX) only.
 */
export function ReasonBar({ priority, delay = 0, height = 6 }: { priority: Priority | null; delay?: number; height?: number }) {
  if (!priority) return null;
  const parts = ORDER.map((key) => priority.parts.find((p) => p.key === key)).filter(Boolean);
  return (
    <div
      aria-hidden
      className="flex w-full overflow-hidden rounded-full bg-night"
      style={{ height }}
    >
      <motion.div
        className="flex h-full origin-left"
        style={{ width: `${Math.min(100, priority.total)}%` }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.6, ease: EASE, delay }}
      >
        {parts.map((p) =>
          p && p.points > 0 ? (
            <div
              key={p.key}
              className="h-full"
              style={{ width: `${(p.points / priority.total) * 100}%`, background: PART_COLORS[p.key] }}
            />
          ) : null,
        )}
      </motion.div>
    </div>
  );
}
