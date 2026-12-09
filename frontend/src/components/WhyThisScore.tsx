"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ScoreExplanation } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { DIRECTION_LABELS, UNAVAILABLE, featureLabel } from "@/lib/scoreLabels";
import { S } from "@/lib/strings";

const TITLE = { km: "ហេតុអ្វីបានពិន្ទុនេះ", en: "Why this score" };

/**
 * "Why this score": the top 3 model factors, each marked as raising or lowering the score.
 * Shows how the model responds; it does not say what causes fire. No percentages.
 */
export default function WhyThisScore({ explanation }: { explanation: ScoreExplanation | null }) {
  const { t } = usePrefs();
  return (
    <section>
      <h3 className="text-base font-semibold text-mist">{t(TITLE)}</h3>
      {!explanation || explanation.top_factors.length === 0 ? (
        <p className="mt-2 text-sm text-moss">{t(UNAVAILABLE)}</p>
      ) : (
        <>
          <ul className="mt-2 flex flex-col gap-1.5">
            {explanation.top_factors.map((factor) => {
              const raises = factor.direction === "raises";
              const Icon = raises ? ArrowUpRight : ArrowDownRight;
              return (
                <li key={factor.feature} className="flex items-start gap-2.5 rounded-lg bg-night px-3 py-2">
                  <Icon aria-hidden className={`mt-1 h-4 w-4 shrink-0 ${raises ? "text-mist" : "text-moss"}`} />
                  <span>
                    <span className="text-mist">{t(featureLabel(factor.feature))}</span>{" "}
                    <span className="text-moss">{t(DIRECTION_LABELS[factor.direction])}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-sm text-moss">{t(S.scoreHowNote)}</p>
        </>
      )}
    </section>
  );
}
