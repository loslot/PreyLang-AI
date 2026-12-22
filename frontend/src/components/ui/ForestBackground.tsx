"use client";

import { useEffect, useRef } from "react";
import { usePrefs } from "@/lib/prefs";

type Forest = { update: (next: object) => void; stop: () => void };

// Page colours (--color-bg in globals.css), so the forest fades into the page without an edge.
const PAGE = { dark: [15, 26, 20], light: [246, 250, 247] };
/** How strongly the forest and the birds show behind the text, 0 to 1. */
const OPACITY = { dark: 0.1, light: 0.19 };
/** Light theme: green trees with this colour in the shade, since grey on white looks like stone. */
const INK = { dark: null, light: [0.1, 0.42, 0.25] };
const BIRD_SIZE = 0.55;
/** How thick the clouds get, 0 to 1, and their colour. */
const CLOUDS = { dark: 0.3, light: 0.85 };
const CLOUD_COLOR = { dark: [0.62, 0.74, 0.69], light: [1, 1, 1] };

/**
 * Living forest canopy behind a page section. Fills the nearest `relative` parent, which must have no
 * background of its own, and stops drawing while that parent is off screen. Decoration only.
 */
export function ForestBackground({ clouds = false }: {
  /** Clouds roll in while the visitor holds the mouse or scrolls, instead of the scroll flocks. */
  clouds?: boolean;
}) {
  const { theme, reduceMotion } = usePrefs();
  const host = useRef<HTMLDivElement>(null);
  const forest = useRef<Forest | null>(null);
  const mode = theme === "light" ? "light" : "dark";
  const look = {
    background: PAGE[mode].map((c) => c / 255),
    opacity: OPACITY[mode],
    birdOpacity: OPACITY[mode] * (mode === "light" ? 2.6 : 1),
    ink: INK[mode],
    clouds: clouds ? CLOUDS[mode] : 0,
    cloudColor: CLOUD_COLOR[mode],
    birdSize: BIRD_SIZE,
    leafSize: 0.85,
    reducedMotion: reduceMotion,
  };
  const latest = useRef(look);
  latest.current = look;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let gone = false;
    const canvas = document.createElement("canvas"); // a new one each time: a stopped canvas cannot restart
    canvas.className = "absolute inset-0 h-full w-full";
    el.appendChild(canvas);
    // Growing the forest takes a few seconds of work, so wait until it is scrolled into view
    // (on the home page that keeps the map quick to load).
    const sight = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      sight.disconnect();
      import("@/components/ui/forest/forestCanopy").then(({ startForest }) => {
        if (gone) return;
        const phone = window.innerWidth < 768;
        forest.current = startForest(canvas, { ...latest.current, leaves: phone ? 300_000 : 1_000_000 });
      }).catch(() => undefined);
    }, { rootMargin: "400px 0px" }); // start growing just before it scrolls into view
    sight.observe(el);
    return () => {
      gone = true;
      sight.disconnect();
      forest.current?.stop();
      forest.current = null;
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    forest.current?.update(latest.current);
  }, [mode, reduceMotion, clouds]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div ref={host} className="sticky top-0 h-dvh max-h-full overflow-hidden" />
    </div>
  );
}
