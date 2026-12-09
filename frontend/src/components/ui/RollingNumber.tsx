"use client";

import { motion } from "motion/react";
import { EASE, usePrefs } from "@/lib/prefs";

const DIGITS = "0123456789";

/**
 * A number whose digits roll into place (transform only). null -> "—" (no data), never 0.
 * Screen readers get the plain value.
 */
export function RollingNumber({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  const { reduceMotion } = usePrefs();
  if (value === null || value === undefined) {
    return <span className={`font-mono tabular ${className}`}>—</span>;
  }
  const text = value.toLocaleString("en-US");
  return (
    <span className={`inline-flex font-mono tabular leading-none ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex overflow-hidden" style={{ height: "1em" }}>
        {text.split("").map((ch, i) => {
          const d = DIGITS.indexOf(ch);
          if (d < 0) return <span key={`s${i}`}>{ch}</span>;
          return (
            <span key={`${text.length - i}`} className="relative inline-block" style={{ width: "0.62em", height: "1em" }}>
              <motion.span
                className="absolute left-0 top-0 flex flex-col"
                initial={reduceMotion ? false : { y: "0em" }}
                animate={{ y: `${-d}em` }}
                transition={{ duration: reduceMotion ? 0 : 0.4, ease: EASE, delay: reduceMotion ? 0 : i * 0.03 }}
              >
                {DIGITS.split("").map((n) => (
                  <span key={n} style={{ height: "1em", lineHeight: "1em" }}>
                    {n}
                  </span>
                ))}
              </motion.span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
