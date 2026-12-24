import { formatDay, type Lang } from "@/lib/prefs";
import { zoneLabel, zoneOffset } from "@/lib/timezone";

/** FIRMS times arrive as "HHMM" (or "HH:MM", or an ISO string). Returns "HH:MM". */
export function hhmm(v: string | null | undefined): string {
  if (!v) return "—";
  if (/^\d{4}$/.test(v)) return `${v.slice(0, 2)}:${v.slice(2)}`;
  const m = v.match(/(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : v;
}

const ICT_MS = 7 * 3_600_000;

/**
 * Milliseconds for a UTC time from the API. Accepts ISO strings with or without a zone
 * ("2026-12-23T07:15:00Z", "2026-12-23T07:15:00", "2026-12-21 19:21 UTC"): a time without
 * a zone is UTC, never the browser's local time.
 */
export function utcMs(iso: string | number): number {
  if (typeof iso === "number") return iso;
  let s = iso.trim().replace(/\s*UTC$/i, "").replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) s += ":00";
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += "Z";
  return Date.parse(s);
}

/** "2026-12-23 14:15": Cambodia time (UTC+7) in a fixed, sortable form for admin tables. */
export function cambodiaStamp(iso: string | number | null | undefined): string | null {
  if (iso === null || iso === undefined || iso === "") return null;
  const ms = utcMs(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms + ICT_MS).toISOString().slice(0, 16).replace("T", " ");
}

/** Cambodia time (UTC+7, no daylight saving), formatted by hand (many browsers lack Khmer locale data). */
export function cambodiaTime(iso: string | number, lang: Lang, withDate = true): string {
  const d = new Date(utcMs(iso) + ICT_MS);
  const hm = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  if (!withDate) return hm;
  return `${formatDay(d.toISOString().slice(0, 10), lang, "short")}, ${hm}`;
}

/** Same form as cambodiaTime, in the zone the user chose in account settings (default UTC+7). For user-facing pages. */
export function localTime(iso: string | number, lang: Lang, withDate = true, zone?: string): string {
  const ms = utcMs(iso);
  return cambodiaTime(ms - ICT_MS + zoneOffset(ms, zone) * 60_000, lang, withDate);
}

/** localTime with its zone: "Wed 23 Dec, 14:15 UTC+7". */
export function localTimeZone(iso: string | number, lang: Lang, withDate = true): string {
  return `${localTime(iso, lang, withDate)} ${zoneLabel(utcMs(iso))}`;
}

/** "4.2 h" / "35 min" / "2 days" since a time; Khmer units when lang is km. */
export function ageText(iso: string | number | null | undefined, lang: Lang, now = Date.now()): string {
  if (iso === null || iso === undefined) return "—";
  const ms = now - utcMs(iso);
  const min = Math.max(0, Math.round(ms / 60000));
  const km = lang === "km";
  if (min < 60) return km ? `${min} នាទីមុន` : `${min} min ago`;
  const h = min / 60;
  if (h < 48) return km ? `${h.toFixed(h < 10 ? 1 : 0)} ម៉ោងមុន` : `${h.toFixed(h < 10 ? 1 : 0)} h ago`;
  const days = Math.round(h / 24);
  return km ? `${days} ថ្ងៃមុន` : `${days} days ago`;
}
