"use client";

import maplibregl, { type GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { FireCell } from "@/lib/api";
import { MAP_CONTROL_LABELS, MAP_LABELS } from "@/lib/mapLabels";
import { usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { CAMBODIA_BOUNDS, RISK_COLOR, STYLE, hasWebGL } from "@/components/manager/MapView";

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
}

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

export default function CellMap({ cells, followed = [], interactive = true, here = null, className = "" }: CellMapProps) {
  const { t, lang } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const labels = useRef<HTMLSpanElement[]>([]);
  const hereMarker = useRef<maplibregl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [webgl, setWebgl] = useState(true);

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
        paint: { "line-color": "#5EEAD4", "line-width": 2, "line-opacity": 0.95 },
      },
      {
        id: "cells-glow",
        type: "circle",
        source: "centers",
        paint: { "circle-color": RISK_COLOR, "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 10, 9, 40], "circle-blur": 1, "circle-opacity": 0.35 },
      },
      { id: "cells-fill", type: "fill", source: "cells", paint: { "fill-color": RISK_COLOR, "fill-opacity": 0.5 } },
      { id: "cells-line", type: "line", source: "cells", paint: { "line-color": RISK_COLOR, "line-width": 1.2 } },
    ];
    const map = new maplibregl.Map({
      container: box.current,
      style,
      bounds: CAMBODIA_BOUNDS,
      fitBoundsOptions: { padding: 20 },
      minZoom: 4.5,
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
    map.on("load", () => {
      // Start with the attribution folded to its (i) button so it does not cover the map.
      box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      setReady(true);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    labels.current.forEach((el, i) => {
      el.textContent = MAP_LABELS[i].name[lang];
      el.lang = lang;
    });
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
      <div className={`flex items-center justify-center bg-canopy p-6 text-center text-moss ${className}`}>
        <p className="max-w-xs">{t(S.noWebgl)}</p>
      </div>
    );
  }
  // MapLibre sets position: relative on its container, so size an outer box instead.
  return (
    <div className={className}>
      <div ref={box} className="h-full w-full" role="region" aria-label={t(S.map)} />
    </div>
  );
}
