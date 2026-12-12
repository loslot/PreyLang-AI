"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ClipboardCheck,
  Flame,
  LayoutGrid,
  LogOut,
  Menu,
  Send,
  Server,
  Trees,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { A } from "@/lib/adminStrings";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";
import { LangSwitch, Logo, MotionSwitch, ThemeSwitch } from "@/components/ui/TopBar";

interface NavItem {
  href: string;
  label: BiLabel;
  Icon: LucideIcon;
}

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: A.overview, Icon: LayoutGrid },
  { href: "/admin/incidents", label: A.incidents, Icon: Flame },
  { href: "/admin/alerts", label: A.alerts, Icon: Send },
  { href: "/admin/reports", label: A.reports, Icon: ClipboardCheck },
  { href: "/admin/teams", label: A.teams, Icon: Users },
  { href: "/admin/areas", label: A.areas, Icon: Trees },
  { href: "/admin/users", label: A.users, Icon: UserCog },
  { href: "/admin/system", label: A.system, Icon: Server },
];

const PHONE_PRIMARY = ADMIN_NAV.slice(0, 4);

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Mission-control frame: left rail (desktop/tablet), bottom menu (phone), thin top bar. */
export function AdminShell({ children, status }: { children: React.ReactNode; status?: React.ReactNode }) {
  const { t } = usePrefs();
  const { me, logout } = useAuth();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="flex h-dvh flex-col bg-bg md:flex-row">
      {/* Rail: icons on tablet, icons + words on desktop */}
      <nav
        aria-label={t(A.adminMenu)}
        className="hidden shrink-0 flex-col border-r border-edge bg-bg md:flex md:w-16 xl:w-52"
      >
        <Link href="/" className="flex h-14 items-center gap-2 border-b border-edge px-4" aria-label="PreyLang-AI">
          <Logo className="h-7 w-7 shrink-0" />
          <span className="hidden font-semibold text-text xl:inline" lang="en">
            PreyLang-AI
          </span>
        </Link>
        <ul className="flex flex-1 flex-col gap-0.5 p-2">
          {ADMIN_NAV.map(({ href, label, Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  title={t(label)}
                  className={`surface relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm ${
                    active ? "text-text" : "text-muted"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-nav-active"
                      className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent"
                      transition={{ duration: DUR.panel, ease: EASE }}
                    />
                  )}
                  <Icon aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
                  <span className="sr-only xl:not-sr-only">{t(label)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-edge p-2">
          {me && (
            <div className="hidden px-3 pb-2 pt-1 xl:block">
              <p className="truncate text-sm text-text">{me.name}</p>
              <p className="label-caps">{t(A.admin)}</p>
            </div>
          )}
          <button
            type="button"
            onClick={logout}
            title={t(A.logout)}
            className="surface flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm text-muted"
          >
            <LogOut aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
            <span className="sr-only xl:not-sr-only">{t(A.logout)}</span>
          </button>
        </div>
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-edge px-3 md:px-4">
          <Link href="/" className="md:hidden" aria-label="PreyLang-AI">
            <Logo className="h-7 w-7" />
          </Link>
          <div className="min-w-0 flex-1">{status}</div>
          <MotionSwitch />
          <ThemeSwitch />
          <LangSwitch />
        </header>
        <main className="relative min-h-0 flex-1 overflow-y-auto pb-16 md:pb-0">{children}</main>
      </div>

      {/* Phone: bottom menu */}
      <nav
        aria-label={t(A.adminMenu)}
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-edge bg-bg md:hidden"
      >
        {PHONE_PRIMARY.map(({ href, label, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[13px] ${active ? "text-accent" : "text-muted"}`}
            >
              <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              <span className="max-w-full truncate px-1">{t(label)}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          className="flex flex-col items-center justify-center gap-0.5 text-[13px] text-muted"
        >
          <Menu aria-hidden className="h-5 w-5" strokeWidth={1.75} />
          {t(A.more)}
        </button>
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-bg/70 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMoreOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t(A.more)}
              className="fixed inset-x-0 bottom-0 z-50 rounded-t-xl border-t border-edge bg-panel p-3 pb-6 md:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: DUR.panel, ease: EASE }}
            >
              <div className="mb-2 flex items-center justify-between px-2">
                <p className="text-sm text-muted">{me?.name}</p>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close"
                  className="grid h-11 w-11 place-items-center rounded-md text-muted"
                  autoFocus
                >
                  <X aria-hidden className="h-5 w-5" />
                </button>
              </div>
              <ul className="grid grid-cols-2 gap-1">
                {ADMIN_NAV.slice(4).map(({ href, label, Icon }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={() => setMoreOpen(false)}
                      className="surface flex min-h-12 items-center gap-3 rounded-md px-3 text-text"
                    >
                      <Icon aria-hidden className="h-5 w-5 text-muted" strokeWidth={1.75} /> {t(label)}
                    </Link>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={logout}
                    className="surface flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-text"
                  >
                    <LogOut aria-hidden className="h-5 w-5 text-muted" strokeWidth={1.75} /> {t(A.logout)}
                  </button>
                </li>
              </ul>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
