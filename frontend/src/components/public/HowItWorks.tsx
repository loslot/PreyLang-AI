"use client";

import { BrainCircuit, CloudSun, ListOrdered, Satellite, type LucideIcon } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";
import type { BiLabel } from "@/lib/scoreLabels";
import { BlurFade } from "@/components/ui/motion/BlurFade";

const CARD = "rounded-card border border-edge bg-panel shadow-card";

const STEPS: { icon: LucideIcon; title: BiLabel; body: BiLabel }[] = [
  {
    icon: Satellite,
    title: { en: "Detect", km: "រកឃើញ" },
    body: { en: "NASA VIIRS satellites spot active fires across Cambodia.", km: "ផ្កាយរណប NASA VIIRS រកឃើញភ្លើងនៅទូទាំងកម្ពុជា។" },
  },
  {
    icon: CloudSun,
    title: { en: "Add context", km: "បន្ថែមបរិបទ" },
    body: { en: "Weather, soil moisture and protected areas are joined to each fire.", km: "អាកាសធាតុ សំណើមដី និងតំបន់ការពារ ត្រូវបានភ្ជាប់ទៅភ្លើងនីមួយៗ។" },
  },
  {
    icon: BrainCircuit,
    title: { en: "Predict", km: "ព្យាករណ៍" },
    body: { en: "A trained model estimates the chance of fire tomorrow.", km: "គំរូដែលបានហ្វឹកហាត់ ប៉ាន់ស្មានឱកាសភ្លើងនៅថ្ងៃស្អែក។" },
  },
  {
    icon: ListOrdered,
    title: { en: "Prioritise", km: "កំណត់អាទិភាព" },
    body: { en: "Fires are ranked so teams go to the riskiest places first.", km: "ភ្លើងត្រូវបានតម្រៀប ដើម្បីឲ្យក្រុមទៅកន្លែងគ្រោះថ្នាក់បំផុតមុន។" },
  },
];

/** Landing: four-step pipeline, satellite → context → model → ranked list. */
export function HowItWorks() {
  const { t } = usePrefs();
  return (
    <section className="mt-20 md:mt-24" aria-labelledby="how-title">
      <BlurFade>
        <h2 id="how-title" className="text-[26px] font-semibold tracking-tight text-text md:text-[30px]">
          {t(P.howTitle)}
        </h2>
      </BlurFade>
      <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <BlurFade key={title.en} as="li" delay={i * 0.06} className={`${CARD} relative h-full p-6 transition-transform duration-300 ease-forest hover:-translate-y-1`}>
              <span className="num absolute right-5 top-5 text-[13px] text-faint">0{i + 1}</span>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/15 text-accent">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="mt-5 text-[17px] font-semibold text-text">{t(title)}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(body)}</p>
          </BlurFade>
        ))}
      </ol>
    </section>
  );
}
