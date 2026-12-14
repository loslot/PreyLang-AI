"use client";

import maplibregl, { type ExpressionSpecification, type GeoJSONSource, type LayerSpecification, type StyleSpecification } from "maplibre-gl";
import type * as GeoJSON from "geojson"; // explicit, so the editor always finds these types
import { Box, Globe2, Layers, Maximize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Detection, FireCell, WindCell } from "@/lib/api";
import { MAP_LABELS } from "@/lib/mapLabels";
import { M } from "@/lib/mapStrings";
import { usePrefs } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";
import { CAMBODIA_BOUNDS, DEFAULT_LAYERS, type Focus, type LayerKey } from "./mapTypes";
import { BASE_MODES, BASE_SOURCES, FONT, buildBaseStyle, isLightBase, outlineStyle, type BaseMode, type ProjectionMode } from "./basemaps";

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
  /** Map mode switcher and zoom buttons, bottom-right. */
  controls?: boolean;
  /** Layer toggles (rendered by the map when onLayersChange is given). */
  onLayersChange?: (next: Record<LayerKey, boolean>) => void;
  padding?: maplibregl.PaddingOptions;
  className?: string;
  interactive?: boolean;
  /** Where the control stack sits (Tailwind position classes). */
  controlsClassName?: string;
  /** Keep the view in the URL hash (#zoom/lat/lon) so it can be shared. */
  hash?: boolean;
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

function detectionsGeoJSON(list: Detection[], now: number, fresh: Set<number>): GeoJSON.FeatureCollection {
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
export const RISK_MAP_COLORS = { CRITICAL: "#DC2626", HIGH: "#F97316", MEDIUM: "#FBBF24", LOW: "#FEF08A", NONE: "#94A3B8" } as const;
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
const WAVE_SIZES: { key: string; filter: ExpressionSpecification; r: number; color: string | ExpressionSpecification }[] = [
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
  return [
    { id: "risk-fill", type: "fill", source: "risk", paint: { "fill-color": ["match", ["get", "risk"], "CRITICAL", RISK_MAP_COLORS.CRITICAL, "HIGH", RISK_MAP_COLORS.HIGH, "MEDIUM", RISK_MAP_COLORS.MEDIUM, RISK_MAP_COLORS.LOW], "fill-opacity": 0.22 } },
    { id: "risk-line", type: "line", source: "risk", paint: { "line-color": ["match", ["get", "risk"], "CRITICAL", RISK_MAP_COLORS.CRITICAL, "HIGH", RISK_MAP_COLORS.HIGH, "MEDIUM", RISK_MAP_COLORS.MEDIUM, RISK_MAP_COLORS.LOW], "line-width": 1, "line-opacity": 0.6 } },
    { id: "pa-fill", type: "fill", source: "pa", paint: { "fill-color": paMain, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.035, 12, 0.06] } },
    { id: "pa-line", type: "line", source: "pa", paint: { "line-color": paMain, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 12, 1.6], "line-opacity": 0.4, "line-dasharray": [2, 1.5] } },
    { id: "prov-line", type: "line", source: "provinces", paint: { "line-color": adminLine, "line-width": 1, "line-opacity": 0.45 } },
    { id: "dist-line", type: "line", source: "districts", minzoom: 8, paint: { "line-color": adminLine, "line-width": 0.6, "line-opacity": 0.3, "line-dasharray": [3, 2] } },
    { id: "wind-line", type: "line", source: "wind", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": light ? "#0C4A6E" : "#7DD3FC", "line-width": 1.4, "line-opacity": 0.75 } },
    // zoom < 7: clusters, each sending out signal rings (animated; hidden with reduced motion)
    ...WAVE_SIZES.flatMap((w) => WAVE_PHASES.map((_, i) => ({
      id: `fire-wave-${w.key}-${i}`, type: "circle", source: "fires-c", maxzoom: 6.9, filter: w.filter,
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
        "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 6.5, 0, 7, 0.9, 9.5, 0.6, 11, 0],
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
    {
      id: "fire-dots", type: "circle", source: "fires", minzoom: 8,
      paint: {
        "circle-color": FIRE_RISK_C,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, FRP_RADIUS(0.7), 12, FRP_RADIUS(1), 16, FRP_RADIUS(1.5)] as never,
        "circle-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 9.5, ["*", 0.7, AGE_OPACITY], 11, AGE_OPACITY] as never,
        "circle-stroke-color": light ? "#7C2D12" : "#07090C",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 8, 0, 11, 1],
        "circle-stroke-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 11, 0.8],
      },
    },
    {
      id: "fire-sat-label", type: "symbol", source: "fires", minzoom: 11,
      layout: {
        "text-field": ["get", "place"],
        "text-font": FONT,
        "text-size": 13,
        "text-offset": [0, 1.2],
        "text-anchor": "top",
        "text-optional": true,
        // when labels would overlap, the strongest fire keeps its name
        "symbol-sort-key": ["-", 0, ["get", "frp"]],
      },
      paint: {
        "text-color": light ? "#111827" : "#FFFFFF",
        "text-halo-color": light ? "#FFFFFF" : "#07090C",
        "text-halo-width": 2,
        "text-halo-blur": 0.5,
        "text-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0, 11.7, 1],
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
  fires: [...WAVES.map((w) => w.id), "fire-clusters", "fire-cluster-count", "fire-single", "fire-heat", "fire-footprint", "fire-footprint-line", "fire-pulse", "fire-dots", "fire-sat-label", "fire-new", "fire-selected"],
  protected: ["pa-fill", "pa-line"],
  admin: ["prov-line", "dist-line"],
  wind: ["wind-line"],
  risk: ["risk-fill", "risk-line"],
};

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
      provinces: { type: "geojson", data: "/geo/provinces.geojson", attribution: "Admin areas: geoBoundaries (ODbL / CC BY 4.0, ODC)" },
      districts: { type: "geojson", data: "/geo/districts.geojson" },
      risk: { type: "geojson", data: EMPTY },
      wind: { type: "geojson", data: EMPTY, attribution: "Wind: Open-Meteo (CC BY 4.0)" },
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
  onLayersChange,
  padding,
  className = "",
  interactive = true,
  hash = false,
  controlsClassName = "bottom-10 right-3",
}: FireMapProps) {
  const { t, lang, reduceMotion } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  /** Bumped on every style load (mode switch), so per-style settings are applied again. */
  const [styleTick, setStyleTick] = useState(0);
  const [webgl, setWebgl] = useState(true);
  const [mode, setMode] = useState<BaseMode>("satellite");
  const [proj, setProj] = useState<ProjectionMode>("mercator");
  const [tilesFailed, setTilesFailed] = useState(false);
  const [menu, setMenu] = useState<null | "mode" | "layers">(null);
  const popup = useRef<maplibregl.Popup | null>(null);
  const labels = useRef<maplibregl.Marker[]>([]);
  const seen = useRef<Set<number> | null>(null);
  const freshIds = useRef<Set<number>>(new Set());
  const byId = useMemo(() => new Map(detections.map((d) => [d.id, d])), [detections]);
  const latest = useRef({ detections, now, layers, riskCells, wind, byId, lang, selectedId });
  latest.current = { detections, now, layers, riskCells, wind, byId, lang, selectedId };
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  // Restore the remembered map mode / projection once.
  useEffect(() => {
    setMode(readPref<BaseMode>(MODE_KEY, BASE_MODES, "satellite"));
    setProj(readPref<ProjectionMode>(PROJ_KEY, ["mercator", "globe"], "mercator"));
  }, []);

  const pushData = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("fires")) return;
    const { detections: list, now: at, riskCells: rc, wind: w } = latest.current;
    const fc = detectionsGeoJSON(list, at ?? Date.now(), freshIds.current);
    (map.getSource("fires") as GeoJSONSource | undefined)?.setData(fc);
    (map.getSource("fires-c") as GeoJSONSource | undefined)?.setData(fc);
    (map.getSource("footprints") as GeoJSONSource | undefined)?.setData(footprintsGeoJSON(list));
    (map.getSource("risk") as GeoJSONSource | undefined)?.setData(riskGeoJSON(rc));
    (map.getSource("wind") as GeoJSONSource | undefined)?.setData(windGeoJSON(w));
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
      minZoom: 2,
      attributionControl: { compact: true },
      interactive,
      hash,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    map.touchZoomRotate.disableRotation();
    mapRef.current = map;

    let baseErrors = 0;
    map.on("error", (e) => {
      const src = (e as unknown as { sourceId?: string }).sourceId;
      if (src && BASE_SOURCES.has(src) && ++baseErrors >= 4) setTilesFailed(true);
    });

    const hit = ["fire-dots", "fire-single", "fire-clusters", "fire-hit"];
    map.on("click", (e) => {
      const feats = map.queryRenderedFeatures(e.point, { layers: hit.filter((l) => map.getLayer(l)) });
      const f = feats[0];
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
    for (const l of hit) {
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

    return () => {
      attribObs.disconnect();
      popup.current?.remove();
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

  // Selected detection: ring + popup + fly-to.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getLayer("fire-selected")) return;
    if (map.getLayer("fire-selected")) map.setFilter("fire-selected", ["==", ["get", "id"], selectedId ?? -1]);
    popup.current?.remove();
    const d = selectedId != null ? byId.get(selectedId) : undefined;
    if (!d) return;
    map.flyTo({ center: [d.lon, d.lat], zoom: Math.max(map.getZoom(), 12), duration: reduceMotion ? 0 : 1200, essential: true, padding });
    popup.current = new maplibregl.Popup({ closeButton: true, maxWidth: "320px", offset: 14, className: "fire-popup" })
      .setLngLat([d.lon, d.lat])
      .setHTML(popupHTML(d, lang, t))
      .addTo(map);
    popup.current.on("close", () => {
      if (latest.current.selectedId === d.id) selectRef.current?.(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, ready, lang]);

  // External focus (search box, "largest fire", province list).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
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

  // Khmer place names as HTML (MapLibre cannot shape Khmer). English uses the basemap labels.
  useEffect(() => {
    const map = mapRef.current;
    labels.current.forEach((m) => m.remove());
    labels.current = [];
    if (!map || !ready) return;
    // In Khmer, Latin names of provinces, cities and countries would double the Khmer labels:
    // hide them until zoom 9, where the Khmer labels stop and towns/villages matter.
    for (const l of map.getStyle().layers ?? []) {
      if (l.type !== "symbol" || !/^(place|label)_(state|city|country)/.test(l.id)) continue;
      const orig = (l.metadata as { origMin?: number } | undefined)?.origMin ?? l.minzoom ?? 0;
      map.setLayerZoomRange(l.id, lang === "km" ? Math.max(9, orig) : orig, l.maxzoom ?? 24);
    }
    if (lang !== "km") return;
    for (const l of MAP_LABELS) {
      if (l.kind === "country" || l.kind === "water") continue;
      const el = document.createElement("span");
      el.className = "map-label";
      el.lang = "km";
      el.dataset.kind = l.kind;
      el.dataset.tier = String(l.tier);
      el.textContent = l.name.km;
      labels.current.push(new maplibregl.Marker({ element: el }).setLngLat([l.lon, l.lat]).addTo(map));
    }
    const tier = () => box.current?.setAttribute("data-zoom-tier", map.getZoom() < 7 ? "1" : "2");
    tier();
    map.on("zoom", tier);
    return () => {
      map.off("zoom", tier);
    };
  }, [lang, ready, styleTick]);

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

  const btn = "grid h-11 w-11 place-items-center text-text transition-colors hover:bg-raised focus-visible:outline-2";

  return (
    <div className={`isolate overflow-hidden ${className || "relative h-full w-full"}`}>
      <div ref={box} className="h-full w-full" data-base={tilesFailed ? "outline" : mode} />
      {tilesFailed && (
        <p role="status" className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-xl border border-edge bg-panel/95 px-3 py-2 text-[14px] text-muted shadow-(--shadow-card)">
          {t(M.tilesFailed)}
        </p>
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
            <button type="button" className={`${btn} border-t border-edge`} aria-label={t(M.fitCambodia)} title={t(M.fitCambodia)}
              onClick={() => mapRef.current?.fitBounds(CAMBODIA_BOUNDS, { padding: padding ?? 24, duration: reduceMotion ? 0 : 900 })}>
              <Maximize aria-hidden className="h-4 w-4" />
            </button>
            {onLayersChange && (
              <button type="button" className={`${btn} border-t border-edge ${menu === "layers" ? "text-accent" : ""}`} aria-expanded={menu === "layers"} aria-label={t(M.layers)} title={t(M.layers)} onClick={() => setMenu(menu === "layers" ? null : "layers")}>
                <Layers aria-hidden className="h-4 w-4" />
              </button>
            )}
            <button type="button" className={`${btn} border-t border-edge ${menu === "mode" ? "text-accent" : ""}`} aria-expanded={menu === "mode"} aria-label={t(M.mapMode)} title={t(M.mapMode)} onClick={() => setMenu(menu === "mode" ? null : "mode")}>
              {proj === "globe" ? <Globe2 aria-hidden className="h-4 w-4" /> : <MapModeIcon mode={tilesFailed ? "outline" : mode} />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MapModeIcon({ mode }: { mode: BaseMode }) {
  const fill = { dark: "#141A22", satellite: "#3F6212", terrain: "#A8A29E", light: "#E5E7EB", outline: "#07090C" }[mode];
  return <span aria-hidden className="block h-4 w-4 rounded-sm border border-muted" style={{ background: fill }} />;
}

type T = (l: { km: string; en: string }) => string;

function popupHTML(d: Detection, lang: "km" | "en", t: T): string {
  const place = [d.commune, d.district, d.province].filter(Boolean).join(", ");
  const conf = (M.conf as Record<string, { km: string; en: string }>)[d.confidence];
  const rows: [string, string][] = [
    [t(M.detected), `<span class="num">${esc(cambodiaTime(d.time_utc, lang))}</span> <span class="faint">${esc(t(M.cambodiaTime))}</span>`],
    [t(M.satellite), esc(d.satellite_label)],
    [t(M.frp), `<span class="num">${esc(d.frp.toFixed(1))} MW</span>`],
    [t(M.confidence), esc(conf ? t(conf) : d.confidence)],
    [t(M.dayNight), esc(d.daynight === "D" ? t(M.day) : d.daynight === "N" ? t(M.night) : "—")],
    [t(M.protectedArea), esc(d.protected_area ?? t(M.none))],
    [t(M.place), esc(place || "—")],
    [
      t(M.aiScore),
      d.score !== null
        ? `<span class="num">${Math.round(d.score * 100)}%</span> <span class="faint">${esc(t(M.riskNote))}</span>`
        : `<span class="faint">${esc(d.satellite === "N21" ? t(M.aiOnlyN20) : t(M.aiNone))}</span>`,
    ],
  ];
  return `<div class="fp" lang="${lang}"><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>
  <p class="fp-src">NASA FIRMS · ${esc(d.satellite_label)} VIIRS · 375 m</p></div>`;
}
