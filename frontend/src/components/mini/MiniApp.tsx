"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, House } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mini, setDevLogin, type Lesson, type MiniConfig, type MiniMe } from "@/lib/mini/api";
import { S } from "@/lib/mini/strings";
import { loadTelegram, tap, tg } from "@/lib/mini/telegram";
import { usePrefs, type Lang } from "@/lib/prefs";
import { load, MiniContext, store, type Mini, type MiniTheme, type Screen } from "./context";
import { Category, Community, Language, Menu, Services, Settings, Welcome } from "./screens/Guide";
import { LessonScreen, Progress, Quiz } from "./screens/Learn";
import { Notify, Privacy, Profile, Report, Reports } from "./screens/Account";
import { Chat } from "./screens/Chat";
import { Stats } from "./screens/Stats";
import { Bar, Loading } from "./ui";

const MapScreen = dynamic(() => import("./screens/MapScreen"), { ssr: false, loading: () => <Loading /> });

const K = { lang: "preylang_mini_started", done: "preylang_mini_done", theme: "preylang_mini_theme" };
/** sessionStorage: the language + welcome screens already showed since this opening of the app. */
const OPENED = "preylang_mini_opened";
const opened = () => {
  try {
    return window.sessionStorage.getItem(OPENED) === "1";
  } catch {
    return false;
  }
};
const FULL = new Set(["chat", "map"]);

export function MiniApp() {
  const { lang, setLang: setPrefLang, t } = usePrefs();
  const [stack, setStack] = useState<Screen[] | null>(null);
  const [config, setConfig] = useState<MiniConfig | null>(null);
  const [me, setMe] = useState<MiniMe | null>(null);
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [lessonsFailed, setLessonsFailed] = useState(false);
  const [localDone, setLocalDone] = useState<string[]>([]);
  const [theme, setThemeState] = useState<MiniTheme>("auto");
  const [systemDark, setSystemDark] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const dark = theme === "auto" ? systemDark : theme === "dark";

  const reload = useCallback(() => {
    setLessonsFailed(false);
    mini.lessons().then(setLessons).catch(() => setLessonsFailed(true));
  }, []);

  // Start: Telegram SDK, then settings, then who is using the app.
  useEffect(() => {
    let alive = true;
    const saved = load(K.theme);
    if (saved === "light" || saved === "dark") setThemeState(saved);
    try {
      const d: unknown = JSON.parse(load(K.done) ?? "[]");
      if (Array.isArray(d)) setLocalDone(d.filter((x): x is string => typeof x === "string"));
    } catch {
      /* damaged value: start again */
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const readTheme = () => setSystemDark(tg() ? tg()!.colorScheme === "dark" : mq.matches);
    readTheme();
    mq.addEventListener("change", readTheme);
    reload();
    (async () => {
      const app = await loadTelegram();
      if (app) {
        app.ready();
        app.expand();
        if (app.isVersionAtLeast("7.7")) app.disableVerticalSwipes?.(); // the map and chat need vertical drags
        app.onEvent("themeChanged", readTheme);
        readTheme();
      }
      const cfg = await mini.config().catch(() => null);
      if (cfg) setDevLogin(cfg.dev_login);
      const user = app || cfg?.dev_login ? await mini.me().catch(() => null) : null;
      if (!alive) return;
      setConfig(cfg);
      setMe(user);
      const started = load(K.lang) === "1";
      // Same person, new phone: the account remembers the language.
      if (!started && user && (user.completed_lessons.length > 0 || user.quiz_results.length > 0)) setPrefLang(user.language);
      // Every opening of the app starts with the language and welcome screens; a reload in the same opening goes to the menu.
      setStack([{ name: opened() ? "menu" : "language" }]);
    })();
    return () => {
      alive = false;
      mq.removeEventListener("change", readTheme);
      tg()?.offEvent("themeChanged", readTheme);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the app opens
  }, []);

  // Back works with the phone's back button, the browser and Telegram's own back button.
  const depth = stack?.length ?? 0;
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const d = Number((e.state as { mini?: number } | null)?.mini ?? 0);
      setStack((s) => (s ? s.slice(0, Math.max(1, Math.min(s.length, d + 1))) : s));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    const app = tg();
    if (!app?.isVersionAtLeast("6.1")) return;
    const onBack = () => window.history.back();
    app.BackButton.onClick(onBack);
    if (depth > 1) app.BackButton.show();
    else app.BackButton.hide();
    return () => app.BackButton.offClick(onBack);
  }, [depth]);
  useEffect(() => {
    const app = tg();
    if (!app?.isVersionAtLeast("6.9")) return;
    app.setHeaderColor(dark ? "#061638" : "#F3FAFF");
    app.setBackgroundColor(dark ? "#061638" : "#F3FAFF");
  }, [dark, stack]);

  const screen = stack?.[stack.length - 1];
  useEffect(() => {
    if (screen?.name !== "menu") return;
    try {
      window.sessionStorage.setItem(OPENED, "1");
    } catch {
      /* private mode: the intro shows again on reload, harmless */
    }
  }, [screen?.name]);
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [depth, screen?.name, screen?.id]);

  const ctx = useMemo<Mini>(() => {
    const go = (s: Screen) => {
      window.history.pushState({ mini: depth }, "");
      setStack((old) => [...(old ?? []), s]);
    };
    return {
      lang, t, theme, dark, config, me, setMe, lessons, lessonsFailed, reload, go,
      setLang: (l: Lang) => {
        setPrefLang(l);
        store(K.lang, "1");
        if (me) mini.setLanguage(l).then(setMe).catch(() => undefined);
      },
      setTheme: (v) => {
        setThemeState(v);
        store(K.theme, v);
      },
      done: me ? me.completed_lessons : localDone,
      finishLesson: async (slug) => {
        if (me) setMe(await mini.complete(slug));
        else {
          const next = [...new Set([...localDone, slug])];
          setLocalDone(next);
          store(K.done, JSON.stringify(next));
        }
      },
      replace: (s) => setStack((old) => [...(old ?? []).slice(0, -1), s]),
      back: () => window.history.back(),
      home: () => {
        if (depth > 1) window.history.go(1 - depth);
      },
    };
  }, [lang, t, theme, dark, config, me, lessons, lessonsFailed, reload, depth, localDone, setPrefLang]);

  const onboarding = screen?.name === "language" || screen?.name === "welcome";
  const steps = { language: 1, welcome: 2, menu: 3 }[screen?.name as "language"] ?? 0;
  const full = FULL.has(screen?.name ?? "");

  return (
    <MiniContext.Provider value={ctx}>
      <div lang={lang} data-mini-theme={dark ? "dark" : "light"} className="mini fixed inset-0 overflow-hidden">
        <Hills />
        <div className="relative mx-auto flex h-full w-full max-w-[520px] flex-col">
          {!screen ? (
            <>
              <div className="mini-safe-top shrink-0 px-4">
                <div className="flex min-h-11 items-center"><SiteHome label={t(S.siteHome)} /></div>
              </div>
              <Loading />
            </>
          ) : (
            <>
              <header className="mini-safe-top shrink-0 px-4 pb-2">
                <div className="flex min-h-11 items-center gap-2">
                  {depth > 1 ? (
                    <IconButton label={t(S.back)} onClick={ctx.back}><ArrowLeft className="h-5 w-5" /></IconButton>
                  ) : <SiteHome label={t(S.siteHome)} />}
                  <p lang="en" className="flex-1 text-center text-[16px] font-bold tracking-tight">PreyLang <span className="text-(--color-link)">AI</span></p>
                  {depth > 2 ? (
                    <IconButton label={t(S.home)} onClick={ctx.home}><House className="h-5 w-5" /></IconButton>
                  ) : !onboarding || screen.name === "welcome" ? (
                    <button
                      type="button"
                      lang={lang === "km" ? "en" : "km"}
                      onClick={() => { tap(); ctx.setLang(lang === "km" ? "en" : "km"); }}
                      className="h-11 min-w-11 rounded-2xl border border-edge bg-panel px-3 text-[14px] font-semibold"
                    >
                      {lang === "km" ? "EN" : "ខ្មែរ"}
                    </button>
                  ) : <span className="w-11" />}
                </div>
                {steps > 0 && depth === 1 && <Bar value={steps} max={3} />}
              </header>
              <main ref={scroller} key={`${depth}-${screen.name}-${screen.id ?? ""}`} className={`relative min-h-0 flex-1 ${full ? "flex flex-col" : "mini-safe-bottom overflow-y-auto px-4 pt-2"}`}>
                <Current screen={screen} />
              </main>
            </>
          )}
        </div>
      </div>
    </MiniContext.Provider>
  );
}

function Current({ screen }: { screen: Screen }) {
  switch (screen.name) {
    case "language": return <Language />;
    case "welcome": return <Welcome />;
    case "menu": return <Menu />;
    case "a": case "b": case "c": return <Category id={screen.name} said={screen.said} />;
    case "d": return <Services said={screen.said} />;
    case "lesson": return <LessonScreen slug={screen.id ?? ""} said={screen.said} />;
    case "quiz": return <Quiz />;
    case "progress": return <Progress />;
    case "map": return <MapScreen />;
    case "stats": return <Stats />;
    case "notify": return <Notify />;
    case "report": return <Report />;
    case "reports": return <Reports />;
    case "profile": return <Profile />;
    case "settings": return <Settings />;
    case "privacy": return <Privacy />;
    case "community": return <Community />;
    case "chat": return <Chat ask={screen.ask} />;
  }
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={() => { tap(); onClick(); }} className="grid h-11 w-11 place-items-center rounded-2xl border border-edge bg-panel">
      {children}
    </button>
  );
}

/** Top-left button on the first screens: leaves the mini app for the website's landing page. */
function SiteHome({ label }: { label: string }) {
  return (
    <Link href="/" aria-label={label} title={label} onClick={() => tap()} className="grid h-11 w-11 place-items-center rounded-2xl border border-edge bg-panel">
      <House aria-hidden className="h-5 w-5" />
    </Link>
  );
}

/** Quiet forest line at the bottom of every screen. */
function Hills() {
  // Round tropical tree tops of different sizes.
  // Rounded to 2 decimals: Math.sin can differ in the last digit between Node (server) and the browser,
  // which made the server HTML and the client attributes mismatch (hydration error).
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const crowns = (n: number, base: number, size: number, shift: number) =>
    Array.from({ length: n }, (_, i) => {
      const k = Math.abs(Math.sin(i * 2.3 + shift)), r = size * (0.7 + 0.55 * k);
      return <ellipse key={`${base}-${i}`} cx={r2(((i + 0.5) * 600) / n)} cy={r2(base - size * 0.75 * k)} rx={r2(r * 1.15)} ry={r2(r)} />;
    });
  // Sugar palms (ដើមត្នោត), the Cambodian landscape.
  const palm = (x: number, top: number, s: number) => (
    <g key={x} transform={`translate(${x} ${top}) scale(${s})`}>
      <path d="M-2.2 0 L2.2 0 L3.4 150 L-3.4 150Z" />
      {[-165, -135, -105, -75, -45, -15, 20, 160].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 -2 L25 -7.5 L33 -2.5 L26 0 L33 4 L24 7.5 L0 2Z" />)}
    </g>
  );
  return (
    <svg aria-hidden viewBox="0 0 600 170" preserveAspectRatio="xMidYMax slice" className="pointer-events-none absolute inset-x-0 bottom-0 h-[150px] w-full">
      <g fill="var(--mini-hill-1)">{[[96, 42, 0.8], [150, 56, 0.66], [262, 48, 0.72], [388, 34, 0.86], [436, 52, 0.68], [540, 44, 0.78]].map(([x, y, s]) => palm(x, y, s))}<path d="M0 170 L0 128 Q150 104 300 122 T600 116 L600 170Z" /></g>
      <g fill="var(--mini-hill-2)">{crowns(21, 150, 15, 1.4)}<rect y="142" width="600" height="28" /></g>
    </svg>
  );
}
