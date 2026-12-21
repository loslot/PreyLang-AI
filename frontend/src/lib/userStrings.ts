/**
 * User dashboard text. Khmer: NEEDS REVIEW BY A NATIVE SPEAKER before the final.
 * Never say an area is "safe": satellites can miss fires (clouds, small or short fires).
 */
import type { BiLabel } from "@/lib/scoreLabels";

export const U = {
  myAreas: { km: "តំបន់របស់ខ្ញុំ", en: "My areas" },
  map: { km: "ផែនទី", en: "Map" },
  profile: { km: "ការកំណត់គណនី", en: "Account settings" },
  question: { km: "តើតំបន់របស់ខ្ញុំមានភ្លើងទេ ហើយខ្ញុំគួរធ្វើអ្វី?", en: "Is there fire near my area, and what should I do?" },
  statusFires: { km: "រកឃើញភ្លើង", en: "Fires detected" },
  statusNone: { km: "មិនរកឃើញភ្លើងថ្ងៃនេះទេ", en: "No fires detected today" },
  statusNoData: { km: "គ្មានទិន្នន័យ", en: "No data" },
  statusNoAreas: { km: "ជ្រើសរើសតំបន់ដើម្បីតាមដាន", en: "Choose areas to follow" },
  inAreas: { km: "ក្នុងតំបន់ដែលអ្នកតាមដាន", en: "in the areas you follow" },
  areasWithFire: { km: "តំបន់មានភ្លើង", en: "areas with fires" },
  missNote: {
    km: "ផ្កាយរណបអាចមើលមិនឃើញភ្លើងខ្លះ (ពពក ភ្លើងតូច ឬភ្លើងខ្លី)។ បើអ្នកឃើញភ្លើង សូមរាយការណ៍។",
    en: "Satellites can miss fires (clouds, small or short fires). If you see a fire, report it.",
  },
  nasaDay: { km: "ថ្ងៃទិន្នន័យ NASA", en: "NASA data for" },
  lastUpdate: { km: "ធ្វើបច្ចុប្បន្នភាពចុងក្រោយ", en: "Last update" },
  follow: { km: "តាមដានតំបន់", en: "Follow an area" },
  editAreas: { km: "កែតំបន់", en: "Edit areas" },
  save: { km: "រក្សាទុក", en: "Save" },
  cancel: { km: "បោះបង់", en: "Cancel" },
  searchAreas: { km: "ស្វែងរកតំបន់ការពារ", en: "Search protected areas" },
  chosen: { km: "បានជ្រើស", en: "chosen" },
  firesToday: { km: "ភ្លើងថ្ងៃនេះ", en: "fires today" },
  trend7: { km: "៧ ថ្ងៃ", en: "7 days" },
  newSince: { km: "ថ្មីតាំងពីការចូលមើលចុងក្រោយ", en: "New since your last visit" },
  firstVisit: { km: "នេះជាការចូលមើលដំបូងរបស់អ្នក", en: "This is your first visit" },
  newFires: { km: "ករណីភ្លើងថ្មីក្នុងតំបន់របស់អ្នក", en: "new fires in your areas" },
  nothingNew: { km: "គ្មានអ្វីថ្មីក្នុងតំបន់របស់អ្នកទេ។", en: "Nothing new in your areas." },
  nearMe: { km: "តើមានអ្វីនៅជិតខ្ញុំទេ?", en: "Is anything near me?" },
  nearMeNote: {
    km: "ទីតាំងរបស់អ្នកត្រូវបានប្រើតែក្នុងកម្មវិធីរុករកនេះប៉ុណ្ណោះ។ វាមិនត្រូវបានផ្ញើ ឬរក្សាទុកទេ។",
    en: "Your location is used only in this browser. It is never sent or saved.",
  },
  checking: { km: "កំពុងពិនិត្យ…", en: "Checking…" },
  nearest: { km: "តំបន់ភ្លើងជិតបំផុត", en: "Nearest fire area" },
  about: { km: "ប្រហែល", en: "about" },
  kmAway: { km: "គីឡូម៉ែត្រ", en: "km away" },
  noneWithin: { km: "មិនរកឃើញតំបន់ភ្លើងក្នុងចម្ងាយ ១០០ គីឡូម៉ែត្រទេ។", en: "No fire areas detected within 100 km." },
  within50: { km: "តំបន់ភ្លើងក្នុង ៥០ គ.ម", en: "fire areas within 50 km" },
  denied: { km: "អ្នកមិនបានអនុញ្ញាតទីតាំងទេ", en: "Location permission was not given" },
  noGeo: { km: "ឧបករណ៍នេះមិនអាចផ្តល់ទីតាំងបានទេ", en: "This device cannot give a location" },
  cellNote: {
    km: "ទីតាំងភ្លើងបង្ហាញជាក្រឡាប្រហែល ២៨ គ.ម (0.25°) មិនមែនចំណុចពិតប្រាកដទេ។",
    en: "Fires are shown as ~28 km cells (0.25°), not exact points.",
  },
  safetyTitle: { km: "អ្វីដែលត្រូវធ្វើ", en: "What to do" },
  telegram: { km: "ឆានែល Telegram", en: "Telegram channel" },
  telegramNote: { km: "ទទួលការប្រកាសអាសន្នដែលបានអនុម័ត", en: "Get approved fire alerts" },
  telegramMissing: { km: "ឆានែលមិនទាន់កំណត់ទេ", en: "Channel not set up yet" },
  openMap: { km: "បើកផែនទីសាធារណៈ", en: "Open live map" },
} satisfies Record<string, BiLabel>;

/** Short, practical steps. Fire service in Cambodia: 118. */
export const SAFETY_STEPS: BiLabel[] = [
  {
    km: "បើឃើញផ្សែង ឬភ្លើង សូមចាកចេញទៅកន្លែងសុវត្ថិភាព ឆ្ងាយពីផ្សែង និងមិនទៅតាមទិសខ្យល់បក់។",
    en: "If you see smoke or fire, move to a safe place away from the smoke, not in the direction the wind blows.",
  },
  { km: "ទូរស័ព្ទទៅអគ្គិភ័យលេខ ១១៨។", en: "Call the fire service: 118." },
  {
    km: "ប្រាប់មេភូមិ ឬអ្នកល្បាតព្រៃនៅជិតអ្នក ពីទីកន្លែង និងពេលវេលា។",
    en: "Tell your village chief or the nearest ranger where and when you saw it.",
  },
  {
    km: "ឲ្យកុមារ និងមនុស្សចាស់នៅឆ្ងាយពីផ្សែង។ គ្របច្រមុះ និងមាត់ដោយក្រណាត់សើម។",
    en: "Keep children and older people away from smoke. Cover nose and mouth with a wet cloth.",
  },
  {
    km: "កុំដុតចម្ការ ឬសំរាមនៅថ្ងៃក្តៅ និងមានខ្យល់ខ្លាំង។",
    en: "Do not burn fields or rubbish on hot, windy days.",
  },
];
