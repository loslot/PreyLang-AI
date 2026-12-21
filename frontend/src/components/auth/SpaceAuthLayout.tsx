"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Move3d, Orbit, Satellite } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/prefs";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";

// Three.js loads after the form is interactive; the CSS backdrop shows until the first frame.
const SolarSystemScene = dynamic(() => import("@/components/space/SolarSystemScene"), { ssr: false });

const T = {
  eyebrow: { km: "ការសង្កេតផែនដីពីលំហ", en: "Earth observation from orbit" },
  headline: { km: "ការពារព្រៃឡង់ ពីលំហ", en: "Watching over Prey Lang, from space." },
  body: {
    km: "ផ្កាយរណបរកឃើញភ្លើងព្រៃ ហើយ AI ជួយក្រុមអ្នកការពារព្រៃឆ្លើយតបបានលឿនជាងមុន។",
    en: "Satellites detect forest fires; AI helps rangers and communities respond faster.",
  },
  labels: { km: "ឈ្មោះភព", en: "Planet labels" },
  hint: { km: "អូសដើម្បីបង្វិល · រំកិលដើម្បីពង្រីក · ចុចពីរដងដើម្បីកំណត់ឡើងវិញ", en: "Drag to rotate · scroll to zoom · double-click to reset" },
  chip: { km: "VIIRS · MODIS · ផ្ទាល់", en: "VIIRS · MODIS · live" },
  rights: { km: "រក្សាសិទ្ធិ", en: "All rights reserved" },
};

const PANEL_LG = 1024;

/** Full-bleed animated solar system with a glass sign-in panel on the right (stacked card on phones). */
export function SpaceAuthLayout({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  const { t, reduceMotion, theme } = usePrefs();
  const panel = useRef<HTMLElement>(null);
  const [inset, setInset] = useState(0);
  const [labels, setLabels] = useState(true);
  const [ready, setReady] = useState<null | boolean>(null);

  // Keep the Sun centred in the space left of the panel.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const measure = () => setInset(window.innerWidth >= PANEL_LG ? el.getBoundingClientRect().width : 0);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    measure();
    if (window.innerWidth < 768) setLabels(false);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  return (
    <div className="space-ui relative min-h-dvh overflow-x-hidden bg-[#030712] text-text">
      <div className="fixed inset-0" aria-hidden>
        <div className="space-fallback" data-hidden={ready === true} />
        <div className={`absolute inset-0 transition-opacity duration-[1400ms] ease-out ${ready ? "opacity-100" : "opacity-0"}`}>
          <SolarSystemScene insetRight={inset} showLabels={labels} onReady={setReady} />
        </div>
        {!reduceMotion && <ShootingStars />}
        <div className="space-vignette" />
      </div>

      <div className="pointer-events-none relative z-10 grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(440px,500px)]">
        {/* Scene caption (desktop). Pointer events pass through to the scene except on the toggle. */}
        <section className="pointer-events-none hidden flex-col justify-between p-10 lg:flex xl:p-12">
          <div>
            <div className="space-rise flex items-center gap-2 text-[14px] font-medium uppercase tracking-[0.18em] text-[#7dd3fc]/80">
              <Orbit aria-hidden className="h-4 w-4" />
              {t(T.eyebrow)}
            </div>
            <p className="space-rise mt-2 flex items-center gap-2 text-[13px] text-[#94a3b8]" style={{ animationDelay: "300ms" }}>
              <Move3d aria-hidden className="h-4 w-4" /> {t(T.hint)}
            </p>
          </div>
          <div className="max-w-md">
            <p className="space-rise mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[13px] text-[#cbd5e1] backdrop-blur-md" style={{ animationDelay: "500ms" }}>
              <span aria-hidden className="live-dot h-1.5 w-1.5 rounded-full bg-[#22d3ee]" />
              <Satellite aria-hidden className="h-3.5 w-3.5" />
              {t(T.chip)}
            </p>
            <h2 className="space-rise text-[34px] font-semibold leading-[1.15] tracking-tight text-white xl:text-[40px]" style={{ animationDelay: "600ms" }}>
              {t(T.headline)}
            </h2>
            <p className="space-rise mt-3 max-w-sm text-[16px] text-[#94a3b8]" style={{ animationDelay: "700ms" }}>{t(T.body)}</p>
            <button
              type="button"
              onClick={() => setLabels((v) => !v)}
              aria-pressed={labels}
              className="space-rise space-toggle pointer-events-auto mt-6"
              style={{ animationDelay: "800ms" }}
            >
              <span aria-hidden className="space-toggle-track"><span className="space-toggle-thumb" /></span>
              {t(T.labels)}
            </button>
          </div>
        </section>

        {/* The panel and its card follow the site theme (light / dark); the solar system stays a night sky. */}
        <main ref={panel} className={`space-panel pointer-events-auto ${theme === "light" ? "theme-light" : "theme-dark"} relative flex min-h-dvh flex-col px-5 py-5 sm:px-10 sm:py-7`}>
          <header className="flex items-center justify-between">
            <Link href="/" className="group flex items-center gap-2.5 rounded-lg">
              <span className="space-logo"><Logo className="h-7 w-7" /></span>
              <span className="font-semibold tracking-tight text-text" lang="en">PreyLang-AI</span>
            </Link>
            <div className="flex items-center gap-2"><ThemeSwitch /><LangSwitch /></div>
          </header>
          <div className="my-auto w-full max-w-[400px] self-center py-8 sm:py-12">
            {children}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-faint">
            <span>© {new Date().getFullYear()} PreyLang-AI · {t(T.rights)}</span>
            {footer}
          </footer>
        </main>
      </div>
    </div>
  );
}

/** A few meteors at random intervals; pure CSS transforms, removed after each run. */
function ShootingStars() {
  const [stars, setStars] = useState<{ id: number; top: number; left: number; angle: number; dur: number }[]>([]);
  useEffect(() => {
    let id = 0, timer = 0;
    const spawn = () => {
      if (!document.hidden) {
        const s = { id: ++id, top: Math.random() * 45, left: 10 + Math.random() * 60, angle: 18 + Math.random() * 22, dur: 0.9 + Math.random() * 0.7 };
        setStars((cur) => [...cur.slice(-2), s]);
        window.setTimeout(() => setStars((cur) => cur.filter((x) => x.id !== s.id)), s.dur * 1000 + 100);
      }
      timer = window.setTimeout(spawn, 5000 + Math.random() * 9000);
    };
    timer = window.setTimeout(spawn, 2500);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {stars.map((s) => (
        <span
          key={s.id}
          className="shooting-star"
          style={{ top: `${s.top}%`, left: `${s.left}%`, ["--angle" as string]: `${s.angle}deg`, animationDuration: `${s.dur}s` }}
        />
      ))}
    </div>
  );
}
