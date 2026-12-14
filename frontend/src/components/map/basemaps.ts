import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

/**
 * Free basemaps whose terms allow this use (attribution is shown on the map):
 * - dark / light: OpenFreeMap (no key, no limits), OpenMapTiles schema, © OpenStreetMap contributors (ODbL)
 * - satellite: EOX Sentinel-2 cloudless 2024, CC BY-NC-SA 4.0 (NON-COMMERCIAL use only)
 * - terrain: OpenTopoMap, CC BY-SA 3.0 (light use per their tile policy)
 * - outline: no network tiles at all, only our local Cambodia border (fallback when tiles fail)
 */
export type BaseMode = "dark" | "satellite" | "terrain" | "light" | "outline";
export type ProjectionMode = "mercator" | "globe";

export const BASE_MODES: BaseMode[] = ["dark", "satellite", "terrain", "light"];

export const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
export const FONT = ["Noto Sans Regular"];
export const FONT_BOLD = ["Noto Sans Bold"];

const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
const OFM = `<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · ${OSM}`;
const EOX =
  '<a href="https://s2maps.eu" target="_blank" rel="noreferrer">Sentinel-2 cloudless 2024</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0';
const OTM = `Map: © <a href="https://opentopomap.org" target="_blank" rel="noreferrer">OpenTopoMap</a> (CC BY-SA) · ${OSM} · SRTM`;

/** Latin names only: MapLibre cannot shape Khmer script (Khmer labels are drawn as HTML instead). */
const LATIN_NAME = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name_int"], ""];

function background(color: string): LayerSpecification {
  return { id: "base-bg", type: "background", paint: { "background-color": color } };
}

function borderLayers(dark: boolean): LayerSpecification[] {
  const join = { "line-join": "round", "line-cap": "round" } as const;
  return [
    {
      // soft glow under the border so it stands out on busy imagery
      id: "kh-border-glow",
      type: "line",
      source: "kh-border",
      layout: join,
      paint: {
        "line-color": dark ? "#FFFFFF" : "#1F2937",
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 6, 10, 10],
        "line-blur": ["interpolate", ["linear"], ["zoom"], 5, 4, 10, 7],
        "line-opacity": dark ? 0.28 : 0.18,
      },
    },
    {
      id: "kh-border",
      type: "line",
      source: "kh-border",
      layout: join,
      paint: { "line-color": dark ? "#F8FAFC" : "#1F2937", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 1.8, 10, 2.8], "line-opacity": 0.95 },
    },
  ];
}

const BORDER_SOURCE = {
  type: "geojson" as const,
  data: "/geo/cambodia_border.geojson",
  attribution: "Border: geoBoundaries (ODbL)",
};

function raster(id: string, tiles: string[], attribution: string, maxzoom: number, bg: string): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      [id]: { type: "raster", tiles, tileSize: 256, maxzoom, attribution },
      "kh-border": BORDER_SOURCE,
    },
    layers: [background(bg), { id, type: "raster", source: id, paint: { "raster-fade-duration": 150 } }, ...borderLayers(true)],
  };
}

export function outlineStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: { "kh-border": BORDER_SOURCE },
    layers: [
      background("#07090C"),
      { id: "kh-fill", type: "fill", source: "kh-border", paint: { "fill-color": "#0D1117" } },
      ...borderLayers(true),
    ],
  };
}

/** Sources that belong to the basemap (their tile errors trigger the outline fallback). */
export const BASE_SOURCES = new Set(["openmaptiles", "eox", "otm", "ne2_shaded"]);

async function vectorStyle(name: "dark" | "positron", signal?: AbortSignal): Promise<StyleSpecification> {
  const res = await fetch(`https://tiles.openfreemap.org/styles/${name}`, { signal });
  if (!res.ok) throw new Error(`style ${name}: ${res.status}`);
  const style = (await res.json()) as StyleSpecification;
  const dark = name === "dark";
  for (const src of Object.values(style.sources)) {
    if ("url" in src && typeof src.url === "string" && src.url.includes("openfreemap")) {
      (src as { attribution?: string }).attribution = OFM;
    }
  }
  style.layers = style.layers
    // POI clutter competes with fire dots; keep places, roads, water.
    .filter((l) => !/poi|housenumber/.test(l.id))
    .map((l) => {
      if (l.type === "symbol" && l.layout && "text-field" in l.layout) {
        // origMin: the style's own minzoom, so Khmer mode can raise it and English can restore it.
        return { ...l, metadata: { ...((l.metadata as object) ?? {}), origMin: l.minzoom ?? 0 }, layout: { ...l.layout, "text-field": LATIN_NAME } } as LayerSpecification;
      }
      if (dark && l.type === "background") {
        return { ...l, paint: { ...(l.paint ?? {}), "background-color": "#07090C" } } as LayerSpecification;
      }
      return l;
    });
  style.sources["kh-border"] = BORDER_SOURCE;
  style.layers.push(...borderLayers(dark));
  return style;
}

export async function buildBaseStyle(mode: BaseMode, signal?: AbortSignal): Promise<StyleSpecification> {
  switch (mode) {
    case "dark":
      return vectorStyle("dark", signal);
    case "light":
      return vectorStyle("positron", signal);
    case "satellite":
      return raster("eox", ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg"], EOX, 15, "#07090C");
    case "terrain":
      return raster(
        "otm",
        ["a", "b", "c"].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`),
        OTM,
        17,
        "#0D1117",
      );
    default:
      return outlineStyle();
  }
}

export const isLightBase = (mode: BaseMode) => mode === "light" || mode === "terrain";
