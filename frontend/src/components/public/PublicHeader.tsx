"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";
import { usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";

export function PublicHeader({ overlay = false }: { overlay?: boolean }) {
  const { t } = usePrefs();
  const path = usePathname();
  const link = (href: string, label: string) => (
    <Link
      href={href}
      aria-current={path === href ? "page" : undefined}
      className={`surface inline-flex min-h-10 items-center rounded-md px-2.5 text-[14px] sm:px-3 ${path === href ? "text-text" : "text-muted hover:text-text"}`}
    >
      {label}
    </Link>
  );
  return (
    <header className={`z-30 flex h-14 shrink-0 items-center gap-1 px-3 md:gap-2 md:px-6 ${overlay ? "absolute inset-x-0 top-0" : "border-b border-edge bg-bg"}`}>
      <Link href="/" className="mr-1 flex shrink-0 items-center gap-2 sm:mr-2">
        <Logo className="h-7 w-7" />
        <span className="hidden font-semibold text-text sm:inline" lang="en">PreyLang-AI</span>
      </Link>
      {link("/map", t(P.map))}
      {link("/about", t(P.about))}
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <ThemeSwitch />
        <LangSwitch />
        <Link href="/login" className="surface inline-flex min-h-10 items-center rounded-md border border-edge bg-bg/70 px-3 text-[14px] text-text">
          {t(P.login)}
        </Link>
      </div>
    </header>
  );
}
