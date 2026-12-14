"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Info, Map as MapIcon, UserRound, type LucideIcon } from "lucide-react";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";
import { usePrefs } from "@/lib/prefs";
import { LD, P } from "@/lib/publicStrings";

export function PublicHeader({ overlay = false }: { overlay?: boolean }) {
  const { t } = usePrefs();
  const path = usePathname();
  const links: { href: string; label: string; Icon: LucideIcon; active: boolean }[] = [
    { href: "/map", label: t(P.map), Icon: MapIcon, active: path === "/map" },
    { href: "/about", label: t(P.about), Icon: Info, active: path === "/about" },
  ];
  return (
    <header
      className={`z-30 flex h-16 shrink-0 items-center gap-2 px-4 md:px-10 ${
        overlay ? "absolute inset-x-0 top-0" : "border-b border-edge bg-panel"
      }`}
    >
      <Link
        href="/"
        aria-label={`PreyLang-AI — ${t(LD.home)}`}
        aria-current={path === "/" ? "page" : undefined}
        className="mr-2 flex shrink-0 items-center gap-2.5 md:mr-8"
      >
        <Logo className="h-8 w-8" />
        <span className="hidden text-[17px] font-semibold text-text sm:inline" lang="en">PreyLang-AI</span>
      </Link>

      <nav aria-label="Main" className="flex h-full min-w-0 items-stretch gap-1 overflow-x-auto md:gap-2">
        {links.map(({ href, label, Icon, active }) => (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative inline-flex shrink-0 items-center gap-2 px-2.5 text-[14px] transition-colors md:px-3 ${
              active ? "font-semibold text-accent" : "text-muted hover:text-text"
            }`}
          >
            <Icon aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
            <span className="max-md:sr-only">{label}</span>
            {active && <span aria-hidden className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-accent" />}
          </Link>
        ))}
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <ThemeSwitch />
        <LangSwitch />
        <Link
          href="/dashboard"
          aria-current={path.startsWith("/dashboard") ? "page" : undefined}
          className="inline-flex min-h-10 items-center rounded-full px-3 text-[14px] font-medium text-text transition-colors hover:bg-raised"
        >
          {t(P.dashboard)}
        </Link>
        <Link
          href="/login"
          aria-label={t(P.login)}
          title={t(P.login)}
          className="ml-1 grid h-10 w-10 place-items-center rounded-full bg-accent text-on-accent transition-[filter] hover:brightness-110"
        >
          <UserRound aria-hidden className="h-5 w-5" strokeWidth={2} />
        </Link>
      </div>
    </header>
  );
}
