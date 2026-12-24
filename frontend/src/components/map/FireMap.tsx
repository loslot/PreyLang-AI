"use client";

import { num } from "@/lib/format";
import maplibregl, { type ExpressionSpecification, type GeoJSONSource, type LayerSpecification, type StyleSpecification } from "maplibre-gl";
import type * as GeoJSON from "geojson"; // explicit, so the editor always finds these types
import { RISK_MAP_COLORS } from "./riskColors";
import { Box, Globe2, Layers, LocateFixed, Maximize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Detection, FireCell, WindCell } from "@/lib/api";
import { M } from "@/lib/mapStrings";
import { usePrefs } from "@/lib/prefs";
import { firePlaceFull, firePlaceKm, loadKhmerPlaces, type KhmerPlaces } from "@/lib/firePlaces";
import { ageText, localTime } from "@/lib/time";
import { zoneLabel } from "@/lib/timezone";
import { CAMBODIA_BOUNDS, DEFAULT_LAYERS, type Focus, type LayerKey } from "./mapTypes";
import { BASE_MODES, BASE_SOURCES, FONT, buildBaseStyle, isLightBase, outlineStyle, type BaseMode, type ProjectionMode } from "./basemaps";
import { attachKhmerLabels } from "./khmerLabels";
import { DirectionsPanel, type DirectionsTarget, type StartSource } from "./DirectionsPanel";
import type { Route } from "@/lib/routing";

/**
 * Fire map (MapLibre GL). All of Cambodia down to street level (maxZoom 18).
 *   zoom < 7    clusters with counts
 *   7 – 10      heatmap fading into dots
 *   > 10        every detection as its own dot + a faint 375 m square (VIIRS footprint)
 * Dot colour = how recent (relative to `now`), dot size = fire power (FRP).
 * Detections are NASA-published points; nothing private (incidents, teams, rangers) is drawn here.
 */

export type { Focus, LayerKey } from "./mapTypes";
export { CAMBODIA_BOUNDS, DEFAULT_LAYERS } from "./mapTypes";

const MODE_KEY = "preylang_map_mode";
const PROJ_KEY = "preylang_map_projection";
const FOOTPRINT_M = 375;
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export interface FireMapProps {
  detections: Detection[];
  /** Time the colours are measured from (ms). Default: now. */
  now?: number;
  layers?: Record<LayerKey, boolean>;
  riskCells?: FireCell[];
  wind?: WindCell[];
  focus?: (Focus & { key: number }) | null;
  selectedId?: number | null;
  onSelect?: (d: Detection | null) => void;
  /**
   * Map mode switcher and zoom buttons, bottom-right. "simple" (Mini App): bigger zoom / location /
   * whole-country buttons only, always the satellite map, and the wheel zooms at once.
   */
  controls?: boolean | "simple";
  /** false: a selected fire gets its ring but no card (the page shows the details itself). */
  popups?: boolean;
  /** English name of a province whose border is drawn stronger. */
  province?: string;
  /** Layer toggles (rendered by the map when onLayersChange is given). */
  onLayersChange?: (next: Record<LayerKey, boolean>) => void;
  padding?: maplibregl.PaddingOptions;
  className?: string;
  interactive?: boolean;
  /** Where the control stack sits (Tailwind position classes). */
  controlsClassName?: string;
  /** Keep the view in the URL hash (#zoom/lat/lon) so it can be shared. */
  hash?: boolean;
  /** A position the page already has (e.g. from "Is anything near me?"), shown as the "you are here" point. */
  here?: { lat: number; lon: number } | null;
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = window.localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** Directions on the map: road route, dashed off-road legs, start and destination. */
function routeGeoJSON(target: DirectionsTarget | null, start: [number, number] | null, route: Route | null): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  const line = (coordinates: number[][], kind: string) => features.push({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates } });
  const point = (coordinates: number[], kind: string) => features.push({ type: "Feature", properties: { kind }, geometry: { type: "Point", coordinates } });
  if (!target) return EMPTY;
  if (route) {
    line(route.line.coordinates, "road");
    if (start && route.startOffRoad > 20) line([start, route.roadStart], "off");
    if (route.offRoad > 20) line([route.roadEnd, target.to], "off");
  }
  if (start) point(start, "start");
  point(target.to, "dest");
  return { type: "FeatureCollection", features };
}

function detectionsGeoJSON(list: Detection[], now: number, fresh: Set<number>, km: KhmerPlaces): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: list.map((d) => ({
      type: "Feature",
      id: d.id,
      geometry: { type: "Point", coordinates: [d.lon, d.lat] },
      properties: {
        id: d.id,
        frp: d.frp,
        age_h: Math.max(0, (now - Date.parse(d.time_utc)) / 3_600_000),
        sat: d.satellite,
        sat_label: d.satellite === "N20" ? "NOAA-20" : "NOAA-21",
        // close-up label: the most precise place name we have for this fire
        place: d.commune || d.district || d.province || d.protected_area || "",
        name_km: firePlaceKm(d, km) ?? "", // drawn by khmerLabels in Khmer mode
        name_en: d.commune || d.district || d.province || d.protected_area || "",
        critical: d.frp >= 100 ? 1 : 0,
        risk_n: RISK_N[d.risk_level ?? ""] ?? 0,
        fresh: fresh.has(d.id) ? 1 : 0,
      },
    })),
  };
}

function footprintsGeoJSON(list: Detection[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: list.map((d) => {
      const dLat = FOOTPRINT_M / 2 / 111_320;
      const dLon = dLat / Math.cos((d.lat * Math.PI) / 180);
      return {
        type: "Feature",
        properties: { id: d.id },
        geometry: {
          type: "Polygon",
          coordinates: [[[d.lon - dLon, d.lat - dLat], [d.lon + dLon, d.lat - dLat], [d.lon + dLon, d.lat + dLat], [d.lon - dLon, d.lat + dLat], [d.lon - dLon, d.lat - dLat]]],
        },
      };
    }),
  };
}

function riskGeoJSON(cells: FireCell[]): GeoJSON.FeatureCollection {
  const h = 0.125;
  return {
    type: "FeatureCollection",
    features: cells
      .filter((c) => c.score !== null)
      .map((c) => ({
        type: "Feature",
        properties: { risk: c.risk_level, score: c.score },
        geometry: { type: "Polygon", coordinates: [[[c.lon - h, c.lat - h], [c.lon + h, c.lat - h], [c.lon + h, c.lat + h], [c.lon - h, c.lat + h], [c.lon - h, c.lat - h]]] },
      })),
  };
}

/** Wind arrows as lines (no sprite needed): shaft + two barbs, length by speed. */
function windGeoJSON(cells: WindCell[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const w of cells) {
    const len = 0.04 + Math.min(w.speed_kmh, 40) * 0.0035;
    const a = (w.toward_deg * Math.PI) / 180;
    const k = 1 / Math.cos((w.lat * Math.PI) / 180);
    const tip: [number, number] = [w.lon + Math.sin(a) * len * k * 0.5, w.lat + Math.cos(a) * len * 0.5];
    const tail: [number, number] = [w.lon - Math.sin(a) * len * k * 0.5, w.lat - Math.cos(a) * len * 0.5];
    const barb = (da: number): [number, number] => [tip[0] - Math.sin(a + da) * len * 0.35 * k, tip[1] - Math.cos(a + da) * len * 0.35];
    features.push({
      type: "Feature",
      properties: { speed: w.speed_kmh },
      geometry: { type: "MultiLineString", coordinates: [[tail, tip], [barb(0.5), tip, barb(-0.5)]] },
    });
  }
  return { type: "FeatureCollection", features };
}

// Recency: bright amber for the last 6 h, then dimmer and deeper orange. Fire colours only.

/**
 * Risk classification from the model (CRITICAL / HIGH / MEDIUM / LOW). Fires the model has not scored
 * (e.g. NOAA-21) stay neutral grey: we never guess a risk level. Stored as a number so a fire group can
 * show its highest risk.
 */
const RISK_N: Record<string, number> = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
export { RISK_MAP_COLORS };
const riskColorOf = (prop: string): ExpressionSpecification => [
  "match", ["get", prop],
  4, RISK_MAP_COLORS.CRITICAL, 3, RISK_MAP_COLORS.HIGH, 2, RISK_MAP_COLORS.MEDIUM, 1, RISK_MAP_COLORS.LOW,
  RISK_MAP_COLORS.NONE,
];
/** A single fire's colour: its own risk level. */
const FIRE_RISK_C = riskColorOf("risk_n");
/** Fire group thresholds: how many fires a group holds sets its level (Low / Medium / High / Critical). */
export const GROUP_LEVELS = [1, 10, 30, 100] as const;
const GROUP_COUNT_C: ExpressionSpecification = [
  "step", ["get", "point_count"],
  RISK_MAP_COLORS.LOW, GROUP_LEVELS[1], RISK_MAP_COLORS.MEDIUM, GROUP_LEVELS[2], RISK_MAP_COLORS.HIGH, GROUP_LEVELS[3], RISK_MAP_COLORS.CRITICAL,
];
/** Groups are coloured by their number of fires; lone fires by their own risk level. */
const GROUP_RISK_C: ExpressionSpecification = ["case", ["has", "point_count"], GROUP_COUNT_C, FIRE_RISK_C];
const AGE_OPACITY = ["interpolate", ["linear"], ["get", "age_h"], 0, 1, 6, 0.95, 24, 0.7, 72, 0.5, 168, 0.38];
const FRP_RADIUS = (scale: number) => ["*", scale, ["interpolate", ["linear"], ["sqrt", ["get", "frp"]], 0, 2.5, 2, 4, 5, 6.5, 10, 10, 16, 14]];

// Fire groups (zoom < 7): size and colour by how many fires each holds.
const CLUSTER_R: ExpressionSpecification = ["step", ["get", "point_count"], 12, 10, 16, 50, 21, 200, 27];
/**
 * Signal rings sent out by each fire group, like a detector: three rings a third of a cycle apart.
 * One ring layer per circle size, so the animation only changes plain numbers each frame (a
 * per-feature expression would make the map rebuild the fire layer on every frame).
 */
const WAVE_SIZES: { key: string; filter: ExpressionSpecification; r: number; color: string | ExpressionSpecification; near?: boolean }[] = [
  // zoomed in (zoom >= 6.9): every single fire sends rings in its risk colour, as on the dashboard map
  { key: "near", filter: ["!", ["has", "point_count"]], r: 10, color: FIRE_RISK_C, near: true },
  { key: "one", filter: ["!", ["has", "point_count"]], r: 4, color: GROUP_RISK_C },
  { key: "s", filter: ["all", ["has", "point_count"], ["<", ["get", "point_count"], 10]], r: 12, color: GROUP_RISK_C },
  { key: "m", filter: ["all", ["has", "point_count"], [">=", ["get", "point_count"], 10], ["<", ["get", "point_count"], 50]], r: 16, color: GROUP_RISK_C },
  { key: "l", filter: ["all", ["has", "point_count"], [">=", ["get", "point_count"], 50], ["<", ["get", "point_count"], 200]], r: 21, color: GROUP_RISK_C },
  { key: "xl", filter: ["all", ["has", "point_count"], [">=", ["get", "point_count"], 200]], r: 27, color: GROUP_RISK_C },
];
const WAVE_PHASES = [0, 1 / 3, 2 / 3];
const WAVES = WAVE_SIZES.flatMap((w) => WAVE_PHASES.map((phase, i) => ({ id: `fire-wave-${w.key}-${i}`, r: w.r, phase })));

function overlayLayers(light: boolean): LayerSpecification[] {
  const paMain = light ? "#15803D" : "#4ADE80";
  const adminLine = light ? "#3A4656" : "#A3ADBA";
  const adminText = light ? "#344054" : "#F2F4F7";
  const adminHalo = light ? "#FFFFFF" : "#101820";
  return [
    { id: "risk-fill", type: "fill", source: "risk", paint: { "fill-color": ["match", ["get", "risk"], "CRITICAL", RISK_MAP_COLORS.CRITICAL, "HIGH", RISK_MAP_COLORS.HIGH, "MEDIUM", RISK_MAP_COLORS.MEDIUM, RISK_MAP_COLORS.LOW], "fill-opacity": 0.22 } },
    { id: "risk-line", type: "line", source: "risk", paint: { "line-color": ["match", ["get", "risk"], "CRITICAL", RISK_MAP_COLORS.CRITICAL, "HIGH", RISK_MAP_COLORS.HIGH, "MEDIUM", RISK_MAP_COLORS.MEDIUM, RISK_MAP_COLORS.LOW], "line-width": 1, "line-opacity": 0.6 } },
    { id: "pa-fill", type: "fill", source: "pa", paint: { "fill-color": paMain, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.035, 12, 0.06] } },
    { id: "pa-line", type: "line", source: "pa", paint: { "line-color": paMain, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 12, 1.6], "line-opacity": 0.4, "line-dasharray": [2, 1.5] } },
    { id: "zones-fill", type: "fill", source: "zones", paint: { "fill-color": ["match", ["downcase", ["to-string", ["get", "zone_category"]]], "core", "#dc2626", "core zone", "#dc2626", "conservation", "#f59e0b", "conservation zone", "#f59e0b", "sustainable use", "#22c55e", "sustainable use zone", "#22c55e", "community", "#06b6d4", "community zone", "#06b6d4", "#a855f7"], "fill-opacity": 0.20 } },
    { id: "zones-line", type: "line", source: "zones", paint: { "line-color": ["match", ["downcase", ["to-string", ["get", "zone_category"]]], "core", "#dc2626", "core zone", "#dc2626", "conservation", "#f59e0b", "conservation zone", "#f59e0b", "sustainable use", "#22c55e", "sustainable use zone", "#22c55e", "community", "#06b6d4", "community zone", "#06b6d4", "#a855f7"], "line-width": 1.2, "line-opacity": 0.8 } },
    { id: "cpa-fill", type: "fill", source: "cpa", paint: { "fill-color": "#06b6d4", "fill-opacity": 0.12 } },
    { id: "cpa-line", type: "line", source: "cpa", paint: { "line-color": "#06b6d4", "line-width": 1.3, "line-dasharray": [2, 1] } },
    { id: "village-point", type: "circle", source: "villages", minzoom: 8, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 2, 12, 4], "circle-color": "#FDE68A", "circle-stroke-color": "#1F2937", "circle-stroke-width": 1, "circle-opacity": 0.9 } },
    { id: "village-label", type: "symbol", source: "villages", minzoom: 10, layout: { "text-field": ["get", "display_name"], "text-font": FONT, "text-size": ["interpolate", ["linear"], ["zoom"], 10, 9, 13, 11], "text-offset": [0, 0.9], "text-anchor": "top", "text-max-width": 12, "text-allow-overlap": false }, paint: { "text-color": light ? "#FFF7D6" : "#FEF3C7", "text-halo-color": light ? "#1F2937" : "#111827", "text-halo-width": 1.2 } },
    { id: "prov-line", type: "line", source: "provinces", paint: { "line-color": adminLine, "line-width": 1, "line-opacity": 0.45 } },
    { id: "prov-on", type: "line", source: "provinces", filter: ["==", ["get", "name"], ""], paint: { "line-color": "#08CBD8", "line-width": 3 } },
    { id: "prov-label", type: "symbol", source: "provinces", minzoom: 5, maxzoom: 9, layout: { "text-field": ["get", "name"], "text-font": FONT, "text-size": 12, "text-max-width": 10, "text-allow-overlap": false }, paint: { "text-color": adminText, "text-halo-color": adminHalo, "text-halo-width": 1.5 } },
    { id: "dist-line", type: "line", source: "districts", minzoom: 7, paint: { "line-color": adminLine, "line-width": 0.7, "line-opacity": 0.38, "line-dasharray": [3, 2] } },
    { id: "dist-label", type: "symbol", source: "districts", minzoom: 7, maxzoom: 11, layout: { "text-field": ["get", "name"], "text-font": FONT, "text-size": ["interpolate", ["linear"], ["zoom"], 7, 9, 10, 11], "text-max-width": 9, "text-allow-overlap": false }, paint: { "text-color": adminText, "text-halo-color": adminHalo, "text-halo-width": 1.4 } },
    { id: "commune-line", type: "line", source: "communes", minzoom: 8, paint: { "line-color": adminLine, "line-width": 0.65, "line-opacity": 0.48 } },
    { id: "commune-label", type: "symbol", source: "communes", minzoom: 10, layout: { "text-field": ["get", "commune"], "text-font": FONT, "text-size": ["interpolate", ["linear"], ["zoom"], 10, 9, 13, 11], "text-max-width": 8, "text-allow-overlap": false }, paint: { "text-color": adminText, "text-halo-color": adminHalo, "text-halo-width": 1.4 } },
    // directions (under the fires, over the admin areas)
    { id: "route-casing", type: "line", source: "route", filter: ["==", ["get", "kind"], "road"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": light ? "#FFFFFF" : "#0B1220", "line-width": ["interpolate", ["linear"], ["zoom"], 6, 6, 14, 11] } },
    { id: "route-line", type: "line", source: "route", filter: ["==", ["get", "kind"], "road"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": light ? "#2563EB" : "#60A5FA", "line-width": ["interpolate", ["linear"], ["zoom"], 6, 3.5, 14, 7] } },
    { id: "route-off", type: "line", source: "route", filter: ["==", ["get", "kind"], "off"], layout: { "line-cap": "round" }, paint: { "line-color": light ? "#C2410C" : "#FB923C", "line-width": 3, "line-dasharray": [1, 1.5] } },
    { id: "route-start", type: "circle", source: "route", filter: ["==", ["get", "kind"], "start"], paint: { "circle-radius": 7, "circle-color": "#FFFFFF", "circle-stroke-color": light ? "#2563EB" : "#60A5FA", "circle-stroke-width": 4 } },
    { id: "route-dest", type: "circle", source: "route", filter: ["==", ["get", "kind"], "dest"], paint: { "circle-radius": 9, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": light ? "#C2410C" : "#FB923C", "circle-stroke-width": 3 } },
    { id: "wind-line", type: "line", source: "wind", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": light ? "#0C4A6E" : "#7DD3FC", "line-width": 1.4, "line-opacity": 0.75 } },
    // signal rings (animated; hidden with reduced motion): from the groups when zoomed out,
    // from each single fire when zoomed in
    ...WAVE_SIZES.flatMap((w) => WAVE_PHASES.map((_, i) => ({
      id: `fire-wave-${w.key}-${i}`, type: "circle", filter: w.filter,
      ...(w.near ? { source: "fires", minzoom: 6.9 } : { source: "fires-c", maxzoom: 6.9 }),
      paint: {
        "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": w.color, "circle-stroke-width": 2, "circle-radius": w.r, "circle-stroke-opacity": 0,
        // updated every frame, so no built-in easing between values (it would make the rings lag and jump)
        "circle-radius-transition": { duration: 0, delay: 0 },
        "circle-stroke-width-transition": { duration: 0, delay: 0 },
        "circle-stroke-opacity-transition": { duration: 0, delay: 0 },
      },
    }) as LayerSpecification)),
    {
      id: "fire-clusters", type: "circle", source: "fires-c", maxzoom: 7, filter: ["has", "point_count"],
      paint: {
        "circle-color": GROUP_RISK_C,
        "circle-radius": CLUSTER_R,
        // solid until just before the switch to single dots at zoom 7
        "circle-opacity": ["interpolate", ["linear"], ["zoom"], 6.85, 1, 7, 0],
        "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 2, "circle-stroke-opacity": ["interpolate", ["linear"], ["zoom"], 6.85, 0.95, 7, 0],
      },
    },
    {
      id: "fire-cluster-count", type: "symbol", source: "fires-c", maxzoom: 7, filter: ["has", "point_count"],
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": FONT, "text-size": 14, "text-allow-overlap": true },
      paint: { "text-color": "#07090C", "text-opacity": ["interpolate", ["linear"], ["zoom"], 6.85, 1, 6.95, 0] },
    },
    {
      id: "fire-single", type: "circle", source: "fires-c", maxzoom: 7, filter: ["!", ["has", "point_count"]],
      paint: { "circle-color": FIRE_RISK_C, "circle-opacity": AGE_OPACITY as never, "circle-radius": 4, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 1.5 },
    },
    // 7 – 10: heatmap that fades into dots
    {
      id: "fire-heat", type: "heatmap", source: "fires", minzoom: 6.5, maxzoom: 11.5,
      paint: {
        "heatmap-weight": ["interpolate", ["linear"], ["sqrt", ["get", "frp"]], 0, 0.15, 10, 1],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 6, 0.8, 11, 2],
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 6, 10, 11, 26],
        "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.15, "rgba(252,211,77,0.25)", 0.4, "rgba(251,146,60,0.55)", 0.7, "rgba(249,115,22,0.8)", 1, "rgba(239,68,68,0.9)"],
        "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 6.5, 0, 7, 0.45, 9.5, 0.3, 11, 0],
      },
    },
    // Keep individual detections tappable while the heatmap is visible (zoom 7–10).
    // This nearly transparent target opens the same details popup, including NOAA-20 score.
    {
      id: "fire-hit", type: "circle", source: "fires", minzoom: 7,
      paint: { "circle-color": "#FB923C", "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 10, 11, 14], "circle-opacity": 0.01 },
    },
    { id: "fire-footprint", type: "fill", source: "footprints", minzoom: 10, paint: { "fill-color": "#FB923C", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0, 12, 0.12] } },
    { id: "fire-footprint-line", type: "line", source: "footprints", minzoom: 10, paint: { "line-color": "#FB923C", "line-width": 1, "line-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0, 12, 0.5] } },
    {
      id: "fire-pulse", type: "circle", source: "fires", minzoom: 7, filter: ["==", ["get", "critical"], 1],
      paint: { "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#EF4444", "circle-stroke-width": 1.5, "circle-radius": 10, "circle-stroke-opacity": 0 },
    },
    // Zoomed-in fire: soft glow + solid dot with a white edge (same look as the dashboard map).
    // Every fire is at least a clear, tappable size; stronger fires are drawn bigger.
    {
      id: "fire-dots-glow", type: "circle", source: "fires", minzoom: 6.9,
      paint: {
        "circle-color": FIRE_RISK_C,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 14, 10, 20, 14, 26],
        "circle-blur": 1,
        "circle-opacity": 0.35,
      },
    },
    {
      id: "fire-dots", type: "circle", source: "fires", minzoom: 6.9,
      paint: {
        "circle-color": FIRE_RISK_C,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, ["max", 7, FRP_RADIUS(0.7)], 10, ["max", 8, FRP_RADIUS(1)], 14, ["max", 10, FRP_RADIUS(1.3)], 16, ["max", 11, FRP_RADIUS(1.5)]] as never,
        "circle-opacity": ["max", 0.8, AGE_OPACITY] as never,
        "circle-stroke-color": "#FFFFFF",
        "circle-stroke-width": 2,
        "circle-stroke-opacity": 0.95,
      },
    },
    {
      id: "fire-sat-label", type: "symbol", source: "fires", minzoom: 9,
      layout: {
        "text-field": ["get", "place"],
        "text-font": FONT,
        "text-size": ["interpolate", ["linear"], ["zoom"], 9, 11, 11, 14],
        "text-offset": [0, 1.5],
        "text-anchor": "top",
        // every fire keeps its name, even where labels overlap; the strongest is drawn on top
        "text-allow-overlap": true,
        "text-ignore-placement": true,
        "symbol-sort-key": ["get", "frp"],
      },
      paint: {
        "text-color": light ? "#111827" : "#FFFFFF",
        "text-halo-color": light ? "#FFFFFF" : "#07090C",
        "text-halo-width": 2,
        "text-halo-blur": 0.5,
        "text-opacity": ["interpolate", ["linear"], ["zoom"], 9, 0, 9.5, 1],
      },
    },
    {
      id: "fire-new", type: "circle", source: "fires", minzoom: 7, filter: ["==", ["get", "fresh"], 1],
      paint: { "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#FCD34D", "circle-stroke-width": 2, "circle-radius": 8, "circle-stroke-opacity": 0 },
    },
    {
      id: "fire-selected", type: "circle", source: "fires", filter: ["==", ["get", "id"], -1],
      paint: { "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": light ? "#0C4A6E" : "#7DD3FC", "circle-stroke-width": 2.5, "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 9, 14, 18] },
    },
  ];
}

const LAYER_GROUPS: Record<LayerKey, string[]> = {
  fires: [...WAVES.map((w) => w.id), "fire-clusters", "fire-cluster-count", "fire-single", "fire-heat", "fire-footprint", "fire-footprint-line", "fire-pulse", "fire-dots-glow", "fire-dots", "fire-sat-label", "fire-new", "fire-selected"],
  protected: ["pa-fill", "pa-line"],
  admin: ["prov-line", "prov-on", "prov-label", "dist-line", "dist-label", "commune-line", "commune-label"],
  wind: ["wind-line"],
  risk: ["risk-fill", "risk-line"],
  zones: ["zones-fill", "zones-line"],
  cpa: ["cpa-fill", "cpa-line"],
  villages: ["village-point", "village-label"],
};

/** Overlay labels shown in Khmer in Khmer mode (their data has name_km / village_names_kh), fire points included. */
const KHMER_OVERLAY_LABELS = ["prov-label", "dist-label", "commune-label", "village-label", "fire-sat-label"];

function withOverlay(base: StyleSpecification, light: boolean, layers: Record<LayerKey, boolean>): StyleSpecification {
  const vis = (id: string) => {
    const group = (Object.keys(LAYER_GROUPS) as LayerKey[]).find((k) => LAYER_GROUPS[k].includes(id));
    return group && !layers[group] ? "none" : "visible";
  };
  return {
    ...base,
    sources: {
      ...base.sources,
      pa: { type: "geojson", data: "/geo/protected_areas.geojson", attribution: "Protected areas: Open Development Cambodia" },
      zones: { type: "geojson", data: "/api/v1/layers/management-zones", attribution: "Management zones: Open Development Cambodia" },
      cpa: { type: "geojson", data: "/api/v1/layers/community-protected-areas", attribution: "Community protected areas: Open Development Cambodia" },
      villages: { type: "geojson", data: EMPTY, attribution: "Village names: MEF DataEF; positions are approximate ADM3 commune-centroid fallbacks" },
      provinces: { type: "geojson", data: "/geo/provinces.geojson", attribution: "Admin areas: geoBoundaries (ODbL / CC BY 4.0, ODC)" },
      districts: { type: "geojson", data: "/geo/districts.geojson" },
      communes: { type: "geojson", data: "/api/v1/layers/communes", attribution: "Commune boundaries: geoBoundaries / Open Development Cambodia" },
      risk: { type: "geojson", data: EMPTY },
      wind: { type: "geojson", data: EMPTY, attribution: "Wind: Open-Meteo (CC BY 4.0)" },
      route: { type: "geojson", data: EMPTY, attribution: 'Routes: <a href="https://routing.openstreetmap.de" target="_blank" rel="noreferrer">FOSSGIS OSRM</a>' },
      "fires-c": { type: "geojson", data: EMPTY, cluster: true, clusterMaxZoom: 6, clusterRadius: 46, attribution: "Fires: NASA FIRMS VIIRS (NOAA-20, NOAA-21)" },
      fires: { type: "geojson", data: EMPTY, promoteId: "id" },
      footprints: { type: "geojson", data: EMPTY },
    },
    layers: [
      ...base.layers,
      ...overlayLayers(light).map((l) => ({ ...l, layout: { ...(l.layout ?? {}), visibility: vis(l.id) } }) as LayerSpecification),
    ],
  };
}

export default function FireMap({
  detections,
  now,
  layers = DEFAULT_LAYERS,
  riskCells = [],
  wind = [],
  focus = null,
  selectedId = null,
  onSelect,
  controls = true,
  popups = true,
  province = "",
  onLayersChange,
  padding,
  className = "",
  interactive = true,
  hash = false,
  controlsClassName = "bottom-10 right-3",
  here = null,
}: FireMapProps) {
  const { t, lang, reduceMotion } = usePrefs();
  const simple = controls === "simple";
  const [kmPlaces, setKmPlaces] = useState<KhmerPlaces>({});
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  // True while the view is the default "all of Cambodia" one; it is then kept centered on resize.
  const homeView = useRef(true);
  const [ready, setReady] = useState(false);
  /** "Click the map to zoom" hint, shown briefly when the wheel is used before the map is clicked. */
  const [wheelHint, setWheelHint] = useState(false);
  /** Bumped on every style load (mode switch), so per-style settings are applied again. */
  const [styleTick, setStyleTick] = useState(0);
  const [webgl, setWebgl] = useState(true);
  const [mode, setMode] = useState<BaseMode>("satellite");
  const [proj, setProj] = useState<ProjectionMode>("mercator");
  const [tilesFailed, setTilesFailed] = useState(false);
  const [menu, setMenu] = useState<null | "mode" | "layers">(null);
  const popup = useRef<maplibregl.Popup | null>(null);
  const khLabels = useRef<ReturnType<typeof attachKhmerLabels> | null>(null);
  // Directions (panel + route on the map)
  const [dirTarget, setDirTarget] = useState<DirectionsTarget | null>(null);
  const [dirStart, setDirStart] = useState<[number, number] | null>(null);
  const [startSource, setStartSource] = useState<StartSource | null>(null);
  const [picking, setPicking] = useState(false);
  const [route, setRoute] = useState<Route | null>(null);
  const pickingRef = useRef(false);
  pickingRef.current = picking;
  // "You are here": live position from the My location button. Stays in the browser, never sent anywhere.
  const [me, setMe] = useState<{ lat: number; lon: number; acc: number } | null>(null);
  const [tracking, setTracking] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const flyToMe = useRef(false);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const seen = useRef<Set<number> | null>(null);
  const freshIds = useRef<Set<number>>(new Set());
  const byId = useMemo(() => new Map(detections.map((d) => [d.id, d])), [detections]);
  const routeData = useMemo(() => routeGeoJSON(dirTarget, dirStart, route), [dirTarget, dirStart, route]);
  const latest = useRef({ detections, now, layers, riskCells, wind, byId, lang, selectedId, routeData, kmPlaces });
  latest.current = { detections, now, layers, riskCells, wind, byId, lang, selectedId, routeData, kmPlaces };
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  // Restore the remembered map mode / projection once.
  useEffect(() => {
    if (simple) return; // no mode switcher: always the satellite map
    setMode(readPref<BaseMode>(MODE_KEY, BASE_MODES, "satellite"));
    setProj(readPref<ProjectionMode>(PROJ_KEY, ["mercator", "globe"], "mercator"));
  }, [simple]);

  // Khmer place names for the fire points. If they can't load, the English names stay.
  useEffect(() => {
    if (lang !== "km") return;
    let alive = true;
    loadKhmerPlaces().then((names) => alive && setKmPlaces(names)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [lang]);

  const pushData = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("fires")) return;
    const { detections: list, now: at, riskCells: rc, wind: w } = latest.current;
    const fc = detectionsGeoJSON(list, at ?? Date.now(), freshIds.current, latest.current.kmPlaces);
    (map.getSource("fires") as GeoJSONSource | undefined)?.setData(fc);
    (map.getSource("fires-c") as GeoJSONSource | undefined)?.setData(fc);
    (map.getSource("footprints") as GeoJSONSource | undefined)?.setData(footprintsGeoJSON(list));
    (map.getSource("risk") as GeoJSONSource | undefined)?.setData(riskGeoJSON(rc));
    (map.getSource("wind") as GeoJSONSource | undefined)?.setData(windGeoJSON(w));
    (map.getSource("route") as GeoJSONSource | undefined)?.setData(latest.current.routeData);
    if (map.getLayer("fire-selected")) map.setFilter("fire-selected", ["==", ["get", "id"], latest.current.selectedId ?? -1]);
  }, []);

  // Create the map once.
  useEffect(() => {
    if (!box.current) return;
    if (!hasWebGL()) {
      setWebgl(false);
      return;
    }
    const map = new maplibregl.Map({
      container: box.current,
      style: outlineStyle(),
      bounds: CAMBODIA_BOUNDS,
      fitBoundsOptions: { padding: 24 },
      maxZoom: 18,
      // Keep the view on Cambodia: no zooming out to the whole region/world, and no
      // panning far away. The bounds leave a margin of neighbouring countries for context.
      minZoom: 5.5,
      maxBounds: [[99.5, 8.0], [110.5, 17.0]],
      attributionControl: { compact: true },
      interactive,
      hash,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    map.touchZoomRotate.disableRotation();
    mapRef.current = map;
    // The wheel scrolls the page until the map is clicked; after that it zooms the map,
    // until the pointer leaves the map again. Once the map is zoomed out as far as it goes,
    // scrolling further down hands the wheel back to the page, so people can scroll past it.
    // maxBounds stops the zoom above minZoom on big screens, so the real limit is the zoom
    // at which the map area exactly fills the screen (512 px tiles, Web Mercator).
    const container = box.current;
    let wheelOn = simple; // the Mini App map has no page to scroll past
    const minViewZoom = () => {
      const b = map.getMaxBounds();
      if (!b) return map.getMinZoom();
      const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
      const fx = (b.getEast() - b.getWest()) / 360;
      const fy = (merc(b.getNorth()) - merc(b.getSouth())) / (2 * Math.PI);
      const { clientWidth: w, clientHeight: h } = container;
      return Math.max(map.getMinZoom(), Math.log2(w / (512 * fx)), Math.log2(h / (512 * fy)));
    };
    let hintTimer: ReturnType<typeof setTimeout> | undefined;
    const activate = () => {
      wheelOn = true;
      setWheelHint(false);
    };
    const deactivate = () => {
      wheelOn = simple;
    };
    const stopPageScroll = (e: WheelEvent) => {
      if (!interactive) return;
      if (!wheelOn && !e.ctrlKey) {
        e.stopPropagation(); // MapLibre never sees it; the browser scrolls the page
        setWheelHint(true);
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => setWheelHint(false), 1500);
        return;
      }
      // Zooming out while already fully zoomed out: let the page scroll down instead.
      if (e.deltaY > 0 && !e.ctrlKey && map.getZoom() <= minViewZoom() + 0.02) {
        e.stopPropagation();
        return;
      }
      e.preventDefault();
    };
    container.addEventListener("pointerdown", activate);
    container.addEventListener("mouseleave", deactivate);
    container.addEventListener("wheel", stopPageScroll, { passive: false, capture: true });
    // Place names in Khmer (OpenStreetMap names + our admin areas) when the site is in Khmer.
    khLabels.current = attachKhmerLabels(map, KHMER_OVERLAY_LABELS);
    khLabels.current.setLang(latest.current.lang);

    let baseErrors = 0;
    map.on("error", (e) => {
      const src = (e as unknown as { sourceId?: string }).sourceId;
      if (src && BASE_SOURCES.has(src) && ++baseErrors >= 4) setTilesFailed(true);
    });

    const hit = ["fire-dots", "fire-single", "fire-clusters", "fire-hit"];
    map.on("click", (e) => {
      // Directions: "Choose on map" takes the next click as the start.
      if (pickingRef.current) {
        setDirStart([e.lngLat.lng, e.lngLat.lat]);
        setStartSource("map");
        setPicking(false);
        return;
      }
      if (map.getLayer("village-point")) {
        const village = map.queryRenderedFeatures(e.point, { layers: ["village-point"] })[0];
        if (village) {
          const names = (latest.current.lang === "km" ? village.properties?.village_names_kh : village.properties?.village_names_en) as string[] | undefined;
          const list = (names ?? []).map((name) => "<li>" + esc(name) + "</li>").join("");
          const place = [village.properties?.commune_en, village.properties?.district_en, village.properties?.province_en].filter(Boolean).map(esc).join(", ");
          const title = latest.current.lang === "km" ? "ឈ្មោះភូមិ (ទីតាំងប្រហែល)" : "Village names (approximate location)";
          popup.current?.remove();
          popup.current = new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "320px" })
            .setLngLat((village.geometry as GeoJSON.Point).coordinates as [number, number])
            .setHTML("<strong>" + title + "</strong><div>" + place + "</div><ul style=\"margin:8px 0;padding-left:20px;max-height:180px;overflow:auto\">" + list + "</ul><small>Approximate commune center; village boundaries/coordinates are not in the MEF source.</small>")
            .addTo(map);
          return;
        }
      }
      const hitLayers = { layers: hit.filter((l) => map.getLayer(l)) };
      const { x, y } = e.point;
      // A finger is bigger than a dot: when nothing is right under it, look just around the tap.
      const f = map.queryRenderedFeatures(e.point, hitLayers)[0] ?? map.queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]], hitLayers)[0];
      if (!f) {
        selectRef.current?.(null);
        return;
      }
      if (f.layer.id === "fire-clusters") {
        const src = map.getSource("fires-c") as GeoJSONSource;
        src.getClusterExpansionZoom(f.properties.cluster_id as number).then((z) => {
          map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.min(z + 0.5, 9), duration: 700 });
        });
        return;
      }
      const d = latest.current.byId.get(f.properties.id as number);
      if (d) selectRef.current?.(d);
    });
    for (const l of [...hit, "village-point"]) {
      map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
    }
    // Basemap icons we do not use (POIs) are replaced by an empty image instead of a warning.
    map.on("styleimagemissing", (e) => {
      if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    });
    map.on("style.load", () => {
      setReady(true);
      setStyleTick((n) => n + 1);
      pushData();
    });
    // Attribution stays collapsed until the user opens it with the "i" button (MapLibre re-opens it
    // whenever a source adds credits, which would put it under the time slider).
    const attrib = box.current.querySelector(".maplibregl-ctrl-attrib");
    let userOpened = false;
    attrib?.querySelector(".maplibregl-ctrl-attrib-button")?.addEventListener("click", () => (userOpened = !userOpened));
    const attribObs = new MutationObserver(() => {
      if (!userOpened && attrib?.classList.contains("maplibregl-compact-show")) attrib.classList.remove("maplibregl-compact-show");
    });
    if (attrib) attribObs.observe(attrib, { attributes: true, attributeFilter: ["class"] });

    // Keep Cambodia centered when the map box changes size (sidebar toggle, fullscreen, window
    // resize) — until the user pans/zooms or something else moves the view on purpose.
    let selfMove = false;
    // A shared link with a view in the URL hash keeps that view.
    homeView.current = !(hash && window.location.hash.length > 1);
    map.on("moveend", () => {
      if (!selfMove) homeView.current = false;
    });
    // Zooming out stops at the "whole Cambodia" view for this box size, so the country
    // always fills the map instead of shrinking into the sea around it.
    const fitMinZoom = () => {
      const cam = map.cameraForBounds(CAMBODIA_BOUNDS, { padding: padding ?? 24 });
      if (cam?.zoom !== undefined && Number.isFinite(cam.zoom)) map.setMinZoom(Math.max(5.5, cam.zoom));
    };
    const recenter = () => {
      if (!mapRef.current) return;
      const home = homeView.current;
      selfMove = true;
      map.resize();
      fitMinZoom(); // may nudge the zoom up; that is not the user moving the map
      if (home) map.fitBounds(CAMBODIA_BOUNDS, { padding: padding ?? 24, duration: 0 });
      selfMove = false;
    };
    map.once("load", recenter);
    const resizeObs = new ResizeObserver(recenter);
    resizeObs.observe(container);

    return () => {
      resizeObs.disconnect();
      attribObs.disconnect();
      khLabels.current?.destroy();
      khLabels.current = null;
      popup.current?.remove();
      container.removeEventListener("wheel", stopPageScroll, { capture: true });
      container.removeEventListener("pointerdown", activate);
      container.removeEventListener("mouseleave", deactivate);
      clearTimeout(hintTimer);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Base style (mode) + overlay. Restyles keep our sources/layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const ctrl = new AbortController();
    const target: BaseMode = tilesFailed ? "outline" : mode;
    buildBaseStyle(target, ctrl.signal)
      .catch(() => {
        if (!ctrl.signal.aborted) setTilesFailed(true);
        return outlineStyle();
      })
      .then((base) => {
        if (ctrl.signal.aborted) return;
        map.setStyle(withOverlay(base, isLightBase(target), latest.current.layers), { diff: false });
      });
    return () => ctrl.abort();
  }, [mode, tilesFailed]);

  useEffect(() => {
    khLabels.current?.setLang(lang);
  }, [lang]);

  // Directions: draw the route, show the whole trip, crosshair while choosing a start.
  useEffect(() => {
    (mapRef.current?.getSource("route") as GeoJSONSource | undefined)?.setData(routeData);
  }, [routeData, styleTick]);
  useEffect(() => {
    const canvas = mapRef.current?.getCanvas();
    if (canvas) canvas.style.cursor = picking ? "crosshair" : "";
  }, [picking]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !route || !dirTarget) return;
    const pts = [...route.line.coordinates, dirTarget.to, ...(dirStart ? [dirStart] : [])];
    let [w, s, e, n] = [180, 90, -180, -90];
    for (const [x, y] of pts) [w, s, e, n] = [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)];
    map.fitBounds([[w, s], [e, n]], { padding: dirPadding(map.getContainer()), duration: reduceMotion ? 0 : 900, maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);
  const closeDirections = () => {
    setDirTarget(null);
    setDirStart(null);
    setStartSource(null);
    setPicking(false);
    setRoute(null);
  };

  // Projection (2D map / 3D globe)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const apply = () => map.setProjection({ type: proj });
    if (map.isStyleLoaded()) apply();
    map.on("style.load", apply);
    return () => {
      map.off("style.load", apply);
    };
  }, [proj, ready]);

  // Layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getLayer("fire-dots")) return;
    for (const k of Object.keys(LAYER_GROUPS) as LayerKey[]) {
      for (const id of LAYER_GROUPS[k]) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", layers[k] ? "visible" : "none");
    }
  }, [layers, ready, styleTick]);

  // The village point cache is larger than the other optional overlays; request it only on demand.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource("villages") as GeoJSONSource | undefined;
    source?.setData(layers.villages ? "/api/v1/layers/villages" : EMPTY);
  }, [layers.villages, ready, styleTick]);

  // The chosen province's border (Mini App).
  useEffect(() => {
    const map = mapRef.current;
    if (ready && map?.getLayer("prov-on")) map.setFilter("prov-on", ["==", ["get", "name"], province]);
  }, [province, ready, styleTick]);

  // Data. New detections (after the first load) get a short fade-in ring.
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(detections.map((d) => d.id));
      freshIds.current = new Set();
    } else {
      freshIds.current = new Set(detections.filter((d) => !seen.current!.has(d.id)).map((d) => d.id));
      detections.forEach((d) => seen.current!.add(d.id));
    }
    pushData();
  }, [detections, now, riskCells, wind, ready, pushData]);

  // Khmer names arrived: put them on the points (without counting any fire as new).
  useEffect(pushData, [kmPlaces, pushData]);

  // Selected detection: ring + popup + fly-to.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getLayer("fire-selected")) return;
    if (map.getLayer("fire-selected")) map.setFilter("fire-selected", ["==", ["get", "id"], selectedId ?? -1]);
    popup.current?.remove();
    const d = selectedId != null ? byId.get(selectedId) : undefined;
    if (!d) return;
    if (!popups) {
      // Close enough to read the place name beside the point.
      map.flyTo({ center: [d.lon, d.lat], zoom: Math.max(map.getZoom(), 9.6), duration: reduceMotion ? 0 : 900, essential: true, padding: NO_PADDING });
      return;
    }
    popup.current = new maplibregl.Popup({ closeButton: true, anchor: "bottom", maxWidth: "min(290px, calc(100vw - 72px))", offset: 14, className: "fire-popup" })
      .setLngLat([d.lon, d.lat])
      .setHTML(popupHTML(d, lang, t, latest.current.kmPlaces))
      .addTo(map);
    // The card sits above the point: move the point down by half the card so the card is centred on the map.
    const cardH = popup.current.getElement()?.offsetHeight ?? 340;
    const room = Math.min((cardH + 14) / 2, map.getContainer().clientHeight / 2 - 20);
    map.flyTo({ center: [d.lon, d.lat], zoom: Math.max(map.getZoom(), 12), offset: [0, room], duration: reduceMotion ? 0 : 1200, essential: true, padding: NO_PADDING });
    popup.current.getElement()?.querySelector("[data-fp=zoom]")?.addEventListener("click", () => {
      map.flyTo({ center: [d.lon, d.lat], zoom: Math.max(map.getZoom() + 2, 15), duration: reduceMotion ? 0 : 900, essential: true, padding });
    });
    popup.current.getElement()?.querySelector("[data-fp=dir]")?.addEventListener("click", () => {
      const place = d.protected_area || firePlaceFull(d, lang, latest.current.kmPlaces) || t(M.fireDetection);
      setRoute(null);
      setDirTarget({ to: [d.lon, d.lat], name: place });
      popup.current?.remove();
    });
    popup.current.on("close", () => {
      if (latest.current.selectedId === d.id) selectRef.current?.(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, ready, lang, kmPlaces]);

  // Show the "you are here" point: the live position wins over one the page passed in.
  const point = me ?? here;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!point) {
      meMarker.current?.remove();
      meMarker.current = null;
      return;
    }
    if (!meMarker.current) {
      const el = document.createElement("div");
      el.className = "me-marker";
      el.setAttribute("role", "img");
      // Teardrop location pin (like Font Awesome's location-pin), its tip on the position.
      el.innerHTML =
        '<span class="me-marker-halo"></span>' +
        '<svg class="me-marker-pin" viewBox="0 0 24 32" aria-hidden="true">' +
        '<path d="M12 1C5.9 1 1 5.9 1 12c0 7.9 9.6 17.8 10.1 18.3a1.3 1.3 0 0 0 1.8 0C13.4 29.8 23 19.9 23 12 23 5.9 18.1 1 12 1z"/>' +
        "</svg>";
      meMarker.current = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([point.lon, point.lat]).addTo(map);
    } else {
      meMarker.current.setLngLat([point.lon, point.lat]);
    }
    meMarker.current.getElement().setAttribute("aria-label", t(M.youAreHere));
    meMarker.current.getElement().title = t(M.youAreHere);
    if (me && flyToMe.current) {
      flyToMe.current = false;
      map.flyTo({ center: [me.lon, me.lat], zoom: Math.max(map.getZoom(), 12), duration: reduceMotion ? 0 : 900, padding });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [point?.lat, point?.lon, ready, lang]);

  // Stop following the position when the map goes away.
  useEffect(() => () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    meMarker.current?.remove();
  }, []);

  // External focus (search box, "largest fire", province list).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    // Leaving the whole-country view: stop the load/resize re-fit to Cambodia from undoing this move.
    homeView.current = false;
    const duration = reduceMotion ? 0 : 1100;
    if ("bbox" in focus) {
      const [w, s, e, n] = focus.bbox;
      map.fitBounds([[w, s], [e, n]], { padding: padding ?? 48, duration, maxZoom: 13 });
    } else {
      map.flyTo({ center: [focus.lon, focus.lat], zoom: focus.zoom ?? 12, duration, essential: true, padding });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  // Pulsing ring on critical fires + fade-in ring on new ones. Pauses when hidden, off-screen,
  // or with reduced motion.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || reduceMotion) return;
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (box.current) io.observe(box.current);
    const start = performance.now();
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden || !map.getLayer("fire-pulse")) return;
      // Signal rings: each grows out from its circle and fades, one after another.
      for (const { id, r, phase } of WAVES) {
        if (!map.getLayer(id)) continue;
        const w = ((ts - start) / 3600 + phase) % 1;
        const grow = 1 - Math.pow(1 - w, 3); // ease out: quick start, gentle finish
        const fadeIn = Math.min(1, w / 0.12);
        map.setPaintProperty(id, "circle-radius", r + 1 + grow * 22);
        map.setPaintProperty(id, "circle-stroke-width", 3.2 - grow * 1.6);
        map.setPaintProperty(id, "circle-stroke-opacity", fadeIn * Math.pow(1 - w, 1.1));
      }
      const p = ((ts - start) % 1800) / 1800;
      map.setPaintProperty("fire-pulse", "circle-radius", 8 + p * 18);
      map.setPaintProperty("fire-pulse", "circle-stroke-opacity", 0.8 * (1 - p));
      const f = Math.min(1, (ts - start) / 1500);
      if (map.getLayer("fire-new")) {
        map.setPaintProperty("fire-new", "circle-radius", 6 + f * 14);
        map.setPaintProperty("fire-new", "circle-stroke-opacity", freshIds.current.size ? 0.9 * (1 - f) : 0);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [ready, reduceMotion, detections]);

  const chooseMode = (m: BaseMode) => {
    setMode(m);
    setTilesFailed(false);
    setMenu(null);
    try {
      window.localStorage.setItem(MODE_KEY, m);
    } catch {
      /* storage blocked */
    }
  };
  const toggleProj = () => {
    const next: ProjectionMode = proj === "globe" ? "mercator" : "globe";
    setProj(next);
    try {
      window.localStorage.setItem(PROJ_KEY, next);
    } catch {
      /* storage blocked */
    }
  };

  if (!webgl) {
    return (
      <div className={`grid place-items-center bg-panel p-6 text-center text-muted ${className}`}>
        <p>{t(M.noWebgl)}</p>
      </div>
    );
  }

  const btn = (simple ? "h-11 w-11" : "h-9 w-9 sm:h-11 sm:w-11") + " grid place-items-center text-text transition-colors hover:bg-raised focus-visible:outline-2";

  const locate = () => {
    setGeoMsg(null);
    if (!("geolocation" in navigator)) {
      setGeoMsg(t(M.geoNone));
      return;
    }
    flyToMe.current = true;
    if (me) {
      // Already following: just bring the point back into view.
      mapRef.current?.flyTo({ center: [me.lon, me.lat], zoom: Math.max(mapRef.current.getZoom(), 12), duration: reduceMotion ? 0 : 900, padding });
      flyToMe.current = false;
    }
    if (watchId.current !== null) return;
    setTracking(true);
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy }),
      (err) => {
        setGeoMsg(err.code === err.PERMISSION_DENIED ? t(M.geoDenied) : t(M.geoNone));
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
        setTracking(false);
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
    );
  };

  return (
    <div data-directions={dirTarget ? "open" : undefined} className={`isolate overflow-hidden ${className || "relative h-full w-full"}`}>
      <div ref={box} className="h-full w-full" data-base={tilesFailed ? "outline" : mode} />
      <p aria-hidden className={`pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/60 px-4 py-2 text-[14px] text-white transition-opacity duration-300 ${wheelHint ? "opacity-100" : "opacity-0"}`}>
        {t({ km: "ចុចលើផែនទី ដើម្បីពង្រីក ឬបង្រួម", en: "Click the map to zoom with the scroll wheel" })}
      </p>
      {geoMsg && (
        <p role="status" className="absolute left-1/2 top-16 z-10 -translate-x-1/2 rounded-xl border border-edge bg-panel/95 px-3 py-2 text-[14px] text-text shadow-(--shadow-card)">
          {geoMsg}
        </p>
      )}
      {tilesFailed && (
        <p role="status" className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-xl border border-edge bg-panel/95 px-3 py-2 text-[14px] text-muted shadow-(--shadow-card)">
          {t(M.tilesFailed)}
        </p>
      )}
      {dirTarget && (
        <div className="absolute left-1/2 top-1/2 z-30 flex max-h-[50%] w-[min(270px,calc(100%-96px))] -translate-x-1/2 -translate-y-1/2 flex-col sm:max-h-[60%] sm:w-75">
          <DirectionsPanel
            target={dirTarget}
            start={dirStart}
            startSource={startSource}
            picking={picking}
            onStart={(at, src) => {
              setDirStart(at);
              setStartSource(src);
            }}
            onPicking={setPicking}
            onRoute={setRoute}
            onStep={(at) => mapRef.current?.flyTo({ center: at, zoom: Math.max(mapRef.current.getZoom(), 15), duration: reduceMotion ? 0 : 800, padding: dirPadding(mapRef.current.getContainer()) })}
            onClose={closeDirections}
          />
        </div>
      )}
      {controls && (
        <div className={`absolute z-10 flex flex-col items-end gap-2 ${controlsClassName}`}>
          {menu === "mode" && (
            <div role="menu" aria-label={t(M.mapMode)} className="w-48 overflow-hidden rounded-xl border border-edge bg-panel/95 py-1 shadow-(--shadow-card) backdrop-blur">
              {BASE_MODES.map((m) => (
                <button key={m} role="menuitemradio" aria-checked={mode === m} type="button" onClick={() => chooseMode(m)}
                  className={`flex min-h-11 w-full items-center justify-between px-3 text-left text-[15px] hover:bg-raised ${mode === m ? "text-accent" : "text-text"}`}>
                  {t(M.modes[m])}
                  {mode === m && <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />}
                </button>
              ))}
              <div className="my-1 border-t border-edge" />
              <button type="button" role="menuitem" onClick={() => { toggleProj(); setMenu(null); }} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[15px] text-text hover:bg-raised">
                {proj === "globe" ? <Box aria-hidden className="h-4 w-4" /> : <Globe2 aria-hidden className="h-4 w-4" />}
                {proj === "globe" ? t(M.flat) : t(M.globe)}
              </button>
            </div>
          )}
          {menu === "layers" && onLayersChange && (
            <div role="group" aria-label={t(M.layers)} className="w-56 rounded-xl border border-edge bg-panel/95 py-1 shadow-(--shadow-card) backdrop-blur">
              {(Object.keys(LAYER_GROUPS) as LayerKey[]).map((k) => (
                <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-[15px] text-text hover:bg-raised">
                  <input type="checkbox" className="h-4 w-4 accent-[#7DD3FC]" checked={layers[k]} onChange={(e) => onLayersChange({ ...layers, [k]: e.target.checked })} />
                  {t(M.layer[k])}
                </label>
              ))}
            </div>
          )}
          <div className="flex flex-col overflow-hidden rounded-xl border border-edge bg-panel/95 shadow-(--shadow-card) backdrop-blur">
            <button type="button" className={btn} aria-label={t(M.zoomIn)} title={t(M.zoomIn)} onClick={() => mapRef.current?.zoomIn()}>
              <Plus aria-hidden className="h-4 w-4" />
            </button>
            <button type="button" className={`${btn} border-t border-edge`} aria-label={t(M.zoomOut)} title={t(M.zoomOut)} onClick={() => mapRef.current?.zoomOut()}>
              <Minus aria-hidden className="h-4 w-4" />
            </button>
            <button type="button" className={`${btn} border-t border-edge ${tracking ? "text-accent" : ""}`} aria-pressed={tracking} aria-label={t(M.myLocation)} title={t(M.myLocation)} onClick={locate}>
              <LocateFixed aria-hidden className="h-4 w-4" />
            </button>
            <button type="button" className={`${btn} border-t border-edge`} aria-label={t(M.fitCambodia)} title={t(M.fitCambodia)}
              onClick={() => {
                const map = mapRef.current;
                if (!map) return;
                map.fitBounds(CAMBODIA_BOUNDS, { padding: padding ?? 24, duration: reduceMotion ? 0 : 900 });
                map.once("moveend", () => (homeView.current = true));
              }}>
              <Maximize aria-hidden className="h-4 w-4" />
            </button>
            {onLayersChange && (
              <button type="button" className={`${btn} border-t border-edge ${menu === "layers" ? "text-accent" : ""}`} aria-expanded={menu === "layers"} aria-label={t(M.layers)} title={t(M.layers)} onClick={() => setMenu(menu === "layers" ? null : "layers")}>
                <Layers aria-hidden className="h-4 w-4" />
              </button>
            )}
            {!simple && <button type="button" className={`${btn} border-t border-edge ${menu === "mode" ? "text-accent" : ""}`} aria-expanded={menu === "mode"} aria-label={t(M.mapMode)} title={t(M.mapMode)} onClick={() => setMenu(menu === "mode" ? null : "mode")}>
              {proj === "globe" ? <Globe2 aria-hidden className="h-4 w-4" /> : <MapModeIcon mode={tilesFailed ? "outline" : mode} />}
            </button>}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Map padding for the route. The directions card sits in the middle of the map, so the route
 * cannot be kept clear of it; this only keeps it off the map's edges and controls.
 */
const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

function dirPadding(el: HTMLElement): maplibregl.PaddingOptions {
  const wide = el.clientWidth >= 640;
  return wide ? { top: 48, bottom: 140, left: 48, right: 80 } : { top: 72, bottom: 160, left: 32, right: 32 };
}

function MapModeIcon({ mode }: { mode: BaseMode }) {
  const fill = { dark: "#141A22", satellite: "#3F6212", terrain: "#A8A29E", light: "#E5E7EB", outline: "#07090C" }[mode];
  return <span aria-hidden className="block h-4 w-4 rounded-sm border border-muted" style={{ background: fill }} />;
}

type T = (l: { km: string; en: string }) => string;

// Lucide icon paths, inlined because the popup is an HTML string (not React).
const ICON = {
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  zoom: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35M11 8v6M8 11h6"/>',
  route: '<polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/>',
};
const icon = (name: keyof typeof ICON, cls = "") =>
  `<svg class="fp-i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

/** Detections this recent get the "New" badge (same cut-off as the map legend's newest colour). */
const NEW_MS = 6 * 3600_000;

function popupHTML(d: Detection, lang: "km" | "en", t: T, km: KhmerPlaces): string {
  const place = firePlaceFull(d, lang, km);
  const conf = (M.conf as Record<string, { km: string; en: string }>)[d.confidence];
  const confTone = d.confidence === "high" ? "warn" : d.confidence === "low" ? "muted" : "ok";
  const isNew = Date.now() - Date.parse(d.time_utc) <= NEW_MS;
  const day = d.daynight === "D", night = d.daynight === "N";
  const field = (label: string, value: string) => `<div class="fp-f"><p class="fp-l">${esc(label)}</p>${value}</div>`;
  const ai =
    d.score !== null
      ? `${esc(t(M.aiScore))}: <span class="num">${Math.round(d.score * 100)}%</span> · ${esc(t(M.riskNote))}`
      : `${esc(t(M.aiScore))}: ${esc(d.satellite === "N21" ? t(M.aiOnlyN20) : t(M.aiNone))}`;
  return `<div class="fp" lang="${lang}">
  <header class="fp-head">
    <p class="fp-badge">${icon("flame")}<span>${esc(t(M.fireDetection))}</span>${isNew ? `<span class="fp-new">${esc(t(M.newBadge))}</span>` : ""}</p>
    <h3 class="fp-title">${esc(t(M.detailsTitle))}</h3>
  </header>
  <section class="fp-when">
    <p class="fp-l">${esc(t(M.detected))}</p>
    <p class="fp-time">${icon("clock")}<span class="num">${esc(localTime(d.time_utc, lang))}</span></p>
    <p class="fp-sub">${esc(zoneLabel(Date.parse(d.time_utc)))} · ${esc(ageText(d.time_utc, lang))}</p>
  </section>
  <section class="fp-grid">
    <div class="fp-col">
      ${field(t(M.satellite), `<p class="fp-v">${esc(d.satellite_label)} <span class="fp-chip">VIIRS · 375 m</span></p>`)}
      ${field(t(M.frp), `<p class="fp-v fp-fire">${icon("flame")}<span class="num">${esc(num(d.frp, 1))} MW</span></p>`)}
      ${field(t(M.confidence), `<p class="fp-v"><span class="fp-chip fp-${confTone}">${esc(conf ? t(conf) : d.confidence)}</span></p>`)}
      ${field(t(M.dayNight), `<p class="fp-v">${day ? icon("sun", "fp-sun") : night ? icon("moon") : ""}<span>${esc(day ? t(M.day) : night ? t(M.night) : "—")}</span></p>`)}
    </div>
    <div class="fp-col">
      ${field(t(M.protectedArea), `<p class="fp-v fp-wrap">${d.protected_area ? icon("shield", "fp-shield") : ""}<span>${esc(d.protected_area ?? t(M.none))}</span></p>`)}
      ${field(t(M.place), `<p class="fp-v fp-wrap">${icon("pin", "fp-muted")}<span>${esc(place || "—")}</span></p>`)}
    </div>
  </section>
  <div class="fp-src">
    <p>${esc(t(M.source))}: NASA FIRMS · ${esc(d.satellite_label)} VIIRS</p>
    <p class="fp-ai">${ai}</p>
  </div>
  <div class="fp-actions">
    <button type="button" class="fp-btn" data-fp="zoom">${icon("zoom")}<span>${esc(t(M.zoomIn))}</span></button>
    <button type="button" class="fp-btn fp-primary" data-fp="dir">${icon("route")}<span>${esc(t(M.directions))}</span></button>
  </div>
</div>`;
}
