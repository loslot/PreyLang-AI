/**
 * Directions inside the map, like Google Maps, from OpenStreetMap data.
 *
 * Router: FOSSGIS OSRM (routing.openstreetmap.de), the free service behind openstreetmap.org's
 * own directions. Fair use, no key, no guarantee: when it fails the panel offers Google Maps.
 * Only the two points of the trip are sent (start and the fire), nothing about the user.
 *
 * Fires are mostly in forest away from roads: the route ends where the road network comes
 * closest to the fire, and the rest is shown as a straight off-road line with its length.
 */
import { num } from "@/lib/format";
import type { Lang } from "@/lib/prefs";

export type TravelMode = "car" | "bike" | "foot";
export const TRAVEL_MODES: TravelMode[] = ["car", "bike", "foot"];

const ROUTER = "https://routing.openstreetmap.de";

export interface RouteStep {
  type: string;
  modifier?: string;
  exit?: number;
  name: string;
  distance: number; // m
  duration: number; // s
  location: [number, number];
}

export interface Route {
  mode: TravelMode;
  distance: number; // m, on roads
  duration: number; // s, on roads
  line: GeoJSON.LineString;
  steps: RouteStep[];
  /** Where the roads end, and how far (straight line) the destination still is from there. */
  roadEnd: [number, number];
  offRoad: number; // m
  /** Same for the start, when the start itself is off the road network. */
  roadStart: [number, number];
  startOffRoad: number; // m
}

interface OsrmStep {
  name: string;
  ref?: string;
  distance: number;
  duration: number;
  maneuver: { type: string; modifier?: string; exit?: number; location: [number, number] };
}
interface OsrmResponse {
  code: string;
  message?: string;
  routes?: { distance: number; duration: number; geometry: GeoJSON.LineString; legs: { steps: OsrmStep[] }[] }[];
  waypoints?: { location: [number, number]; distance: number }[];
}

export class RouteError extends Error {
  constructor(public kind: "noroute" | "network") {
    super(kind);
  }
}

/** Metres between two lon/lat points. */
export function metres(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r;
  const dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export async function fetchRoute(from: [number, number], to: [number, number], mode: TravelMode, signal?: AbortSignal): Promise<Route> {
  const coords = `${from[0].toFixed(5)},${from[1].toFixed(5)};${to[0].toFixed(5)},${to[1].toFixed(5)}`;
  const url = `${ROUTER}/routed-${mode}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`;
  let data: OsrmResponse;
  try {
    const res = await fetch(url, { signal });
    data = (await res.json()) as OsrmResponse;
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new RouteError("network");
  }
  const r = data.routes?.[0];
  if (data.code !== "Ok" || !r || !data.waypoints) throw new RouteError(data.code === "NoRoute" ? "noroute" : "network");
  const [start, end] = data.waypoints;
  return {
    mode,
    distance: r.distance,
    duration: r.duration,
    line: r.geometry,
    steps: r.legs.flatMap((l) => l.steps).map((s) => ({
      type: s.maneuver.type,
      modifier: s.maneuver.modifier,
      exit: s.maneuver.exit,
      name: [s.name, s.ref].filter(Boolean).join(" · "),
      distance: s.distance,
      duration: s.duration,
      location: s.maneuver.location,
    })),
    roadStart: start.location,
    startOffRoad: metres(from, start.location),
    roadEnd: end.location,
    offRoad: metres(end.location, to),
  };
}

// ---- Text ---------------------------------------------------------------------------------
// Khmer wording: NEEDS REVIEW BY A NATIVE SPEAKER before the final.

export function distanceText(m: number, lang: Lang): string {
  if (m < 950) {
    const v = Math.max(10, Math.round(m / 10) * 10);
    return lang === "km" ? `${v} ម៉ែត្រ` : `${v} m`;
  }
  const k = num(m / 1000, m < 9950 ? 1 : 0);
  return lang === "km" ? `${k} គ.ម` : `${k} km`;
}

export function durationText(s: number, lang: Lang): string {
  const min = Math.max(1, Math.round(s / 60));
  const h = Math.floor(min / 60);
  const rest = min % 60;
  if (lang === "km") return h ? `${h} ម៉ោង${rest ? ` ${rest} នាទី` : ""}` : `${min} នាទី`;
  return h ? `${h} h${rest ? ` ${rest} min` : ""}` : `${min} min`;
}

const TURN: Record<string, { km: string; en: string }> = {
  uturn: { km: "បង្វិលត្រឡប់ក្រោយ", en: "Make a U-turn" },
  "sharp right": { km: "បត់ស្តាំខ្លាំង", en: "Turn sharp right" },
  right: { km: "បត់ស្តាំ", en: "Turn right" },
  "slight right": { km: "ចូលស្តាំបន្តិច", en: "Bear right" },
  straight: { km: "ទៅត្រង់", en: "Go straight" },
  "slight left": { km: "ចូលឆ្វេងបន្តិច", en: "Bear left" },
  left: { km: "បត់ឆ្វេង", en: "Turn left" },
  "sharp left": { km: "បត់ឆ្វេងខ្លាំង", en: "Turn sharp left" },
};
const SIDE: Record<string, { km: string; en: string }> = {
  right: { km: "ខាងស្តាំ", en: "right" },
  left: { km: "ខាងឆ្វេង", en: "left" },
};

/** One line of the step list, e.g. "Turn left onto National Highway 6". */
export function stepText(s: RouteStep, lang: Lang, last: boolean, destination: string): string {
  const km = lang === "km";
  const onto = (base: string) => (s.name ? (km ? `${base} ចូល ${s.name}` : `${base} onto ${s.name}`) : base);
  const turn = TURN[s.modifier ?? "straight"] ?? TURN.straight;
  switch (s.type) {
    case "depart":
      return s.name ? (km ? `ចេញដំណើរតាម ${s.name}` : `Head out on ${s.name}`) : km ? "ចេញដំណើរ" : "Start";
    case "arrive":
      if (!last) return km ? "ដល់ចំណុចឆ្លងកាត់" : "Reach the waypoint";
      return km ? `ដល់ផ្លូវជិត ${destination} បំផុត` : `Reach the road closest to ${destination}`;
    case "roundabout":
    case "rotary":
    case "roundabout turn":
      return s.exit
        ? onto(km ? `នៅរង្វង់មូល ចេញតាមច្រកទី ${s.exit}` : `At the roundabout, take exit ${s.exit}`)
        : onto(km ? "ឆ្លងកាត់រង្វង់មូល" : "Go through the roundabout");
    case "exit roundabout":
    case "exit rotary":
      return onto(km ? "ចេញពីរង្វង់មូល" : "Leave the roundabout");
    case "fork": {
      const side = SIDE[(s.modifier ?? "").replace(/^(slight|sharp) /, "")];
      return onto(side ? (km ? `នៅផ្លូវបំបែក យកផ្លូវ${side.km}` : `At the fork, keep ${side.en}`) : km ? "នៅផ្លូវបំបែក" : "At the fork");
    }
    case "merge":
      return onto(km ? "បញ្ចូលផ្លូវ" : "Merge");
    case "on ramp":
      return onto(km ? "ឡើងផ្លូវ" : "Take the ramp");
    case "off ramp":
      return onto(km ? "ចុះពីផ្លូវ" : "Take the exit");
    case "end of road":
      return onto(km ? `ដល់ចុងផ្លូវ ${turn.km}` : `At the end of the road, ${turn.en.toLowerCase()}`);
    case "continue":
    case "new name":
      if (!s.modifier || s.modifier === "straight") return s.name ? (km ? `បន្តតាម ${s.name}` : `Continue on ${s.name}`) : km ? "បន្តទៅមុខ" : "Continue";
      return onto(km ? turn.km : turn.en);
    default:
      return onto(km ? turn.km : turn.en);
  }
}

/** Google Maps directions for the same trip (fallback, and for phone navigation). */
export function googleDirectionsUrl(to: [number, number], mode: TravelMode, from?: [number, number] | null): string {
  const travel = { car: "driving", bike: "bicycling", foot: "walking" }[mode];
  const origin = from ? `&origin=${from[1].toFixed(5)},${from[0].toFixed(5)}` : "";
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${to[1].toFixed(5)},${to[0].toFixed(5)}&travelmode=${travel}`;
}
