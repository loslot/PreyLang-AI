"use client";

import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { usePrefs, type Lang } from "@/lib/prefs";
import { S } from "@/lib/strings";

export function Logo({ className = "" }: { className?: string }) {
  // PLAI mascot (robot + tree), public/logo-mark.png. Decorative: the "PreyLang-AI" text beside it names the app.
  // eslint-disable-next-line @next/next/no-img-element
  return <img data-brand-logo src="/logo-mark.png" alt="" aria-hidden width={256} height={256} className={`shrink-0 object-contain ${className}`} />;
}

export function LangSwitch() {
  const { lang, setLang, t } = usePrefs();
  const options: { value: Lang; label: string }[] = [
    { value: "km", label: "ខ្មែរ" },
    { value: "en", label: "EN" },
  ];
  return (
    <div role="group" aria-label={t(S.language)} className="flex shrink-0 overflow-hidden rounded-[10px] border border-edge">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          lang={o.value}
          aria-pressed={lang === o.value}
          onClick={() => setLang(o.value)}
          className={`min-h-[38px] min-w-11 px-3 text-[13px] font-semibold transition-colors ${
            lang === o.value ? "bg-accent text-on-accent" : "text-muted hover:bg-raised hover:text-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ThemeSwitch() {
  const { theme, toggleTheme } = usePrefs();
  const label = theme === "dark"
    ? "Switch to light mode / បើករបៀបភ្លឺ"
    : "Switch to dark mode / បើករបៀបងងឹត";
  return (
    <button type="button" onClick={toggleTheme} aria-label={label} title={label}
      className="grid min-h-10 min-w-10 shrink-0 place-items-center rounded-[10px] border border-edge bg-panel text-text transition-colors hover:bg-raised">
      {theme === "dark" ? <Sun aria-hidden className="h-[18px] w-[18px]" /> : <Moon aria-hidden className="h-[18px] w-[18px]" />}
    </button>
  );
}

export function TopBar({ children }: { children?: React.ReactNode }) {
  const { t } = usePrefs();
  return (
    <header className="z-30 flex h-14 shrink-0 items-center gap-3 border-b border-edge bg-bg px-3 md:px-4">
      <Link href="/" className="flex items-center gap-2 rounded-md">
        <Logo className="h-7 w-7" />
        <span className="text-lg font-semibold text-text" lang="en">
          {t(S.appName)}
        </span>
      </Link>
      <div className="min-w-0 flex-1">{children}</div>
      <nav className="flex items-center gap-1 md:gap-2">
        <Link href="/about" className="surface hidden min-h-10 items-center rounded-lg px-3 text-sm text-muted sm:flex">
          {t(S.about)}
        </Link>
        <LangSwitch />
      </nav>
    </header>
  );
}
