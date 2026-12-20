"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Compass, Home, Info, LayoutDashboard, Map, type LucideIcon } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { PublicHeader } from "@/components/public/PublicHeader";
import { SiteFooter } from "@/components/public/SiteFooter";

// Khmer strings: NEEDS REVIEW BY A NATIVE SPEAKER.
const T = {
  code: { km: "កំហុស ៤០៤", en: "Error 404" },
  title: { km: "រកមិនឃើញទំព័រនេះទេ", en: "Page not found" },
  lead: {
    km: "ទំព័រដែលអ្នកកំពុងស្វែងរកប្រហែលជាត្រូវបានផ្លាស់ទី លុប ឬមិនធ្លាប់មាន។",
    en: "The page you are looking for may have moved, been removed, or never existed.",
  },
  home: { km: "ទៅទំព័រដើម", en: "Go to home" },
  back: { km: "ត្រឡប់ក្រោយ", en: "Go back" },
  instead: { km: "ឬសាកល្បងទំព័រទាំងនេះ", en: "Or try one of these" },
  map: { km: "ផែនទីភ្លើងផ្ទាល់", en: "Live fire map" },
  mapSub: { km: "ចំណុចភ្លើង និងពិន្ទុហានិភ័យថ្ងៃនេះ", en: "Today's fire points and risk scores" },
  dash: { km: "ផ្ទាំងអ្នកប្រើ", en: "Dashboard" },
  dashSub: { km: "តំបន់ដែលអ្នកតាមដាន និងការជូនដំណឹង", en: "Your followed areas and alerts" },
  about: { km: "អំពីគម្រោង", en: "About the project" },
  aboutSub: { km: "របៀបដែលគំរូ AI ដំណើរការ", en: "How the AI model works" },
};

export default function NotFound() {
  const { t } = usePrefs();
  const router = useRouter();
  const tiles: { href: string; Icon: LucideIcon; title: string; sub: string }[] = [
    { href: "/", Icon: Map, title: t(T.map), sub: t(T.mapSub) },
    { href: "/dashboard", Icon: LayoutDashboard, title: t(T.dash), sub: t(T.dashSub) },
    { href: "/about", Icon: Info, title: t(T.about), sub: t(T.aboutSub) },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <PublicHeader />

      <main className="mx-auto my-auto flex w-full max-w-3xl flex-col items-center px-4 py-14 text-center md:py-20">
        <div className="relative">
          <p
            aria-hidden
            className="select-none bg-gradient-to-b from-accent to-[var(--color-fire)] bg-clip-text font-mono text-[104px] font-semibold leading-none tracking-tight text-transparent opacity-90 sm:text-[148px]"
          >
            404
          </p>
          <span
            aria-hidden
            className="absolute -right-3 -top-2 grid h-12 w-12 place-items-center rounded-full border border-edge bg-panel text-accent shadow-card sm:-right-5"
          >
            <Compass className="h-6 w-6" strokeWidth={1.8} />
          </span>
        </div>

        <p className="label-caps mt-6">{t(T.code)}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-text sm:text-4xl">{t(T.title)}</h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted">{t(T.lead)}</p>

        <div className="mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-6 font-medium text-on-accent transition-[filter] hover:brightness-110"
          >
            <Home aria-hidden className="h-4 w-4" /> {t(T.home)}
          </Link>
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-edge px-6 font-medium text-text transition-colors hover:border-accent hover:bg-raised"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" /> {t(T.back)}
          </button>
        </div>

        <div className="mt-14 w-full">
          <p className="text-sm text-muted">{t(T.instead)}</p>
          <ul className="mt-4 grid gap-3 text-left sm:grid-cols-3">
            {tiles.map(({ href, Icon, title, sub }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex h-full flex-col gap-3 rounded-card border border-edge bg-panel p-4 shadow-card transition-colors hover:border-accent"
                >
                  <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-raised text-accent">
                    <Icon className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <span className="flex items-center justify-between gap-2 font-semibold text-text">
                    {title}
                    <ArrowRight aria-hidden className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
                  </span>
                  <span className="text-sm leading-snug text-muted">{sub}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
