"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LogOut, Map as MapIcon, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { U } from "@/lib/userStrings";
import { A } from "@/lib/adminStrings";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";
import { Avatar } from "@/components/ui/Avatar";
import { FieldBackground } from "@/components/ui/FieldBackground";

const NAV = [
  { href: "/dashboard", label: U.myAreas, Icon: Home },
  { href: "/dashboard#map", label: U.map, Icon: MapIcon }, // phones only: the map is always in view on desktop
  { href: "/dashboard/profile", label: U.profile, Icon: UserRound },
];

export function UserShell({ children }: { children: React.ReactNode }) {
  const { t } = usePrefs();
  const { me, logout } = useAuth();
  const pathname = usePathname();
  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
      {/* Not on the dashboard itself: its cards leave no open space for it. */}
      {pathname === "/dashboard/profile" && <FieldBackground fixed />}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-edge bg-bg px-4 md:px-8">
        <Link href="/" className="flex items-center gap-2" aria-label="PreyLang-AI">
          <Logo className="h-7 w-7" />
          <span className="hidden font-semibold text-text sm:inline" lang="en">PreyLang-AI</span>
        </Link>
        <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label={t(U.myAreas)}>
          {NAV.filter((n) => !n.href.includes("#")).map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`surface min-h-10 rounded-md px-3.5 py-2 text-sm ${pathname === href ? "bg-raised font-medium text-text" : "text-muted hover:text-text"}`}
            >
              {t(label)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {me && (
            <Link href="/dashboard/profile" title={me.name} className="flex items-center gap-2 rounded-full">
              <Avatar me={me} className="h-8 w-8 text-[13px]" />
              <span className="hidden max-w-[12rem] truncate text-sm text-muted lg:inline">{me.name}</span>
            </Link>
          )}
          <ThemeSwitch />
          <LangSwitch />
          <button type="button" onClick={logout} title={t(A.logout)} className="surface hidden min-h-10 items-center gap-2 rounded-md px-3 text-sm text-muted md:inline-flex">
            <LogOut aria-hidden className="h-4 w-4" /> {t(A.logout)}
          </button>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <nav aria-label={t(U.myAreas)} className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-3 border-t border-edge bg-bg md:hidden">
        {NAV.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 text-[14px] ${pathname === href ? "text-accent" : "text-muted"}`}
          >
            <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            {t(label)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
