/**
 * Number formatting for display: thousands separated by commas (1,234), fixed decimals when asked.
 * Western digits in both languages, the same as the rest of the app.
 */
export function num(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
