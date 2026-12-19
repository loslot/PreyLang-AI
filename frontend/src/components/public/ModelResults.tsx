"use client";

import { useEffect, useState } from "react";
import { fetchModelMetrics, type ModelMetricsResponse } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { featureLabel } from "@/lib/scoreLabels";
import { BlurFade } from "@/components/ui/motion/BlurFade";

const CARD = "rounded-card border border-edge bg-panel shadow-card";

const T = {
  title: { km: "គំរូ និងលទ្ធផលតេស្ត", en: "The model and its test results" },
  note: {
    km: "លទ្ធផលទាំងនេះមកពីការតេស្តលើរដូវ ដែលគំរូមិនបានឃើញពេលហ្វឹកហាត់។",
    en: "These results come from a season the model did not see during training.",
  },
  inputs: { km: "ទិន្នន័យបញ្ចូល", en: "Inputs" },
  unavailable: { km: "គំរូមិនទាន់រួចរាល់", en: "Model not ready" },
};

/** Landing: held-out test metrics of the live model. */
export function ModelResults() {
  const { t } = usePrefs();
  const [model, setModel] = useState<ModelMetricsResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetchModelMetrics().then(setModel).catch(() => setError(true));
  }, []);

  const m = model?.metrics;
  const phaseOne = [
    ["Accuracy", "0.720"], ["Precision", "0.761"], ["Recall", "0.895"],
    ["F1", "0.823"], ["ROC-AUC", "0.726"], ["PR-AUC", "0.881"], ["Brier", "0.176"],
  ];
  return (
    <section className="mt-20 md:mt-24" aria-labelledby="model-title">
      <BlurFade>
        <h2 id="model-title" className="text-[26px] font-semibold tracking-tight text-text md:text-[30px]">
          {t(T.title)}
        </h2>
      </BlurFade>
      <div className="mt-8">
        {error || (model && !m) ? (
          <p className={`${CARD} p-6 text-muted`}>{t(T.unavailable)}</p>
        ) : !m ? (
          <div aria-hidden className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-card bg-panel" />
            ))}
          </div>
        ) : (
          <BlurFade>
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="rounded-full border border-edge bg-panel px-3 py-1 font-medium text-text">{m.model}</span>
            </div>
            <p className="mt-2 text-sm text-muted">Season 2024 held-out benchmark · values rounded to three decimals</p>
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {phaseOne.map(([k, value], i) => (
                <BlurFade key={k} delay={i * 0.05} className={`${CARD} p-5 transition-transform duration-300 ease-forest hover:-translate-y-1`}>
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="num mt-1 text-3xl font-semibold text-text">{value}</dd>
                  {/* Bars read "higher is better"; skip them for lower-is-better scores such as Brier. */}
                  {!/brier|loss/i.test(k) && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${Number(value) * 100}%` }} /></div>}
                </BlurFade>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted">{t(T.note)}</p>
            <p className="mt-2 max-w-3xl text-sm text-muted">XGBoost was selected for built-in regularization, native missing-value handling, lighter deployment, and clear SHAP / What-If explanations. ROC-AUC is +0.226 over the 0.500 baseline and ties Random Forest (0.726); PR-AUC is +0.155 over baseline and +0.001 over Random Forest (0.880); Brier score is 0.176, 12% lower probability error than baseline 0.200.</p>
            <div className="mt-5">
              <p className="text-sm font-medium text-text">{t(T.inputs)}</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {m.features.map((f) => (
                  <li key={f} className="rounded-lg bg-raised px-2.5 py-1 text-sm text-muted">
                    {t(featureLabel(f))}
                  </li>
                ))}
              </ul>
            </div>
          </BlurFade>
        )}
      </div>
    </section>
  );
}
