/**
 * Interface text in Khmer (default) and English.
 * Khmer strings: NEEDS REVIEW BY A NATIVE SPEAKER before the final.
 */
import type { BiLabel } from "@/lib/scoreLabels";

export const S = {
  appName: { km: "PreyLang-AI", en: "PreyLang-AI" },
  tagline: { km: "ដឹងថាត្រូវទៅកន្លែងណាមុន", en: "Know where to go first" },
  goHereFirst: { km: "ទៅទីនេះមុន", en: "Go here first" },
  rankedByPriority: { km: "តម្រៀបតាមអាទិភាពល្បាត", en: "Ranked by patrol priority" },
  modelNotReady: {
    km: "គំរូមិនទាន់រួចរាល់ — បង្ហាញភ្លើងថ្មីៗបំផុតដោយគ្មានលំដាប់",
    en: "Model not ready — newest fires shown without a rank",
  },
  noScore: { km: "គ្មានពិន្ទុ", en: "No score" },
  incidents: { km: "ករណីភ្លើង", en: "fires" },
  detections: { km: "ចំណុចរកឃើញ", en: "detections" },
  detection: { km: "ចំណុចរកឃើញ", en: "detection" },
  outsidePA: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  latestNasa: { km: "ទិន្នន័យ NASA ចុងក្រោយ", en: "Latest NASA data" },
  oldData: { km: "ទិន្នន័យចាស់", en: "Data is old" },
  lastUpdate: { km: "ធ្វើបច្ចុប្បន្នភាពចុងក្រោយ", en: "Last update" },
  noData: { km: "មិនទាន់មានទិន្នន័យ", en: "No data yet" },
  noDataDay: { km: "គ្មានទិន្នន័យ", en: "No data" },
  noFiresDay: { km: "NASA មិនបានរកឃើញភ្លើងនៅថ្ងៃនេះទេ", en: "NASA detected no fires on this day" },
  serverDown: { km: "មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេបានទេ", en: "Cannot reach the server" },
  tryAgain: { km: "ព្យាយាមម្តងទៀត", en: "Try again" },
  offline: { km: "អ្នកមិនមានអ៊ីនធឺណិត — កំពុងបង្ហាញទិន្នន័យចុងក្រោយ", en: "You are offline — showing the last data" },
  loading: { km: "កំពុងផ្ទុក…", en: "Loading…" },
  reduceMotion: { km: "បន្ថយចលនា", en: "Reduce motion" },
  language: { km: "ភាសា", en: "Language" },
  about: { km: "អំពី", en: "About" },
  close: { km: "បិទ", en: "Close" },
  copy: { km: "ចម្លង", en: "Copy" },
  copied: { km: "បានចម្លង", en: "Copied" },
  rank: { km: "លំដាប់", en: "Rank" },
  priority: { km: "អាទិភាព", en: "Priority" },
  whyRanked: { km: "ហេតុអ្វីស្ថិតនៅលំដាប់នេះ", en: "Why ranked here" },
  chanceTomorrow: { km: "ឱកាសភ្លើងនៅថ្ងៃស្អែក", en: "Chance of fire tomorrow" },
  whatNasaSaw: { km: "អ្វីដែល NASA បានឃើញ", en: "What NASA saw" },
  weatherThatDay: { km: "អាកាសធាតុថ្ងៃនោះ", en: "Weather that day" },
  localTime: { km: "ម៉ោងក្នុងស្រុក", en: "Local time" },
  satellite: { km: "ផ្កាយរណប", en: "Satellite" },
  strongestFire: { km: "ថាមពលភ្លើងខ្លាំងបំផុត", en: "Strongest fire power" },
  coordinates: { km: "កូអរដោនេ", en: "Coordinates" },
  temperature: { km: "សីតុណ្ហភាពខ្ពស់បំផុត", en: "Highest temperature" },
  wind: { km: "ខ្យល់", en: "Wind" },
  windToward: { km: "បក់ទៅទិស", en: "blowing toward" },
  windNote: { km: "ទិសខ្យល់ មិនមែនការព្យាករការរាលដាលភ្លើងទេ", en: "Wind, not a fire-spread prediction" },
  rain: { km: "ទឹកភ្លៀង", en: "Rain" },
  soil: { km: "សំណើមដី", en: "Soil moisture" },
  weatherSource: { km: "ប្រភព", en: "Source" },
  last7Days: { km: "៧ ថ្ងៃចុងក្រោយ", en: "Last 7 days" },
  play: { km: "ចាក់ ៧ ថ្ងៃ", en: "Play 7 days" },
  pause: { km: "ផ្អាក", en: "Pause" },
  chooseDay: { km: "ជ្រើសរើសថ្ងៃ", en: "Choose a day" },
  noWebgl: {
    km: "ឧបករណ៍នេះមិនអាចបង្ហាញផែនទីបានទេ។ សូមប្រើបញ្ជី។",
    en: "This device cannot show the map. Please use the list.",
  },
  basemapOffline: {
    km: "ផែនទីមូលដ្ឋានមិនអាចផ្ទុកបាន — បង្ហាញតែព្រំដែន និងតំបន់ការពារ",
    en: "Basemap unavailable — showing border and protected areas only",
  },
  listOfFires: { km: "បញ្ជីភ្លើង", en: "List of fires" },
  map: { km: "ផែនទី", en: "Map" },
  skipToList: { km: "រំលងទៅបញ្ជី", en: "Skip to the list" },
  incidentDetails: { km: "ព័ត៌មានលម្អិតភ្លើង", en: "Fire details" },
  formulaNote: {
    km: "រូបមន្ត៖ ៥០ × ពិន្ទុគំរូ + ២០ × ក្នុងតំបន់ការពារ + ១៥ × ថាមពលភ្លើង + ១៥ × ចំនួនចំណុច",
    en: "Formula: 50 × model score + 20 × in protected area + 15 × fire power + 15 × detections",
  },
  scoreHowNote: {
    km: "នេះបង្ហាញពីរបៀបដែលគំរូឆ្លើយតបនឹងទិន្នន័យ មិនមែនមូលហេតុនៃភ្លើងទេ។",
    en: "This shows how the model responds to its inputs, not what causes fire.",
  },
} satisfies Record<string, BiLabel>;

export const PRIORITY_PART_LABELS: Record<string, BiLabel> = {
  model_score: { km: "ពិន្ទុគំរូ", en: "Model score" },
  protected_area: { km: "តំបន់ការពារ", en: "Protected area" },
  fire_power: { km: "ថាមពលភ្លើង", en: "Fire power" },
  detections: { km: "ចំនួនចំណុចរកឃើញ", en: "Detections" },
};

export const SATELLITE_NAMES: Record<string, string> = {
  N: "Suomi NPP",
  N20: "NOAA-20",
  N21: "NOAA-21",
  J1: "NOAA-20",
  J2: "NOAA-21",
};
