/** Landing + public map text. Khmer: NEEDS REVIEW BY A NATIVE SPEAKER. */
import type { BiLabel } from "@/lib/scoreLabels";

export const P = {
  live: { km: "ផ្ទាល់", en: "Live" },
  firesToday: { km: "ករណីភ្លើង", en: "fires" },
  cells: { km: "ក្រឡាមានភ្លើង", en: "fire cells" },
  detections7: { km: "ចំណុចរកឃើញក្នុង ៧ ថ្ងៃ", en: "detections in 7 days" },
  heroTitle: { km: "ភ្លើងព្រៃនៅកម្ពុជា ពីផ្កាយរណប NASA", en: "Forest fires in Cambodia, from NASA satellites" },
  heroLead: {
    km: "មើលកន្លែងដែល NASA រកឃើញភ្លើង តាមដានតំបន់ការពារ និងដឹងថាត្រូវធ្វើអ្វី។",
    en: "See where NASA detected fire, follow protected areas, and know what to do.",
  },
  openMap: { km: "បើកផែនទីផ្ទាល់", en: "Open live map" },
  nearMe: { km: "តើមានអ្វីនៅជិតខ្ញុំទេ?", en: "Is anything near me?" },
  follow: { km: "តាមដានតំបន់", en: "Follow an area" },
  login: { km: "ចូល", en: "Log in" },
  about: { km: "អំពី", en: "About" },
  map: { km: "ផែនទី", en: "Map" },
  forDay: { km: "ទិន្នន័យ NASA សម្រាប់", en: "NASA data for" },
  updated: { km: "ធ្វើបច្ចុប្បន្នភាព", en: "Updated" },
  noData: { km: "គ្មានទិន្នន័យ", en: "No data" },
  old: { km: "ទិន្នន័យចាស់", en: "Data is old" },
  tickerLabel: { km: "ការរកឃើញចុងក្រោយ", en: "Latest detections" },
  outside: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  detections: { km: "ចំណុចរកឃើញ", en: "detections" },
  howTitle: { km: "របៀបដែលវាដំណើរការ", en: "How it works" },
  sourcesTitle: { km: "ប្រភពទិន្នន័យ", en: "Data sources" },
  noScore: { km: "គ្មានពិន្ទុ", en: "No score" },
  chance: { km: "ឱកាសភ្លើងថ្ងៃស្អែក", en: "Chance of fire tomorrow" },
  cellNote: {
    km: "ទីតាំងបង្ហាញជាក្រឡាប្រហែល ២៨ គ.ម (0.25°) មិនមែនចំណុចពិតប្រាកដទេ។",
    en: "Locations are ~28 km cells (0.25°), not exact points.",
  },
  noFires: { km: "NASA មិនបានរកឃើញភ្លើងនៅថ្ងៃនេះទេ", en: "NASA detected no fires on this day" },
  missNote: {
    km: "ផ្កាយរណបអាចមើលមិនឃើញភ្លើងខ្លះ (ពពក ភ្លើងតូច ឬភ្លើងខ្លី)។",
    en: "Satellites can miss fires (clouds, small or short fires).",
  },
  days: { km: "ថ្ងៃ", en: "Day" },
  close: { km: "បិទ", en: "Close" },
  list: { km: "បញ្ជី", en: "List" },
  safety: { km: "សុវត្ថិភាព", en: "Safety" },
} satisfies Record<string, BiLabel>;

export const STEPS: { title: BiLabel; body: BiLabel }[] = [
  {
    title: { km: "ផ្កាយរណបរកឃើញកម្តៅ", en: "A satellite sees heat" },
    body: {
      km: "ផ្កាយរណប NOAA-20 របស់ NASA (VIIRS) ឆ្លងកាត់កម្ពុជាពីរដងក្នុងមួយថ្ងៃ ហើយកត់ត្រាចំណុចក្តៅ។",
      en: "NASA's NOAA-20 satellite (VIIRS) passes over Cambodia twice a day and records hot spots.",
    },
  },
  {
    title: { km: "ម៉ូដែលផ្តល់ពិន្ទុ", en: "A model gives a score" },
    body: {
      km: "សម្រាប់ក្រឡា 0.25° នីមួយៗ ម៉ូដែលប៉ាន់ស្មានឱកាសដែល NASA រកឃើញភ្លើងនៅទីនោះម្តងទៀតនៅថ្ងៃស្អែក។",
      en: "For each 0.25° cell, a model estimates the chance that NASA detects fire there again tomorrow.",
    },
  },
  {
    title: { km: "មនុស្សពិនិត្យ និងធ្វើសកម្មភាព", en: "People check and act" },
    body: {
      km: "អ្នកគ្រប់គ្រងសម្រេចថាត្រូវពិនិត្យកន្លែងណាមុន អ្នកល្បាតទទួលការប្រកាស ហើយអ្នកអាចតាមដានតំបន់របស់អ្នក។",
      en: "Admins decide what to check first, rangers get alerts, and you can follow your areas.",
    },
  },
];

export const SOURCES: { name: string; what: BiLabel; href: string }[] = [
  { name: "NASA FIRMS · NOAA-20 VIIRS", what: { km: "ចំណុចភ្លើង", en: "Fire detections" }, href: "https://firms.modaps.eosdis.nasa.gov/" },
  { name: "Open Development Cambodia", what: { km: "តំបន់ការពារ", en: "Protected areas" }, href: "https://opendevelopmentcambodia.net/" },
  { name: "geoBoundaries", what: { km: "ព្រំដែនប្រទេស", en: "Country border" }, href: "https://www.geoboundaries.org/" },
  { name: "Open-Meteo", what: { km: "ខ្យល់ និងអាកាសធាតុ", en: "Wind and weather" }, href: "https://open-meteo.com/" },
  { name: "Esri World Imagery · OpenFreeMap", what: { km: "ផែនទីមូលដ្ឋាន", en: "Base map" }, href: "https://openfreemap.org/" },
];
