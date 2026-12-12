"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { usePrefs } from "@/lib/prefs";

export function PasswordField({
  id, label, value, onChange, autoComplete, minLength, hint,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void;
  autoComplete: string; minLength?: number; hint?: string;
}) {
  const { t } = usePrefs();
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-muted">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          required
          minLength={minLength}
          maxLength={256}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="min-h-12 w-full rounded-md border border-edge bg-bg px-3 pr-12 text-text focus:border-accent"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          aria-label={show ? t({ km: "លាក់ពាក្យសម្ងាត់", en: "Hide password" }) : t({ km: "បង្ហាញពាក្យសម្ងាត់", en: "Show password" })}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted"
        >
          {show ? <EyeOff aria-hidden className="h-5 w-5" /> : <Eye aria-hidden className="h-5 w-5" />}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="text-[13px] text-muted">{hint}</p>}
    </div>
  );
}
