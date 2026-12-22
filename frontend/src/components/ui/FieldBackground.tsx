"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePrefs } from "@/lib/prefs";

const Antigravity = dynamic(() => import("@/components/ui/antigravity/Antigravity"), { ssr: false });

// Greens only: warm colours on this site always mean fire (see globals.css).
const DARK = ["#3DBB7E", "#7BD3A5", "#2F8F83"];
const LIGHT = ["#17603C", "#4C9A6E", "#2F8F83"];

/**
 * Calm drifting particles behind the page. Decoration only: it never takes clicks, and it is not
 * loaded on phones (cards fill the width there, so it would only use battery) or with reduced motion.
 * The parents must have no background of their own; the page colour comes from <html>.
 *
 * fixed: stays behind the whole page. Otherwise it fills the nearest `relative` parent and
 * stops drawing while that parent is off screen.
 */
export function FieldBackground({ fixed = false }: { fixed?: boolean }) {
  const { theme, reduceMotion } = usePrefs();
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  if (!wide || reduceMotion) return null;
  const light = theme === "light";
  return (
    <div aria-hidden className={`pointer-events-none inset-0 -z-10 ${fixed ? "fixed" : "absolute"}`}>
      <div className={fixed ? "h-full" : "sticky top-0 h-dvh max-h-full"}>
        <Antigravity
          colors={light ? LIGHT : DARK}
          lightMode={light}
          count={900}
          magnetRadius={18}
          ringRadius={16}
          waveSpeed={0.22}
          pulseSpeed={1.5}
          colorSpeed={0.03}
          lerpSpeed={0.03}
          ambient={0.3}
          opacity={light ? 0.55 : 0.5}
          clickRipple={false}
          maxDevicePixelRatio={1.5}
        />
      </div>
    </div>
  );
}
