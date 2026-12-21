"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BrainCircuit,
  Github,
  Layout,
  Linkedin,
  Mail,
  Quote,
  Satellite,
  Send,
  Server,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useTelegramLinks } from "@/lib/social";
import type { BiLabel } from "@/lib/scoreLabels";
import { TEAM, type Developer } from "@/lib/team";
import { P, SOURCES } from "@/lib/publicStrings";
import { PublicHeader } from "@/components/public/PublicHeader";
import { HowItWorks } from "@/components/public/HowItWorks";
import { SiteFooter } from "@/components/public/SiteFooter";
import { BlurFade } from "@/components/ui/motion/BlurFade";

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
  telegram: { km: "តាមដាន Telegram", en: "Follow on Telegram" },
  purposeTitle: { km: "បេសកកម្ម និងចក្ខុវិស័យ", en: "Mission & vision" },
  techTitle: { km: "បច្ចេកវិទ្យាដែលប្រើ", en: "Tech stack" },
  teamTitle: { km: "ក្រុមអ្នកអភិវឌ្ឍ", en: "The developers" },
  teamIntro: {
    km: "មនុស្សដែលបានសាងសង់ PreyLang-AI។",
    en: "The people who built PreyLang-AI.",
  },
};

const PURPOSE: { image: string; word: string; title: BiLabel; body: BiLabel }[] = [
  {
    image: "/about/mission.jpg",
    word: "MISSION",
    title: { en: "Our mission", km: "បេសកកម្មរបស់យើង" },
    body: {
      en: "Turn free satellite and weather data into a clear, ranked list of fires, so forest rangers and communities in Cambodia can act on the most dangerous ones first.",
      km: "បំប្លែងទិន្នន័យផ្កាយរណប និងអាកាសធាតុដោយឥតគិតថ្លៃ ទៅជាបញ្ជីភ្លើងដែលតម្រៀបច្បាស់លាស់ ដើម្បីឲ្យអ្នកការពារព្រៃ និងសហគមន៍នៅកម្ពុជា អាចឆ្លើយតបភ្លើងដែលគ្រោះថ្នាក់បំផុតមុន។",
    },
  },
  {
    image: "/about/vision.jpg",
    word: "VISION",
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
      <span className="text-2xl font-semibold tabular-nums tracking-tight text-accent">{index}</span>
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
  const tgLinks = useTelegramLinks();
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />

      {/* Hero */}
      {/* drop-shadow is a filter on the wrapper, so it follows the wavy clipped edge. */}
      <div className="relative w-full drop-shadow-[0_14px_18px_rgba(0,0,0,0.28)]">
        {/* Wavy bottom edge: the image itself is clipped, so nothing is painted below the curve. */}
        <svg aria-hidden width="0" height="0" className="absolute">
          <clipPath id="about-hero-wave" clipPathUnits="objectBoundingBox">
            <path d="M0,0 H1 V0.86 C0.83,0.98 0.69,0.93 0.5,0.89 C0.29,0.84 0.17,0.98 0,0.9 Z" />
          </clipPath>
        </svg>
        <header className="relative isolate overflow-hidden [clip-path:url(#about-hero-wave)]">
          {/* Animated forest-fire background (self-hosted, muted looping video). */}
          <video
            src="/about/hero.mp4"
            poster="/about/hero-poster.jpg"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden
            className="absolute inset-0 -z-20 h-full w-full object-cover"
          />
          {/* Dark wash so the white text stays readable over the flames. */}
          <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-b from-black/55 via-black/45 to-black/65" />

          <div className="relative mx-auto max-w-4xl px-5 pb-32 pt-24 text-center md:px-8 md:pb-40 md:pt-32">
            <BlurFade>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-sm text-white/90 backdrop-blur">
                <Sparkles className="h-4 w-4" aria-hidden />
                {t(T.eyebrow)}
              </span>
            </BlurFade>
            <BlurFade delay={0.05}>
              <h1 className="mt-5 text-4xl font-bold tracking-tight text-white drop-shadow-lg md:text-7xl">{t(T.title)}</h1>
            </BlurFade>
            <BlurFade delay={0.1}>
              <p className="mt-3 text-xl font-medium text-white/90 drop-shadow md:text-2xl">{t(T.tagline)}</p>
            </BlurFade>
            <BlurFade delay={0.15}>
              <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-white/80">{t(T.intro)}</p>
            </BlurFade>
            <BlurFade delay={0.2}>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-medium text-on-accent transition hover:brightness-110"
                >
                  {t(T.openMap)} <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <a
                  href={tgLinks.channel}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/10 px-5 py-2.5 font-medium text-white backdrop-blur transition hover:bg-white/20"
                >
                  <Send className="h-4 w-4" aria-hidden /> {t(T.telegram)}
                </a>
              </div>
            </BlurFade>
          </div>

        </header>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-20 px-5 py-14 md:px-8 md:py-20">
        {/* Mission & vision */}
        <section>
          <SectionHeading index="01">{t(T.purposeTitle)}</SectionHeading>
          <div className="relative px-1 pb-16 pt-16 md:px-4 md:pb-28 md:pt-28">
            {/* Big faded words behind the cards. */}
            <span aria-hidden className="pointer-events-none absolute right-2 top-0 select-none text-5xl font-black leading-none tracking-tight text-text/10 md:right-4 md:text-[7rem]">
              {PURPOSE[0].word}
            </span>
            <span aria-hidden className="pointer-events-none absolute bottom-0 left-2 select-none text-5xl font-black leading-none tracking-tight text-text/10 md:left-4 md:text-[7rem]">
              {PURPOSE[1].word}
            </span>

            <div className="relative space-y-12 md:space-y-16">
              {PURPOSE.map(({ image, title, body }, i) => {
                const flip = i % 2 === 1; // Vision: text left, photo right.
                return (
                  <BlurFade key={title.en} delay={i * 0.08}>
                    <article className={`relative flex flex-col items-center md:flex-row ${flip ? "md:flex-row-reverse" : ""}`}>
                      <div
                        className={`relative z-10 h-40 w-40 shrink-0 overflow-hidden rounded-[1.75rem] shadow-2xl ring-4 ring-bg md:h-52 md:w-52 ${
                          flip ? "rotate-6 md:-ml-10" : "-rotate-6 md:-mr-10"
                        }`}
                      >
                        <Image src={image} alt="" fill sizes="208px" className="object-cover" />
                      </div>
                      <div
                        className={`-mt-8 w-full rounded-[1.75rem] border border-edge bg-panel px-6 pb-7 pt-12 shadow-xl md:mt-0 md:py-8 ${
                          flip ? "md:pl-10 md:pr-16 md:text-left" : "md:pl-16 md:pr-10 md:text-right"
                        } text-center`}
                      >
                        <h3 className="text-3xl font-extrabold tracking-tight text-text md:text-4xl">{t(title)}</h3>
                        <p className="mt-3 leading-relaxed text-muted">{t(body)}</p>
                      </div>
                    </article>
                  </BlurFade>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works: satellite → weather → model → patrol priority */}
        <HowItWorks />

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
                      <li key={x} className="rounded-lg border border-edge bg-raised/60 px-2.5 py-1 text-[13px] font-medium text-text">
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
        {/* Data sources & honest limits */}
        <section aria-labelledby="sources-title">
          <SectionHeading index="04"><span id="sources-title">{t(P.sourcesTitle)}</span></SectionHeading>
          <BlurFade>
            <p className="max-w-4xl border-l-2 border-accent pl-4 text-[15px] leading-relaxed text-muted">
              {t(P.limitsLead)}
            </p>
          </BlurFade>
          <ul className={`${CARD} mt-8 divide-y divide-edge overflow-hidden`}>
            {SOURCES.map((s, i) => (
              <BlurFade
                key={s.name}
                as="li"
                delay={i * 0.05}
                yOffset={6}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-6 py-4 transition-colors hover:bg-raised/60 md:px-7"
              >
                <a href={s.href} target="_blank" rel="noreferrer" className="text-[15px] font-medium text-text hover:text-accent" lang="en">
                  {s.name}
                </a>
                <span className="shrink-0 text-[14px] text-muted">{t(s.what)}</span>
              </BlurFade>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
