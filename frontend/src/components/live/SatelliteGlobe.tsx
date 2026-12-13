"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MLMap, MapGeoJSONFeature, MapMouseEvent, StyleSpecification } from "maplibre-gl";
import type { Detection } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { DottedGlobe, G, GlobeTipBody, type Hover } from "./DottedGlobe";

const KH: [number, number] = [104.9, 12.6];
const START: [number, number] = [38, 6];
/** How far past the whole-globe view the intro zooms into Cambodia (1 = twice as close). */
const KH_ZOOM_IN = 2;
/** Strongest fire in a group decides its colour (same scale as the rest of the site). */
const FRP = ["coalesce", ["get", "maxFrp"], ["get", "frp"]];
const FIRE_COLOR = ["step", FRP, "#FCD34D", 12, "#FB923C", 40, "#F97316", 100, "#EF4444"];
/** Groups get a slightly bigger ring the more fires they hold. */
const SIZE = ["case", ["has", "point_count"], ["interpolate", ["linear"], ["get", "point_count"], 2, 1.15, 40, 1.6], 1];
const EOX_ATTR =
  '<a href="https://s2maps.eu" target="_blank" rel="noreferrer">Sentinel-2 cloudless 2024</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0';

/** MapLibre globe radius in CSS px at zoom z (world size = 512 · 2^z, radius = size / 2π), and back. */
const radiusAt = (z: number) => (512 * Math.pow(2, z)) / (2 * Math.PI);
const zoomForRadius = (r: number) => Math.log2((r * 2 * Math.PI) / 512);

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
      { id: "sat", type: "raster", source: "eox", paint: { "raster-fade-duration": 200 } },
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

    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (cancelled) return;
      const w = el.clientWidth || 400;
      const h = el.clientHeight || 400;
      const homeR = Math.min(w, h) * 0.53 * scale;
      const globeZoom = zoomForRadius(homeR);
      const home = globeZoom + KH_ZOOM_IN;
      /** Largest round "window" the globe may grow to; past this, zooming magnifies inside the circle. */
      const lensMax = Math.min(homeR * 1.15, w / 2 - 4, h * 0.75);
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
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          renderWorldCopies: false,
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
      m.touchZoomRotate.disableRotation();
      m.keyboard.disableRotation();
      // No on-map credit control: the imagery credit is listed in the landing page Data sources section.

      // ---- Keep the globe round: clip the canvas to a circle around the planet ----
      const clip = () => {
        const canvas = m.getCanvas();
        const cx = el.clientWidth / 2;
        const cy = el.clientHeight / 2;
        const r = radiusAt(m.getZoom());
        const lens = Math.min(r * 1.02, lensMax);
        canvas.style.clipPath = `circle(${lens}px at ${cx}px ${cy}px)`;
      };

      let hoverKey = "";
      let hoverToken = 0;
      const setHov = (h: Hover, key: string, filter: unknown[]) => {
        if (!loadedRef.current) return;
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
        if (!reduceMotion) m.flyTo({ center: KH, zoom: home, duration: 2600, essential: true, curve: 1.2 });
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
      {/* MapLibre forces position:relative on its container, so it must size itself inside a positioned box. */}
      <div className="absolute inset-0">
        <div ref={mapEl} role="img" aria-label={t(G.label)} className="h-full w-full" />
      </div>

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
