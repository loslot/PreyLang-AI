"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { ArrowRight, Map as MapIcon } from "lucide-react";
import { useRef } from "react";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";
import type { BiLabel } from "@/lib/scoreLabels";

interface StepItem {
  num: string;
  /** Transparent PNG in /public/about/steps. */
  image: string;
  /** Single-colour artwork: shown in white so it reads on the green panel. */
  mono?: boolean;
  kicker: BiLabel;
  title: BiLabel;
  editorialWord: BiLabel;
  body: BiLabel;
  metaNote: BiLabel;
  tags: BiLabel[];
}

const STEPS: StepItem[] = [
  {
    num: "01",
    image: "/about/steps/satellite.png",
    kicker: { en: "STAGE 01 · SATELLITE INGEST", km: "ដំណាក់កាល ០១ · ទិន្នន័យផ្កាយរណប" },
    title: { en: "Detect active fires", km: "រកឃើញភ្លើងសកម្ម" },
    editorialWord: { en: "from orbit", km: "ពីផ្កាយរណប" },
    body: {
      en: "NASA NOAA-20 and NOAA-21 VIIRS satellites spot active thermal hotspots across Cambodia at 375 m resolution, filtered strictly to the national border polygon.",
      km: "ផ្កាយរណប NOAA-20 និង NOAA-21 VIIRS របស់ NASA រកឃើញចំណុចភ្លើងនៅទូទាំងកម្ពុជាក្នុងទំហំ ៣៧៥ ម៉ែត្រ និងចម្រោះត្រឹមព្រំដែនជាតិ។",
    },
    metaNote: {
      en: "Continuous 375 m thermal passes across Cambodia",
      km: "ការស្កេនកម្តៅទំហំ ៣៧៥ ម៉ែត្រ នៅទូទាំងប្រទេសកម្ពុជា",
    },
    tags: [
      { en: "NOAA-20 & NOAA-21", km: "NOAA-20 & NOAA-21" },
      { en: "375 m VIIRS", km: "VIIRS 375 ម៉ែត្រ" },
      { en: "Border polygon", km: "ព្រំដែនកម្ពុជា" },
    ],
  },
  {
    num: "02",
    image: "/about/steps/weather.png",
    kicker: { en: "STAGE 02 · CONTEXT ENRICHMENT", km: "ដំណាក់កាល ០២ · បន្ថែមបរិបទ" },
    title: { en: "Add weather & land context", km: "បន្ថែមបរិបទអាកាសធាតុ និងដី" },
    editorialWord: { en: "per 0.25° cell", km: "តាមក្រឡា 0.25°" },
    body: {
      en: "Each 0.25° grid cell is joined with real Open-Meteo temperature, wind speed, rainfall, and soil moisture, then overlaid with Open Development Cambodia protected area boundaries.",
      km: "ក្រឡា 0.25° នីមួយៗត្រូវបានភ្ជាប់ជាមួយសីតុណ្ហភាព ល្បឿនខ្យល់ ទឹកភ្លៀង និងសំណើមដីពី Open-Meteo រួមទាំងព្រំប្រទល់តំបន់ការពារ ODC។",
    },
    metaNote: {
      en: "Live meteorology paired with protected forest boundaries",
      km: "ទិន្នន័យអាកាសធាតុផ្ទាល់ និងព្រំដែនតំបន់ការពារ",
    },
    tags: [
      { en: "Open-Meteo weather", km: "អាកាសធាតុ Open-Meteo" },
      { en: "Soil moisture", km: "សំណើមដី" },
      { en: "ODC protected areas", km: "តំបន់ការពារ ODC" },
    ],
  },
  {
    num: "03",
    image: "/about/steps/ai.png",
    mono: true,
    kicker: { en: "STAGE 03 · RISK PREDICTION", km: "ដំណាក់កាល ០៣ · ព្យាករណ៍ហានិភ័យ" },
    title: { en: "Predict next-day fire risk", km: "ព្យាករណ៍ឱកាសភ្លើងថ្ងៃស្អែក" },
    editorialWord: { en: "with XGBoost", km: "ដោយគំរូ XGBoost" },
    body: {
      en: "Our trained XGBoost pipeline scores NOAA-20 detections to estimate the probability that NASA detects fire in the same 0.25° cell tomorrow, with transparent feature explanations.",
      km: "គំរូ XGBoost វាយតម្លៃទិន្នន័យ NOAA-20 ដើម្បីប៉ាន់ស្មានឱកាសដែល NASA អាចរកឃើញភ្លើងនៅក្រឡា 0.25° ដដែលនៅថ្ងៃស្អែក ជាមួយការពន្យល់ច្បាស់លាស់។",
    },
    metaNote: {
      en: "Trained on 2021–2024 seasons · tested on 2025",
      km: "ហ្វឹកហាត់លើរដូវ ២០២១–២០២៤ · តេស្តលើឆ្នាំ ២០២៥",
    },
    tags: [
      { en: "NOAA-20 scored", km: "វាយតម្លៃ NOAA-20" },
      { en: "0.25° cell forecast", km: "ព្យាករណ៍ក្រឡា 0.25°" },
      { en: "Feature attribution", km: "ការពន្យល់កត្តា" },
    ],
  },
  {
    num: "04",
    image: "/about/steps/priority.png",
    mono: true,
    kicker: { en: "STAGE 04 · PATROL PRIORITY", km: "ដំណាក់កាល ០៤ · កំណត់អាទិភាព" },
    title: { en: "Prioritise field response", km: "កំណត់អាទិភាពការឆ្លើយតប" },
    editorialWord: { en: "for rangers", km: "សម្រាប់ក្រុមល្បាត" },
    body: {
      en: "Nearby detections are clustered into fire incidents and ranked by risk score, protected-area status, fire radiative power, and detection count so teams reach critical areas first.",
      km: "ចំណុចភ្លើងនៅជិតគ្នាត្រូវបានចងក្រងជាករណី និងតម្រៀបតាមពិន្ទុហានិភ័យ តំបន់ការពារ កម្លាំងភ្លើង (FRP) និងចំនួនចំណុច ដើម្បីឲ្យក្រុមល្បាតទៅកន្លែងសំខាន់បំផុតមុន។",
    },
    metaNote: {
      en: "Ranked patrol queues and bilingual Telegram alerts",
      km: "បញ្ជីអាទិភាព និងសារជូនដំណឹង Telegram ពីរភាសា",
    },
    tags: [
      { en: "Incident clustering", km: "ចងក្រងករណីភ្លើង" },
      { en: "Priority ranking", km: "ចំណាត់ថ្នាក់អាទិភាព" },
      { en: "Ranger dispatch", km: "ចាត់តាំងក្រុមល្បាត" },
    ],
  },
];

const COPY = {
  headlinePre: { en: "From satellite orbit to", km: "ពីផ្កាយរណប" },
  headlineAccent: { en: "ranger patrol", km: "ទៅដល់ដៃក្រុមល្បាត" },
  lead: {
    en: "Every thermal detection from NASA is verified against Cambodia's border, enriched with live fire weather and protected-area boundaries, scored by machine learning, and ranked for rapid response.",
    km: "រាល់ការរកឃើញកម្តៅពី NASA ត្រូវបានផ្ទៀងផ្ទាត់តាមព្រំដែនកម្ពុជា បន្ថែមអាកាសធាតុ និងតំបន់ការពារ វាយតម្លៃដោយគំរូ AI និងតម្រៀបអាទិភាពសម្រាប់ការឆ្លើយតបទាន់ពេលវេលា។",
  },
} satisfies Record<string, BiLabel>;

/** About page (under Mission & vision): four-step vertical timeline, satellite → context → model → ranked patrol list. */
export function HowItWorks() {
  const { t, lang, reduceMotion } = usePrefs();
  const timelineRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: timelineRef,
    offset: ["start 80%", "end 60%"],
  });
  const lineScaleY = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section
      id="how-it-works"
      className="scroll-mt-24"
      aria-labelledby="how-title"
    >
      {/* Editorial header */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: DUR.page, ease: EASE }}
        className="mx-auto max-w-3xl text-left md:text-center"
      >
        <h2
          id="how-title"
          className="text-[30px] font-semibold leading-[1.15] tracking-tight text-text sm:text-[38px] md:text-[44px] [&:lang(km)]:leading-[1.4]"
        >
          {t(COPY.headlinePre)}{" "}
          <span className="text-accent">
            {t(COPY.headlineAccent)}
          </span>
        </h2>

        <p className="mt-4 text-[16px] leading-relaxed text-muted sm:text-[18px] md:mx-auto md:max-w-2xl">
          {t(COPY.lead)}
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3 md:justify-center">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-5 text-[15px] font-medium text-on-accent transition-[background-color,filter,transform] duration-200 ease-forest hover:brightness-110 active:scale-[0.98]"
          >
            <MapIcon aria-hidden className="h-4 w-4" />
            {t(P.openMap)}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        </div>
      </motion.div>

      {/* Vertical editorial timeline */}
      <div ref={timelineRef} className="relative mx-auto mt-14 max-w-5xl md:mt-20">
        {/* Background neutral track */}
        <div
          aria-hidden
          className="absolute bottom-4 left-[15px] top-4 w-px bg-edge md:left-1/2 md:-translate-x-1/2"
        />

        {/* Animated forest-green progression line */}
        {reduceMotion ? (
          <div
            aria-hidden
            className="absolute bottom-4 left-[14.5px] top-4 w-[2px] bg-accent/80 md:left-1/2 md:-translate-x-1/2"
          />
        ) : (
          <motion.div
            aria-hidden
            style={{ scaleY: lineScaleY }}
            className="absolute bottom-4 left-[14.5px] top-4 w-[2px] origin-top bg-accent md:left-1/2 md:-translate-x-1/2"
          />
        )}

        <ol className="relative flex flex-col gap-8 md:gap-14">
          {STEPS.map((step, i) => {
            const leftCard = i % 2 === 0;

            return (
              <motion.li
                key={step.num}
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: DUR.page, delay: i * 0.05, ease: EASE }}
                className="group relative grid grid-cols-1 pl-10 md:grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)] md:items-center md:pl-0"
              >
                {/* Circular green timeline marker */}
                <div
                  aria-hidden
                  className="absolute left-[7px] top-6 z-10 flex items-center justify-center md:static md:col-start-2 md:row-start-1 md:mx-auto"
                >
                  <span className="grid h-[18px] w-[18px] place-items-center rounded-full border-2 border-accent bg-bg ring-4 ring-bg transition-transform duration-200 ease-forest group-hover:scale-110">
                    <span className="h-2 w-2 rounded-full bg-accent" />
                  </span>
                </div>

                {/* Alternating stage label (desktop/tablet opposite side) */}
                <div
                  className={`hidden md:flex md:flex-col ${
                    leftCard
                      ? "md:col-start-3 md:row-start-1 md:items-start md:pl-8 md:text-left"
                      : "md:col-start-1 md:row-start-1 md:items-end md:pr-8 md:text-right"
                  }`}
                >
                  <span className="num text-[36px] font-semibold leading-none tracking-tight text-accent/85 transition-colors duration-200 group-hover:text-accent">
                    {step.num}
                  </span>
                  <span className={`mt-2 text-[12px] font-semibold text-secondary ${lang === "en" ? "uppercase tracking-[0.18em]" : ""}`}>
                    {t(step.kicker)}
                  </span>
                  <p className="mt-1.5 max-w-[260px] text-[15px] leading-relaxed text-muted">
                    {t(step.metaNote)}
                  </p>
                </div>

                {/* Content card: business-card style, deep green panel with layered curved edges. */}
                <article
                  className={`relative flex min-w-0 overflow-hidden rounded-2xl border border-edge bg-panel shadow-lg transition-[border-color,box-shadow] duration-200 ease-forest group-hover:border-accent/55 group-hover:shadow-xl ${
                    leftCard
                      ? "md:col-start-1 md:row-start-1 md:mr-4"
                      : "md:col-start-3 md:row-start-1 md:ml-4"
                  }`}
                >
                  {/* Left panel and its curved paper layers */}
                  <div aria-hidden className="relative w-20 shrink-0 sm:w-28">
                    <span className="absolute -inset-y-6 left-0 w-[calc(100%+42px)] rounded-r-[50%] bg-raised/40 shadow-[4px_0_10px_rgba(0,0,0,0.08)]" />
                    <span className="absolute -inset-y-6 left-0 w-[calc(100%+28px)] rounded-r-[50%] bg-raised/70 shadow-[4px_0_10px_rgba(0,0,0,0.08)]" />
                    <span className="absolute -inset-y-6 left-0 w-[calc(100%+14px)] rounded-r-[50%] bg-raised shadow-[4px_0_10px_rgba(0,0,0,0.10)]" />
                    <span className="absolute -inset-y-6 left-0 w-full rounded-r-[50%] bg-linear-to-b from-[#17634a] to-[#0d3f2e] shadow-[4px_0_12px_rgba(0,0,0,0.18)]" />
                    <div className="relative flex h-full flex-col items-center justify-center gap-2 pr-2 text-white">
                      <Image
                        src={step.image}
                        alt=""
                        width={64}
                        height={64}
                        className={`h-12 w-12 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform duration-200 ease-forest group-hover:scale-105 sm:h-16 sm:w-16 ${
                          step.mono ? "brightness-0 invert" : ""
                        }`}
                      />
                      <span className="num text-[15px] font-semibold tracking-[0.12em] sm:text-lg">{step.num}</span>
                    </div>
                  </div>

                  <div className="relative min-w-0 flex-1 py-5 pl-12 pr-5 sm:py-6 sm:pl-14 sm:pr-6 md:py-7">
                    <span className={`block text-[11px] font-semibold text-secondary ${lang === "en" ? "uppercase tracking-[0.16em]" : ""}`}>
                      {t(step.kicker)}
                    </span>

                    <h3 className="mt-2 text-[20px] font-semibold leading-snug tracking-tight text-text sm:text-[22px]">
                      {t(step.title)}{" "}
                      <span className="text-accent">
                        {t(step.editorialWord)}
                      </span>
                    </h3>
                    <span aria-hidden className="mt-2 block h-0.5 w-16 rounded-full bg-text/70" />

                    <p className="mt-3 text-[15px] leading-relaxed text-muted">
                      {t(step.body)}
                    </p>

                    <ul className="mt-4 space-y-1.5">
                      {step.tags.map((tag, idx) => (
                        <li key={tag.en} className="flex items-center gap-2.5 text-[13px] font-medium text-text/80">
                          <span
                            aria-hidden
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${idx % 2 === 0 ? "bg-accent" : "bg-secondary"}`}
                          />
                          {t(tag)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
