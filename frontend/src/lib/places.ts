/**
 * District / province lookup for a point, from the bundled geoBoundaries file
 * (public/geo/districts.geojson). Loaded once, on demand, entirely in the browser.
 */
import type * as GeoJSON from "geojson";

export interface District {
  name: string;
  province: string;
}

type Ring = number[][];
interface Shape extends District {
  bbox: [number, number, number, number];
  polygons: Ring[][];
}

let cache: Promise<Shape[]> | null = null;

function bboxOf(polygons: Ring[][]): [number, number, number, number] {
  let w = 180, s = 90, e = -180, n = -90;
  for (const poly of polygons)
    for (const [x, y] of poly[0] ?? []) {
      if (x < w) w = x;
      if (x > e) e = x;
      if (y < s) s = y;
      if (y > n) n = y;
    }
  return [w, s, e, n];
}

export function loadDistricts(): Promise<Shape[]> {
  cache ??= fetch("/geo/districts.geojson")
    .then((r) => r.json() as Promise<GeoJSON.FeatureCollection>)
    .then((fc) =>
      fc.features.flatMap((f) => {
        const g = f.geometry;
        const polygons =
          g?.type === "Polygon" ? [g.coordinates as Ring[]] : g?.type === "MultiPolygon" ? (g.coordinates as Ring[][]) : [];
        if (!polygons.length || !f.properties?.name) return [];
        return [{ name: String(f.properties.name), province: String(f.properties.province ?? ""), polygons, bbox: bboxOf(polygons) }];
      }),
    )
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The district containing (lat, lon), or null when outside every district (e.g. offshore). */
export function districtAt(shapes: Shape[], lat: number, lon: number): District | null {
  for (const s of shapes) {
    const [w, so, e, n] = s.bbox;
    if (lon < w || lon > e || lat < so || lat > n) continue;
    for (const poly of s.polygons) {
      if (inRing(lon, lat, poly[0]) && !poly.slice(1).some((hole) => inRing(lon, lat, hole))) {
        return { name: s.name, province: s.province };
      }
    }
  }
  return null;
}
