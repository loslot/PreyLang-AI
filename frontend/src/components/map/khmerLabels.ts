import type maplibregl from "maplibre-gl";
import type { LayerSpecification, MapGeoJSONFeature } from "maplibre-gl";

/**
 * Map labels in Khmer, like openstreetmap.org, on the same basemap.
 *
 * MapLibre draws text from glyph atlases without shaping, so Khmer (stacked consonants,
 * vowels placed before the consonant) comes out broken. In Khmer mode we therefore keep the
 * map's own label placement (MapLibre still places and collides each label, with its text made
 * invisible) and draw the placed labels as HTML, where the browser shapes Khmer correctly.
 * Each HTML label copies the layer's colour, halo, size, anchor and offset.
 *
 * Names: OpenStreetMap stores Cambodian places in Khmer in `name` (e.g. ភ្នំពេញ); our admin
 * files carry `name_km`. A place with no Khmer name keeps its English name.
 * Line labels (roads, rivers) follow their line and stay as MapLibre draws them.
 */

const KHMER = /[\u1780-\u17FF\u19E0-\u19FF]/;
const KHMER_KEYS = ["name:km", "name_km", "name", "name:latin"];
const LATIN_KEYS = ["name:en", "name_en", "name:latin", "name_int", "name", "display_name"];

export const hasKhmer = (s: unknown): s is string => typeof s === "string" && KHMER.test(s);

/** Khmer name of a feature, or null. */
export function khmerName(p: Record<string, unknown>): string | null {
  for (const k of KHMER_KEYS) if (hasKhmer(p[k])) return p[k] as string;
  return null;
}

function latinName(p: Record<string, unknown>): string {
  for (const k of LATIN_KEYS) {
    const v = p[k];
    if (typeof v === "string" && v && !hasKhmer(v)) return v;
  }
  return "";
}

/** Grouped village names (see /api/v1/layers/villages): "A · B · +3". */
function villageText(p: Record<string, unknown>): string | null {
  let names = p.village_names_kh;
  if (typeof names === "string") {
    try {
      names = JSON.parse(names);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(names) || !names.length) return null;
  return names.slice(0, 2).join(" · ") + (names.length > 2 ? ` · +${names.length - 2}` : "");
}

export function featureTextKm(f: MapGeoJSONFeature): string {
  const p = (f.properties ?? {}) as Record<string, unknown>;
  if ("village_names_kh" in p) return villageText(p) ?? String(p.display_name ?? "");
  if ("commune" in p && !("name" in p)) return khmerName(p) ?? String(p.commune ?? "");
  return khmerName(p) ?? latinName(p);
}

type Layout = Record<string, unknown>;

/**
 * Where the label sits: the point itself, or for an area the label point stored in its data
 * (label_lon / label_lat, see backend/scripts/add_khmer_admin_names.py). Areas come back cut
 * at tile edges, so their own geometry would give one label per tile.
 */
function labelPoint(f: MapGeoJSONFeature): [number, number] | null {
  if (f.geometry.type === "Point") return f.geometry.coordinates as [number, number];
  const p = f.properties ?? {};
  if (typeof p.label_lon === "number" && typeof p.label_lat === "number") return [p.label_lon, p.label_lat];
  return null;
}

/** Labels drawn as HTML in Khmer: point-placed text of the basemap and of the given overlay layers. */
function isTarget(l: LayerSpecification, overlay: Set<string>): boolean {
  if (l.type !== "symbol") return false;
  const layout = (l.layout ?? {}) as Layout;
  if (!("text-field" in layout)) return false;
  if (layout["symbol-placement"] && layout["symbol-placement"] !== "point") return false;
  return overlay.has(l.id) || "source-layer" in l;
}

function css(color: unknown, fallback: string): string {
  if (typeof color === "string") return color;
  // MapLibre Color: toString() gives rgba()
  if (color && typeof color === "object" && "r" in color) return String(color);
  return fallback;
}

const ANCHOR: Record<string, [number, number]> = {
  center: [-50, -50],
  top: [-50, 0],
  bottom: [-50, -100],
  left: [0, -50],
  right: [-100, -50],
  "top-left": [0, 0],
  "top-right": [-100, 0],
  "bottom-left": [0, -100],
  "bottom-right": [-100, -100],
};

interface Placed {
  el: HTMLSpanElement;
  lngLat: [number, number];
  dx: number;
  dy: number;
  ax: number;
  ay: number;
  seen: boolean;
}

/**
 * Attach Khmer labels to a map. `setLang` switches between the map's own labels (en)
 * and the HTML Khmer labels (km). Survives setStyle(): call nothing, it re-applies on style.load.
 */
export function attachKhmerLabels(map: maplibregl.Map, overlayLayerIds: string[] = []) {
  const overlay = new Set(overlayLayerIds);
  const root = document.createElement("div");
  root.className = "kh-labels";
  root.setAttribute("aria-hidden", "true");
  // Under the markers (fires, ranks, popups), over the canvas.
  map.getCanvas().after(root);

  let lang: "km" | "en" = "en";
  /** A style has loaded. (isStyleLoaded() is also false while tiles load, which would lose a language change.) */
  let styled = false;
  const placed = new Map<string, Placed>();
  let targets: string[] = [];
  let frame = 0;
  let lastQuery = 0;

  const position = () => {
    for (const p of placed.values()) {
      const pt = map.project(p.lngLat);
      p.el.style.transform = `translate(${pt.x + p.dx}px, ${pt.y + p.dy}px) translate(${p.ax}%, ${p.ay}%)`;
    }
  };

  /** Original text-opacity of each layer we made invisible (per loaded style). */
  let origOpacity = new Map<string, unknown>();
  const hideMapText = (hide: boolean) => {
    targets = [];
    for (const l of map.getStyle()?.layers ?? []) {
      if (!isTarget(l, overlay)) continue;
      targets.push(l.id);
      if (hide) {
        if (!origOpacity.has(l.id)) origOpacity.set(l.id, map.getPaintProperty(l.id, "text-opacity"));
        map.setPaintProperty(l.id, "text-opacity", 0, { validate: false });
      } else if (origOpacity.has(l.id)) {
        map.setPaintProperty(l.id, "text-opacity", (origOpacity.get(l.id) ?? undefined) as never, { validate: false });
        origOpacity.delete(l.id);
      }
    }
  };

  const refresh = () => {
    lastQuery = performance.now();
    if (lang !== "km") return;
    const layers = targets.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
    const feats = layers.length ? map.queryRenderedFeatures({ layers }) : [];
    for (const p of placed.values()) p.seen = false;
    for (const f of feats) {
      const lngLat = labelPoint(f);
      if (!lngLat) continue;
      const text = featureTextKm(f);
      if (!text) continue;
      const key = `${f.layer.id}|${text}|${lngLat[0].toFixed(3)},${lngLat[1].toFixed(3)}`;
      const old = placed.get(key);
      if (old) {
        old.seen = true;
        continue;
      }
      const layout = (f.layer.layout ?? {}) as Layout;
      const paint = (f.layer.paint ?? {}) as Layout;
      const size = typeof layout["text-size"] === "number" ? (layout["text-size"] as number) : 12;
      const off = Array.isArray(layout["text-offset"]) ? (layout["text-offset"] as number[]) : [0, 0];
      const anchor = ANCHOR[String(layout["text-anchor"] ?? "center")] ?? ANCHOR.center;
      const font = Array.isArray(layout["text-font"]) ? (layout["text-font"] as string[]).join(" ") : "";
      const halo = css(paint["text-halo-color"], "rgba(0,0,0,0)");
      const haloW = typeof paint["text-halo-width"] === "number" ? Math.max(1, paint["text-halo-width"] as number) : 0;

      const el = document.createElement("span");
      el.className = "kh-label";
      el.lang = hasKhmer(text) ? "km" : "en";
      el.textContent = text;
      el.style.color = css(paint["text-color"], "#fff");
      // Khmer glyphs read smaller than Latin at the same size: a little larger, never under 11px.
      el.style.fontSize = `${el.lang === "km" ? Math.max(11, size * 1.15) : size}px`;
      if (/bold/i.test(font)) el.style.fontWeight = "700";
      if (/italic/i.test(font)) el.style.fontStyle = "italic";
      if (haloW) {
        // Halo like MapLibre's: an outline drawn under the letters.
        el.style.setProperty("-webkit-text-stroke", `${haloW * 2}px ${halo}`);
        el.style.setProperty("paint-order", "stroke fill");
        el.style.textShadow = `0 0 ${haloW}px ${halo}`;
      }
      root.append(el);
      placed.set(key, { el, lngLat, dx: off[0] * size, dy: off[1] * size, ax: anchor[0], ay: anchor[1], seen: true });
    }
    for (const [k, p] of placed) {
      if (!p.seen) {
        p.el.remove();
        placed.delete(k);
      }
    }
    position();
  };

  const clear = () => {
    for (const p of placed.values()) p.el.remove();
    placed.clear();
  };

  // Re-read the placed labels shortly after the view or the data changed. (The map is never
  // "idle" while fire rings animate, so idle cannot be used.)
  let timer = 0;
  const later = (ms = 120) => {
    if (lang !== "km") return;
    clearTimeout(timer);
    timer = window.setTimeout(refresh, ms);
  };
  const onMove = () => {
    if (lang !== "km") return;
    position();
    // While moving, re-read a few times a second (zooming changes which labels fit).
    if (performance.now() - lastQuery > 250) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refresh);
    }
  };
  const onMoveEnd = () => later();
  const onData = (e: { dataType?: string }) => e.dataType === "source" && later(200);
  const onStyle = () => {
    styled = true;
    clear();
    origOpacity = new Map();
    hideMapText(lang === "km");
    later(300);
  };

  map.on("move", onMove);
  map.on("moveend", onMoveEnd);
  map.on("data", onData);
  map.on("style.load", onStyle);
  if (map.isStyleLoaded()) onStyle();

  return {
    setLang(next: "km" | "en") {
      if (next === lang) return;
      lang = next;
      if (!styled) return; // style.load applies it
      hideMapText(lang === "km");
      if (lang === "km") later();
      else clear();
      map.triggerRepaint();
    },
    destroy() {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      map.off("move", onMove);
      map.off("moveend", onMoveEnd);
      map.off("data", onData);
      map.off("style.load", onStyle);
      clear();
      root.remove();
    },
  };
}
