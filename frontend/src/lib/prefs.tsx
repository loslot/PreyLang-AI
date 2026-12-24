"use client";

import { MotionConfig } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { BiLabel } from "@/lib/scoreLabels";
import { applyZone, DEFAULT_ZONE, savedZone } from "@/lib/timezone";

export type Lang = "km" | "en";

interface Prefs {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Zone for times on user-facing pages. remember=false: this page only (admin area). */
  timeZone: string;
  setTimeZone: (zone: string, remember?: boolean) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  t: (label: BiLabel) => string;
  /** True when the OS asks for less motion OR the visible switch is on. */
  reduceMotion: boolean;
  /** The visible switch's own state. */
}

const PrefsContext = createContext<Prefs | null>(null);

const LANG_KEY = "preylang_lang";
const THEME_KEY = "preylang_theme";

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("km");
  const [timeZone, setZoneState] = useState(DEFAULT_ZONE);
  const [osReduce, setOsReduce] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const saved = window.localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "km") setLangState(saved);
    setZoneState(applyZone(savedZone(), false));
    window.localStorage.removeItem("preylang_reduce_motion"); // old manual switch, now removed
    const savedTheme = window.localStorage.getItem(THEME_KEY);
    const themeQuery = window.matchMedia("(prefers-color-scheme: light)");
    setTheme(savedTheme === "light" || savedTheme === "dark" ? savedTheme : themeQuery.matches ? "light" : "dark");
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setOsReduce(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setOsReduce(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const reduceMotion = osReduce;
  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
  }, [reduceMotion]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    window.localStorage.setItem(LANG_KEY, next);
  }, []);

  const setTimeZone = useCallback((zone: string, remember = true) => setZoneState(applyZone(zone, remember)), []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      window.localStorage.setItem(THEME_KEY, next);
      return next;
    });
  }, []);

  const value = useMemo<Prefs>(
    () => ({
      lang,
      setLang,
      timeZone,
      setTimeZone,
      theme,
      toggleTheme,
      t: (label) => label[lang],
      reduceMotion,
    }),
    [lang, setLang, timeZone, setTimeZone, theme, toggleTheme, reduceMotion],
  );

  return (
    <PrefsContext.Provider value={value}>
      <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>{children}</MotionConfig>
    </PrefsContext.Provider>
  );
}

export function usePrefs(): Prefs {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside PrefsProvider");
  return ctx;
}

/** Shared motion timings (ms) and easing from the design brief. */
export const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const DUR = { press: 0.1, hover: 0.15, panel: 0.28, page: 0.4, flight: 1200 } as const;

const KM_WEEKDAYS = ["អាទិត្យ", "ច័ន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"];
const KM_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
const KM_WEEKDAYS_SHORT = ["អា", "ច", "អ", "ពុ", "ព្រ", "សុ", "ស"];
const EN_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const EN_WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Format an ISO date (YYYY-MM-DD). Built in, because many browsers have no Khmer date data.
 * long: "Monday 7 December 2026" / "ថ្ងៃច័ន្ទ ទី 7 ធ្នូ 2026"; short: "Mon 7 Dec"; tiny: "Mon 7".
 */
export function formatDay(iso: string, lang: Lang, style: "long" | "short" | "tiny"): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const wd = d.getUTCDay();
  const day = d.getUTCDate();
  const mo = d.getUTCMonth();
  const yr = d.getUTCFullYear();
  if (lang === "km") {
    if (style === "long") return `ថ្ងៃ${KM_WEEKDAYS[wd]} ទី ${day} ${KM_MONTHS[mo]} ${yr}`;
    if (style === "short") return `${KM_WEEKDAYS[wd]} ${day} ${KM_MONTHS[mo]}`;
    return `${KM_WEEKDAYS_SHORT[wd]} ${day}`;
  }
  if (style === "long") return `${EN_WEEKDAYS_LONG[wd]} ${day} ${EN_MONTHS_LONG[mo]} ${yr}`;
  if (style === "short") return `${EN_WEEKDAYS[wd]} ${day} ${EN_MONTHS[mo]}`;
  return `${EN_WEEKDAYS[wd]} ${day}`;
}
