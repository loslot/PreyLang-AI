"use client";

import maplibregl, { type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import { WindParticles } from "./WindParticles";
import { useEffect, useRef, useState } from "react";
import type { Incident } from "@/lib/api";
import { DUR, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { MAP_CONTROL_LABELS, MAP_LABELS } from "@/lib/mapLabels";
import { districtAt, loadDistricts } from "@/lib/places";
import { EOX_TILES, RISK_MAP_COLORS } from "@/components/map/riskColors";
import { attachKhmerLabels } from "@/components/map/khmerLabels";

export const CAMBODIA_BOUNDS: [number, number, number, number] = [102.3, 10.35, 107.65, 14.7];

const BASEMAP_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

const SATELLITE_ATTRIBUTION =
  '<a href="https://s2maps.eu" target="_blank" rel="noreferrer">Sentinel-2 cloudless 2024</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0';

/** Satellite basemap (Sentinel-2 cloudless, same as the public map) with a light overlay of roads and boundaries. */
const BASEMAP_LAYERS: maplibregl.LayerSpecification[] = [
  // Full-colour imagery, like the public map.
  { id: "bm-satellite", type: "raster", source: "sat", paint: { "raster-fade-duration": 150 } },
  {
    id: "bm-roads",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 7,
    filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
    paint: { "line-color": "#FCD34D", "line-opacity": 0.55, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.6, 12, 2.2] },
  },
  {
    id: "bm-admin",
    type: "line",
    source: "omt",
    "source-layer": "boundary",
    filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
    paint: { "line-color": "#FFFFFF", "line-opacity": 0.35, "line-width": 0.8, "line-dasharray": [3, 2] },
  },
  {
    id: "bm-country",
    type: "line",
    source: "omt",
    "source-layer": "boundary",
    filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
    paint: { "line-color": "#FFFFFF", "line-opacity": 0.5, "line-width": 1 },
  },
];

/**
 * Small-town names from the basemap, only when zoomed in. In Khmer mode they are drawn
 * as HTML in Khmer (MapLibre cannot shape Khmer script; see components/map/khmerLabels.ts).
 */
const TOWN_LABEL_ID = "bm-towns";
const LABEL_LAYERS: maplibregl.LayerSpecification[] = [
  {
    id: TOWN_LABEL_ID,
    type: "symbol",
    source: "omt",
    "source-layer": "place",
    filter: ["in", ["get", "class"], ["literal", ["town", "village"]]],
    minzoom: 9,
    layout: {
      "text-field": ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 9, 11, 12, 13],
      "text-max-width": 8,
    },
    paint: { "text-color": "#FFFFFF", "text-halo-color": "rgba(0,0,0,0.75)", "text-halo-width": 1.4 },
  },
];

const BASEMAP_LAYER_IDS = [...BASEMAP_LAYERS, ...LABEL_LAYERS].map((l) => l.id);

/** Signal rings sent out by every fire, like the public map (three rings a third of a cycle apart). */
const WAVE_IDS = ["incident-wave-0", "incident-wave-1", "incident-wave-2"] as const;

export const RISK_COLOR: maplibregl.ExpressionSpecification = [
  "match",
  ["get", "risk"],
  "CRITICAL", RISK_MAP_COLORS.CRITICAL,
  "HIGH", RISK_MAP_COLORS.HIGH,
  "MEDIUM", RISK_MAP_COLORS.MEDIUM,
  "LOW", RISK_MAP_COLORS.LOW,
  RISK_MAP_COLORS.NONE,
];

export const STYLE: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    sat: {
      type: "raster",
      tiles: EOX_TILES,
      tileSize: 256,
      maxzoom: 15,
      attribution: SATELLITE_ATTRIBUTION,
    },
    omt: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: BASEMAP_ATTRIBUTION },
    border: {
      type: "geojson",
      data: "/geo/cambodia_border.geojson",
      attribution: "Border: geoBoundaries (ODbL)",
    },
    areas: {
      type: "geojson",
      data: "/geo/protected_areas.geojson",
      attribution: "Protected areas: Open Development Cambodia",
    },
    incidents: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#0D1117" } },
    ...BASEMAP_LAYERS,
    { id: "areas-fill", type: "fill", source: "areas", paint: { "fill-color": "#7DD3FC", "fill-opacity": 0.05 } },
    {
      id: "areas-line",
      type: "line",
      source: "areas",
      paint: { "line-color": "#7DD3FC", "line-opacity": 0.55, "line-width": 0.9 },
    },
    {
      id: "border-glow",
      type: "line",
      source: "border",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": "#FFFFFF",
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 6, 10, 10],
        "line-blur": ["interpolate", ["linear"], ["zoom"], 5, 4, 10, 7],
        "line-opacity": 0.28,
      },
    },
    {
      id: "border-edge",
      type: "line",
      source: "border",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#F8FAFC", "line-opacity": 0.95, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 1.8, 10, 2.8] },
    },
    ...LABEL_LAYERS,
    {
      id: "critical-pulse",
      type: "circle",
      source: "incidents",
      filter: ["==", ["get", "risk"], "CRITICAL"],
      paint: {
        "circle-radius": 8,
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-color": "#EF4444",
        "circle-stroke-width": 1.5,
        "circle-stroke-opacity": 0,
      },
    },
    ...WAVE_IDS.map((id) => ({
      id,
      type: "circle" as const,
      source: "incidents",
      paint: {
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-color": RISK_COLOR,
        "circle-stroke-width": 2,
        "circle-radius": 6,
        "circle-stroke-opacity": 0,
        // updated every frame: no built-in easing (it would make the rings lag)
        "circle-radius-transition": { duration: 0, delay: 0 },
        "circle-stroke-width-transition": { duration: 0, delay: 0 },
        "circle-stroke-opacity-transition": { duration: 0, delay: 0 },
      },
    })),
    {
      // Quiet glow, only under real detections.
      id: "incidents-glow",
      type: "circle",
      source: "incidents",
      paint: {
        "circle-color": RISK_COLOR,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 12, 10, 26],
        "circle-blur": 1,
        "circle-opacity": 0.35,
        "circle-opacity-transition": { duration: 280 },
      },
    },
    {
      id: "incidents",
      type: "circle",
      source: "incidents",
      paint: {
        "circle-color": RISK_COLOR,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["case", ["<=", ["get", "rank"], 5], 6, 4], 10, ["case", ["<=", ["get", "rank"], 5], 11, 8]],
        "circle-stroke-color": "#FFFFFF",
        "circle-stroke-width": 2,
        "circle-opacity": 0.95,
        "circle-stroke-opacity": 0.95,
        "circle-opacity-transition": { duration: 280 },
        "circle-stroke-opacity-transition": { duration: 280 },
      },
    },
    {
      id: "incident-selected",
      type: "circle",
      source: "incidents",
      filter: ["==", ["get", "id"], -1],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 11, 10, 18],
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-color": "#7DD3FC",
        "circle-stroke-width": 1.5,
      },
    },
    {
      // Small radar ring that sweeps outward from the selected fire.
      id: "incident-radar",
      type: "circle",
      source: "incidents",
      filter: ["==", ["get", "id"], -1],
      paint: {
        "circle-radius": 12,
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-color": "#7DD3FC",
        "circle-stroke-width": 1,
        "circle-stroke-opacity": 0,
      },
    },
  ],
};

/** cubic-bezier(0.22, 1, 0.36, 1) for MapLibre camera easing. */
export function forestEase(t: number): number {
  const [x1, y1, x2, y2] = [0.22, 1, 0.36, 1];
  const bez = (a: number, b: number, u: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u ** 2 * (1 - u) + u ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (bez(x1, x2, mid) < t) lo = mid;
    else hi = mid;
  }
  return bez(y1, y2, (lo + hi) / 2);
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export interface MapPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface Props {
  incidents: Incident[];
  ranked: boolean;
  selectedId: number | null;
  onSelect: (id: number) => void;
  padding: MapPadding;
}

export default function MapView({ incidents, ranked, selectedId, onSelect, padding }: Props) {
  const { t, lang, reduceMotion } = usePrefs();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<Map<number, maplibregl.Marker>>(new Map());
  const placeLabels = useRef<HTMLSpanElement[]>([]);
  const nameLabels = useRef<maplibregl.Marker[]>([]);
  const khLabels = useRef<ReturnType<typeof attachKhmerLabels> | null>(null);
  const [shapes, setShapes] = useState<Awaited<ReturnType<typeof loadDistricts>> | null>(null);
  const basemapDownRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [basemapDown, setBasemapDown] = useState(false);
  const [webgl, setWebgl] = useState(true);

  onSelectRef.current = onSelect;

  // Create the map once.
  useEffect(() => {
    if (!container.current) return;
    if (!hasWebGL()) {
      setWebgl(false);
      return;
    }
    const map = new maplibregl.Map({
      container: container.current,
      style: STYLE,
      bounds: CAMBODIA_BOUNDS,
      fitBoundsOptions: { padding: 24 },
      minZoom: 4.5,
      maxZoom: 14,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    khLabels.current = attachKhmerLabels(map);

    let tileErrors = 0;
    const hideBasemap = () => {
      BASEMAP_LAYER_IDS.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", "none"));
      basemapDownRef.current = true;
      setBasemapDown(true);
    };
    map.on("error", (e) => {
      const src = (e as unknown as { sourceId?: string }).sourceId;
      if (src === "sat") {
        // Satellite tiles failing (offline/blocked) -> hide after a few errors.
        if (++tileErrors >= 4) hideBasemap();
        return;
      }
      if (src !== "omt") return;
      // Road/label TileJSON failed: hide only those overlay layers, keep the imagery.
      const loadedTileJson = Boolean((map.getSource("omt") as { tiles?: string[] } | undefined)?.tiles);
      if (!loadedTileJson) {
        BASEMAP_LAYER_IDS.filter((id) => id !== "bm-satellite").forEach(
          (id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", "none"),
        );
      }
    });
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      map.once("load", hideBasemap);
    }

    // Place names in the site language. Not clickable.
    placeLabels.current = MAP_LABELS.map((l) => {
      const el = document.createElement("span");
      el.className = "map-label";
      el.dataset.kind = l.kind;
      el.dataset.tier = String(l.tier);
      el.setAttribute("aria-hidden", "true");
      new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([l.lon, l.lat]).addTo(map);
      return el;
    });
    const setZoomTier = () => {
      if (container.current) container.current.dataset.zoomTier = map.getZoom() >= 7 ? "2" : "1";
    };
    setZoomTier();
    map.on("zoomend", setZoomTier);

    map.on("load", () => {
      container.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      setReady(true);
    });
    map.on("click", "incidents", (e) => {
      const id = e.features?.[0]?.properties?.id;
      if (typeof id === "number") onSelectRef.current(id);
    });
    map.on("mouseenter", "incidents", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "incidents", () => (map.getCanvas().style.cursor = ""));

    const markerMap = markers.current;
    return () => {
      markerMap.forEach((m) => m.remove());
      markerMap.clear();
      placeLabels.current = [];
      khLabels.current?.destroy();
      khLabels.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Map language: place labels, basemap town labels, control tooltips.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    placeLabels.current.forEach((el, i) => {
      el.textContent = MAP_LABELS[i].name[lang];
      el.lang = lang;
    });
    khLabels.current?.setLang(lang);
    if (ready && !basemapDownRef.current && map.getLayer(TOWN_LABEL_ID)) {
      map.setLayoutProperty(TOWN_LABEL_ID, "visibility", "visible");
    }
    const root = container.current;
    const setTitle = (selector: string, text: string) => {
      const btn = root?.querySelector<HTMLElement>(selector);
      if (!btn) return;
      btn.title = text;
      btn.setAttribute("aria-label", text);
    };
    setTitle(".maplibregl-ctrl-zoom-in", t(MAP_CONTROL_LABELS.zoomIn));
    setTitle(".maplibregl-ctrl-zoom-out", t(MAP_CONTROL_LABELS.zoomOut));
    setTitle(".maplibregl-ctrl-attrib-button", t(MAP_CONTROL_LABELS.attribution));
    // t changes with lang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, ready]);

  // Incident data + rank tags for the top five.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("incidents") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: incidents.map((i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [i.longitude, i.latitude] },
        properties: { id: i.id, risk: i.risk_level ?? "NONE", rank: ranked ? i.priority_rank : 999 },
      })),
    });

    markers.current.forEach((m) => m.remove());
    markers.current.clear();
    if (!ranked) return;
    incidents
      .filter((i) => i.priority_rank <= 5)
      .forEach((i) => {
        const el = document.createElement("div");
        const tag = document.createElement("button");
        tag.type = "button";
        tag.className = "rank-tag";
        tag.textContent = String(i.priority_rank);
        tag.setAttribute("aria-label", `#${i.priority_rank}`);
        el.appendChild(tag);
        tag.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onSelectRef.current(i.id);
        });
        const marker = new maplibregl.Marker({ element: el, anchor: "bottom-left", offset: [6, -6] })
          .setLngLat([i.longitude, i.latitude])
          .addTo(map);
        markers.current.set(i.id, marker);
      });
  }, [incidents, ranked, ready]);

  // Place name under each fire, as on the public map (English letters in both languages).
  // Shown once zoomed in (zoom >= 8) so the country view stays readable.
  useEffect(() => {
    loadDistricts().then(setShapes).catch(() => setShapes([]));
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    nameLabels.current.forEach((m) => m.remove());
    nameLabels.current = [];
    if (!map || !ready) return;
    const top = [...incidents].sort((a, b) => a.priority_rank - b.priority_rank);
    for (const i of top) {
      const d = shapes ? districtAt(shapes, i.latitude, i.longitude) : null;
      const name = i.protected_area_name ?? d?.name ?? "";
      if (!name) continue;
      const el = document.createElement("span");
      el.className = "map-label";
      el.lang = "en";
      el.dataset.kind = "fire";
      el.textContent = name;
      nameLabels.current.push(
        new maplibregl.Marker({ element: el, anchor: "top", offset: [0, 12] }).setLngLat([i.longitude, i.latitude]).addTo(map),
      );
    }
    const show = () => container.current?.setAttribute("data-fire-names", map.getZoom() >= 8 ? "1" : "0");
    show();
    map.on("zoom", show);
    return () => {
      map.off("zoom", show);
    };
  }, [incidents, shapes, ready]);

  // Selection: dim the others, ring the chosen one, fly there.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const sel = selectedId ?? -1;
    const dim: maplibregl.ExpressionSpecification = ["case", ["==", ["get", "id"], sel], 1, 0.25];
    map.setPaintProperty("incidents", "circle-opacity", selectedId === null ? 0.95 : dim);
    map.setPaintProperty("incidents", "circle-stroke-opacity", selectedId === null ? 0.95 : dim);
    map.setPaintProperty("incidents-glow", "circle-opacity", selectedId === null ? 0.35 : ["case", ["==", ["get", "id"], sel], 0.45, 0.06]);
    map.setFilter("incident-selected", ["==", ["get", "id"], sel]);
    map.setFilter("incident-radar", ["==", ["get", "id"], sel]);
    markers.current.forEach((m, id) => {
      const el = m.getElement().firstElementChild as HTMLElement;
      el.dataset.dim = String(selectedId !== null && id !== selectedId);
      el.dataset.selected = String(id === selectedId);
    });

    const inc = incidents.find((i) => i.id === selectedId);
    if (!inc) return;
    const camera = { center: [inc.longitude, inc.latitude] as [number, number], zoom: Math.max(map.getZoom(), 9.5), padding };
    if (reduceMotion) map.jumpTo(camera);
    else map.flyTo({ ...camera, duration: DUR.flight, easing: forestEase, essential: true });
    // Only re-run when the selection changes, not on every list refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, ready]);

  // Keep the visible centre clear of the panels when they open/close.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || selectedId !== null) return;
    map.easeTo({ padding, duration: reduceMotion ? 0 : 280 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [padding.left, padding.right, padding.bottom, ready]);

  // Radar ring on the selected fire (stops when nothing is selected or motion is reduced).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (reduceMotion || selectedId === null) {
      map.setPaintProperty("incident-radar", "circle-stroke-opacity", reduceMotion && selectedId !== null ? 0.6 : 0);
      map.setPaintProperty("incident-radar", "circle-radius", 22);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const period = 2400;
    const tick = (now: number) => {
      if (!document.hidden) {
        const p = ((now - start) % period) / period;
        map.setPaintProperty("incident-radar", "circle-radius", 12 + p * 30);
        map.setPaintProperty("incident-radar", "circle-stroke-opacity", 0.8 * (1 - p));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selectedId, reduceMotion, ready]);

  // CRITICAL fires pulse (the only pulsing thing). Paused when hidden or reduced motion.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (reduceMotion) {
      map.setPaintProperty("critical-pulse", "circle-stroke-opacity", 0);
      for (const id of WAVE_IDS) map.setPaintProperty(id, "circle-stroke-opacity", 0);
      return;
    }
    let raf = 0;
    let start = performance.now();
    const period = 3200; // slow
    const tick = (now: number) => {
      const p = ((now - start) % period) / period;
      map.setPaintProperty("critical-pulse", "circle-radius", 7 + p * 14);
      map.setPaintProperty("critical-pulse", "circle-stroke-opacity", 0.7 * (1 - p));
      WAVE_IDS.forEach((id, i) => {
        const w = ((now - start) / 3600 + i / 3) % 1;
        const grow = 1 - Math.pow(1 - w, 3); // quick start, gentle finish
        map.setPaintProperty(id, "circle-radius", 6 + grow * 20);
        map.setPaintProperty(id, "circle-stroke-width", 3 - grow * 1.6);
        map.setPaintProperty(id, "circle-stroke-opacity", Math.min(1, w / 0.12) * Math.pow(1 - w, 1.1));
      });
      raf = requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        start = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduceMotion, ready]);

  // Wind particles only when Open-Meteo gave a real direction for the selected fire.
  const selectedInc = selectedId === null ? null : incidents.find((i) => i.id === selectedId) ?? null;
  const windFor = selectedInc && selectedInc.wind_toward_deg !== null ? selectedInc : null;

  if (!webgl) {
    return (
      <div className="flex h-full items-center justify-center bg-panel p-6 text-center text-muted">
        <p className="max-w-xs">{t(S.noWebgl)}</p>
      </div>
    );
  }

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" role="region" aria-label={t(S.map)} />
      {basemapDown && (
        <p
          className="absolute rounded-md border border-edge bg-bg/90 px-3 py-1.5 text-sm text-muted"
          style={{ left: padding.left + 12, top: 12 }}
        >
          {t(S.basemapOffline)}
        </p>
      )}
      {ready && mapRef.current && windFor && (
        <WindParticles
          map={mapRef.current}
          lon={windFor.longitude}
          lat={windFor.latitude}
          towardDeg={windFor.wind_toward_deg as number}
          speedKmh={windFor.weather?.wind_speed_kmh ?? null}
        />
      )}
    </div>
  );
}
