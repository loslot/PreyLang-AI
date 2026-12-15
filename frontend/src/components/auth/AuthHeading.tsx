"use client";

import type { LucideIcon } from "lucide-react";

/** Title block at the top of an auth form: icon badge, optional tag, heading and one line of help. */
export function AuthHeading({ icon: Icon, title, subtitle, tag, tone = "accent" }: {
  icon: LucideIcon; title: string; subtitle?: string; tag?: string; tone?: "accent" | "indigo";
}) {
  const badge = tone === "indigo" ? "from-indigo to-secondary" : "from-accent to-secondary";
  return (
    <div className="mb-7">
      <div className="flex items-center gap-3">
        <span className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${badge} text-on-accent shadow-card`}>
          <Icon aria-hidden className="h-6 w-6" />
        </span>
        {tag && (
          <span className="rounded-full border border-edge bg-raised px-2.5 py-0.5 text-[12px] font-medium text-muted">{tag}</span>
        )}
      </div>
      <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-tight text-text">{title}</h1>
      {subtitle && <p className="mt-1.5 text-[15px] text-muted">{subtitle}</p>}
    </div>
  );
}
