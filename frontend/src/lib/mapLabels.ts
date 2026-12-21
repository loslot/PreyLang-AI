/**
 * Place names drawn on the map in Khmer or English.
 *
 * MapLibre cannot shape Khmer script (stacked consonants and vowels break), so these labels
 * are HTML markers the browser renders with the Google Sans font.
 * Khmer names: NEEDS REVIEW BY A NATIVE SPEAKER before the final.
 *
 * tier 1 = shown at every zoom, tier 2 = shown once zoomed in (zoom >= 7).
 */
import type { BiLabel } from "@/lib/scoreLabels";

export type MapLabelKind = "capital" | "province" | "country" | "water";

export interface MapLabel {
  name: BiLabel;
  lon: number;
  lat: number;
  kind: MapLabelKind;
  tier: 1 | 2;
}

export const MAP_LABELS: MapLabel[] = [
  // Capital
  { name: { km: "ភ្នំពេញ", en: "Phnom Penh" }, lon: 104.9282, lat: 11.5564, kind: "capital", tier: 1 },

  // Provinces, labelled at the provincial town
  { name: { km: "សៀមរាប", en: "Siem Reap" }, lon: 103.8564, lat: 13.3633, kind: "province", tier: 1 },
  { name: { km: "បាត់ដំបង", en: "Battambang" }, lon: 103.2022, lat: 13.0957, kind: "province", tier: 1 },
  { name: { km: "ព្រះសីហនុ", en: "Preah Sihanouk" }, lon: 103.5234, lat: 10.6253, kind: "province", tier: 1 },
  { name: { km: "កំពង់ធំ", en: "Kampong Thom" }, lon: 104.8887, lat: 12.7111, kind: "province", tier: 1 },
  { name: { km: "ក្រចេះ", en: "Kratie" }, lon: 106.0188, lat: 12.4881, kind: "province", tier: 1 },
  { name: { km: "ស្ទឹងត្រែង", en: "Stung Treng" }, lon: 105.9683, lat: 13.5259, kind: "province", tier: 1 },
  { name: { km: "ព្រះវិហារ", en: "Preah Vihear" }, lon: 104.9804, lat: 13.8079, kind: "province", tier: 1 },
  { name: { km: "រតនគិរី", en: "Ratanakiri" }, lon: 106.9873, lat: 13.7394, kind: "province", tier: 1 },
  { name: { km: "មណ្ឌលគិរី", en: "Mondulkiri" }, lon: 107.1881, lat: 12.4558, kind: "province", tier: 1 },
  { name: { km: "ពោធិ៍សាត់", en: "Pursat" }, lon: 103.9192, lat: 12.5388, kind: "province", tier: 1 },
  { name: { km: "កោះកុង", en: "Koh Kong" }, lon: 102.9838, lat: 11.6153, kind: "province", tier: 1 },
  { name: { km: "ឧត្តរមានជ័យ", en: "Oddar Meanchey" }, lon: 103.5176, lat: 14.1818, kind: "province", tier: 1 },
  { name: { km: "កំពត", en: "Kampot" }, lon: 104.1815, lat: 10.6104, kind: "province", tier: 1 },
  { name: { km: "កំពង់ចាម", en: "Kampong Cham" }, lon: 105.4635, lat: 11.9934, kind: "province", tier: 2 },
  { name: { km: "ត្បូងឃ្មុំ", en: "Tboung Khmum" }, lon: 105.6555, lat: 11.9122, kind: "province", tier: 2 },
  { name: { km: "កំពង់ឆ្នាំង", en: "Kampong Chhnang" }, lon: 104.6658, lat: 12.2505, kind: "province", tier: 2 },
  { name: { km: "កំពង់ស្ពឺ", en: "Kampong Speu" }, lon: 104.5209, lat: 11.4533, kind: "province", tier: 2 },
  { name: { km: "តាកែវ", en: "Takeo" }, lon: 104.785, lat: 10.9908, kind: "province", tier: 2 },
  { name: { km: "កែប", en: "Kep" }, lon: 104.3167, lat: 10.4829, kind: "province", tier: 2 },
  { name: { km: "ព្រៃវែង", en: "Prey Veng" }, lon: 105.3253, lat: 11.4868, kind: "province", tier: 2 },
  { name: { km: "ស្វាយរៀង", en: "Svay Rieng" }, lon: 105.7994, lat: 11.0877, kind: "province", tier: 2 },
  { name: { km: "បន្ទាយមានជ័យ", en: "Banteay Meanchey" }, lon: 102.9737, lat: 13.5859, kind: "province", tier: 2 },
  { name: { km: "ប៉ៃលិន", en: "Pailin" }, lon: 102.6093, lat: 12.8489, kind: "province", tier: 2 },

  // Neighbours and water
  { name: { km: "ថៃ", en: "Thailand" }, lon: 103.2, lat: 14.62, kind: "country", tier: 1 },
  { name: { km: "ឡាវ", en: "Laos" }, lon: 106.2, lat: 14.62, kind: "country", tier: 1 },
  { name: { km: "វៀតណាម", en: "Vietnam" }, lon: 106.85, lat: 11.1, kind: "country", tier: 1 },
  { name: { km: "បឹងទន្លេសាប", en: "Tonle Sap Lake" }, lon: 104.1, lat: 12.85, kind: "water", tier: 1 },
  { name: { km: "ឈូងសមុទ្រថៃ", en: "Gulf of Thailand" }, lon: 102.95, lat: 10.55, kind: "water", tier: 1 },
];

/** Map control tooltips. */
export const MAP_CONTROL_LABELS = {
  zoomIn: { km: "ពង្រីក", en: "Zoom in" },
  zoomOut: { km: "បង្រួម", en: "Zoom out" },
  attribution: { km: "បង្ហាញប្រភពផែនទី", en: "Show map credits" },
} satisfies Record<string, BiLabel>;
