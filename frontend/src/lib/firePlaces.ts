/**
 * Khmer names for the places of fire points. The API gives province / district / commune in English;
 * public/geo/place_names_km.json (backend/scripts/add_khmer_admin_names.py) has the Khmer for the same spelling.
 */
import type { Detection } from "@/lib/api";
import type { Lang } from "@/lib/prefs";

export type KhmerPlaces = Record<string, string>;
type Place = Pick<Detection, "commune" | "district" | "province">;

let cache: Promise<KhmerPlaces> | null = null;

export function loadKhmerPlaces(): Promise<KhmerPlaces> {
  cache ??= fetch("/geo/place_names_km.json")
    .then((r) => {
      if (!r.ok) throw new Error(`place names: ${r.status}`);
      return r.json() as Promise<KhmerPlaces>;
    })
    .catch((e) => {
      cache = null; // try again next time; until then the names stay in English
      throw e;
    });
  return cache;
}

/** Most precise Khmer name we have: the commune, else its district, else its province. */
export function firePlaceKm(d: Place, km: KhmerPlaces): string | null {
  return km[`${d.province}|${d.district}|${d.commune}`] ?? km[`${d.province}|${d.district}`] ?? km[`${d.province}`] ?? null;
}

/** "commune, district, province" in the chosen language. A part without a Khmer name stays in English. */
export function firePlaceFull(d: Place, lang: Lang, km: KhmerPlaces): string {
  const parts: [string | null, string][] = [
    [d.commune, `${d.province}|${d.district}|${d.commune}`],
    [d.district, `${d.province}|${d.district}`],
    [d.province, `${d.province}`],
  ];
  return parts.flatMap(([name, key]) => (name ? [lang === "km" ? km[key] ?? name : name] : [])).join(", ");
}
