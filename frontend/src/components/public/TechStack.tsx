"use client";

import { BrainCircuit, PanelsTopLeft, Satellite, Server, type LucideIcon } from "lucide-react";
import {
  siDocker,
  siFastapi,
  siGooglegemini,
  siMaplibre,
  siNasa,
  siNextdotjs,
  siNumpy,
  siPandas,
  siPostgresql,
  siPydantic,
  siPython,
  siReact,
  siScikitlearn,
  siSqlalchemy,
  siTailwindcss,
  siTelegram,
  siTypescript,
  type SimpleIcon,
} from "simple-icons";
import { usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";
import { BlurFade } from "@/components/ui/motion/BlurFade";

/** A tool's mark: an official Simple Icons logo, or a lettered badge where no official icon exists. */
type Logo = { icon: SimpleIcon } | { letter: string; bg: string; fg: string };
type Tool = { name: string; logo: Logo };
type Tone = "mint" | "blue" | "lavender" | "peach";

const badge = (letter: string, bg: string, fg = "#ffffff"): Logo => ({ letter, bg, fg });

const GROUPS: { icon: LucideIcon; tone: Tone; title: BiLabel; tools: Tool[] }[] = [
  {
    icon: PanelsTopLeft,
    tone: "mint",
    title: { en: "Frontend", km: "Frontend" },
    tools: [
      { name: "Next.js 15", logo: { icon: siNextdotjs } },
      { name: "React 19", logo: { icon: siReact } },
      { name: "TypeScript", logo: { icon: siTypescript } },
      { name: "Tailwind CSS 4", logo: { icon: siTailwindcss } },
      { name: "MapLibre GL", logo: { icon: siMaplibre } },
      { name: "Motion", logo: badge("M", "#111111", "#fff42b") },
    ],
  },
  {
    icon: Server,
    tone: "blue",
    title: { en: "Backend", km: "Backend" },
    tools: [
      { name: "Python", logo: { icon: siPython } },
      { name: "FastAPI", logo: { icon: siFastapi } },
      { name: "Pydantic", logo: { icon: siPydantic } },
      { name: "SQLAlchemy", logo: { icon: siSqlalchemy } },
      { name: "Alembic", logo: badge("A", "#6b4f2a") },
      { name: "PostgreSQL 16", logo: { icon: siPostgresql } },
    ],
  },
  {
    icon: BrainCircuit,
    tone: "lavender",
    title: { en: "AI & data", km: "AI និងទិន្នន័យ" },
    tools: [
      { name: "XGBoost", logo: badge("X", "#1a6fb0") },
      { name: "scikit-learn", logo: { icon: siScikitlearn } },
      { name: "pandas", logo: { icon: siPandas } },
      { name: "NumPy", logo: { icon: siNumpy } },
      { name: "Shapely", logo: badge("S", "#2f7d4a") },
      { name: "Google Gemini", logo: { icon: siGooglegemini } },
    ],
  },
  {
    icon: Satellite,
    tone: "peach",
    title: { en: "Data & delivery", km: "ទិន្នន័យ និងការផ្សព្វផ្សាយ" },
    tools: [
      { name: "NASA FIRMS", logo: { icon: siNasa } },
      { name: "Open-Meteo", logo: badge("O", "#e8710a") },
      { name: "Telegram Bot API", logo: { icon: siTelegram } },
      { name: "Docker", logo: { icon: siDocker } },
    ],
  },
];

// Tile colours live in globals.css (.tech-stack) so they follow the light/dark theme.
const TONE: Record<Tone, string> = {
  mint: "bg-(--ts-mint) text-(--ts-mint-fg)",
  blue: "bg-(--ts-blue) text-(--ts-blue-fg)",
  lavender: "bg-(--ts-lavender) text-(--ts-lavender-fg)",
  peach: "bg-(--ts-peach) text-(--ts-peach-fg)",
};

const T = {
  title: { km: "បច្ចេកវិទ្យាដែលប្រើ", en: "Tech stack" },
  tools: { km: "ឧបករណ៍", en: "tools" },
};

function ToolLogo({ logo }: { logo: Logo }) {
  return (
    <span
      aria-hidden
      className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-white shadow-[0_0_0_1px_rgb(16_40_28/0.06),0_1px_2px_rgb(16_40_28/0.08)]"
    >
      {"icon" in logo ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" focusable="false">
          <path d={logo.icon.path} fill={`#${logo.icon.hex}`} />
        </svg>
      ) : (
        <span
          className="grid h-4 w-4 place-items-center rounded-[5px] font-display text-[10px] font-bold leading-none"
          style={{ background: logo.bg, color: logo.fg }}
        >
          {logo.letter}
        </span>
      )}
    </span>
  );
}

export function TechStack({ index = "02" }: { index?: string }) {
  const { t } = usePrefs();

  return (
    <section aria-labelledby="tech-stack-title" className="tech-stack relative isolate">
      {/* Soft mint glow behind the section, full-bleed, fading into the page background. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-y-16 left-1/2 -z-10 w-screen -translate-x-1/2 bg-[radial-gradient(55%_60%_at_50%_45%,var(--ts-glow),transparent_72%)]"
      />

      <div className="mb-7 flex items-center gap-3">
        <span className="font-mono text-sm font-semibold text-(--ts-accent)">{index}</span>
        <h2 id="tech-stack-title" className="ts-heading font-display text-2xl font-bold text-(--ts-text) md:text-[1.75rem]">
          {t(T.title)}
        </h2>
        <span aria-hidden className="ml-2 h-px flex-1 bg-linear-to-r from-(--ts-border) to-transparent" />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {GROUPS.map(({ icon: Icon, tone, title, tools }, i) => (
          <BlurFade key={title.en} delay={i * 0.05} className="h-full">
            <article className="ts-card h-full rounded-[20px] border border-(--ts-border) bg-(--ts-card) p-6 motion-safe:transition motion-safe:duration-300 motion-safe:ease-forest motion-safe:hover:-translate-y-0.5">
              <header className="flex items-center gap-3">
                <span aria-hidden className={`grid h-11 w-11 shrink-0 place-items-center rounded-[14px] ${TONE[tone]}`}>
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <h3 className="ts-heading flex-1 font-display text-lg font-semibold text-(--ts-text)">{t(title)}</h3>
                <span className="rounded-full border border-(--ts-border) bg-(--ts-chip) px-2.5 py-0.5 font-mono text-xs font-semibold text-(--ts-accent)">
                  {String(tools.length).padStart(2, "0")}
                  <span className="sr-only"> {t(T.tools)}</span>
                </span>
              </header>

              <ul className="mt-5 flex flex-wrap gap-2" lang="en">
                {tools.map(({ name, logo }) => (
                  <li
                    key={name}
                    className="flex items-center gap-2 rounded-full border border-(--ts-border) bg-(--ts-chip) py-1 pl-1 pr-3.5 text-[13.5px] font-medium text-(--ts-text) hover:border-(--ts-border-strong) hover:bg-(--ts-chip-hover) motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-px"
                  >
                    <ToolLogo logo={logo} />
                    {name}
                  </li>
                ))}
              </ul>
            </article>
          </BlurFade>
        ))}
      </div>
    </section>
  );
}
