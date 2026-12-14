"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BrainCircuit,
  Eye,
  Github,
  Layout,
  Linkedin,
  Mail,
  Quote,
  Satellite,
  Server,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";
import { TEAM, type Developer } from "@/lib/team";
import { PublicHeader } from "@/components/public/PublicHeader";
import { BlurFade } from "@/components/ui/motion/BlurFade";
import { DotPattern } from "@/components/ui/motion/DotPattern";

const CARD = "rounded-card border border-edge bg-panel shadow-card";

const T = {
  eyebrow: { km: "អំពីគម្រោង", en: "About the project" },
  title: { km: "អំពី PreyLang-AI", en: "About PreyLang-AI" },
  tagline: {
    km: "ជួយក្រុមការពារព្រៃដឹងថាត្រូវទៅកន្លែងណាមុន",
    en: "Helping forest teams know where to go first",
  },
  intro: {
    km: "PreyLang-AI ប្រើទិន្នន័យភ្លើងពីផ្កាយរណប NASA អាកាសធាតុពី Open-Meteo និងផែនទីតំបន់ការពារ ដើម្បីតម្រៀបកន្លែងភ្លើងនៅកម្ពុជា ដូច្នេះក្រុមការពារព្រៃដឹងថាត្រូវទៅកន្លែងណាមុន។",
    en: "PreyLang-AI uses NASA satellite fire detections, Open-Meteo weather and protected-area maps to rank fires in Cambodia, so forest teams know where to go first.",
  },
  openMap: { km: "បើកផែនទី", en: "Open the map" },
  meetTeam: { km: "ស្គាល់ក្រុម", en: "Meet the team" },
  purposeTitle: { km: "បេសកកម្ម និងចក្ខុវិស័យ", en: "Mission & vision" },
  techTitle: { km: "បច្ចេកវិទ្យាដែលប្រើ", en: "Tech stack" },
  teamTitle: { km: "ក្រុមអ្នកអភិវឌ្ឍ", en: "The developers" },
  teamIntro: {
    km: "មនុស្សដែលបានសាងសង់ PreyLang-AI។",
    en: "The people who built PreyLang-AI.",
  },
  simTitle: { km: "សាកល្បងគំរូ", en: "Try the model" },
  simBody: {
    km: "ប្តូរអាកាសធាតុ និងថាមពលភ្លើង ហើយមើលពិន្ទុផ្លាស់ប្តូរ។",
    en: "Change the weather and fire strength and watch the score respond.",
  },
  simCta: { km: "បើកម៉ាស៊ីនសាកល្បង", en: "Open the What-If Simulator" },
};

const PURPOSE: { icon: LucideIcon; title: BiLabel; body: BiLabel }[] = [
  {
    icon: Target,
    title: { en: "Our mission", km: "បេសកកម្មរបស់យើង" },
    body: {
      en: "Turn free satellite and weather data into a clear, ranked list of fires, so forest rangers and communities in Cambodia can act on the most dangerous ones first.",
      km: "បំប្លែងទិន្នន័យផ្កាយរណប និងអាកាសធាតុដោយឥតគិតថ្លៃ ទៅជាបញ្ជីភ្លើងដែលតម្រៀបច្បាស់លាស់ ដើម្បីឲ្យអ្នកការពារព្រៃ និងសហគមន៍នៅកម្ពុជា អាចឆ្លើយតបភ្លើងដែលគ្រោះថ្នាក់បំផុតមុន។",
    },
  },
  {
    icon: Eye,
    title: { en: "Our vision", km: "ចក្ខុវិស័យរបស់យើង" },
    body: {
      en: "A Cambodia where every protected forest is watched every day, and no fire grows large because nobody knew where to look.",
      km: "កម្ពុជាដែលព្រៃការពារនីមួយៗត្រូវបានតាមដានរៀងរាល់ថ្ងៃ ហើយគ្មានភ្លើងណាធំឡើង ដោយសារគ្មាននរណាដឹងថាត្រូវមើលកន្លែងណា។",
    },
  },
];

const TECH: { icon: LucideIcon; group: BiLabel; items: string[] }[] = [
  { icon: Layout, group: { en: "Frontend", km: "Frontend" }, items: ["Next.js 15", "React 19", "TypeScript", "Tailwind CSS 4", "MapLibre GL", "Motion"] },
  { icon: Server, group: { en: "Backend", km: "Backend" }, items: ["Python", "FastAPI", "Pydantic", "SQLAlchemy", "Alembic", "PostgreSQL 16"] },
  { icon: BrainCircuit, group: { en: "AI & data", km: "AI និងទិន្នន័យ" }, items: ["XGBoost", "scikit-learn", "pandas", "NumPy", "Shapely", "Google Gemini"] },
  { icon: Satellite, group: { en: "Data & delivery", km: "ទិន្នន័យ និងការផ្សព្វផ្សាយ" }, items: ["NASA FIRMS", "Open-Meteo", "Telegram Bot API", "Docker"] },
];

function SectionHeading({ index, children }: { index: string; children: React.ReactNode }) {
  return (
    <div className="mb-6 flex items-center gap-3">
      <span className="font-mono text-sm text-accent">{index}</span>
      <h2 className="text-2xl font-semibold tracking-tight text-text">{children}</h2>
      <span aria-hidden className="ml-2 h-px flex-1 bg-gradient-to-r from-edge to-transparent" />
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function DeveloperCard({ dev }: { dev: Developer }) {
  const { t } = usePrefs();
  const name = t(dev.name);
  const links: { href: string; label: string; icon: LucideIcon }[] = [
    dev.github && { href: dev.github, label: "GitHub", icon: Github },
    dev.linkedin && { href: dev.linkedin, label: "LinkedIn", icon: Linkedin },
    dev.email && { href: `mailto:${dev.email}`, label: "Email", icon: Mail },
  ].filter(Boolean) as { href: string; label: string; icon: LucideIcon }[];

  return (
    <article
      className={`${CARD} group relative flex h-full flex-col items-center overflow-hidden px-6 pb-6 pt-8 text-center transition duration-300 ease-forest hover:-translate-y-1 hover:border-accent/50`}
    >
      <div aria-hidden className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-accent/15 to-transparent" />
      <div className="relative">
        <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-accent to-secondary opacity-70 blur-[2px] transition group-hover:opacity-100" />
        <div className="relative h-28 w-28 overflow-hidden rounded-full border-4 border-panel bg-raised">
          {dev.photo ? (
            <Image src={dev.photo} alt={name} fill sizes="112px" className="object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-3xl font-semibold text-accent">
              {initials(dev.name.en)}
            </span>
          )}
        </div>
      </div>

      <h3 className="mt-5 text-lg font-semibold text-text">{name}</h3>
      <p className="mt-0.5 text-sm font-medium text-accent">{t(dev.role)}</p>

      <blockquote className="relative mt-5 flex-1 rounded-xl bg-raised/60 px-4 pb-4 pt-6 text-sm italic leading-relaxed text-muted">
        <Quote aria-hidden className="absolute -top-3 left-4 h-6 w-6 rounded-full bg-panel p-1 text-accent" />
        “{t(dev.quote)}”
      </blockquote>

      {links.length > 0 && (
        <div className="mt-5 flex gap-2">
          {links.map(({ href, label, icon: Icon }) => (
            <a
              key={label}
              href={href}
              target={href.startsWith("mailto:") ? undefined : "_blank"}
              rel="noreferrer"
              aria-label={`${name} · ${label}`}
              className="rounded-full border border-edge p-2 text-muted transition hover:border-accent hover:text-accent"
            >
              <Icon className="h-4 w-4" />
            </a>
          ))}
        </div>
      )}
    </article>
  );
}

export default function AboutPage() {
  const { t } = usePrefs();
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />

      {/* Hero */}
      <header className="relative overflow-hidden border-b border-edge">
        <DotPattern />
        <div aria-hidden className="absolute -top-32 left-1/2 h-80 w-[40rem] -translate-x-1/2 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative mx-auto max-w-5xl px-5 py-16 text-center md:px-8 md:py-24">
          <BlurFade>
            <span className="inline-flex items-center gap-2 rounded-full border border-edge bg-panel/70 px-3 py-1 text-sm text-muted backdrop-blur">
              <Sparkles className="h-4 w-4 text-accent" aria-hidden />
              {t(T.eyebrow)}
            </span>
          </BlurFade>
          <BlurFade delay={0.05}>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-text md:text-6xl">{t(T.title)}</h1>
          </BlurFade>
          <BlurFade delay={0.1}>
            <p className="mt-3 bg-gradient-to-r from-accent to-secondary bg-clip-text text-xl font-medium text-transparent md:text-2xl">
              {t(T.tagline)}
            </p>
          </BlurFade>
          <BlurFade delay={0.15}>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted">{t(T.intro)}</p>
          </BlurFade>
          <BlurFade delay={0.2}>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/map"
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-medium text-on-accent transition hover:brightness-110"
              >
                {t(T.openMap)} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <a
                href="#team"
                className="inline-flex items-center gap-2 rounded-xl border border-edge bg-panel px-5 py-2.5 font-medium text-text transition hover:border-accent"
              >
                {t(T.meetTeam)}
              </a>
            </div>
          </BlurFade>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-20 px-5 py-14 md:px-8 md:py-20">
        {/* Mission & vision */}
        <section>
          <SectionHeading index="01">{t(T.purposeTitle)}</SectionHeading>
          <div className="grid gap-4 md:grid-cols-2">
            {PURPOSE.map(({ icon: Icon, title, body }, i) => (
              <BlurFade key={title.en} delay={i * 0.06} className="h-full">
                <article className={`${CARD} relative h-full overflow-hidden p-6 md:p-8`}>
                  <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-accent/10 blur-2xl" />
                  <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-secondary text-on-accent">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <h3 className="relative mt-5 text-xl font-semibold text-text">{t(title)}</h3>
                  <p className="relative mt-2 leading-relaxed text-muted">{t(body)}</p>
                </article>
              </BlurFade>
            ))}
          </div>
        </section>

        {/* Tech stack */}
        <section>
          <SectionHeading index="02">{t(T.techTitle)}</SectionHeading>
          <div className="grid gap-4 sm:grid-cols-2">
            {TECH.map(({ icon: Icon, group, items }, i) => (
              <BlurFade key={group.en} delay={i * 0.05} className="h-full">
                <div className={`${CARD} h-full p-5`}>
                  <h3 className="flex items-center gap-2 font-semibold text-text">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/15 text-accent">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    {t(group)}
                  </h3>
                  <ul className="mt-4 flex flex-wrap gap-2" lang="en">
                    {items.map((x) => (
                      <li key={x} className="rounded-lg border border-edge bg-raised/60 px-2.5 py-1 font-mono text-[13px] text-text">
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              </BlurFade>
            ))}
          </div>
        </section>

        {/* Team */}
        <section id="team" className="scroll-mt-20">
          <SectionHeading index="03">{t(T.teamTitle)}</SectionHeading>
          <p className="-mt-3 mb-8 text-muted">{t(T.teamIntro)}</p>
          <div className="flex flex-wrap justify-center gap-6">
            {TEAM.map((dev, i) => (
              <BlurFade
                key={dev.name.en}
                delay={i * 0.06}
                className="w-full sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)]"
              >
                <DeveloperCard dev={dev} />
              </BlurFade>
            ))}
          </div>
        </section>

        {/* Simulator CTA */}
        <BlurFade>
          <section className="relative overflow-hidden rounded-card border border-accent/30 bg-gradient-to-br from-accent/20 via-panel to-secondary-soft p-8 md:p-10">
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div>
                <h2 className="text-2xl font-semibold text-text">{t(T.simTitle)}</h2>
                <p className="mt-1 text-muted">{t(T.simBody)}</p>
              </div>
              <Link
                href="/#simulator"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-medium text-on-accent transition hover:brightness-110"
              >
                {t(T.simCta)} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </section>
        </BlurFade>
      </main>
    </div>
  );
}
