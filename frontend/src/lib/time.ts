import { formatDay, type Lang } from "@/lib/prefs";

/** FIRMS times arrive as "HHMM" (or "HH:MM", or an ISO string). Returns "HH:MM". */
export function hhmm(v: string | null | undefined): string {
  if (!v) return "—";
  if (/^\d{4}$/.test(v)) return `${v.slice(0, 2)}:${v.slice(2)}`;
  const m = v.match(/(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : v;
}

const ICT_MS = 7 * 3_600_000;

/** Cambodia time (UTC+7, no daylight saving), formatted by hand (many browsers lack Khmer locale data). */
export function cambodiaTime(iso: string | number, lang: Lang, withDate = true): string {
  const d = new Date((typeof iso === "number" ? iso : Date.parse(iso)) + ICT_MS);
  const hm = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  if (!withDate) return hm;
  return `${formatDay(d.toISOString().slice(0, 10), lang, "short")}, ${hm}`;
}

/** "4.2 h" / "35 min" / "2 days" since a time; Khmer units when lang is km. */
export function ageText(iso: string | number | null | undefined, lang: Lang, now = Date.now()): string {
  if (iso === null || iso === undefined) return "—";
  const ms = now - (typeof iso === "number" ? iso : Date.parse(iso));
  const min = Math.max(0, Math.round(ms / 60000));
  const km = lang === "km";
  if (min < 60) return km ? `${min} នាទីមុន` : `${min} min ago`;
  const h = min / 60;
  if (h < 48) return km ? `${h.toFixed(h < 10 ? 1 : 0)} ម៉ោងមុន` : `${h.toFixed(h < 10 ? 1 : 0)} h ago`;
  const days = Math.round(h / 24);
  return km ? `${days} ថ្ងៃមុន` : `${days} days ago`;
}
