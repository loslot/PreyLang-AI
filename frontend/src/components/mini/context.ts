"use client";

import { createContext, useContext } from "react";
import { ApiError } from "@/lib/api";
import type { Lesson, MiniConfig, MiniMe } from "@/lib/mini/api";
import { S } from "@/lib/mini/strings";
import type { Lang } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";

export type ScreenName =
  | "language" | "welcome" | "menu" | "a" | "b" | "c" | "d" | "lesson" | "quiz" | "progress" | "map" | "stats" | "notify"
  | "report" | "reports" | "profile" | "settings" | "privacy" | "community" | "chat";

export interface Screen {
  name: ScreenName;
  /** Lesson slug. */
  id?: string;
  /** What the user just chose, shown as their chat bubble on the new screen. */
  said?: BiLabel & { icon?: string };
  /** First chat question. */
  ask?: string;
}

export type MiniTheme = "auto" | "light" | "dark";

export interface Mini {
  lang: Lang;
  t: (l: BiLabel) => string;
  setLang: (l: Lang) => void;
  theme: MiniTheme;
  setTheme: (t: MiniTheme) => void;
  dark: boolean;
  config: MiniConfig | null;
  /** null = guest (opened outside Telegram). */
  me: MiniMe | null;
  setMe: (me: MiniMe | null) => void;
  lessons: Lesson[] | null;
  lessonsFailed: boolean;
  reload: () => void;
  /** Finished lessons: from the account, or from this device for guests. */
  done: string[];
  finishLesson: (slug: string) => Promise<void>;
  go: (s: Screen) => void;
  replace: (s: Screen) => void;
  back: () => void;
  home: () => void;
}

export const MiniContext = createContext<Mini | null>(null);

export function useMini(): Mini {
  const ctx = useContext(MiniContext);
  if (!ctx) throw new Error("useMini must be used inside MiniApp");
  return ctx;
}

/** A friendly message in the user's language (the API's own text is English only). */
export function errorLabel(e: unknown): BiLabel {
  const status = e instanceof ApiError ? e.status : 0;
  if (status === 401) return S.expired;
  if (status === 429) return S.tooMany;
  if (status === 422) return S.invalid;
  return S.error;
}

export function load(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function store(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice lasts until the app closes */
  }
}
