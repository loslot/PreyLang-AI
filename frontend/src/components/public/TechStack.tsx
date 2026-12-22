"use client";

import Image from "next/image";
import { useState } from "react";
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
import { Reveal } from "@/components/ui/Reveal";
import AgentRelay from "@/components/ui/agent-relay/AgentRelay";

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

// Relay accent per layer, used when a tool's brand colour is too dark to read on the card.
const TONE_FG: Record<Tone, string> = {
  mint: "var(--ts-mint-fg)",
  blue: "var(--ts-blue-fg)",
  lavender: "var(--ts-lavender-fg)",
  peach: "var(--ts-peach-fg)",
};

const T = {
  title: { km: "បច្ចេកវិទ្យាដែលប្រើ", en: "Tech stack" },
  tools: { km: "ឧបករណ៍", en: "tools" },
  files: { km: "នៃឯកសារ", en: "of files" },
  pick: { km: "ជ្រើសរើសឧបករណ៍", en: "Choose a tool" },
  note: {
    en: "% = share of source files in that layer that use the tool (119 frontend TS/TSX files, 65 backend Python files). Docker: share of services containerized.",
    km: "% = ភាគរយនៃឯកសារកូដក្នុងផ្នែកនោះដែលប្រើឧបករណ៍ (Frontend ១១៩ ឯកសារ, Backend ៦៥ ឯកសារ)។ Docker៖ ភាគរយនៃសេវាកម្មដែលដំណើរការក្នុង container។",
  },
};

/** Brand colour of a logo, or null when it is near-black (unreadable as a tint in dark mode). */
function logoColor(logo: Logo): string | null {
  const hex = "icon" in logo ? `#${logo.icon.hex}` : logo.bg;
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum < 0.12 ? null : hex;
}

/** Monochrome mark (currentColor) so the relay can recolour it when the tool is selected. */
function ToolMark({ logo }: { logo: Logo }) {
  return "icon" in logo ? (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" focusable="false" aria-hidden>
      <path d={logo.icon.path} />
    </svg>
  ) : (
    <span className="font-display text-[15px] font-bold leading-none">{logo.letter}</span>
  );
}

function LayerRelay({ tone, tools }: { tone: Tone; tools: Tool[] }) {
  const { t } = usePrefs();
  const ranked = [...tools].sort((a, b) => b.use - a.use);
  const [selected, setSelected] = useState(ranked[0].name);
  const current = ranked.find((x) => x.name === selected) ?? ranked[0];

  return (
    <AgentRelay
      className="ts-relay mt-5"
      width="100%"
      spacing={8}
      value={selected}
      onChange={setSelected}
      ariaLabel={t(T.pick)}
      label={`${current.use}%`}
      agents={ranked.map(({ name, logo, use }) => ({
        id: name,
        name,
        task: `${use}% ${t(T.files)}`,
        icon: <ToolMark logo={logo} />,
        color: logoColor(logo) ?? TONE_FG[tone],
      }))}
    />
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

      <Reveal stagger={0.08} className="grid gap-5 md:grid-cols-2">
        {GROUPS.map(({ art, tone, title, tools }) => (
          <div key={title.en} className="h-full">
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

              <div lang="en">
                <LayerRelay tone={tone} tools={tools} />
              </div>
            </article>
          </div>
        ))}
      </Reveal>

      <p className="mt-4 text-xs text-(--ts-text) opacity-60">{t(T.note)}</p>
    </section>
  );
}
