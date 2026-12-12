"use client";

import { Send } from "lucide-react";
import AlertsPanel from "@/components/admin/AlertsPanel";
import { MotionSwitch, ThemeSwitch } from "@/components/ui/TopBar";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";

const TG = "#229ED9";

export default function AlertsPage() {
  const { t, lang } = usePrefs();
  return (
    <div className="relative min-h-full bg-bg">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 pb-8 md:gap-5 md:p-6">
        <header className="flex flex-wrap items-center gap-4 px-1 md:gap-5">
          <span
            aria-hidden
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md md:h-14 md:w-16"
            style={{ background: `linear-gradient(145deg, #38bdf8, ${TG} 55%, #0284c7)` }}
          >
            <Send className="h-6 w-6 -translate-x-px translate-y-px md:h-7 md:w-7" fill="currentColor" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-text md:text-[28px]">{t(A.alerts)}</h1>
            <p className="mt-0.5 text-[15px] text-accent">
              {lang === "km" ? "ព្រាង អនុម័ត និងផ្ញើការប្រកាសតាម Telegram" : "Draft, approve and send Telegram broadcasts"}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <MotionSwitch />
            <span aria-hidden className="h-7 w-px bg-edge" />
            <ThemeSwitch />
          </div>
        </header>
        <AlertsPanel />
      </div>
    </div>
  );
}
