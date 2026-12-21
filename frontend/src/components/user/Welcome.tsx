"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { useState } from "react";
import { saveMyAreas, updateProfile } from "@/lib/api";
import { DUR, EASE, usePrefs, type Lang } from "@/lib/prefs";
import { U } from "@/lib/userStrings";
import { AreaPicker } from "./AreaPicker";

const T = {
  step: { km: "ជំហាន", en: "Step" },
  hello: { km: "សូមស្វាគមន៍មកកាន់ PreyLang-AI", en: "Welcome to PreyLang-AI" },
  chooseLang: { km: "ជ្រើសរើសភាសា", en: "Choose your language" },
  chooseAreas: { km: "ជ្រើសរើសតំបន់ដែលអ្នកចង់តាមដាន", en: "Choose the areas you want to follow" },
  areasHint: {
    km: "យើងនឹងប្រាប់អ្នកនៅពេល NASA រកឃើញភ្លើងក្នុងតំបន់ទាំងនេះ។ អ្នកអាចកែវាពេលក្រោយ។",
    en: "We show you when NASA detects fire in these areas. You can change them later.",
  },
  done: { km: "រួចរាល់!", en: "All set!" },
  doneText: {
    km: "ផ្ទាំងរបស់អ្នកបង្ហាញស្ថានភាពតំបន់របស់អ្នកពីទិន្នន័យ NASA ចុងក្រោយ។",
    en: "Your dashboard shows your areas from the latest NASA data.",
  },
  next: { km: "បន្ទាប់", en: "Next" },
  back: { km: "ថយក្រោយ", en: "Back" },
  start: { km: "ចាប់ផ្តើម", en: "Open my dashboard" },
  skip: { km: "រំលង", en: "Skip" },
};

/** First visit: 1 language -> 2 choose areas -> 3 done. */
export function Welcome({ available, initial, onDone }: { available: string[]; initial: string[]; onDone: () => void }) {
  const { t, lang, setLang } = usePrefs();
  const [step, setStep] = useState(0);
  const [areas, setAreas] = useState<string[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish(save: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (save) await saveMyAreas(areas);
      await updateProfile({ onboarded: true, language: lang });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const langs: { v: Lang; label: string; sub: string }[] = [
    { v: "km", label: "ខ្មែរ", sub: "Khmer" },
    { v: "en", label: "English", sub: "អង់គ្លេស" },
  ];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 p-3">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-xl border border-edge bg-panel"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DUR.page, ease: EASE }}
      >
        <div className="flex items-center gap-2 border-b border-edge px-5 py-3">
          {[0, 1, 2].map((i) => (
            <span key={i} aria-hidden className={`h-1 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-edge"}`} />
          ))}
          <span className="ml-2 font-mono text-[14px] text-muted">
            {t(T.step)} {step + 1}/3
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 py-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              className="flex min-h-0 flex-1 flex-col"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: DUR.panel, ease: EASE }}
            >
              {step === 0 && (
                <>
                  <p className="text-sm text-muted">{t(T.hello)}</p>
                  <h2 id="welcome-title" className="mt-1 text-xl font-semibold text-text">{t(T.chooseLang)}</h2>
                  <div className="mt-5 grid grid-cols-2 gap-2" role="radiogroup">
                    {langs.map((l) => (
                      <button
                        key={l.v}
                        type="button"
                        role="radio"
                        aria-checked={lang === l.v}
                        onClick={() => setLang(l.v)}
                        className={`surface flex min-h-20 flex-col items-start justify-center rounded-lg border px-4 text-left ${lang === l.v ? "border-accent bg-raised" : "border-edge"}`}
                      >
                        <span className="text-lg text-text" lang={l.v}>{l.label}</span>
                        <span className="text-[14px] text-muted">{l.sub}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {step === 1 && (
                <>
                  <h2 id="welcome-title" className="text-xl font-semibold text-text">{t(T.chooseAreas)}</h2>
                  <p className="mb-3 mt-1 text-sm text-muted">{t(T.areasHint)}</p>
                  <div className="flex min-h-[240px] flex-1 flex-col">
                    <AreaPicker available={available} value={areas} onChange={setAreas} />
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <span className="grid h-12 w-12 place-items-center rounded-full border border-accent text-accent">
                    <Check aria-hidden className="h-6 w-6" />
                  </span>
                  <h2 id="welcome-title" className="mt-4 text-xl font-semibold text-text">{t(T.done)}</h2>
                  <p className="mt-1 text-sm text-muted">{t(T.doneText)}</p>
                  <p className="mt-3 text-sm text-text">
                    {t(U.myAreas)}: <span className="font-mono">{areas.length}</span>
                  </p>
                  <p className="mt-3 text-[14px] text-muted">{t(U.missNote)}</p>
                </>
              )}
            </motion.div>
          </AnimatePresence>
          {error && <p role="alert" className="mt-3 text-sm text-text">{error}</p>}
        </div>
        <div className="flex items-center gap-2 border-t border-edge px-5 py-3">
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="surface min-h-11 rounded-md px-4 text-sm text-muted">
              {t(T.back)}
            </button>
          ) : (
            <button type="button" onClick={() => finish(false)} className="surface min-h-11 rounded-md px-4 text-sm text-muted">
              {t(T.skip)}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => (step < 2 ? setStep(step + 1) : finish(true))}
            className="surface ml-auto inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-5 text-sm font-medium text-on-accent disabled:opacity-60"
          >
            {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            {step < 2 ? t(T.next) : t(T.start)}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
