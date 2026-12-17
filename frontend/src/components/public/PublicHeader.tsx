"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Info, LayoutDashboard, LogOut, Map as MapIcon, UserRound, X, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";
import { fetchMe, logout as apiLogout, type Me } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { LD, P } from "@/lib/publicStrings";

export function PublicHeader({ overlay = false }: { overlay?: boolean }) {
  const { lang, setLang, t } = usePrefs();
  const path = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [user, setUser] = useState<Me | null>(null);
  const links: { href: string; label: string; Icon: LucideIcon; active: boolean }[] = [
    { href: "/map", label: t(P.map), Icon: MapIcon, active: path === "/map" },
    { href: "/about", label: t(P.about), Icon: Info, active: path === "/about" },
  ];

  useEffect(() => {
    let active = true;
    fetchMe().then((me) => active && setUser(me)).catch(() => active && setUser(null));
    return () => { active = false; };
  }, [path]);

  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setDrawerOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [drawerOpen]);

  const accountHref = user ? "/dashboard" : "/login";
  const accountLabel = user ? t(P.dashboard) : t(P.login);
  const languageLabel = lang === "en" ? "Language" : "\u1797\u17b6\u179f\u17b6";
  const closeDrawer = () => setDrawerOpen(false);
  const logout = async () => {
    await apiLogout().catch(() => undefined);
    setUser(null);
    setDrawerOpen(false);
    window.location.assign("/map");
  };

  return (
    <>
      <header
        className={`relative z-30 flex h-16 shrink-0 items-center gap-2 px-3 shadow-sm backdrop-blur-xl md:px-10 ${
          overlay ? "absolute inset-x-0 top-0 border-b border-edge/70 bg-bg/75" : "border-b border-edge/80 bg-panel/90"
        }`}
      >
        <Link
          href="/"
          aria-label={`PreyLang-AI \u2014 ${t(LD.home)}`}
          aria-current={path === "/" ? "page" : undefined}
          onClick={(event) => {
            if (window.matchMedia("(max-width: 767px)").matches) {
              event.preventDefault();
              setDrawerOpen(true);
            }
          }}
          className="group mr-0 flex shrink-0 items-center gap-2.5 rounded-xl pr-2 md:mr-8"
        >
          <Logo className="h-9 w-9 rounded-xl bg-raised p-1.5 shadow-sm ring-1 ring-edge transition-transform duration-200 group-hover:scale-[1.03]" />
          <span className="hidden text-[16px] font-semibold tracking-[-0.02em] text-text sm:inline" lang="en">PreyLang-AI</span>
        </Link>

        <nav aria-label="Main" className="hidden h-10 min-w-0 items-center gap-1 rounded-xl border border-edge/80 bg-bg/35 p-1 md:ml-1 md:flex">
          {links.map(({ href, label, Icon, active }) => (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[14px] font-medium transition-[background-color,color,box-shadow] duration-200 ${
                active ? "bg-raised font-semibold text-accent shadow-sm ring-1 ring-edge/80" : "text-muted hover:bg-raised/70 hover:text-text"
              }`}
            >
              <Icon aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeSwitch />
          {user && (
            <Link
              href="/dashboard"
              aria-label={t(P.dashboard)}
              title={t(P.dashboard)}
              aria-current={path.startsWith("/dashboard") ? "page" : undefined}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-edge/80 px-2.5 text-[13px] font-medium text-text transition-colors hover:border-accent/40 hover:bg-raised sm:px-3"
            >
              <LayoutDashboard aria-hidden className="h-[18px] w-[18px] shrink-0" />
              <span className="hidden sm:inline">{t(P.dashboard)}</span>
            </Link>
          )}
          <div className="hidden md:block"><LangSwitch /></div>
          <Link
            href={accountHref}
            aria-label={accountLabel}
            title={accountLabel}
            className="hidden h-10 w-10 place-items-center rounded-xl bg-accent text-on-accent shadow-sm ring-1 ring-accent/30 transition-[filter,transform,box-shadow] duration-200 hover:-translate-y-px hover:brightness-110 hover:shadow-md md:grid"
          >
            <UserRound aria-hidden className="h-5 w-5" strokeWidth={2} />
          </Link>
        </div>
      </header>

      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.button
              type="button"
              aria-label={lang === "en" ? "Close menu" : t(P.close)}
              onClick={closeDrawer}
              className="fixed inset-0 z-[60] cursor-default bg-black/55 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={lang === "en" ? "Navigation menu" : "\u1798\u17c9\u17bb\u1799\u179a\u17bb\u1780\u179a\u1780"}
              className="fixed inset-y-0 left-0 z-[61] flex w-[min(88vw,360px)] flex-col border-r border-edge bg-panel p-5 shadow-2xl"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
            >
              <div className="flex items-center justify-between border-b border-edge pb-5">
                <div className="flex items-center gap-3">
                  <Logo className="h-10 w-10 rounded-xl bg-raised p-1.5 ring-1 ring-edge" />
                  <div>
                    <p className="text-sm font-semibold text-text">PreyLang-AI</p>
                    <p className="text-xs text-muted">{lang === "en" ? "Cambodia fire watch" : "\u178f\u17b6\u1798\u178a\u17b6\u1793\u1797\u17d2\u179b\u17be\u1784\u1786\u17c1\u17c7\u1796\u17d2\u179a\u17c3\u1793\u17c5\u1780\u1798\u17d2\u1796\u17bb\u1787\u17b6"}</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={lang === "en" ? "Close menu" : t(P.close)}
                  onClick={closeDrawer}
                  className="grid h-10 w-10 place-items-center rounded-xl border border-edge text-muted transition-colors hover:bg-raised hover:text-text"
                >
                  <X aria-hidden className="h-5 w-5" />
                </button>
              </div>

              <nav aria-label={lang === "en" ? "Main" : "\u1798\u17c9\u17bb\u1799\u179a\u1780\u179f\u17c6\u1781\u17b6\u1793\u17cb"} className="mt-6 space-y-2">
                {links.map(({ href, label, Icon, active }) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={closeDrawer}
                    className={`group flex min-h-12 items-center gap-3 rounded-xl border px-3.5 transition-colors ${
                      active ? "border-accent/30 bg-raised text-accent" : "border-transparent text-text hover:border-edge hover:bg-raised/70"
                    }`}
                  >
                    <Icon aria-hidden className="h-5 w-5" strokeWidth={1.9} />
                    <span className="flex-1 font-medium">{label}</span>
                    <ChevronRight aria-hidden className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </nav>

              <section aria-label={languageLabel} className="mt-7">
                <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{languageLabel}</p>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-edge bg-bg/40 p-1.5">
                  <button
                    type="button"
                    lang="en"
                    aria-pressed={lang === "en"}
                    onClick={() => setLang("en")}
                    className={`min-h-11 rounded-lg text-sm font-semibold transition-colors ${lang === "en" ? "bg-accent text-on-accent shadow-sm" : "text-muted hover:bg-raised hover:text-text"}`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    lang="km"
                    aria-pressed={lang === "km"}
                    onClick={() => setLang("km")}
                    className={`min-h-11 rounded-lg text-sm font-semibold transition-colors ${lang === "km" ? "bg-accent text-on-accent shadow-sm" : "text-muted hover:bg-raised hover:text-text"}`}
                  >
                    {"\u1781\u17d2\u1798\u17c2\u179a"}
                  </button>
                </div>
              </section>

              <div className="mt-auto border-t border-edge pt-5">
                <div className="flex min-h-[68px] items-center gap-3 rounded-2xl border border-edge bg-bg/50 p-3 text-text">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent ring-1 ring-accent/20">
                    <UserRound aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-semibold">{user ? user.name : accountLabel}</span>
                    {user && <span className="mt-1 block truncate text-xs text-muted">{user.email}</span>}
                  </span>
                  {!user && (
                    <Link href="/login" onClick={closeDrawer} aria-label={t(P.login)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-edge text-muted transition-colors hover:bg-raised hover:text-text">
                      <ChevronRight aria-hidden className="h-4 w-4" />
                    </Link>
                  )}
                  {user && (
                    <button
                      type="button"
                      onClick={logout}
                      className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-edge px-3 text-sm font-medium text-muted transition-colors hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
                    >
                      <LogOut aria-hidden className="h-4 w-4" />
                      <span className="whitespace-nowrap">{lang === "en" ? "Log out" : "ចាកចេញ"}</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
