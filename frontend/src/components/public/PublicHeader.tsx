"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LangSwitch, Logo } from "@/components/ui/TopBar";
import { usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";

export function PublicHeader({ overlay = false }: { overlay?: boolean }) {
  const { t } = usePrefs();
  const path = usePathname();
  const link = (href: string, label: string) => (
    <Link
      href={href}
      aria-current={path === href ? "page" : undefined}
      className={`surface hidden min-h-10 items-center rounded-md px-3 text-sm sm:inline-flex ${path === href ? "text-mist" : "text-moss"}`}
    >
      {label}
    </Link>
  );
  return (
    <header className={`z-30 flex h-14 shrink-0 items-center gap-2 px-3 md:px-6 ${overlay ? "absolute inset-x-0 top-0" : "border-b border-line bg-night"}`}>
      <Link href="/" className="mr-2 flex items-center gap-2">
        <Logo className="h-7 w-7" />
        <span className="font-semibold text-mist" lang="en">PreyLang-AI</span>
      </Link>
      {link("/map", t(P.map))}
      {link("/about", t(P.about))}
      <div className="ml-auto flex items-center gap-2">
        <LangSwitch />
        <Link href="/login" className="surface inline-flex min-h-10 items-center rounded-md border border-line bg-night/70 px-3 text-sm text-mist">
          {t(P.login)}
        </Link>
      </div>
    </header>
  );
}
