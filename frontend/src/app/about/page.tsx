"use client";

import { useEffect, useState } from "react";
import { fetchModelMetrics, type ModelMetricsResponse } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { SCORE_MEANING, featureLabel } from "@/lib/scoreLabels";
import RiskSimulator from "@/components/RiskSimulator";
import { TopBar } from "@/components/ui/TopBar";
import { KhmerTextileBackdrop } from "@/components/public/KhmerTextile";

const T = {
  title: { km: "អំពី PreyLang-AI", en: "About PreyLang-AI" },
  intro: {
    km: "PreyLang-AI ប្រើទិន្នន័យភ្លើងពីផ្កាយរណប NASA អាកាសធាតុពី Open-Meteo និងផែនទីតំបន់ការពារ ដើម្បីតម្រៀបកន្លែងភ្លើងនៅកម្ពុជា ដូច្នេះក្រុមការពារព្រៃដឹងថាត្រូវទៅកន្លែងណាមុន។",
    en: "PreyLang-AI uses NASA satellite fire detections, Open-Meteo weather and protected-area maps to rank fires in Cambodia, so forest teams know where to go first.",
  },
  scoreTitle: { km: "ពិន្ទុមានន័យថាអ្វី", en: "What the score means" },
  modelTitle: { km: "គំរូ និងលទ្ធផលតេស្ត", en: "The model and its test results" },
  modelNote: {
    km: "លទ្ធផលទាំងនេះមកពីការតេស្តលើរដូវ ដែលគំរូមិនបានឃើញពេលហ្វឹកហាត់។",
    en: "These results come from a season the model did not see during training.",
  },
  trained: { km: "រដូវហ្វឹកហាត់", en: "Training seasons" },
  tested: { km: "រដូវតេស្ត", en: "Test season" },
  inputs: { km: "ទិន្នន័យបញ្ចូល", en: "Inputs" },
  unavailable: { km: "គំរូមិនទាន់រួចរាល់", en: "Model not ready" },
  sourcesTitle: { km: "ប្រភពទិន្នន័យ", en: "Data sources" },
  simTitle: { km: "សាកល្បងគំរូ", en: "Try the model" },
};

const SOURCES = [
  { name: "NASA FIRMS (VIIRS)", what: { km: "ចំណុចភ្លើងពីផ្កាយរណប", en: "Satellite fire detections" }, licence: "NASA open data", url: "https://firms.modaps.eosdis.nasa.gov/" },
  { name: "Open-Meteo", what: { km: "អាកាសធាតុ", en: "Weather" }, licence: "CC BY 4.0", url: "https://open-meteo.com/" },
  { name: "Open Development Cambodia", what: { km: "តំបន់ការពារ", en: "Protected areas" }, licence: "ODC", url: "https://opendevelopmentcambodia.net/" },
  { name: "geoBoundaries", what: { km: "ព្រំដែនកម្ពុជា", en: "Cambodia border" }, licence: "ODbL 1.0", url: "https://www.geoboundaries.org/" },
  { name: "OpenFreeMap · OpenMapTiles · OpenStreetMap", what: { km: "ផែនទីមូលដ្ឋាន", en: "Basemap" }, licence: "ODbL", url: "https://openfreemap.org/" },
];

export default function AboutPage() {
  const { t } = usePrefs();
  const [model, setModel] = useState<ModelMetricsResponse | null>(null);
  const [modelError, setModelError] = useState(false);

  useEffect(() => {
    fetchModelMetrics().then(setModel).catch(() => setModelError(true));
  }, []);

  const m = model?.metrics;
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <div className="relative flex-1">
      <KhmerTextileBackdrop soft />
      <main className="relative mx-auto w-full max-w-5xl flex-1 px-5 py-10 md:px-8 md:py-16">
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">{t(T.title)}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{t(T.intro)}</p>

        <section className="mt-14 border-t border-edge pt-10">
          <h2 className="text-xl font-semibold text-text">{t(T.scoreTitle)}</h2>
          <p className="mt-2 text-text">{t(SCORE_MEANING)}</p>
        </section>

        <section className="mt-14 border-t border-edge pt-10">
          <h2 className="text-xl font-semibold text-text">{t(T.modelTitle)}</h2>
          {modelError || (model && !m) ? (
            <p className="mt-2 text-muted">{t(T.unavailable)}</p>
          ) : !m ? (
            <div aria-hidden className="mt-3 h-24 rounded-lg bg-panel" />
          ) : (
            <>
              <p className="mt-2 text-muted">
                {m.model} · {t(T.trained)}: <span className="font-mono">{m.train_seasons?.join(", ")}</span> ·{" "}
                {t(T.tested)}: <span className="font-mono">{m.test_season}</span>
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-edge bg-edge sm:grid-cols-4">
                {Object.entries(m.test ?? {}).map(([k, v]) => (
                  <div key={k} className="bg-panel px-4 py-3">
                    <dt className="text-sm text-muted">{k}</dt>
                    <dd className="font-mono text-xl text-text">{v.toFixed(3)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm text-muted">{t(T.modelNote)}</p>
              <p className="mt-3 text-sm text-muted">
                {t(T.inputs)}: {m.features.map((f) => t(featureLabel(f))).join(" · ")}
              </p>
            </>
          )}
        </section>

        <section className="mt-14 border-t border-edge pt-10">
          <h2 className="text-xl font-semibold text-text">{t(T.sourcesTitle)}</h2>
          <ul className="mt-3 divide-y divide-edge rounded-lg border border-edge">
            {SOURCES.map((s) => (
              <li key={s.name} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                <span>
                  <a href={s.url} className="text-text underline decoration-edge underline-offset-4" rel="noreferrer" target="_blank">
                    {s.name}
                  </a>
                  <span className="text-muted"> · {t(s.what)}</span>
                </span>
                <span className="text-sm text-muted">{s.licence}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14 border-t border-edge pt-10">
          <h2 className="mb-4 text-xl font-semibold text-text">{t(T.simTitle)}</h2>
          <RiskSimulator />
        </section>
      </main>
      </div>
    </div>
  );
}
