"use client";

import { ForestBackground } from "@/components/ui/ForestBackground";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Send,
  Sparkles,
} from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useTelegramLinks } from "@/lib/social";
import type { BiLabel } from "@/lib/scoreLabels";
import { TEAM, type Developer } from "@/lib/team";
import { P, SOURCES } from "@/lib/publicStrings";
import { PublicHeader } from "@/components/public/PublicHeader";
import { HowItWorks } from "@/components/public/HowItWorks";
import { TechStack } from "@/components/public/TechStack";
import { SiteFooter } from "@/components/public/SiteFooter";
import { Reveal } from "@/components/ui/Reveal";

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
  teamTitle: { km: "ក្រុមអ្នកអភិវឌ្ឍ", en: "The developers" },
  teamIntro: {
    km: "មនុស្សដែលបានសាងសង់ PreyLang-AI។",
    en: "The people who built PreyLang-AI.",
  },
};

const PURPOSE: { image: string; word: string; title: BiLabel; body: BiLabel }[] = [
  {
    image: "/about/mission.png",
    word: "MISSION",
    title: { en: "Our mission", km: "បេសកកម្មរបស់យើង" },
    body: {
      en: "Turn free satellite and weather data into a clear, ranked list of fires, so forest rangers and communities in Cambodia can act on the most dangerous ones first.",
      km: "បំប្លែងទិន្នន័យផ្កាយរណប និងអាកាសធាតុដោយឥតគិតថ្លៃ ទៅជាបញ្ជីភ្លើងដែលតម្រៀបច្បាស់លាស់ ដើម្បីឲ្យអ្នកការពារព្រៃ និងសហគមន៍នៅកម្ពុជា អាចឆ្លើយតបភ្លើងដែលគ្រោះថ្នាក់បំផុតមុន។",
    },
  },
  {
    image: "/about/vision.png",
    word: "VISION",
    title: { en: "Our vision", km: "ចក្ខុវិស័យរបស់យើង" },
    body: {
      en: "A Cambodia where every protected forest is watched every day, and no fire grows large because nobody knew where to look.",
      km: "កម្ពុជាដែលព្រៃការពារនីមួយៗត្រូវបានតាមដានរៀងរាល់ថ្ងៃ ហើយគ្មានភ្លើងណាធំឡើង ដោយសារគ្មាននរណាដឹងថាត្រូវមើលកន្លែងណា។",
    },
  },
];

function SectionHeading({ index, children }: { index: string; children: React.ReactNode }) {
  return (
    <Reveal wipe="right" distance={16} className="mb-6 flex items-center gap-3">
      <span className="text-2xl font-semibold tabular-nums tracking-tight text-accent">{index}</span>
      <h2 className="text-2xl font-semibold tracking-tight text-text">{children}</h2>
      <span aria-hidden className="ml-2 h-px flex-1 bg-gradient-to-r from-edge to-transparent" />
    </Reveal>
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

/**
 * Profile card: full-bleed portrait, glowing frame, and name / role / description
 * sitting on a deep forest-green fade at the bottom. No stats or follow row.
 */
/** `dim`: this photo is brighter to start with, so it gets 10% less lift than the others. */
function DeveloperCard({ dev, dim = false }: { dev: Developer; dim?: boolean }) {
  const { t } = usePrefs();
  const name = t(dev.name);

  return (
    <article data-tilt className="group relative aspect-[308/446] w-full overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#0e2a1c] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.55),0_0_0_1px_rgba(61,187,126,0.25),0_-6px_24px_-8px_rgba(61,187,126,0.55)] transition duration-300 ease-forest hover:-translate-y-1 hover:shadow-[0_24px_48px_-18px_rgba(0,0,0,0.6),0_0_0_1px_rgba(61,187,126,0.45),0_-8px_30px_-6px_rgba(61,187,126,0.75)]">
      {/* Portrait, or initials on a soft gradient when there is no photo yet. */}
      {dev.photo ? (
        <Image
          src={dev.photo}
          alt={name}
          fill
          sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw"
          className={`object-cover saturate-[1.05] transition duration-500 ease-forest group-hover:scale-[1.03] ${dim ? "brightness-120 group-hover:brightness-125" : "brightness-130 group-hover:brightness-[1.35]"}`}
        />
      ) : (
        <div className="absolute inset-0 flex items-start justify-center bg-gradient-to-b from-[#cfd8d3] via-[#9fb5a9] to-[#2f6b4c] pt-[22%]">
          <span className="text-7xl font-semibold tracking-tight text-white/85 drop-shadow">{initials(dev.name.en)}</span>
        </div>
      )}

      {/* Glow line along the top edge. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent" />

      {/* Bottom fade that the text sits on. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-b from-transparent via-[#17603C]/45 to-[#0b3a24]/85"
      />

      <div className="absolute inset-x-0 bottom-0 p-5 text-left">
        <h3 className="flex items-center gap-1.5 text-xl font-semibold tracking-tight text-white">
          {name}
          <BadgeCheck aria-label="Verified" className="h-5 w-5 shrink-0 fill-white text-[#17603C]" />
        </h3>
        <p className="mt-1.5 text-sm font-medium text-white/90">{t(dev.role)}</p>
        <p className="mt-1 line-clamp-2 text-sm leading-snug text-white/75">{t(dev.bio)}</p>
      </div>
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
      <div className="relative z-10 w-full drop-shadow-[0_14px_18px_rgba(0,0,0,0.28)]">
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

          <Reveal trigger="mount" stagger={0.09} distance={24} className="relative mx-auto max-w-4xl px-5 pb-32 pt-24 text-center md:px-8 md:pb-40 md:pt-32">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-sm text-white/90 backdrop-blur">
                <Sparkles className="h-4 w-4" aria-hidden />
                {t(T.eyebrow)}
              </span>
            </div>
            <div>
              <h1 className="mt-5 text-4xl font-bold tracking-tight text-white drop-shadow-lg md:text-7xl">{t(T.title)}</h1>
            </div>
            <div>
              <p className="mt-3 text-xl font-medium text-white/90 drop-shadow md:text-2xl">{t(T.tagline)}</p>
            </div>
            <div>
              <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-white/80">{t(T.intro)}</p>
            </div>
            <div>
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
            </div>
          </Reveal>

        </header>
      </div>

      {/* Starts under the hero's wavy edge and runs through the footer, so the forest shows in both gaps. */}
      <div className="relative -mt-28 flex flex-1 flex-col overflow-x-clip pt-28 md:-mt-36 md:pt-36">
      <ForestBackground />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-20 px-5 py-14 md:px-8 md:py-20">
        {/* Mission & vision */}
        <section>
          <SectionHeading index="01">{t(T.purposeTitle)}</SectionHeading>
          <div className="relative px-1 md:px-4">
            {/* Big faded words above and below the cards (in flow, so the cards never cover them). */}
            <span aria-hidden className="pointer-events-none -mb-2 block select-none text-right text-5xl font-black leading-none tracking-tight text-text/15 md:-mb-4 md:text-[7rem]">
              {PURPOSE[0].word}
            </span>

            <div className="relative space-y-8 md:space-y-10">
              {PURPOSE.map(({ image, title, body }, i) => {
                const flip = i % 2 === 1; // Vision: text left, photo right.
                return (
                  <Reveal key={title.en} direction="horizontal" reverse={!flip} distance={70} threshold={0.15}>
                    <article className={`relative flex flex-col items-center md:flex-row ${flip ? "md:flex-row-reverse" : ""}`}>
                      <div
                        className={`relative z-10 h-40 w-40 shrink-0 overflow-hidden rounded-[1.75rem] shadow-2xl bg-panel ring-4 ring-bg md:h-52 md:w-52 ${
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
                  </Reveal>
                );
              })}
            </div>

            <span aria-hidden className="pointer-events-none -mt-2 block select-none text-left text-5xl font-black leading-none tracking-tight text-text/15 md:-mt-4 md:text-[7rem]">
              {PURPOSE[1].word}
            </span>
          </div>
        </section>

        {/* How it works: satellite → weather → model → patrol priority */}
        <HowItWorks />

        {/* Tech stack */}
        <TechStack index="02" />

        {/* Team */}
        <section id="team" className="scroll-mt-20">
          <SectionHeading index="03">{t(T.teamTitle)}</SectionHeading>
          <p className="-mt-3 mb-8 text-muted">{t(T.teamIntro)}</p>
          {/* Wide screens: 2 cards centred on the first row, 3 below (6-column grid, each card spans 2). */}
          <Reveal stagger={0.08} className="grid grid-cols-1 gap-6 sm:grid-cols-4 lg:-mx-12 lg:grid-cols-6">
            {TEAM.map((dev, i) => (
              <div
                key={dev.name.en}
                className={`w-full max-w-[350px] justify-self-center sm:col-span-2 ${
                  i === 0 ? "lg:col-start-2" : ""
                } ${i === TEAM.length - 1 && TEAM.length % 2 === 1 ? "sm:col-start-2 lg:col-start-auto" : ""}`}
              >
                <DeveloperCard dev={dev} dim={i === 1} />
              </div>
            ))}
          </Reveal>
        </section>
        {/* Data sources & honest limits */}
        <section aria-labelledby="sources-title">
          <SectionHeading index="04"><span id="sources-title">{t(P.sourcesTitle)}</span></SectionHeading>
          <Reveal>
            <p className="max-w-4xl border-l-2 border-accent pl-4 text-[16px] leading-relaxed text-muted">
              {t(P.limitsLead)}
            </p>
          </Reveal>
          <Reveal className="mt-8">
          <ul className={`${CARD} divide-y divide-edge overflow-hidden`}>
            {SOURCES.map((s) => (
              <li
                key={s.name}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-6 py-4 transition-colors hover:bg-raised/60 md:px-7"
              >
                <a href={s.href} target="_blank" rel="noreferrer" className="text-[16px] font-medium text-text hover:text-accent" lang="en">
                  {s.name}
                </a>
                <span className="shrink-0 text-[15px] text-muted">{t(s.what)}</span>
              </li>
            ))}
          </ul>
          </Reveal>
        </section>
      </main>
      <SiteFooter />
      </div>
    </div>
  );
}
