"use client";

import { motion } from "motion/react";
import { usePrefs } from "@/lib/prefs";

/**
 * Subtle animated observatory dot grid for the landing hero only (inspired by Magic UI DotPattern, MIT license).
 * Animates opacity only, pointer-events-none, disabled when reduced motion is on.
 */
export function DotPattern({ className = "" }: { className?: string }) {
  const { reduceMotion } = usePrefs();
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <motion.div
        className="absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(circle, rgba(125, 211, 252, 0.22) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
          maskImage: "radial-gradient(ellipse 75% 65% at 50% 45%, #000 10%, transparent 80%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 65% at 50% 45%, #000 10%, transparent 80%)",
        }}
        animate={reduceMotion ? undefined : { opacity: [0.35, 0.55, 0.35] }}
        transition={reduceMotion ? undefined : { duration: 7, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}
