"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MLMap, MapGeoJSONFeature, MapMouseEvent, StyleSpecification } from "maplibre-gl";
import type { Detection } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { DottedGlobe, G, GlobeTipBody, type Hover } from "./DottedGlobe";
import type * as GeoJSON from "geojson";

const KH: [number, number] = [104.9, 12.6];
const START: [number, number] = [38, 6];
/** How far past the whole-globe view the intro zooms into Cambodia (1 = twice as close). */
const KH_ZOOM_IN = 2.6;
/** Strongest fire in a group decides its colour (same scale as the rest of the site). */
const FRP = ["coalesce", ["get", "maxFrp"], ["get", "frp"]];
const FIRE_COLOR = ["step", FRP, "#FCD34D", 12, "#FB923C", 40, "#F97316", 100, "#EF4444"];
/** Groups get a slightly bigger ring the more fires they hold. */
const SIZE = ["case", ["has", "point_count"], ["interpolate", ["linear"], ["get", "point_count"], 2, 1.15, 40, 1.6], 1];
const EOX_ATTR =
  '<a href="https://s2maps.eu" target="_blank" rel="noreferrer">Sentinel-2 cloudless 2024</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0';

/**
 * MapLibre globe radius in CSS px at zoom z with the view centred on latitude `lat`
 * (world size = 512 · 2^z, radius = size / 2π / cos(lat) — MapLibre scales the planet up toward the poles
 * and lowers the zoom while panning to keep it the same size), and back (at the equator).
 */
const radiusAt = (z: number, lat = 0) => (512 * Math.pow(2, z)) / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180);
const zoomForRadius = (r: number) => Math.log2((r * 2 * Math.PI) / 512);
/**
 * On-screen radius of the planet's outline. MapLibre draws the globe with a perspective camera that sits
 * `d` px from the point under the screen centre, so a sphere of radius R looks smaller than R:
 * the outline is at angle asin(R / (d + R)), i.e. d·R / √(d² + 2dR) px from the centre.
 */
const silhouette = (R: number, d: number) => (d * R) / Math.sqrt(d * d + 2 * d * R);
/** How far north / south the view may be dragged: keeps the poles (no imagery there) out of view. */
const LAT_MIN = -55;
const LAT_MAX = 65;

/**
 * Idle drift: the globe slowly moves up, down, left and right around Cambodia.
 * Each waypoint is [x, y] in units of DRIFT_AMP (x > 0 = globe moves right, y > 0 = globe moves up).
 * The swing is a fraction of the shorter side of the box, so Cambodia always stays near the middle.
 */
const DRIFT_PATH: [number, number][] = [
  [0, 0],
  [0, 1], // up
  [0, -1], // down
  [0, 0],
  [-1, 0], // left
  [1, 0], // right
  [0, 0],
];
const DRIFT_AMP = 0.12;
const DRIFT_SEG_MS = 5000;
/** Quiet time after the visitor stops using the globe before the drift starts again. */
const DRIFT_IDLE_MS = 5000;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Mouse-follow rotation: most the map turns (degrees) with the cursor at the globe's edge, and the easing per frame. */
const FOLLOW_MAX = 25;
/** Off: the globe stays centred on Cambodia and north-up (no idle drift, no turning with the mouse). */
const IDLE_DRIFT = false;
const FOLLOW_MOUSE = false;
const FOLLOW_EASE = 0.06;

/**
 * Google-Earth-style look, drawn with CSS over / under the clipped canvas.
 * HALO_SCALE: halo box radius relative to the globe; the planet's edge sits at 1 / HALO_SCALE (≈ 93.5%) of it. Kept thin so the glow stays inside the globe's box on the page.
 */
const HALO_SCALE = 1.07;
const HALO_BG = [
  "radial-gradient(circle closest-side,",
  "transparent 92.5%,",
  "rgba(140,200,255,0.55) 93.6%,",
  "rgba(90,160,255,0.22) 96.5%,",
  "transparent 100%)",
].join(" ");
const SHADE_BG = [
  // Sunlit highlight, upper left.
  "radial-gradient(circle at 32% 28%, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 30%, transparent 55%)",
  // Thin blue atmospheric haze right at the rim.
  "radial-gradient(circle closest-side, transparent 86%, rgba(110,180,255,0.18) 93%, rgba(160,215,255,0.55) 99%, rgba(190,230,255,0.7) 100%)",
  // Limb darkening: the far side of the sphere falls into shadow, a bit more on the lower right.
  "radial-gradient(circle at 40% 36%, transparent 48%, rgba(2,10,30,0.28) 78%, rgba(0,4,16,0.55) 100%)",
].join(", ");

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function toGeoJSON(list: Detection[]) {
  return {
    type: "FeatureCollection" as const,
    features: list.map((d) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [d.lon, d.lat] },
      properties: { id: d.id, frp: d.frp },
    })),
  };
}

const scaled = (base: number) => ["*", base, SIZE] as never;

function globeStyle(): StyleSpecification {
  return {
    version: 8,
    projection: { type: "globe" },
    // No atmosphere halo: a clean edge around the Earth in both themes.
    sky: { "atmosphere-blend": 0 },
    sources: {
      eox: {
        type: "raster",
        tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg"],
        tileSize: 256,
        maxzoom: 15,
        attribution: EOX_ATTR,
      },
      kh: { type: "geojson", data: "/geo/cambodia_border.geojson", attribution: "Border: geoBoundaries (ODbL)" },
      // Nearby fires merge into one ring at globe distance, and split apart as you zoom in.
      fires: {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
        cluster: true,
        clusterRadius: 22,
        clusterMaxZoom: 7,
        clusterProperties: { maxFrp: ["max", ["get", "frp"]] },
      },
    },
    layers: [
      // Ocean-blue base under the imagery: tiles still loading show as sea, never as white holes.
      { id: "base", type: "background", paint: { "background-color": "#13244a" } },
      {
        id: "sat",
        type: "raster",
        source: "eox",
        // A touch more contrast and colour, closer to the Google Earth look.
        paint: { "raster-fade-duration": 200, "raster-contrast": 0.12, "raster-saturation": 0.15, "raster-brightness-min": 0.02 },
      },
      { id: "kh-fill", type: "fill", source: "kh", paint: { "fill-color": "#7dd3fc", "fill-opacity": 0 } },
      { id: "kh-line", type: "line", source: "kh", paint: { "line-color": "#ffffff", "line-width": 1.2, "line-opacity": 0.9 } },
      {
        id: "fire-glow",
        type: "circle",
        source: "fires",
        paint: { "circle-color": FIRE_COLOR as never, "circle-radius": scaled(9), "circle-blur": 1, "circle-opacity": 0.45 },
      },
      {
        id: "fire-ring",
        type: "circle",
        source: "fires",
        paint: {
          "circle-radius": scaled(5),
          "circle-opacity": 0,
          "circle-stroke-width": 1.3,
          "circle-stroke-color": FIRE_COLOR as never,
          "circle-stroke-opacity": 0.95,
        },
      },
      {
        id: "fire-core",
        type: "circle",
        source: "fires",
        paint: { "circle-radius": scaled(2), "circle-color": FIRE_COLOR as never },
      },
      {
        id: "fire-hover",
        type: "circle",
        source: "fires",
        filter: ["==", ["get", "id"], -1],
        paint: { "circle-radius": scaled(9), "circle-opacity": 0, "circle-stroke-width": 1.8, "circle-stroke-color": "#ffffff" },
      },
    ],
  };
}

/**
 * Satellite globe for the landing hero (Calamity-inspired, satellite look).
 * MapLibre globe projection + EOX Sentinel-2 imagery: drag to spin, scroll / pinch to zoom,
 * hover a fire for details, click a fire to open it on the live map (click a group to zoom into it).
 * The globe is clipped to a circle (no rim or shadow) so it stays round at every zoom. Falls back to the canvas DottedGlobe without WebGL.
 */
export function SatelliteGlobe({
  detections = [],
  className = "",
  scale = 1,
}: {
  detections?: Detection[];
  className?: string;
  /** Globe radius relative to the shorter side of the box (1 ≈ fits). */
  scale?: number;
}) {
  const { reduceMotion, t } = usePrefs();
  const router = useRouter();
  const mapEl = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const loadedRef = useRef(false);
  const detRef = useRef(detections);
  detRef.current = detections;
  const [hover, setHover] = useState<Hover>(null);
  const hoverRef = useRef<Hover>(null);
  /** Where the hover card points: a marker's lon/lat, or the mouse position for Cambodia. */
  const anchorRef = useRef<{ lngLat?: [number, number]; point?: { x: number; y: number } } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!hasWebGL()) {
      setFailed(true);
      return;
    }
    const el = mapEl.current;
    if (!el) return;
    let cancelled = false;
    let map: MLMap | null = null;
    const disposers: (() => void)[] = [];

    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (cancelled) return;
      const w = el.clientWidth || 400;
      const h = el.clientHeight || 400;
      /** The whole sphere always fits inside the box (never cut into a square by its edges). */
      const fitR = Math.min(w, h) / 2 - 6;
      const homeR = Math.min(Math.min(w, h) * 0.47 * scale, fitR);
      const globeZoom = zoomForRadius(homeR);
      const home = globeZoom + KH_ZOOM_IN;
      /** Largest round "window" the globe may grow to; past this, zooming magnifies inside the circle. */
      const lensMax = Math.min(homeR * 1.15, fitR);
      const touch = window.matchMedia("(hover: none)").matches;

      try {
        map = new ml.Map({
          container: el,
          style: globeStyle(),
          center: reduceMotion ? KH : START,
          zoom: reduceMotion ? home : globeZoom - 1.1,
          minZoom: Math.max(0.5, globeZoom - 1.6),
          maxZoom: 9,
          attributionControl: false, // credited in the landing page Data sources list
          // Rotate the map (bearing): right-drag or Ctrl+drag, two-finger twist, Shift+←/→. Stays flat (no tilt).
          dragRotate: true,
          pitchWithRotate: false,
          maxPitch: 0, // keyboard Shift+↑/↓ would otherwise tilt it
          touchPitch: false,
          renderWorldCopies: false,
          // Stop at LAT_MIN / LAT_MAX so the view can't be dragged onto a pole. When the latitude is clamped,
          // shift the zoom the same way MapLibre does while panning, so the planet keeps its size.
          transformConstrain: (lngLat, zoom) => {
            const lat = Math.min(LAT_MAX, Math.max(LAT_MIN, lngLat.lat));
            const rad = Math.PI / 180;
            const z = lat === lngLat.lat ? zoom : zoom + Math.log2(Math.cos(lat * rad) / Math.cos(lngLat.lat * rad));
            const minZ = Math.max(0.5, globeZoom - 1.6) + Math.log2(Math.cos(lat * rad));
            return { center: new ml.LngLat(lngLat.lng, lat), zoom: Math.min(9, Math.max(minZ, z)) };
          },
          // On phones, one finger keeps scrolling the page; two fingers move the globe.
          cooperativeGestures: touch,
        });
      } catch {
        setFailed(true);
        return;
      }
      const m = map;
      mapRef.current = m;
      // A satellite tile that fails to load is harmless (the globe keeps drawing); keep it out of the console.
      m.on("error", () => undefined);
      // No on-map credit control: the imagery credit is listed in the landing page Data sources section.

      // ---- Keep the globe round: clip the canvas to a circle around the planet ----
      const clip = () => {
        const canvas = m.getCanvas();
        const cx = el.clientWidth / 2;
        const cy = el.clientHeight / 2;
        // Camera distance: MapLibre's own value, else its default (field of view ≈ 36.87° → 1.5 × height).
        const d = (m as unknown as { transform?: { cameraToCenterDistance?: number } }).transform?.cameraToCenterDistance || 1.5 * el.clientHeight;
        const r = silhouette(radiusAt(m.getZoom(), m.getCenter().lat), d);
        const lens = Math.min(r + 0.5, lensMax);
        canvas.style.clipPath = `circle(${lens}px at ${cx}px ${cy}px)`;
        // Atmosphere + sphere shading follow the circle. They fade out once zoomed past the lens, where the
        // circle is a magnifying window rather than the planet's edge.
        const fx = Math.max(0, Math.min(1, 1 - (r - lensMax) / (lensMax * 0.25)));
        const halo = haloRef.current;
        const shade = shadeRef.current;
        const put = (node: HTMLDivElement | null, rad: number, opacity: number) => {
          if (!node) return;
          const s = node.style;
          s.left = `${cx - rad}px`;
          s.top = `${cy - rad}px`;
          s.width = s.height = `${rad * 2}px`;
          s.opacity = String(opacity);
        };
        put(halo, lens * HALO_SCALE, fx);
        put(shade, lens, 0.35 + 0.65 * fx);
      };

      // ---- Idle drift around Cambodia (off with reduced motion, paused while the visitor uses the globe) ----
      let driftOn = false;
      let driftStart = 0;
      let raf = 0;
      let idleTimer = 0;
      /** Bumped on every interaction so a pending "start drifting" callback knows it is stale. */
      let driftToken = 0;
      let onScreen = true;
      let hovering = false;

      const driftFrame = (now: number) => {
        if (!driftOn) return;
        if (!driftStart) driftStart = now;
        const segs = DRIFT_PATH.length - 1;
        const pos = ((now - driftStart) / DRIFT_SEG_MS) % segs;
        const i = Math.floor(pos);
        const k = smooth(pos - i);
        const [x0, y0] = DRIFT_PATH[i];
        const [x1, y1] = DRIFT_PATH[i + 1];
        const x = x0 + (x1 - x0) * k;
        const y = y0 + (y1 - y0) * k;
        // Pixels → degrees at the current zoom, so the on-screen swing is the same at any zoom.
        const ampPx = Math.min(el.clientWidth, el.clientHeight) * DRIFT_AMP;
        const degPerPx = 180 / (Math.PI * radiusAt(m.getZoom(), KH[1]));
        // Moving the globe right means the camera looks further west, and so on.
        m.jumpTo({ center: [KH[0] - x * ampPx * degPerPx, KH[1] - y * ampPx * degPerPx] });
        raf = requestAnimationFrame(driftFrame);
      };
      const startDrift = () => {
        // The globe holds still, centred on Cambodia (the team asked for no idle drift).
        if (!IDLE_DRIFT) return;
        if (reduceMotion || driftOn || !onScreen || hovering) return;
        driftOn = true;
        driftStart = 0;
        raf = requestAnimationFrame(driftFrame);
      };
      const stopDrift = () => {
        driftOn = false;
        cancelAnimationFrame(raf);
      };
      /** Glide back to Cambodia, then start drifting (unless the visitor touches the globe meanwhile). */
      const resumeDrift = () => {
        if (reduceMotion || driftOn || !onScreen || hovering) return;
        const tok = ++driftToken;
        m.easeTo({ center: KH, bearing: 0, duration: 2400, essential: true }); // back to north-up too
        m.once("moveend", () => {
          if (tok === driftToken) startDrift();
        });
      };
      const scheduleDrift = () => {
        window.clearTimeout(idleTimer);
        if (!reduceMotion) idleTimer = window.setTimeout(resumeDrift, DRIFT_IDLE_MS);
      };
      /** Any drag / zoom / tap / key press: stop now, try again after a quiet spell. */
      const pauseDrift = () => {
        driftToken++;
        stopDrift();
        scheduleDrift();
      };
      const events = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
      events.forEach((ev) => el.addEventListener(ev, pauseDrift, { passive: true }));
      // Don't animate (or burn GPU) while the hero is scrolled out of view.
      const io = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        if (!onScreen) {
          driftToken++;
          stopDrift();
          window.clearTimeout(idleTimer);
        } else if (loadedRef.current && !driftOn) {
          scheduleDrift();
        }
      });
      io.observe(el);
      disposers.push(() => {
        stopDrift();
        window.clearTimeout(idleTimer);
        io.disconnect();
        events.forEach((ev) => el.removeEventListener(ev, pauseDrift));
      });

      // ---- Map turns to follow the mouse (bearing), mouse/trackpad only, off with reduced motion ----
      // Cursor left of the globe's centre turns the map one way, right of it the other, up to FOLLOW_MAX°.
      // Eased every frame; holds still while a hover card is open, a button is down, or the camera is animating.
      if (FOLLOW_MOUSE && !reduceMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        let target = 0;
        let pressed = false;
        let followRaf = 0;
        const onMove = (e: MouseEvent) => {
          pressed = e.buttons !== 0;
          if (hovering || pressed) return;
          const r = el.getBoundingClientRect();
          const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
          target = Math.max(-1, Math.min(1, x)) * FOLLOW_MAX;
        };
        const onLeave = () => {
          target = 0;
        };
        const onUp = () => {
          pressed = false;
        };
        const follow = () => {
          followRaf = requestAnimationFrame(follow);
          if (!onScreen || pressed || hovering || m.isEasing()) return;
          const cur = m.getBearing();
          const diff = target - cur;
          if (Math.abs(diff) < 0.05) return;
          m.setBearing(cur + diff * FOLLOW_EASE);
        };
        window.addEventListener("mousemove", onMove, { passive: true });
        window.addEventListener("mouseup", onUp);
        document.documentElement.addEventListener("mouseleave", onLeave);
        followRaf = requestAnimationFrame(follow);
        disposers.push(() => {
          cancelAnimationFrame(followRaf);
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          document.documentElement.removeEventListener("mouseleave", onLeave);
        });
      }

      let hoverKey = "";
      let hoverToken = 0;
      const setHov = (h: Hover, key: string, filter: unknown[]) => {
        if (!loadedRef.current) return;
        // Hold still while a card is open, so the marker under the cursor doesn't slide away.
        if (h && !hovering) {
          hovering = true;
          driftToken++;
          stopDrift();
          window.clearTimeout(idleTimer);
        } else if (!h && hovering) {
          hovering = false;
          scheduleDrift();
        }
        hoverKey = key;
        hoverRef.current = h;
        setHover(h);
        m.setFilter("fire-hover", filter as never);
        m.setPaintProperty("kh-fill", "fill-opacity", h?.kind === "kh" ? 0.12 : 0);
      };
      const clearHov = () => setHov(null, "", ["==", ["get", "id"], -1]);

      const place = () => {
        const tip = tipRef.current;
        const a = anchorRef.current;
        if (!tip) return;
        if (!a || !hoverRef.current) {
          tip.style.opacity = "0";
          return;
        }
        const p = a.lngLat ? m.project(a.lngLat) : a.point!;
        const flipX = p.x > el.clientWidth - 280;
        const flipY = p.y < 170;
        tip.style.transform = `translate(${p.x + (flipX ? -16 : 16)}px, ${p.y + (flipY ? 16 : -16)}px) translate(${flipX ? "-100%" : "0"}, ${flipY ? "0" : "-100%"})`;
        tip.style.opacity = "1";
      };

      /** Nearest marker (single fire or group) under the pointer. */
      const pick = (e: MapMouseEvent): MapGeoJSONFeature | null => {
        const { x, y } = e.point;
        const feats = m.queryRenderedFeatures(
          [
            [x - 12, y - 12],
            [x + 12, y + 12],
          ],
          { layers: ["fire-core"] },
        );
        let best: MapGeoJSONFeature | null = null;
        let bestD = Infinity;
        for (const f of feats) {
          const c = (f.geometry as GeoJSON.Point).coordinates as [number, number];
          const p = m.project(c);
          const d = Math.hypot(p.x - x, p.y - y);
          if (d < bestD) {
            bestD = d;
            best = f;
          }
        }
        return best;
      };

      /** Resolves a marker to hover data: a group shows its strongest fire plus how many others it holds. */
      const resolve = async (f: MapGeoJSONFeature): Promise<{ h: Hover; key: string; filter: unknown[]; at: [number, number] } | null> => {
        const at = (f.geometry as GeoJSON.Point).coordinates as [number, number];
        const p = f.properties ?? {};
        if (p.cluster_id !== undefined) {
          const src = m.getSource("fires") as GeoJSONSource;
          const leaves = await src.getClusterLeaves(p.cluster_id as number, 1000, 0);
          const ids = new Set(leaves.map((l) => l.properties?.id as number));
          const list = detRef.current.filter((d) => ids.has(d.id));
          if (!list.length) return null;
          const top = list.reduce((a, b) => (b.frp > a.frp ? b : a));
          return {
            h: { kind: "fire", d: top, nearby: list.length - 1 },
            key: `c${p.cluster_id}`,
            filter: ["==", ["get", "cluster_id"], p.cluster_id],
            at,
          };
        }
        const d = detRef.current.find((x) => x.id === p.id);
        if (!d) return null;
        return { h: { kind: "fire", d, nearby: 0 }, key: `f${d.id}`, filter: ["==", ["get", "id"], d.id], at };
      };

      const hoverAt = async (e: MapMouseEvent) => {
        if (!loadedRef.current) return;
        const f = pick(e);
        if (f) {
          const key = f.properties?.cluster_id !== undefined ? `c${f.properties.cluster_id}` : `f${f.properties?.id}`;
          m.getCanvas().style.cursor = "pointer";
          if (key === hoverKey) return;
          const token = ++hoverToken;
          const r = await resolve(f).catch(() => null);
          if (token !== hoverToken || !r) return;
          anchorRef.current = { lngLat: r.at };
          setHov(r.h, r.key, r.filter);
          place();
          return;
        }
        hoverToken++;
        if (m.queryRenderedFeatures(e.point, { layers: ["kh-fill"] }).length) {
          anchorRef.current = { point: e.point };
          if (hoverKey !== "kh") setHov({ kind: "kh" }, "kh", ["==", ["get", "id"], -1]);
          m.getCanvas().style.cursor = "pointer";
        } else {
          anchorRef.current = null;
          if (hoverKey) clearHov();
          m.getCanvas().style.cursor = "";
        }
        place();
      };

      m.on("load", () => {
        loadedRef.current = true;
        (m.getSource("fires") as GeoJSONSource).setData(toGeoJSON(detRef.current));
        clip();
        if (!reduceMotion) {
          m.flyTo({ center: KH, zoom: home, duration: 2600, essential: true, curve: 1.2 });
          // Start drifting once the intro lands (skipped if the visitor grabs the globe during it).
          const tok = driftToken;
          m.once("moveend", () => {
            if (tok === driftToken) startDrift();
          });
        }
      });
      m.on("move", () => {
        clip();
        place();
      });
      m.on("resize", clip);
      m.on("zoomstart", () => {
        hoverToken++;
        anchorRef.current = null;
        if (hoverKey) clearHov();
        place();
      });
      m.on("dragstart", () => {
        hoverToken++;
        anchorRef.current = null;
        if (hoverKey) clearHov();
        place();
      });

      m.on("mousemove", (e) => {
        if (!touch) void hoverAt(e);
      });
      m.on("mouseout", () => {
        hoverToken++;
        anchorRef.current = null;
        clearHov();
        place();
      });

      m.on("click", async (e) => {
        if (!loadedRef.current) return;
        const f = pick(e);
        if (touch && f) {
          // First tap shows the card; tapping the same marker again acts on it.
          const key = f.properties?.cluster_id !== undefined ? `c${f.properties.cluster_id}` : `f${f.properties?.id}`;
          if (key !== hoverKey) {
            const r = await resolve(f).catch(() => null);
            if (!r) return;
            anchorRef.current = { lngLat: r.at };
            setHov(r.h, r.key, r.filter);
            place();
            return;
          }
        }
        if (f) {
          const p = f.properties ?? {};
          if (p.cluster_id !== undefined) {
            const zoom = await (m.getSource("fires") as GeoJSONSource).getClusterExpansionZoom(p.cluster_id as number).catch(() => m.getZoom() + 1.5);
            m.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: zoom + 0.3, duration: reduceMotion ? 0 : 900 });
          } else {
            router.push(`/map?fire=${p.id}`);
          }
          return;
        }
        if (m.queryRenderedFeatures(e.point, { layers: ["kh-fill"] }).length) router.push("/map");
      });
    })();

    return () => {
      cancelled = true;
      disposers.forEach((d) => d());
      loadedRef.current = false;
      mapRef.current = null;
      map?.remove();
    };
  }, [reduceMotion, router, scale]);

  // Live data updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    (map.getSource("fires") as GeoJSONSource | undefined)?.setData(toGeoJSON(detections));
  }, [detections]);

  if (failed) return <DottedGlobe detections={detections} className={className} scale={scale} />;

  return (
    <div className={`relative select-none ${className}`}>
      {/* Atmosphere: a blue glow just outside the planet's edge (behind the clipped canvas). */}
      <div ref={haloRef} aria-hidden className="pointer-events-none absolute left-0 top-0 rounded-full" style={{ background: HALO_BG }} />
      {/* MapLibre forces position:relative on its container, so it must size itself inside a positioned box. */}
      <div className="absolute inset-0">
        {/* Transparent: the global .maplibregl-map background would paint a square box around the planet. */}
        <div ref={mapEl} role="img" aria-label={t(G.label)} className="h-full w-full" style={{ background: "transparent" }} />
      </div>
      {/* Sphere shading on top of the imagery: sunlit highlight, darker limb, thin blue haze at the rim. */}
      <div ref={shadeRef} aria-hidden className="pointer-events-none absolute left-0 top-0 rounded-full" style={{ background: SHADE_BG }} />

      <div
        ref={tipRef}
        aria-live="polite"
        className="pointer-events-none absolute left-0 top-0 z-20 w-[250px] rounded-[12px] border border-white/10 bg-[#0b1118]/90 px-3.5 py-3 opacity-0 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.8)] backdrop-blur-md transition-opacity duration-150"
      >
        <GlobeTipBody hover={hover} total={detections.length} />
      </div>
    </div>
  );
}
