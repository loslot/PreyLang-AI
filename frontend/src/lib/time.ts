/** FIRMS times arrive as "HHMM" (or "HH:MM", or an ISO string). Returns "HH:MM". */
export function hhmm(v: string | null | undefined): string {
  if (!v) return "—";
  if (/^\d{4}$/.test(v)) return `${v.slice(0, 2)}:${v.slice(2)}`;
  const m = v.match(/(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : v;
}
