"use client";

import { usePrefs } from "@/lib/prefs";

/** Red asterisk after a required field's label (screen readers get the input's `required` instead). */
export function Req() {
  return <span aria-hidden className="ml-0.5 text-danger">*</span>;
}

/** "* Required field" legend shown once per form. */
export function RequiredLegend({ className = "" }: { className?: string }) {
  const { t } = usePrefs();
  return (
    <p className={`text-[14px] text-muted ${className}`}>
      <span aria-hidden className="text-danger">*</span> {t({ km: "ត្រូវតែបំពេញ", en: "Required field" })}
    </p>
  );
}

/** Same rule as the server (backend/app/routers/admin_ops.py PHONE_RE). */
export const PHONE_PATTERN = "^\\+?[0-9][0-9 \\-]{6,18}[0-9]$";
