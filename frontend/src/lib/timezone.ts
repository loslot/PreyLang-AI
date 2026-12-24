import type { BiLabel } from "@/lib/scoreLabels";

/** Cambodia, UTC+7 with no daylight saving: the default everywhere. */
export const DEFAULT_ZONE = "Asia/Phnom_Penh";

/** Choices in account settings. Keep the ids the same as TIMEZONES in backend/app/routers/auth.py (a test compares them). */
export const ZONES: { id: string; label: BiLabel }[] = [
  { id: "Asia/Phnom_Penh", label: { km: "កម្ពុជា (ភ្នំពេញ)", en: "Cambodia (Phnom Penh)" } },
  { id: "Pacific/Honolulu", label: { km: "ហាវ៉ៃ", en: "Hawaii" } },
  { id: "America/Anchorage", label: { km: "អាឡាស្កា", en: "Alaska" } },
  { id: "America/Los_Angeles", label: { km: "ឡូសអាន់ជឺឡេស", en: "Los Angeles" } },
  { id: "America/Denver", label: { km: "ដេនវើ", en: "Denver" } },
  { id: "America/Chicago", label: { km: "ឈីកាហ្គោ", en: "Chicago" } },
  { id: "America/New_York", label: { km: "ញូវយ៉ក តូរ៉ុនតូ", en: "New York, Toronto" } },
  { id: "America/Sao_Paulo", label: { km: "សៅប៉ូឡូ", en: "São Paulo" } },
  { id: "UTC", label: { km: "ម៉ោងសកល (UTC)", en: "Universal time (UTC)" } },
  { id: "Europe/London", label: { km: "ឡុងដ៍", en: "London" } },
  { id: "Europe/Paris", label: { km: "ប៉ារីស ប៊ែរឡាំង", en: "Paris, Berlin" } },
  { id: "Africa/Cairo", label: { km: "គែរ", en: "Cairo" } },
  { id: "Africa/Nairobi", label: { km: "ណៃរ៉ូប៊ី", en: "Nairobi" } },
  { id: "Asia/Dubai", label: { km: "ឌូបៃ", en: "Dubai" } },
  { id: "Asia/Karachi", label: { km: "ការ៉ាជី", en: "Karachi" } },
  { id: "Asia/Kolkata", label: { km: "ឥណ្ឌា", en: "India" } },
  { id: "Asia/Kathmandu", label: { km: "នេប៉ាល់", en: "Nepal" } },
  { id: "Asia/Dhaka", label: { km: "បង់ក្លាដែស", en: "Bangladesh" } },
  { id: "Asia/Yangon", label: { km: "មីយ៉ាន់ម៉ា", en: "Myanmar" } },
  { id: "Asia/Bangkok", label: { km: "ថៃ ឡាវ វៀតណាម", en: "Thailand, Laos, Vietnam" } },
  { id: "Asia/Singapore", label: { km: "សិង្ហបុរី ម៉ាឡេស៊ី", en: "Singapore, Malaysia" } },
  { id: "Asia/Shanghai", label: { km: "ចិន", en: "China" } },
  { id: "Asia/Seoul", label: { km: "កូរ៉េ", en: "Korea" } },
  { id: "Asia/Tokyo", label: { km: "ជប៉ុន", en: "Japan" } },
  { id: "Australia/Sydney", label: { km: "ស៊ីដនី មែលប៊ន", en: "Sydney, Melbourne" } },
  { id: "Pacific/Auckland", label: { km: "នូវែលសេឡង់", en: "New Zealand" } },
];

const KEY = "preylang_timezone";
const known = (zone: string | null | undefined): zone is string => ZONES.some((z) => z.id === zone);

// Read by localTime() while pages render. PrefsProvider also keeps it in state, so a change redraws every page.
let current = DEFAULT_ZONE;
export const currentZone = () => current;

/** Sets the zone for this page; `remember` keeps it in this browser for the public pages. Returns the zone used. */
export function applyZone(zone: string | null | undefined, remember: boolean): string {
  current = known(zone) ? zone : DEFAULT_ZONE;
  if (remember) {
    try {
      window.localStorage.setItem(KEY, current);
    } catch {
      // storage blocked: the choice still works on this page
    }
  }
  return current;
}

export function savedZone(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Minutes ahead of UTC at that moment (daylight saving included). */
export function zoneOffset(ms: number, zone = current): number {
  if (zone === DEFAULT_ZONE || Number.isNaN(ms)) return 420;
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
    });
    formatters.set(zone, f);
  }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(ms)) p[x.type] = Number(x.value);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60_000) * 60_000) / 60_000);
}

/** "UTC+7", "UTC+5:30", "UTC-4", "UTC". */
export function zoneLabel(ms = Date.now(), zone = current): string {
  const off = zoneOffset(ms, zone);
  if (off === 0) return "UTC";
  const abs = Math.abs(off);
  return `UTC${off < 0 ? "-" : "+"}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, "0")}` : ""}`;
}
