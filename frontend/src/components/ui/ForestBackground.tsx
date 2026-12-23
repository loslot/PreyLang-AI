"use client";

import { useEffect, useRef } from "react";
import { usePrefs } from "@/lib/prefs";

type Forest = { update: (next: object) => void; stop: () => void };

// Page colours (--color-bg in globals.css), so the forest fades into the page without an edge.
const PAGE = { dark: [15, 26, 20], light: [246, 250, 247] };
/** How strongly the forest shows behind the text, 0 to 1. */
const OPACITY = { dark: 0.13, light: 0.19 };
/** Light theme: green trees with this colour in the shade, since grey on white looks like stone. */
const INK = { dark: null, light: [0.1, 0.42, 0.25] };
/** Birds stand out more than the trees, so the flock is seen taking off. */
const BIRD_OPACITY = { dark: 0.48, light: 0.5 };
/** Many small birds rather than a few big ones. */
const BIRD_SIZE = 0.22;
const FLOCK = 38;
const HOVER_BIRDS = 8;
/** How clearly the wind streaks show, 0 to 1, and their colour. */
const AIR = { dark: 0.22, light: 0.9 };
const AIR_COLOR = { dark: [0.78, 0.9, 0.84], light: [1, 1, 1] };
/** How thick the clouds get, 0 to 1, and their colour. */
const CLOUDS = { dark: 0.32, light: 0.88 };
const CLOUD_COLOR = { dark: [0.62, 0.74, 0.69], light: [1, 1, 1] };

/**
 * Living forest canopy behind a page section. Fills the nearest `relative` parent, which must have no
 * background of its own, and stops drawing while that parent is off screen. Decoration only.
 * Scrolling sends a gust of wind through the trees, brings in drifting clouds and startles a flock of birds.
 */
export function ForestBackground() {
  const { theme, reduceMotion } = usePrefs();
  const host = useRef<HTMLDivElement>(null);
  const forest = useRef<Forest | null>(null);
  const mode = theme === "light" ? "light" : "dark";
  const look = {
    background: PAGE[mode].map((c) => c / 255),
    blackAndWhite: false, // natural greens; grayscale read as static noise
    opacity: OPACITY[mode],
    birdOpacity: BIRD_OPACITY[mode],
    ink: INK[mode],
    air: AIR[mode],
    airColor: AIR_COLOR[mode],
    clouds: CLOUDS[mode],
    cloudColor: CLOUD_COLOR[mode],
    birdSize: BIRD_SIZE,
    flock: FLOCK,
    hoverBirds: HOVER_BIRDS,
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
  }, [mode, reduceMotion]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div ref={host} className="sticky top-0 h-dvh max-h-full overflow-hidden" />
    </div>
  );
}
