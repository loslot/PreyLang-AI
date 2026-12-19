"use client";

import maplibregl, { type GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { FireCell } from "@/lib/api";
import { MAP_CONTROL_LABELS, MAP_LABELS } from "@/lib/mapLabels";
import { usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { CAMBODIA_BOUNDS, RISK_COLOR, STYLE, hasWebGL } from "@/components/manager/MapView";
import { attachKhmerLabels } from "./khmerLabels";
import type * as GeoJSON from "geojson";

const HALF = 0.125; // a 0.25° cell around its centre

/**
 * Public map: fire cells at the model's 0.25° grid only (never exact points).
 * Followed areas are outlined brighter. "You are here" stays in this browser only.
 */
export interface CellMapProps {
  cells: FireCell[];
  followed?: string[];
  interactive?: boolean;
  /** Shown only on this device; never sent anywhere. */
  here?: { lat: number; lon: number } | null;
  className?: string;
  /**
   * Landing intro: Earth in space flies to Cambodia while fire cells light up in detection order.
   * 4 s, once per browser session, skippable, never with reduced motion.
   */
  intro?: boolean;
  /** Index into cells of the selected cell, or null. */
  selected?: number | null;
  onSelect?: (i: number | null) => void;
  /** Space kept clear when fitting Cambodia (e.g. under a text overlay). */
  fitPadding?: maplibregl.PaddingOptions | number;
}

const INTRO_MS = 4000;
const SKIP = { km: "រំលង", en: "Skip intro" };
const INTRO_KEY = "preylang_intro_seen";
const CELL_LAYERS = ["cells-glow", "cells-fill", "cells-line"] as const;

function cellsGeoJSON(cells: FireCell[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: cells.map((c, i) => ({
      type: "Feature",
      properties: { i, risk: c.risk_level ?? "NONE", n: c.detections },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [c.lon - HALF, c.lat - HALF], [c.lon + HALF, c.lat - HALF], [c.lon + HALF, c.lat + HALF],
          [c.lon - HALF, c.lat + HALF], [c.lon - HALF, c.lat - HALF],
        ]],
      },
    })),
  };
}

function centersGeoJSON(cells: FireCell[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: cells.map((c, i) => ({
      type: "Feature",
      properties: { i, risk: c.risk_level ?? "NONE" },
      geometry: { type: "Point", coordinates: [c.lon, c.lat] },
    })),
  };
}

export default function CellMap({ cells, followed = [], interactive = true, here = null, className = "", intro = false, selected = null, onSelect, fitPadding = 20 }: CellMapProps) {
  const { t, lang, reduceMotion } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const labels = useRef<HTMLSpanElement[]>([]);
  const khLabels = useRef<ReturnType<typeof attachKhmerLabels> | null>(null);
  const hereMarker = useRef<maplibregl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [flying, setFlying] = useState(false);
  const stopIntro = useRef<() => void>(() => undefined);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  // Decided once, before the map exists, so a later prefs change cannot restart it.
  const playIntro = useRef<boolean | null>(null);
  if (playIntro.current === null && typeof window !== "undefined") {
    let seen = false;
    try {
      seen = sessionStorage.getItem(INTRO_KEY) === "1";
    } catch {
      /* storage blocked: treat as seen */
      seen = true;
    }
    playIntro.current = intro && !seen && !reduceMotion;
  }

  useEffect(() => {
    if (!box.current) return;
    if (!hasWebGL()) {
      setWebgl(false);
      return;
    }
    const style = {
      ...STYLE,
      sources: Object.fromEntries(Object.entries(STYLE.sources).filter(([k]) => k !== "incidents")),
      layers: STYLE.layers.filter((l) => !("source" in l) || l.source !== "incidents"),
    };
    style.sources = {
      ...style.sources,
      cells: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      centers: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    };
    style.layers = [
      ...style.layers,
      {
        id: "followed-line",
        type: "line",
        source: "areas",
        filter: ["in", ["get", "name"], ["literal", []]],
        paint: { "line-color": "#7DD3FC", "line-width": 2, "line-opacity": 0.95 },
      },
      {
        id: "cells-glow",
        type: "circle",
        source: "centers",
        paint: { "circle-color": RISK_COLOR, "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 10, 9, 40], "circle-blur": 1, "circle-opacity": 0.35 },
      },
      { id: "cells-fill", type: "fill", source: "cells", paint: { "fill-color": RISK_COLOR, "fill-opacity": 0.5 } },
      { id: "cells-line", type: "line", source: "cells", paint: { "line-color": RISK_COLOR, "line-width": 1.2 } },
      {
        id: "cells-selected",
        type: "line",
        source: "cells",
        filter: ["==", ["get", "i"], -1],
        paint: { "line-color": "#F2F4F7", "line-width": 3 },
      },
    ];
    const globe = playIntro.current === true;
    const map = new maplibregl.Map({
      container: box.current,
      style,
      ...(globe ? { center: [96, 8] as [number, number], zoom: 1.1 } : { bounds: CAMBODIA_BOUNDS, fitBoundsOptions: { padding: fitPadding } }),
      minZoom: globe ? 0 : 4.5,
      maxZoom: 11, // cells are 0.25°: zooming further would only suggest precision we do not have
      attributionControl: { compact: true },
      interactive,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    if (interactive) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.touchZoomRotate.disableRotation();
    map.on("error", () => undefined); // basemap tile errors are not fatal
    khLabels.current = attachKhmerLabels(map);
    labels.current = MAP_LABELS.map((l) => {
      const el = document.createElement("span");
      el.className = "map-label";
      el.dataset.kind = l.kind;
      el.dataset.tier = String(l.tier);
      el.setAttribute("aria-hidden", "true");
      new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([l.lon, l.lat]).addTo(map);
      return el;
    });
    const tier = () => box.current && (box.current.dataset.zoomTier = map.getZoom() >= 7 ? "2" : "1");
    tier();
    map.on("zoomend", tier);
    if (globe) {
      box.current.dataset.intro = "1";
      map.on("style.load", () => map.setProjection({ type: "globe" }));
    }
    map.on("load", () => {
      // Start with the attribution folded to its (i) button so it does not cover the map.
      box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      setReady(true);
    });
    map.on("click", "cells-fill", (e) => {
      const i = e.features?.[0]?.properties?.i;
      if (typeof i === "number") selectRef.current?.(i);
    });
    map.on("click", (e) => {
      if (!map.queryRenderedFeatures(e.point, { layers: ["cells-fill"] }).length) selectRef.current?.(null);
    });
    map.on("mouseenter", "cells-fill", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "cells-fill", () => (map.getCanvas().style.cursor = ""));
    mapRef.current = map;
    return () => {
      khLabels.current?.destroy();
      khLabels.current = null;
      map.remove();
      mapRef.current = null;
    };
    // fitPadding is read once when the map is created; changing it later must not rebuild the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  useEffect(() => {
    labels.current.forEach((el, i) => {
      el.textContent = MAP_LABELS[i].name[lang];
      el.lang = lang;
    });
    khLabels.current?.setLang(lang);
    const root = box.current;
    root?.querySelector(".maplibregl-ctrl-zoom-in")?.setAttribute("aria-label", t(MAP_CONTROL_LABELS.zoomIn));
    root?.querySelector(".maplibregl-ctrl-zoom-out")?.setAttribute("aria-label", t(MAP_CONTROL_LABELS.zoomOut));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("cells") as GeoJSONSource).setData(cellsGeoJSON(cells));
    (map.getSource("centers") as GeoJSONSource).setData(centersGeoJSON(cells));
  }, [cells, ready]);

  // Globe intro: runs once when the map and the (already loaded) cells are ready.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || playIntro.current !== true) return;
    playIntro.current = false;
    try {
      sessionStorage.setItem(INTRO_KEY, "1");
    } catch {
      /* ignore */
    }
    const n = cells.length;
    const show = (k: number) => CELL_LAYERS.forEach((id) => map.setFilter(id, ["<", ["get", "i"], k]));
    show(0);
    setFlying(true);
    const cam = map.cameraForBounds(CAMBODIA_BOUNDS, { padding: fitPadding });
    let raf = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      map.stop();
      if (cam) map.jumpTo(cam);
      CELL_LAYERS.forEach((id) => map.setFilter(id, null));
      map.setMinZoom(4.5);
      if (box.current) delete box.current.dataset.intro;
      setFlying(false);
    };
    stopIntro.current = finish;
    if (cam) map.flyTo({ ...cam, duration: INTRO_MS, curve: 1.3, essential: true });
    const start = performance.now();
    // Cells are sorted by first detection time; reveal them in that order during the last 70%.
    const tick = (now: number) => {
      const p = (now - start) / INTRO_MS;
      show(Math.floor(n * Math.min(1, Math.max(0, (p - 0.3) / 0.7))));
      if (p >= 1) finish();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      finish();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Selected cell: outline it, dim the others, fly to it (1200 ms, instant with reduced motion).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const on = selected !== null && selected >= 0 && selected < cells.length;
    map.setFilter("cells-selected", ["==", ["get", "i"], on ? selected : -1]);
    const dim = (base: number) => (on ? ["case", ["==", ["get", "i"], selected], base, base * 0.35] : base) as maplibregl.ExpressionSpecification | number;
    map.setPaintProperty("cells-fill", "fill-opacity", dim(0.5));
    map.setPaintProperty("cells-glow", "circle-opacity", dim(0.35));
    if (on) {
      const c = cells[selected];
      map.flyTo({ center: [c.lon, c.lat], zoom: Math.max(map.getZoom(), 8), duration: reduceMotion ? 0 : 1200, essential: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setFilter("followed-line", ["in", ["get", "name"], ["literal", followed]]);
  }, [followed, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    hereMarker.current?.remove();
    hereMarker.current = null;
    if (here) {
      const el = document.createElement("span");
      el.className = "here-dot";
      el.setAttribute("aria-hidden", "true");
      hereMarker.current = new maplibregl.Marker({ element: el }).setLngLat([here.lon, here.lat]).addTo(map);
    }
  }, [here, ready]);

  if (!webgl) {
    return (
      <div className={`flex items-center justify-center bg-panel p-6 text-center text-muted ${className}`}>
        <p className="max-w-xs">{t(S.noWebgl)}</p>
      </div>
    );
  }
  // MapLibre sets position: relative on its container, so size an outer box instead.
  return (
    <div className={className}>
      <div ref={box} className="h-full w-full bg-bg" role="region" aria-label={t(S.map)} />
      {flying && (
        <button
          type="button"
          onClick={() => stopIntro.current()}
          className="surface absolute bottom-4 right-4 z-10 min-h-11 rounded-md border border-edge bg-bg/85 px-4 text-sm text-text"
        >
          {t(SKIP)}
        </button>
      )}
    </div>
  );
}
