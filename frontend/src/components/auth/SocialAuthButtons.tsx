"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { BiLabel } from "@/lib/scoreLabels";
import { usePrefs } from "@/lib/prefs";

type Provider = { id: "google" | "facebook"; label: BiLabel; className: string; spaceClass: string; mark: React.ReactNode };

const PROVIDERS: Provider[] = [
  {
    id: "facebook",
    label: { km: "បន្តជាមួយ Facebook", en: "Continue with Facebook" },
    className: "border-transparent bg-[#1877F2] text-white hover:bg-[#166FE5] active:bg-[#1464D8] focus-visible:ring-[#1877F2]/50",
    spaceClass: "bg-[#1877F2] text-white hover:bg-[#166FE5] shadow-[0_10px_28px_-14px_rgba(24,119,242,0.9)]",
    mark: (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
        <path fill="#fff" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07Z" />
      </svg>
    ),
  },
  {
    id: "google",
    label: { km: "បន្តជាមួយ Google", en: "Continue with Google" },
    className: "border-[#DADCE0] bg-white text-[#1F1F1F] hover:bg-[#F8FAFF] active:bg-[#EEF3FE] focus-visible:ring-[#4285F4]/40",
    // Google's dark button style: #131314 fill, #8E918F outline, white text.
    spaceClass: "border border-[#8E918F]/60 bg-[#131314] text-[#E3E3E3] hover:bg-[#1c1d1f] hover:border-[#8E918F]",
    mark: (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.05 5.05 0 0 1-2.2 3.31v2.77h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.77c-.99.66-2.25 1.06-3.72 1.06-2.86 0-5.28-1.93-6.15-4.53H2.17v2.84A11 11 0 0 0 12 23Z" />
        <path fill="#FBBC05" d="M5.85 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.17a11 11 0 0 0 0 9.88l3.68-2.84Z" />
        <path fill="#EA4335" d="M12 4.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.83 6.06l3.68 2.84C6.72 7.3 9.14 4.36 12 4.36Z" />
      </svg>
    ),
  },
];

const T = {
  or: { km: "ឬប្រើអ៊ីមែល", en: "or use your email" },
  redirecting: { km: "កំពុងបញ្ជូនទៅ…", en: "Redirecting…" },
};

export function SocialAuthButtons({ space = false }: { space?: boolean }) {
  const { t } = usePrefs();
  const [pending, setPending] = useState<string | null>(null);

  // Reset the spinner if the user comes back with the browser Back button (bfcache).
  useEffect(() => {
    const reset = () => setPending(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const link = (p: Provider) => ({
    href: `/api/v1/auth/oauth/${p.id}/start`,
    onClick: (e: React.MouseEvent) => {
      if (pending) { e.preventDefault(); return; }
      setPending(p.id);
    },
    "aria-disabled": pending !== null,
    "aria-busy": pending === p.id,
  });

  if (space) {
    // Google first (most used), then Facebook.
    return (
      <div className="space-stagger">
        <div className="grid gap-3">
          {[...PROVIDERS].reverse().map((p) => {
            const busy = pending === p.id;
            return (
              <a key={p.id} {...link(p)} className={`space-social ${p.spaceClass} ${pending && !busy ? "pointer-events-none opacity-50" : ""}`}>
                <span className="inline-flex h-5 w-5 items-center justify-center">
                  {busy ? <Loader2 aria-hidden className="h-[18px] w-[18px] animate-spin" /> : p.mark}
                </span>
                {busy ? t(T.redirecting) : t(p.label)}
              </a>
            );
          })}
        </div>
        <div className="my-6 flex items-center gap-3 text-[13px] uppercase tracking-[0.14em] text-[#64748b]" role="separator">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#334155]" />
          {t(T.or)}
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#334155]" />
        </div>
      </div>
    );
  }

  return (
    <div className="mb-6">
      <div className="grid gap-3">
        {PROVIDERS.map((p) => {
          const busy = pending === p.id;
          return (
            <a
              key={p.id}
              href={`/api/v1/auth/oauth/${p.id}/start`}
              onClick={(e) => {
                if (pending) { e.preventDefault(); return; }
                setPending(p.id);
              }}
              aria-disabled={pending !== null}
              aria-busy={busy}
              className={`relative inline-flex min-h-12 w-full items-center justify-center rounded-full border px-12 text-[16px] font-semibold shadow-sm transition duration-150 focus:outline-none focus-visible:ring-4 ${p.className} ${pending && !busy ? "pointer-events-none opacity-50" : ""}`}
            >
              <span className="absolute left-4 inline-flex h-6 w-6 items-center justify-center">
                {busy ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : p.mark}
              </span>
              {busy ? t(T.redirecting) : t(p.label)}
            </a>
          );
        })}
      </div>
      <div className="mt-6 flex items-center gap-3 text-[14px] uppercase tracking-wide text-muted" role="separator">
        <span className="h-px flex-1 bg-edge" />
        {t(T.or)}
        <span className="h-px flex-1 bg-edge" />
      </div>
    </div>
  );
}
