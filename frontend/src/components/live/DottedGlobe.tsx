"use client";

import { num } from "@/lib/format";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Detection } from "@/lib/api";
import { M } from "@/lib/mapStrings";
import { usePrefs } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";

type DotTuple = [number, number, 0 | 1]; // [lon, lat, isCambodia]

const TARGET_LON = 104.9;
const TARGET_LAT = 12.6;
const START_LON = 38.0;
const START_LAT = 6.0;
const DEG = Math.PI / 180;
const MIN_ZOOM = 0.85;
const MAX_ZOOM = 7;
const HOME_ZOOM = 1.55;
const MAX_MARKERS = 320;

type View = { lon: number; lat: number; zoom: number };
type Fly = { from: View; to: View; start: number; dur: number };
type ScreenFire = { x: number; y: number; d: Detection };
export type Hover =
  | { kind: "fire"; d: Detection; nearby: number }
  | { kind: "kh" }
  | null;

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

export function fireColor(frp: number): string {
  if (frp >= 100) return "#EF4444";
  if (frp >= 40) return "#F97316";
  if (frp >= 12) return "#FB923C";
  return "#FCD34D";
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const wrap180 = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180;
const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const G = {
  hint: { km: "អូសដើម្បីបង្វិល · រំកិលដើម្បីពង្រីក · ដាក់ទស្សន៍ទ្រនិចលើភ្លើង", en: "Drag to rotate · Scroll to zoom · Hover a fire" },
  label: {
    km: "ផែនដីអន្តរកម្មបង្ហាញការរកឃើញភ្លើងថ្មីៗនៅកម្ពុជា។ ប្រើគ្រាប់ចុចព្រួញដើម្បីបង្វិល និង + / − ដើម្បីពង្រីក។",
    en: "Interactive globe of recent fire detections in Cambodia. Use arrow keys to rotate and + / − to zoom.",
  },
  fire: { km: "ការរកឃើញភ្លើង", en: "Fire detection" },
  cambodia: { km: "កម្ពុជា", en: "Cambodia" },
  detections48: { km: "ការរកឃើញក្នុង ៤៨ ម៉ោងចុងក្រោយ", en: "detections in the last 48 h" },
  more: { km: "ទៀតនៅជិតៗ", en: "more nearby" },
  open: { km: "ចុចដើម្បីបើកលើផែនទី →", en: "Click to open on the map →" },
  zoomIn: { km: "ពង្រីក", en: "Zoom in" },
  zoomOut: { km: "បង្រួម", en: "Zoom out" },
  reset: { km: "ត្រឡប់ទៅកម្ពុជា", en: "Back to Cambodia" },
};

/**
 * Calamity-inspired interactive dotted globe. Plots live NASA fires as glowing ring markers.
 * Drag (with inertia) to rotate, wheel / pinch / buttons to zoom, hover a fire for details, click to open it on the map.
 * Pure 2D canvas orthographic projection: no WebGL, pauses off-screen, respects reduced motion.
 */
export function DottedGlobe({
  detections = [],
  className = "",
  scale = 1,
}: {
  detections?: Detection[];
  className?: string;
  /** Globe size relative to the shorter side of the box at the home view (1 = fits with a small margin). */
  scale?: number;
}) {
  const { reduceMotion, t } = usePrefs();
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [dots, setDots] = useState<DotTuple[] | null>(null);
  const [hover, setHover] = useState<Hover>(null);
  const [, setMoved] = useState(false);
  const detRef = useRef(detections);
  detRef.current = detections;
  const hoverRef = useRef<Hover>(null);
  hoverRef.current = hover;
  /** Commands from the zoom / reset buttons into the animation loop. */
  const cmdRef = useRef<{ zoomBy: (f: number) => void; reset: () => void } | null>(null);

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

    const khDots = dots.filter((d) => d[2] === 1);

    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(wrap);

    const home: View = { lon: TARGET_LON, lat: TARGET_LAT, zoom: HOME_ZOOM };
    const view: View = reduceMotion ? { ...home } : { lon: START_LON, lat: START_LAT, zoom: 1 };
    let targetZoom = view.zoom;
    let fly: Fly | null = reduceMotion
      ? null
      : { from: { ...view }, to: { ...home }, start: performance.now(), dur: 2600 };
    let userMoved = false;
    let vLon = 0;
    let vLat = 0;
    let dpr = 1;
    let cssW = 1;
    let cssH = 1;

    // Pointer state
    const pointers = new Map<number, { x: number; y: number }>();
    let dragging = false;
    let dragDist = 0;
    let lastX = 0;
    let lastY = 0;
    let lastMoveTs = 0;
    let pinchDist = 0;
    let mouse: { x: number; y: number } | null = null;

    // Per-frame screen positions (CSS px) for hit testing
    let screenFires: ScreenFire[] = [];
    let geo = { cx: 0, cy: 0, r: 1 };

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = Math.max(1, rect.width);
      cssH = Math.max(1, rect.height);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const markMoved = () => {
      if (!userMoved) {
        userMoved = true;
        setMoved(true);
      }
      fly = null;
    };

    const startFly = (to: View, dur: number) => {
      const from = { ...view };
      // Take the short way around the globe
      const dLon = wrap180(to.lon - from.lon);
      fly = { from, to: { ...to, lon: from.lon + dLon }, start: performance.now(), dur: reduceMotion ? 1 : dur };
      vLon = 0;
      vLat = 0;
    };

    cmdRef.current = {
      zoomBy: (f) => {
        markMoved();
        targetZoom = clampZoom(targetZoom * f);
        if (reduceMotion) view.zoom = targetZoom;
      },
      reset: () => {
        startFly(home, 1400);
        targetZoom = HOME_ZOOM;
        userMoved = false;
        setMoved(false);
      },
    };

    const localXY = (e: { clientX: number; clientY: number }) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onSphere = (x: number, y: number) => Math.hypot(x - geo.cx, y - geo.cy) <= geo.r;

    const hitTest = (x: number, y: number): Hover => {
      let best: ScreenFire | null = null;
      let bestD = 14;
      let nearby = 0;
      for (const f of screenFires) {
        const d = Math.hypot(f.x - x, f.y - y);
        if (d < 22) nearby++;
        if (d < bestD) {
          bestD = d;
          best = f;
        }
      }
      if (best) return { kind: "fire", d: best.d, nearby: Math.max(0, nearby - 1) };
      if (!onSphere(x, y)) return null;
      // Over Cambodia's landmass?
      const thr = Math.max(7, 0.35 * DEG * geo.r);
      for (const [lon, lat] of khDots) {
        const p = project(lon, lat, view.lon, view.lat);
        if (!p) continue;
        if (Math.hypot(geo.cx + p.x * geo.r - x, geo.cy - p.y * geo.r - y) < thr) return { kind: "kh" };
      }
      return null;
    };

    const updateHover = () => {
      if (!mouse || dragging) {
        if (hoverRef.current) setHover(null);
        return;
      }
      const h = hitTest(mouse.x, mouse.y);
      const prev = hoverRef.current;
      const same =
        (h === null && prev === null) ||
        (h?.kind === "kh" && prev?.kind === "kh") ||
        (h?.kind === "fire" && prev?.kind === "fire" && h.d.id === prev.d.id && h.nearby === prev.nearby);
      if (!same) {
        hoverRef.current = h;
        setHover(h);
      }
      canvas.style.cursor = h ? "pointer" : onSphere(mouse.x, mouse.y) ? "grab" : "default";
    };

    const onDown = (e: PointerEvent) => {
      const p = localXY(e);
      if (!onSphere(p.x, p.y)) return;
      pointers.set(e.pointerId, p);
      canvas.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
      dragging = true;
      dragDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      lastMoveTs = performance.now();
      vLon = 0;
      vLat = 0;
      canvas.style.cursor = "grabbing";
      if (hoverRef.current) setHover(null);
    };

    const onMove = (e: PointerEvent) => {
      const p = localXY(e);
      if (!dragging) {
        // Hover only while the pointer is over this canvas.
        if (e.target !== canvas) return;
        mouse = p;
        updateHover();
        return;
      }
      mouse = p;
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, mouse);

      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) {
          targetZoom = clampZoom(targetZoom * (dist / pinchDist));
          view.zoom = targetZoom;
        }
        pinchDist = dist;
        dragDist += 10;
        markMoved();
        return;
      }

      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.abs(dx) + Math.abs(dy);
      if (dragDist < 4) return;
      markMoved();
      // Degrees per pixel shrink as you zoom in, so the ground follows the cursor.
      const k = 90 / (geo.r * 1.6);
      const dLon = -dx * k;
      const dLat = dy * k;
      view.lon += dLon;
      view.lat = Math.max(-70, Math.min(70, view.lat + dLat));
      const now = performance.now();
      const dt = Math.max(8, now - lastMoveTs);
      lastMoveTs = now;
      vLon = (dLon / dt) * 16;
      vLat = (dLat / dt) * 16;
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size > 0) return;
      const wasClick = dragging && dragDist < 5;
      dragging = false;
      if (performance.now() - lastMoveTs > 80 || reduceMotion) {
        vLon = 0;
        vLat = 0;
      }
      if (wasClick && e.pointerType !== "touch") {
        const p = localXY(e);
        const h = hitTest(p.x, p.y);
        if (h?.kind === "fire") router.push(`/map?fire=${h.d.id}`);
        else if (h?.kind === "kh") router.push("/map");
      } else if (wasClick) {
        // Touch: first tap shows the details, tapping the same fire again opens it.
        const p = localXY(e);
        const h = hitTest(p.x, p.y);
        const prev = hoverRef.current;
        if (h?.kind === "fire" && prev?.kind === "fire" && prev.d.id === h.d.id) router.push(`/map?fire=${h.d.id}`);
        else {
          mouse = p;
          hoverRef.current = h;
          setHover(h);
          return;
        }
      }
      updateHover();
    };

    const onLeave = () => {
      if (dragging) return;
      mouse = null;
      if (hoverRef.current) setHover(null);
    };

    const onWheel = (e: WheelEvent) => {
      const p = localXY(e);
      if (!onSphere(p.x, p.y)) return;
      const zoomingIn = e.deltaY < 0;
      // At a zoom limit, let the page scroll instead of trapping the wheel.
      if ((zoomingIn && targetZoom >= MAX_ZOOM - 0.001) || (!zoomingIn && targetZoom <= MIN_ZOOM + 0.001)) return;
      e.preventDefault();
      markMoved();
      targetZoom = clampZoom(targetZoom * Math.exp(-e.deltaY * 0.0015));
      if (reduceMotion) view.zoom = targetZoom;
    };

    const onKey = (e: KeyboardEvent) => {
      const step = 8 / view.zoom;
      let handled = true;
      if (e.key === "ArrowLeft") view.lon -= step;
      else if (e.key === "ArrowRight") view.lon += step;
      else if (e.key === "ArrowUp") view.lat = Math.min(70, view.lat + step);
      else if (e.key === "ArrowDown") view.lat = Math.max(-70, view.lat - step);
      else if (e.key === "+" || e.key === "=") targetZoom = clampZoom(targetZoom * 1.3);
      else if (e.key === "-" || e.key === "_") targetZoom = clampZoom(targetZoom / 1.3);
      else if (e.key === "0" || e.key === "Home") {
        cmdRef.current?.reset();
        e.preventDefault();
        return;
      } else handled = false;
      if (handled) {
        e.preventDefault();
        markMoved();
        if (reduceMotion) view.zoom = targetZoom;
      }
    };

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("keydown", onKey);

    let driftStart = performance.now();
    let raf = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible || document.hidden) return;

      // ---- Camera ----
      if (fly) {
        const tt = Math.min(1, (now - fly.start) / fly.dur);
        const e = easeInOut(tt);
        view.lon = fly.from.lon + (fly.to.lon - fly.from.lon) * e;
        view.lat = fly.from.lat + (fly.to.lat - fly.from.lat) * e;
        view.zoom = fly.from.zoom + (fly.to.zoom - fly.from.zoom) * e;
        targetZoom = view.zoom;
        if (tt >= 1) {
          fly = null;
          driftStart = now;
        }
      } else if (!dragging) {
        if (Math.abs(vLon) + Math.abs(vLat) > 0.001) {
          view.lon += vLon;
          view.lat = Math.max(-70, Math.min(70, view.lat + vLat));
          vLon *= 0.93;
          vLat *= 0.93;
        } else if (!userMoved && !reduceMotion) {
          // Gentle idle sway around Cambodia, like a slowly breathing camera.
          const s = (now - driftStart) * 0.00025;
          view.lon = TARGET_LON + Math.sin(s) * 6;
        }
        view.zoom += (targetZoom - view.zoom) * (reduceMotion ? 1 : 0.16);
      }

      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = Math.min(w, h) * 0.44 * scale * (view.zoom / HOME_ZOOM);
      geo = { cx: cx / dpr, cy: cy / dpr, r: r / dpr };
      const zScale = 1 + (view.zoom - 1) * 0.22;

      ctx.clearRect(0, 0, w, h);

      // ---- Atmosphere glow ----
      const halo = ctx.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.22);
      halo.addColorStop(0, "rgba(125, 211, 252, 0.20)");
      halo.addColorStop(0.35, "rgba(96, 165, 250, 0.07)");
      halo.addColorStop(1, "rgba(7, 9, 12, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2);
      ctx.fill();

      // ---- Globe body ----
      const sphere = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.05, cx, cy, r);
      sphere.addColorStop(0, "#131c28");
      sphere.addColorStop(0.6, "#0a1018");
      sphere.addColorStop(1, "#05080c");
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Inner limb light (the thin bright edge of the atmosphere)
      const limb = ctx.createRadialGradient(cx, cy, r * 0.82, cx, cy, r);
      limb.addColorStop(0, "rgba(125, 211, 252, 0)");
      limb.addColorStop(1, "rgba(125, 211, 252, 0.16)");
      ctx.fillStyle = limb;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(125, 211, 252, 0.28)";
      ctx.lineWidth = 1 * dpr;
      ctx.stroke();

      // ---- Land dots (batched by brightness) ----
      const BUCKETS = 6;
      const world: Path2D[] = Array.from({ length: BUCKETS }, () => new Path2D());
      const kh: Path2D[] = Array.from({ length: BUCKETS }, () => new Path2D());
      for (let i = 0; i < dots.length; i++) {
        const [dlon, dlat, isKh] = dots[i];
        const p = project(dlon, dlat, view.lon, view.lat);
        if (!p) continue;
        const sx = cx + p.x * r;
        const sy = cy - p.y * r;
        if (sx < -10 || sy < -10 || sx > w + 10 || sy > h + 10) continue;
        const b = Math.min(BUCKETS - 1, Math.floor(p.z * BUCKETS));
        const rad = (isKh ? 1.4 + p.z * 0.7 : 0.8 + p.z * 0.6) * dpr * zScale;
        const path = isKh ? kh[b] : world[b];
        path.moveTo(sx + rad, sy);
        path.arc(sx, sy, rad, 0, Math.PI * 2);
      }
      const khHover = hoverRef.current?.kind === "kh";
      for (let b = 0; b < BUCKETS; b++) {
        const z = (b + 0.5) / BUCKETS;
        ctx.fillStyle = `rgba(170, 182, 196, ${0.1 + z * 0.42})`;
        ctx.fill(world[b]);
        ctx.fillStyle = khHover
          ? `rgba(165, 243, 252, ${0.6 + z * 0.4})`
          : `rgba(125, 211, 252, ${0.4 + z * 0.5})`;
        ctx.fill(kh[b]);
      }

      // ---- Cambodia focus ring ----
      const pulse = reduceMotion ? 0.5 : (Math.sin(now * 0.0025) + 1) * 0.5;
      const khp = project(TARGET_LON, TARGET_LAT, view.lon, view.lat);
      if (khp && view.zoom < 3) {
        const kx = cx + khp.x * r;
        const ky = cy - khp.y * r;
        ctx.strokeStyle = `rgba(125, 211, 252, ${0.18 + pulse * 0.22})`;
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath();
        ctx.arc(kx, ky, (22 + pulse * 8) * dpr * zScale, 0, Math.PI * 2);
        ctx.stroke();
      }

      // ---- Fire markers (glow + ring + core, Calamity style) ----
      const list = detRef.current;
      const step = list.length > MAX_MARKERS ? Math.ceil(list.length / MAX_MARKERS) : 1;
      const hov = hoverRef.current;
      const hovId = hov?.kind === "fire" ? hov.d.id : null;
      const nextScreen: ScreenFire[] = [];
      let hovPos: { x: number; y: number } | null = null;
      const ms = Math.min(1.8, 0.85 + view.zoom * 0.18); // marker scale

      for (let i = 0; i < list.length; i += step) {
        const d = list[i];
        const p = project(d.lon, d.lat, view.lon, view.lat);
        if (!p) continue;
        const sx = cx + p.x * r;
        const sy = cy - p.y * r;
        if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) continue;
        nextScreen.push({ x: sx / dpr, y: sy / dpr, d });
        const col = fireColor(d.frp);
        const isHov = d.id === hovId;
        if (isHov) {
          hovPos = { x: sx / dpr, y: sy / dpr };
          continue; // drawn last, on top
        }
        const core = (d.frp >= 80 ? 2.6 : d.frp >= 25 ? 2.1 : 1.6) * dpr * ms;
        const ring = core * 2.3;
        const fade = 0.45 + p.z * 0.55;

        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, ring * 2);
        g.addColorStop(0, hexA(col, 0.38 * fade));
        g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, ring * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = hexA(col, 0.85 * fade);
        ctx.lineWidth = 1.1 * dpr;
        ctx.beginPath();
        ctx.arc(sx, sy, ring, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = hexA(col, fade);
        ctx.beginPath();
        ctx.arc(sx, sy, core, 0, Math.PI * 2);
        ctx.fill();

        if (!reduceMotion && d.frp >= 40) {
          const pp = (now * 0.0007 + i * 0.37) % 1;
          ctx.strokeStyle = hexA(col, (1 - pp) * 0.5 * fade);
          ctx.beginPath();
          ctx.arc(sx, sy, ring + pp * 10 * dpr, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      if (hov?.kind === "fire" && hovPos) {
        const sx = hovPos.x * dpr;
        const sy = hovPos.y * dpr;
        const col = fireColor(hov.d.frp);
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 26 * dpr);
        g.addColorStop(0, hexA(col, 0.55));
        g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, 26 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.arc(sx, sy, 9 * dpr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(sx, sy, 4 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      screenFires = nextScreen;

      // ---- Tooltip anchoring (follows the marker as the globe turns) ----
      const tip = tipRef.current;
      if (tip) {
        let ax: number | null = null;
        let ay: number | null = null;
        if (hov?.kind === "fire" && hovPos) {
          ax = hovPos.x;
          ay = hovPos.y;
        } else if (hov?.kind === "kh" && mouse) {
          ax = mouse.x;
          ay = mouse.y;
        }
        if (ax !== null && ay !== null) {
          const flipX = ax > cssW - 270;
          const flipY = ay < 150;
          tip.style.transform = `translate(${ax + (flipX ? -16 : 16)}px, ${ay + (flipY ? 16 : -16)}px) translate(${flipX ? "-100%" : "0"}, ${flipY ? "0" : "-100%"})`;
          tip.style.opacity = "1";
        } else {
          tip.style.opacity = "0";
        }
      }

      // Hovered fire rotated behind the globe: drop it.
      if (hov?.kind === "fire" && !hovPos) {
        hoverRef.current = null;
        setHover(null);
      }
      // Ground moves under a still cursor while spinning: re-test hover.
      if (mouse && !dragging && (fly || Math.abs(vLon) + Math.abs(vLat) > 0.001)) updateHover();
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      cmdRef.current = null;
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("keydown", onKey);
    };
  }, [dots, reduceMotion, router, scale]);


  return (
    <div ref={wrapRef} className={`relative select-none ${className}`}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label={t(G.label)}
        className="block h-full w-full outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-300/60"
        style={{ touchAction: "pan-y" }}
      />

      {/* Hover card: positioned by the draw loop so it tracks the marker */}
      <div
        ref={tipRef}
        aria-live="polite"
        className="pointer-events-none absolute left-0 top-0 z-20 w-[250px] rounded-[12px] border border-white/10 bg-[#0b1118]/90 px-3.5 py-3 opacity-0 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.8)] backdrop-blur-md transition-opacity duration-150"
      >
        <GlobeTipBody hover={hover} total={detections.length} />
      </div>

      <p className="pointer-events-none absolute bottom-4 left-4 hidden max-w-[240px] text-[12px] leading-snug text-slate-400 sm:block lg:bottom-8 lg:left-[8%]">{t(G.hint)}</p>
    </div>
  );
}

export function GlobeTipBody({ hover, total }: { hover: Hover; total: number }) {
  const { t, lang } = usePrefs();
  {
    if (!hover) return null;
    if (hover.kind === "kh") {
      return (
        <>
          <p className="text-[13px] font-semibold text-white">{t(G.cambodia)}</p>
          <p className="mt-0.5 text-[13px] text-slate-300">
            <span className="num font-semibold text-white">{num(total)}</span> {t(G.detections48)}
          </p>
          <p className="mt-2 text-[12px] text-sky-300">{t(G.open)}</p>
        </>
      );
    }
    const d = hover.d;
    const place = d.protected_area ?? ([d.commune, d.district, d.province].filter(Boolean).join(", ") || "—");
    const conf = (M.conf as Record<string, { km: string; en: string }>)[d.confidence];
    return (
      <>
        <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider" style={{ color: fireColor(d.frp) }}>
          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: fireColor(d.frp), boxShadow: `0 0 8px ${fireColor(d.frp)}` }} />
          {t(G.fire)}
        </p>
        <p className="mt-1 text-[14px] font-semibold leading-snug text-white" lang="en">{place}</p>
        {d.protected_area && d.province && <p className="text-[12px] text-slate-400" lang="en">{d.province}</p>}
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[12px]">
          <dt className="text-slate-400">{t(M.frp)}</dt>
          <dd className="num text-right text-white">{num(d.frp, 1)} MW</dd>
          <dt className="text-slate-400">{t(M.satellite)}</dt>
          <dd className="text-right font-mono text-white">{d.satellite_label}</dd>
          <dt className="text-slate-400">{t(M.confidence)}</dt>
          <dd className="text-right text-white">{conf ? t(conf) : d.confidence}</dd>
        </dl>
        <p className="num mt-2 text-[12px] text-slate-300">{cambodiaTime(d.time_utc, lang)} ICT</p>
        {hover.nearby > 0 && (
          <p className="mt-1 text-[12px] text-slate-400">+{hover.nearby} {t(G.more)}</p>
        )}
        <p className="mt-2 text-[12px] text-sky-300">{t(G.open)}</p>
      </>
    );
  }
}
