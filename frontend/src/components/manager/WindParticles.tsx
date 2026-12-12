"use client";

import type maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import { usePrefs } from "@/lib/prefs";

const LABEL = { km: "ខ្យល់ មិនមែនការរីករាលដាលភ្លើងទេ", en: "Wind, not fire spread" };
const COMPASS = { km: ["ជើង", "ឦសាន", "កើត", "អាគ្នេយ៍", "ត្បូង", "នីរតី", "លិច", "ពាយព្យ"], en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] };

/**
 * Real wind only (Open-Meteo for the fire's cell and day). Particles drift in the direction the
 * wind blows TOWARD around the selected fire. It shows the wind, not where the fire will go.
 * Reduced motion: a still arrow and the same label.
 */
export function WindParticles({ map, lon, lat, towardDeg, speedKmh }: {
  map: maplibregl.Map; lon: number; lat: number; towardDeg: number; speedKmh: number | null;
}) {
  const { t, lang, reduceMotion } = usePrefs();
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const rad = (towardDeg * Math.PI) / 180;
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) }; // screen: north is up (rotation is disabled)
    const R = 70; // px around the fire
    const speed = 10 + Math.min(60, speedKmh ?? 10) * 1.2; // px per second, gentle
    const N = 46;
    const rnd = () => {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * R;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r, age: Math.random() * 2, life: 1.6 + Math.random() * 1.2 };
    };
    const parts = Array.from({ length: N }, rnd);
    let raf = 0;
    let last = performance.now();

    const size = () => {
      const box = map.getContainer();
      const dpr = window.devicePixelRatio || 1;
      c.width = box.clientWidth * dpr;
      c.height = box.clientHeight * dpr;
      c.style.width = `${box.clientWidth}px`;
      c.style.height = `${box.clientHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    map.on("resize", size);

    const place = () => {
      const p = map.project([lon, lat]);
      // Centred above the fire so a side panel never covers it.
      const el = label.current;
      if (el) el.style.transform = `translate(${Math.round(p.x - el.offsetWidth / 2)}px, ${Math.round(p.y - R - el.offsetHeight - 6)}px)`;
      return p;
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = place();
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.lineCap = "round";
      ctx.lineWidth = 1.5;
      for (const q of parts) {
        q.age += dt;
        q.x += dir.x * speed * dt;
        q.y += dir.y * speed * dt;
        if (q.age > q.life || q.x * q.x + q.y * q.y > (R * 1.4) ** 2) Object.assign(q, rnd(), { age: 0 });
        const fade = Math.sin(Math.PI * Math.min(1, q.age / q.life));
        ctx.strokeStyle = `rgba(234, 246, 240, ${0.55 * fade})`;
        ctx.beginPath();
        ctx.moveTo(p.x + q.x, p.y + q.y);
        ctx.lineTo(p.x + q.x - dir.x * 9, p.y + q.y - dir.y * 9);
        ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    };

    const still = () => {
      const p = place();
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.strokeStyle = "rgba(234, 246, 240, 0.8)";
      ctx.lineWidth = 2;
      const a = { x: p.x - dir.x * 30, y: p.y - dir.y * 30 };
      const b = { x: p.x + dir.x * 40, y: p.y + dir.y * 40 };
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      const side = { x: -dir.y, y: dir.x };
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - dir.x * 9 + side.x * 6, b.y - dir.y * 9 + side.y * 6);
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - dir.x * 9 - side.x * 6, b.y - dir.y * 9 - side.y * 6);
      ctx.stroke();
    };

    if (reduceMotion) {
      still();
      map.on("move", still);
    } else {
      const onVis = () => {
        cancelAnimationFrame(raf);
        if (!document.hidden) {
          last = performance.now();
          raf = requestAnimationFrame(draw);
        }
      };
      document.addEventListener("visibilitychange", onVis);
      raf = requestAnimationFrame(draw);
      return () => {
        cancelAnimationFrame(raf);
        document.removeEventListener("visibilitychange", onVis);
        map.off("resize", size);
      };
    }
    return () => {
      map.off("move", still);
      map.off("resize", size);
    };
  }, [map, lon, lat, towardDeg, speedKmh, reduceMotion]);

  return (
    <>
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute left-0 top-0 z-[1]" />
      <div
        ref={label}
        className="pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-md border border-edge bg-bg/85 px-2 py-1 text-[13px] text-text"
      >
        {t(LABEL)} · {COMPASS[lang][Math.round(towardDeg / 45) % 8]}
        {speedKmh !== null && <span className="font-mono"> {Math.round(speedKmh)} km/h</span>}
      </div>
    </>
  );
}
