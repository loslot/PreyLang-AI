"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Home, Map } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";

const T = {
  code: { km: "កំហុស ៤០៤", en: "Error 404" },
  title: { km: "រកមិនឃើញទំព័រនេះទេ", en: "Page not found" },
  lead: {
    km: "ទំព័រដែលអ្នកកំពុងស្វែងរកប្រហែលជាត្រូវបានផ្លាស់ទី លុប ឬមិនធ្លាប់មាន។",
    en: "The page you are looking for may have moved, been removed, or never existed.",
  },
  home: { km: "ទៅទំព័រដើម", en: "Go to home" },
  map: { km: "មើលផែនទីភ្លើង", en: "Open the fire map" },
  back: { km: "ត្រឡប់ក្រោយ", en: "Go back" },
};

export default function NotFound() {
  const { t } = usePrefs();
  const router = useRouter();

  return (
    <div className="flex min-h-dvh flex-col bg-bg px-6 py-6 sm:px-10">
      <header className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <Logo className="h-7 w-7" />
          <span className="font-semibold text-text" lang="en">PreyLang-AI</span>
        </Link>
        <div className="flex items-center gap-2"><ThemeSwitch /><LangSwitch /></div>
      </header>

      <main className="my-auto flex w-full max-w-xl flex-col items-center self-center py-16 text-center">
        <p aria-hidden className="select-none font-mono text-[96px] font-semibold leading-none tracking-tight text-edge sm:text-[140px]">
          404
        </p>
        <p className="label-caps mt-6">{t(T.code)}</p>
        <h1 className="mt-2 text-3xl font-semibold text-text sm:text-4xl">{t(T.title)}</h1>
        <p className="mt-4 max-w-md text-base text-muted">{t(T.lead)}</p>

        <div className="mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link href="/" className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-accent px-6 font-medium text-bg">
            <Home aria-hidden className="h-4 w-4" /> {t(T.home)}
          </Link>
          <Link href="/map" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-edge px-6 font-medium text-text hover:bg-raised">
            <Map aria-hidden className="h-4 w-4" /> {t(T.map)}
          </Link>
        </div>
        <button type="button" onClick={() => router.back()} className="mt-6 inline-flex items-center gap-1.5 text-sm text-accent underline-offset-2 hover:underline">
          <ArrowLeft aria-hidden className="h-4 w-4" /> {t(T.back)}
        </button>
      </main>
    </div>
  );
}
