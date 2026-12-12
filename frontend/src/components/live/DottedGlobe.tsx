"use client";

import { useEffect, useRef, useState } from "react";
import type { Detection } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";

type DotTuple = [number, number, 0 | 1]; // [lon, lat, isCambodia]

const TARGET_LON = 104.9;
const TARGET_LAT = 12.6;
const START_LON = 38.0;
const START_LAT = 6.0;
const DEG = Math.PI / 180;

function project(lonDeg: number, latDeg: number, rotLonDeg: number, rotLatDeg: number) {
  const lam = (lonDeg - rotLonDeg) * DEG;
  const phi = latDeg * DEG;
  const phi0 = rotLatDeg * DEG;

  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const cosPhi0 = Math.cos(phi0);
  const sinPhi0 = Math.sin(phi0);
  const cosLam = Math.cos(lam);

  const z = sinPhi0 * sinPhi + cosPhi0 * cosPhi * cosLam;
  if (z < 0) return null; // back hemisphere
  const x = cosPhi * Math.sin(lam);
  const y = cosPhi0 * sinPhi - sinPhi0 * cosPhi * cosLam;
  return { x, y, z };
}

function fireColor(frp: number): string {
  if (frp >= 100) return "#EF4444";
  if (frp >= 40) return "#F97316";
  if (frp >= 12) return "#FB923C";
  return "#FCD34D";
}

/**
 * Calamity-style glowing dotted globe that turns smoothly to Cambodia and plots live NASA fires.
 * Pure 2D canvas orthographic projection (~56 KB Natural Earth dot grid): zero WebGL failures,
 * pauses off-screen, respects prefers-reduced-motion, never blocks scroll.
 */
export function DottedGlobe({
  detections = [],
  className = "",
}: {
  detections?: Detection[];
  className?: string;
}) {
  const { reduceMotion } = usePrefs();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dots, setDots] = useState<DotTuple[] | null>(null);
  const detRef = useRef(detections);
  detRef.current = detections;

  useEffect(() => {
    let alive = true;
    fetch("/geo/world_dots.json")
      .then((r) => r.json() as Promise<DotTuple[]>)
      .then((d) => {
        if (alive) setDots(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !dots) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(wrap);

    let lon = reduceMotion ? TARGET_LON : START_LON;
    let lat = reduceMotion ? TARGET_LAT : START_LAT;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let userMoved = false;
    const startTs = performance.now();

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const onDown = (e: PointerEvent) => {
      dragging = true;
      userMoved = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      lon -= dx * 0.35;
      lat = Math.max(-55, Math.min(55, lat + dy * 0.3));
    };
    const onUp = () => {
      dragging = false;
    };
    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    let raf = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible || document.hidden) return;

      const elapsed = now - startTs;
      if (!reduceMotion && !dragging && !userMoved) {
        const t = Math.min(1, elapsed / 2400);
        const ease = 1 - Math.pow(1 - t, 3);
        const drift = t >= 1 ? Math.sin((elapsed - 2400) * 0.00035) * 4.5 : 0;
        lon = START_LON + (TARGET_LON - START_LON) * ease + drift;
        lat = START_LAT + (TARGET_LAT - START_LAT) * ease;
      }

      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = Math.min(w, h) * 0.44;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      ctx.clearRect(0, 0, w, h);

      // Subtle atmospheric halo
      const halo = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.16);
      halo.addColorStop(0, "rgba(125, 211, 252, 0.09)");
      halo.addColorStop(0.6, "rgba(125, 211, 252, 0.02)");
      halo.addColorStop(1, "rgba(7, 9, 12, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.16, 0, Math.PI * 2);
      ctx.fill();

      // Globe body
      const sphere = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
      sphere.addColorStop(0, "#141A22");
      sphere.addColorStop(0.65, "#0D1117");
      sphere.addColorStop(1, "#07090C");
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Rim border
      ctx.strokeStyle = "rgba(125, 211, 252, 0.22)";
      ctx.lineWidth = 1.2 * dpr;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // World & Cambodia landmass dots
      for (let i = 0; i < dots.length; i++) {
        const [dlon, dlat, isKh] = dots[i];
        const p = project(dlon, dlat, lon, lat);
        if (!p) continue;
        const sx = cx + p.x * r;
        const sy = cy - p.y * r;
        if (isKh) {
          ctx.fillStyle = `rgba(125, 211, 252, ${0.42 + p.z * 0.48})`;
          ctx.beginPath();
          ctx.arc(sx, sy, (1.45 + p.z * 0.7) * dpr, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(163, 173, 186, ${0.14 + p.z * 0.38})`;
          ctx.beginPath();
          ctx.arc(sx, sy, (0.9 + p.z * 0.55) * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Cambodia focus ring
      const kh = project(TARGET_LON, TARGET_LAT, lon, lat);
      if (kh) {
        const kx = cx + kh.x * r;
        const ky = cy - kh.y * r;
        const ringPulse = reduceMotion ? 0.5 : (Math.sin(now * 0.0025) + 1) * 0.5;
        ctx.strokeStyle = `rgba(125, 211, 252, ${0.22 + ringPulse * 0.25})`;
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath();
        ctx.arc(kx, ky, (18 + ringPulse * 8) * dpr, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Live public NASA fire detections on the globe
      const list = detRef.current;
      const step = list.length > 260 ? Math.ceil(list.length / 260) : 1;
      for (let i = 0; i < list.length; i += step) {
        const d = list[i];
        const p = project(d.lon, d.lat, lon, lat);
        if (!p) continue;
        const sx = cx + p.x * r;
        const sy = cy - p.y * r;
        const col = fireColor(d.frp);
        const rad = (d.frp >= 80 ? 3.2 : d.frp >= 25 ? 2.4 : 1.7) * dpr;

        if (!reduceMotion && d.frp >= 60) {
          const pulse = ((now * 0.001 + i * 0.23) % 1);
          ctx.strokeStyle = col;
          ctx.globalAlpha = (1 - pulse) * 0.55 * p.z;
          ctx.lineWidth = 1.2 * dpr;
          ctx.beginPath();
          ctx.arc(sx, sy, rad + pulse * 8 * dpr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = col;
        ctx.globalAlpha = 0.55 + p.z * 0.45;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      if (reduceMotion) {
        cancelAnimationFrame(raf);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dots, reduceMotion, detections.length]);

  return (
    <div ref={wrapRef} className={`relative select-none ${className}`}>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="h-full w-full cursor-grab active:cursor-grabbing"
      />
    </div>
  );
}
