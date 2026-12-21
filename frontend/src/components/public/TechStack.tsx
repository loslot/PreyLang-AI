"use client";

import Image from "next/image";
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
/** `use`: share (%) of the layer's source files that reference the tool — see USAGE_NOTE. */
type Tool = { name: string; logo: Logo; use: number };
type Tone = "mint" | "blue" | "lavender" | "peach";

const badge = (letter: string, bg: string, fg = "#ffffff"): Logo => ({ letter, bg, fg });

/** `art`: transparent illustration in /public/about/stack (background removed from the source art). */
const GROUPS: { art: string; tone: Tone; title: BiLabel; tools: Tool[] }[] = [
  {
    art: "/about/stack/frontend.png",
    tone: "mint",
    title: { en: "Frontend", km: "Frontend" },
    tools: [
      { name: "Next.js 15", logo: { icon: siNextdotjs }, use: 28 },
      { name: "React 19", logo: { icon: siReact }, use: 80 },
      { name: "TypeScript", logo: { icon: siTypescript }, use: 100 },
      { name: "Tailwind CSS 4", logo: { icon: siTailwindcss }, use: 71 },
      { name: "MapLibre GL", logo: { icon: siMaplibre }, use: 5 },
      { name: "Motion", logo: badge("M", "#111111", "#fff42b"), use: 19 },
    ],
  },
  {
    art: "/about/stack/backend.png",
    tone: "blue",
    title: { en: "Backend", km: "Backend" },
    tools: [
      { name: "Python", logo: { icon: siPython }, use: 100 },
      { name: "FastAPI", logo: { icon: siFastapi }, use: 26 },
      { name: "Pydantic", logo: { icon: siPydantic }, use: 12 },
      { name: "SQLAlchemy", logo: { icon: siSqlalchemy }, use: 51 },
      { name: "Alembic", logo: badge("A", "#6b4f2a"), use: 18 },
      { name: "PostgreSQL 16", logo: { icon: siPostgresql }, use: 11 },
    ],
  },
  {
    art: "/about/stack/ai-data.png",
    tone: "lavender",
    title: { en: "AI & data", km: "AI និងទិន្នន័យ" },
    tools: [
      { name: "XGBoost", logo: badge("X", "#1a6fb0"), use: 3 },
      { name: "scikit-learn", logo: { icon: siScikitlearn }, use: 3 },
      { name: "pandas", logo: { icon: siPandas }, use: 5 },
      { name: "NumPy", logo: { icon: siNumpy }, use: 3 },
      { name: "Shapely", logo: badge("S", "#2f7d4a"), use: 9 },
      { name: "Google Gemini", logo: { icon: siGooglegemini }, use: 23 },
    ],
  },
  {
    art: "/about/stack/data-delivery.png",
    tone: "peach",
    title: { en: "Data & delivery", km: "ទិន្នន័យ និងការផ្សព្វផ្សាយ" },
    tools: [
      { name: "NASA FIRMS", logo: { icon: siNasa }, use: 45 },
      { name: "Open-Meteo", logo: badge("O", "#e8710a"), use: 20 },
      { name: "Telegram Bot API", logo: { icon: siTelegram }, use: 34 },
      { name: "Docker", logo: { icon: siDocker }, use: 100 },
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

// Usage bars: the top tool in each card gets the strong tone, the rest a lighter one.
const BAR_TOP: Record<Tone, string> = {
  mint: "bg-(--ts-mint-fg)",
  blue: "bg-(--ts-blue-fg)",
  lavender: "bg-(--ts-lavender-fg)",
  peach: "bg-(--ts-peach-fg)",
};
const BAR: Record<Tone, string> = {
  mint: "bg-(--ts-mint-fg)/60",
  blue: "bg-(--ts-blue-fg)/60",
  lavender: "bg-(--ts-lavender-fg)/60",
  peach: "bg-(--ts-peach-fg)/60",
};

const T = {
  title: { km: "បច្ចេកវិទ្យាដែលប្រើ", en: "Tech stack" },
  tools: { km: "ឧបករណ៍", en: "tools" },
  note: {
    en: "% = share of source files in that layer that use the tool (119 frontend TS/TSX files, 65 backend Python files). Docker: share of services containerized.",
    km: "% = ភាគរយនៃឯកសារកូដក្នុងផ្នែកនោះដែលប្រើឧបករណ៍ (Frontend ១១៩ ឯកសារ, Backend ៦៥ ឯកសារ)។ Docker៖ ភាគរយនៃសេវាកម្មដែលដំណើរការក្នុង container។",
  },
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
        {GROUPS.map(({ art, tone, title, tools }, i) => (
          <BlurFade key={title.en} delay={i * 0.05} className="h-full">
            <article className="ts-card h-full rounded-[20px] border border-(--ts-border) bg-(--ts-card) p-6 motion-safe:transition motion-safe:duration-300 motion-safe:ease-forest motion-safe:hover:-translate-y-0.5">
              <header className="flex items-center gap-3">
                <span aria-hidden className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl p-1 ${TONE[tone]}`}>
                  <Image src={art} alt="" width={48} height={48} className="h-12 w-12 object-contain" />
                </span>
                <h3 className="ts-heading flex-1 font-display text-lg font-semibold text-(--ts-text)">{t(title)}</h3>
                <span className="rounded-full border border-(--ts-border) bg-(--ts-chip) px-2.5 py-0.5 font-mono text-xs font-semibold text-(--ts-accent)">
                  {String(tools.length).padStart(2, "0")}
                  <span className="sr-only"> {t(T.tools)}</span>
                </span>
              </header>

              <ol className="mt-5 grid gap-2" lang="en">
                {[...tools]
                  .sort((a, b) => b.use - a.use)
                  .map(({ name, logo, use }, rank) => (
                    <li
                      key={name}
                      className="rounded-xl border border-(--ts-border) bg-(--ts-chip) px-3 py-2.5 hover:border-(--ts-border-strong) hover:bg-(--ts-chip-hover) motion-safe:transition motion-safe:duration-200"
                    >
                      <div className="flex items-center gap-2.5 text-[13.5px] font-medium text-(--ts-text)">
                        <ToolLogo logo={logo} />
                        <span className="flex-1">
                          {rank + 1}. {name}
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-nums">{use}%</span>
                      </div>
                      <div
                        role="meter"
                        aria-label={`${name} usage`}
                        aria-valuenow={use}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-(--ts-track)"
                      >
                        <div
                          className={`ts-bar h-full rounded-full ${rank === 0 ? BAR_TOP[tone] : BAR[tone]}`}
                          style={{ width: `${Math.max(use, 2)}%` }}
                        />
                      </div>
                    </li>
                  ))}
              </ol>
            </article>
          </BlurFade>
        ))}
      </div>

      <p className="mt-4 text-xs text-(--ts-text) opacity-60">{t(T.note)}</p>
    </section>
  );
}
