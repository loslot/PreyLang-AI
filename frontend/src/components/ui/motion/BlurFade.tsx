"use client";

import { motion } from "motion/react";
import { DUR, EASE, usePrefs } from "@/lib/prefs";

/**
 * Blur-fade text/block reveal (inspired by Magic UI BlurFade, MIT license).
 * Animates opacity and transform only when reduced motion is off.
 */
export function BlurFade({
  children,
  delay = 0,
  yOffset = 8,
  className = "",
  as = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  yOffset?: number;
  className?: string;
  /** Render as a list item when used directly inside <ul>/<ol>. */
  as?: "div" | "li";
}) {
  const { reduceMotion } = usePrefs();
  if (reduceMotion) {
    return as === "li" ? <li className={className}>{children}</li> : <div className={className}>{children}</div>;
  }
  const M = as === "li" ? motion.li : motion.div;
  return (
    <M
      className={className}
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: DUR.page, delay, ease: EASE }}
    >
      {children}
    </M>
  );
}
