"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
import { usePrefs } from "@/lib/prefs";
import { Req } from "@/components/ui/Required";

export function PasswordField({
  id, label, value, onChange, autoComplete, minLength, hint, error, icon = false, labelAction,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void;
  autoComplete: string; minLength?: number; hint?: string; error?: string | null;
  /** Lock icon inside the field and the larger login styling. */
  icon?: boolean;
  /** Shown at the right end of the label row (e.g. a "Forgot?" link). */
  labelAction?: React.ReactNode;
}) {
  const { t } = usePrefs();
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={icon ? "text-sm font-medium text-text" : "text-sm text-muted"}>{label}<Req /></label>
        {labelAction}
      </div>
      <div className="relative">
        {icon && <Lock aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />}
        <input
          id={id}
          type={show ? "text" : "password"}
          required
          minLength={minLength}
          maxLength={256}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          aria-invalid={error ? true : undefined}
          className={`min-h-12 w-full border bg-bg pr-12 text-text focus:border-accent ${icon ? "rounded-xl pl-11 transition focus:outline-none focus:ring-4 focus:ring-accent/15" : "rounded-md px-3"} ${error ? "border-danger" : "border-edge"}`}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          aria-label={show ? t({ km: "លាក់ពាក្យសម្ងាត់", en: "Hide password" }) : t({ km: "បង្ហាញពាក្យសម្ងាត់", en: "Show password" })}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-text"
        >
          {show ? <EyeOff aria-hidden className="h-5 w-5" /> : <Eye aria-hidden className="h-5 w-5" />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-[13px] text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
