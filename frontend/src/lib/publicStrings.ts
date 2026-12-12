/** Landing + public map text. Khmer: NEEDS REVIEW BY A NATIVE SPEAKER. */
import type { BiLabel } from "@/lib/scoreLabels";

export const P = {
  live: { km: "ផ្ទាល់", en: "LIVE" },
  firesToday: { km: "ការរកឃើញភ្លើង (២៤ ម៉ោង)", en: "fire detections (24 h)" },
  inProtected: { km: "ក្នុងតំបន់ការពារ (២៤ ម៉ោង)", en: "in protected areas (24 h)" },
  cells: { km: "ក្រឡាមានភ្លើង", en: "fire cells" },
  detections7: { km: "ការរកឃើញក្នុង ៧ ថ្ងៃ", en: "detections in 7 days" },
  heroTitle: { km: "ភ្លើងព្រៃនៅកម្ពុជា ឥឡូវនេះ", en: "Cambodia's fires, right now" },
  heroLead: {
    km: "ការរកឃើញពីផ្កាយរណប NOAA-20 និង NOAA-21 របស់ NASA រៀបចំអាទិភាពសម្រាប់តំបន់ការពារ និងសហគមន៍។",
    en: "Live detections from NASA NOAA-20 and NOAA-21 satellites, prioritized for Cambodia's protected areas and communities.",
  },
  openMap: { km: "បើកផែនទីផ្ទាល់", en: "Open live map" },
  nearMe: { km: "តើមានអ្វីនៅជិតខ្ញុំទេ?", en: "Is anything near me?" },
  followTelegram: { km: "តាមដានលើ Telegram", en: "Follow on Telegram" },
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
  sourcesTitle: { km: "ប្រភពទិន្នន័យ និងដែនកំណត់", en: "Data sources & limits" },
  limitsLead: {
    km: "ផ្កាយរណប NOAA-20 និង NOAA-21 ឆ្លងកាត់កម្ពុជាប្រហែលពីរដងក្នុងមួយថ្ងៃ (ទំហំភិចសែល 375 ម៉ែត្រ)។ ពពក ផ្សែង និងគម្របព្រៃអាចលាក់ភ្លើងតូចៗ។ ពិន្ទុ AI ប្រើតែទិន្នន័យ NOAA-20 ប៉ុណ្ណោះ ហើយប៉ាន់ស្មានឱកាសដែល NASA រកឃើញភ្លើងនៅថ្ងៃស្អែក។ មិនមែនសម្រាប់ការសម្រេចចិត្តជម្លៀសទេ — សូមទាក់ទងអាជ្ញាធរមូលដ្ឋាន។",
    en: "NASA's NOAA-20 and NOAA-21 satellites pass over Cambodia roughly twice daily (375 m resolution). Clouds, smoke and dense canopy can hide small fires. AI scores use NOAA-20 features only and estimate the chance NASA detects fire again tomorrow. Not for evacuation decisions — contact local authorities.",
  },
  noScore: { km: "គ្មានពិន្ទុ", en: "No score" },
  chance: { km: "ឱកាសភ្លើងថ្ងៃស្អែក", en: "Chance of fire tomorrow" },
  cellNote: {
    km: "ទីតាំងករណីបង្ហាញជាក្រឡា 0.25° (~28 គ.ម) ដើម្បីរក្សាភាពឯកជន។",
    en: "Incident locations are rounded to 0.25° cells (~28 km).",
  },
  noFires: { km: "ផ្កាយរណបមិនបានរកឃើញភ្លើងទេ", en: "No fires detected by satellite" },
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
    title: { km: "ផ្កាយរណបរកឃើញកម្តៅ", en: "Satellites detect heat" },
    body: {
      km: "ផ្កាយរណប NOAA-20 និង NOAA-21 (VIIRS 375 ម.) ឆ្លងកាត់កម្ពុជាពីរដងក្នុងមួយថ្ងៃ ហើយកត់ត្រាចំណុចក្តៅ។",
      en: "NASA's NOAA-20 and NOAA-21 satellites (VIIRS 375 m) pass Cambodia twice daily and record heat anomalies.",
    },
  },
  {
    title: { km: "AI វាយតម្លៃអាទិភាព", en: "AI scores tomorrow's chance" },
    body: {
      km: "សម្រាប់ក្រឡា 0.25° នីមួយៗ ម៉ូដែល NOAA-20 ប៉ាន់ស្មានឱកាសដែល NASA រកឃើញភ្លើងនៅថ្ងៃស្អែក រួមជាមួយទិន្នន័យអាកាសធាតុ Open-Meteo។",
      en: "For each 0.25° grid cell, the NOAA-20 model combines Open-Meteo weather to estimate tomorrow's repeat detection chance.",
    },
  },
  {
    title: { km: "ក្រុមការងារ និងសហគមន៍ឆ្លើយតប", en: "Rangers & communities act" },
    body: {
      km: "អ្នកគ្រប់គ្រងពិនិត្យករណីអាទិភាពខ្ពស់ ផ្ញើការជូនដំណឹង Telegram ដែលបានអនុម័ត និងជួយសហគមន៍តាមដានតំបន់ការពារ។",
      en: "Admins review priority incidents, approve bilingual Telegram bulletins, and communities follow protected areas.",
    },
  },
];

export const SOURCES: { name: string; what: BiLabel; href: string }[] = [
  { name: "NASA FIRMS · NOAA-20 & NOAA-21 VIIRS", what: { km: "ចំណុចភ្លើង 375 ម.", en: "375 m fire detections" }, href: "https://firms.modaps.eosdis.nasa.gov/" },
  { name: "Open Development Cambodia (ODC)", what: { km: "តំបន់ការពារ", en: "Protected areas" }, href: "https://opendevelopmentcambodia.net/" },
  { name: "geoBoundaries", what: { km: "ខេត្ត ស្រុក ឃុំ និងព្រំដែន", en: "Provinces, districts, communes & border" }, href: "https://www.geoboundaries.org/" },
  { name: "Open-Meteo", what: { km: "ខ្យល់ និងអាកាសធាតុ", en: "Wind and fire weather" }, href: "https://open-meteo.com/" },
  { name: "OpenFreeMap · Sentinel-2 EOX · OpenTopoMap", what: { km: "ផែនទីមូលដ្ឋាន", en: "Base maps" }, href: "https://openfreemap.org/" },
];
