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
}: {
  children: React.ReactNode;
  delay?: number;
  yOffset?: number;
  className?: string;
}) {
  const { reduceMotion } = usePrefs();
  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: DUR.page, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}
