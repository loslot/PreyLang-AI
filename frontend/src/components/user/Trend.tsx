"use client";

import { motion } from "motion/react";
import { EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";

/** 7 small bars; a day without NASA data is hatched, never drawn as zero. */
export function Trend({ values, days }: { values: (number | null)[]; days: string[] }) {
  const { t, lang } = usePrefs();
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const label = values
    .map((v, i) => `${days[i] ? formatDay(days[i], lang, "tiny") : ""}: ${v === null ? t(S.noDataDay) : v}`)
    .join(", ");
  return (
    <span role="img" aria-label={label} className="flex h-8 w-32 items-end gap-1">
      {values.map((v, i) => (
        <motion.span
          key={i}
          className={`flex-1 origin-bottom rounded-t-sm ${v === null ? "no-data-hatch opacity-60" : ""}`}
          style={{ height: v === null ? "100%" : `${Math.max(8, (v / max) * 100)}%`, background: v === null ? undefined : v > 0 ? "var(--color-secondary)" : "var(--color-edge)" }}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.4, ease: EASE, delay: i * 0.03 }}
        />
      ))}
    </span>
  );
}
