"use client";

import { motion } from "motion/react";
import { usePrefs } from "@/lib/prefs";

/**
 * Subtle rotating border beam on the primary CTA (inspired by Magic UI BorderBeam, MIT license).
 * Uses transform rotation inside an overflow-hidden mask; pointer-events-none; respects reduced motion.
 */
export function BorderBeam({ duration = 6 }: { duration?: number }) {
  const { reduceMotion } = usePrefs();
  if (reduceMotion) return null;
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] p-[1px]"
      style={{
        WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
        WebkitMaskComposite: "xor",
        maskComposite: "exclude",
      }}
    >
      <motion.span
        className="absolute left-1/2 top-1/2 aspect-square w-[220%] -translate-x-1/2 -translate-y-1/2"
        style={{
          background: "conic-gradient(from 0deg, transparent 0deg, transparent 280deg, #7DD3FC 330deg, #F2F4F7 348deg, transparent 360deg)",
        }}
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration, ease: "linear" }}
      />
    </span>
  );
}
