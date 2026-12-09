"use client";

import Link from "next/link";
import { Wind } from "lucide-react";
import { usePrefs, type Lang } from "@/lib/prefs";
import { S } from "@/lib/strings";

export function Logo({ className = "" }: { className?: string }) {
  // A leaf inside a ring: forest + signal. Never fire colours.
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <circle cx="16" cy="16" r="14" fill="none" stroke="#A8E6A1" strokeWidth="2" />
      <path d="M16 25c0-6 0-9 5-14-6 1-10 5-10 10 0 2 2 4 5 4z" fill="#A8E6A1" />
      <path d="M16 25V15" stroke="#06110D" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function LangSwitch() {
  const { lang, setLang, t } = usePrefs();
  const options: { value: Lang; label: string }[] = [
    { value: "km", label: "ខ្មែរ" },
    { value: "en", label: "EN" },
  ];
  return (
    <div role="group" aria-label={t(S.language)} className="flex rounded-lg border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          lang={o.value}
          aria-pressed={lang === o.value}
          onClick={() => setLang(o.value)}
          className={`surface min-h-10 min-w-11 rounded-md px-2.5 text-sm font-medium ${
            lang === o.value ? "bg-mist text-night" : "text-moss"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function MotionSwitch() {
  const { reduceMotionSwitch, setReduceMotionSwitch, t } = usePrefs();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={reduceMotionSwitch}
      onClick={() => setReduceMotionSwitch(!reduceMotionSwitch)}
      className="surface flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm text-moss"
      title={t(S.reduceMotion)}
    >
      <Wind aria-hidden className="h-4 w-4 md:hidden" />
      <span className="sr-only md:not-sr-only">{t(S.reduceMotion)}</span>
      <span
        aria-hidden
        className={`relative h-5 w-9 rounded-full border transition-opacity ${
          reduceMotionSwitch ? "border-signal bg-signal" : "border-line bg-night"
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition-transform duration-150 ease-forest ${
            reduceMotionSwitch ? "translate-x-4.5 bg-night" : "translate-x-0.5 bg-moss"
          }`}
        />
      </span>
    </button>
  );
}

export function TopBar({ children }: { children?: React.ReactNode }) {
  const { t } = usePrefs();
  return (
    <header className="z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-night px-3 md:px-4">
      <Link href="/" className="flex items-center gap-2 rounded-md">
        <Logo className="h-7 w-7" />
        <span className="text-lg font-semibold text-mist" lang="en">
          {t(S.appName)}
        </span>
      </Link>
      <div className="min-w-0 flex-1">{children}</div>
      <nav className="flex items-center gap-1 md:gap-2">
        <Link href="/about" className="surface hidden min-h-10 items-center rounded-lg px-3 text-sm text-moss sm:flex">
          {t(S.about)}
        </Link>
        <MotionSwitch />
        <LangSwitch />
      </nav>
    </header>
  );
}
