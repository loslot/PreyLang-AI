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
import { useEffect, useState } from "react";
import { fetchAdminOverview } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { A } from "@/lib/adminStrings";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";
import { LangSwitch, MotionSwitch, ThemeSwitch } from "@/components/ui/TopBar";
import { KhmerTextileBackdrop } from "@/components/public/KhmerTextile";
import { ToastProvider } from "./ui";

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

const REFRESH_MS = 60_000;

/** Mission-control frame: left rail (desktop/tablet), bottom menu (phone), sticky top bar. */
export function AdminShell({ children, status }: { children: React.ReactNode; status?: React.ReactNode }) {
  const { t } = usePrefs();
  const { me, logout } = useAuth();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [newCount, setNewCount] = useState<number | null>(null);
  const current = ADMIN_NAV.find((n) => isActive(pathname, n.href)) ?? ADMIN_NAV[0];

  // Count pill on Incidents: incidents still waiting for a team (status "new").
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchAdminOverview(7)
        .then((o) => alive && setNewCount(o.waiting_for_team))
        .catch(() => undefined);
    load();
    const id = window.setInterval(() => !document.hidden && load(), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [pathname]);

  return (
    <ToastProvider>
    <div className="flex h-dvh flex-col bg-bg md:flex-row">
      {/* Rail: icons on tablet, icons + words on desktop */}
      <nav
        aria-label={t(A.adminMenu)}
        className="hidden shrink-0 flex-col border-r border-edge bg-panel md:flex md:w-[72px] lg:w-[236px]"
      >
        <Link href="/" className="flex h-16 items-center gap-2.5 border-b border-edge px-[18px]" aria-label="PreyLang-AI">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-accent text-on-accent">
            <Trees className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </span>
          <span className="hidden text-base font-bold text-text lg:inline" lang="en">
            PreyLang-AI
          </span>
        </Link>
        <ul className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
          {ADMIN_NAV.map(({ href, label, Icon }) => {
            const active = isActive(pathname, href);
            const count = href === "/admin/incidents" && newCount ? newCount : null;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  title={t(label)}
                  className={`relative flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] transition-colors md:justify-center lg:justify-start ${
                    active ? "bg-raised font-semibold text-accent" : "font-medium text-muted hover:bg-raised hover:text-text"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-nav-active"
                      className="absolute inset-y-2.5 -left-2.5 w-[3px] rounded-[3px] bg-accent"
                      transition={{ duration: DUR.panel, ease: EASE }}
                    />
                  )}
                  <Icon aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
                  <span className="sr-only truncate lg:not-sr-only">{t(label)}</span>
                  {count !== null && (
                    <span className="num absolute right-1 top-1 rounded-full bg-accent px-1.5 text-[11px] leading-4 text-on-accent lg:static lg:ml-auto lg:px-2 lg:text-xs lg:leading-5">
                      {count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-3 border-t border-edge p-4 md:flex-col lg:flex-row">
          {me && (
            <>
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent font-semibold text-on-accent">
                {(me.name.trim()[0] ?? "A").toUpperCase()}
              </span>
              <div className="hidden min-w-0 flex-1 lg:block">
                <p className="truncate text-sm font-semibold text-text">{me.name}</p>
                <p className="truncate text-xs text-muted">{me.email}</p>
              </div>
            </>
          )}
          <button
            type="button"
            onClick={logout}
            title={t(A.logout)}
            aria-label={t(A.logout)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-edge bg-panel text-text transition-colors hover:bg-raised"
          >
            <LogOut aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </button>
        </div>
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-edge bg-bg/95 px-4 md:gap-3 md:px-8 xl:px-10">
          <Link href="/" className="md:hidden" aria-label="PreyLang-AI">
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-[10px] bg-accent text-on-accent">
              <Trees className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </span>
          </Link>
          <p className="hidden min-w-0 truncate text-sm text-muted sm:block">
            <span lang="en">PreyLang-AI</span> / <span className="font-semibold text-text">{t(current.label)}</span>
          </p>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-[13px] font-medium text-accent">
            <span aria-hidden className="live-dot h-[7px] w-[7px] rounded-full bg-accent" />
            <span className="hidden sm:inline">{t(A.liveWord)} · </span>
            <span lang="en">NASA FIRMS</span>
          </span>
          <div className="min-w-0 flex-1">{status}</div>
          <MotionSwitch />
          <ThemeSwitch />
          <LangSwitch />
        </header>
        <main className="relative min-h-0 flex-1 overflow-y-auto">
          <div className="relative min-h-full">
            {pathname === "/admin" && <KhmerTextileBackdrop soft />}
            <div className="admin-page relative mx-auto w-full max-w-[1440px] px-4 pb-28 pt-6 md:px-8 md:pb-12 md:pt-8 xl:px-10">{children}</div>
          </div>
        </main>
      </div>

      {/* Phone: bottom menu */}
      <nav
        aria-label={t(A.adminMenu)}
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-edge bg-panel md:hidden"
      >
        {PHONE_PRIMARY.map(({ href, label, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[13px] ${active ? "font-semibold text-accent" : "text-muted"}`}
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
    </ToastProvider>
  );
}
