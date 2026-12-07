"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ScoreExplanation } from "@/lib/api";
import { DIRECTION_LABELS, UNAVAILABLE, featureLabel } from "@/lib/scoreLabels";

/**
 * "Why this score": the top 3 model factors, each marked as raising or lowering the score.
 * Shows how the model responds; it does not say what causes fire. No percentages.
 */
export default function WhyThisScore({ explanation }: { explanation: ScoreExplanation | null }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-100">
        ហេតុអ្វីបានពិន្ទុនេះ <span className="font-normal text-slate-400">· Why this score</span>
      </h3>
      {!explanation || explanation.top_factors.length === 0 ? (
        <p className="mt-2 text-xs text-slate-400">
          {UNAVAILABLE.km} · Explanation {UNAVAILABLE.en.toLowerCase()}
        </p>
      ) : (
        <>
          <ul className="mt-2 space-y-1.5">
            {explanation.top_factors.map((factor) => {
              const label = featureLabel(factor.feature);
              const dir = DIRECTION_LABELS[factor.direction];
              const raises = factor.direction === "raises";
              const Icon = raises ? ArrowUpRight : ArrowDownRight;
              return (
                <li
                  key={factor.feature}
                  className="flex items-start gap-2 rounded-lg bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <Icon
                    aria-hidden
                    className={`mt-0.5 h-4 w-4 shrink-0 ${raises ? "text-slate-100" : "text-slate-400"}`}
                  />
                  <span className="leading-relaxed">
                    <span className="font-medium text-slate-100">{label.km}</span>
                    <span className="text-slate-300"> {dir.km}</span>
                    <br />
                    <span className="text-slate-400">
                      {label.en} {dir.en}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            These show how the model responds to its inputs, not what causes fire.
          </p>
        </>
      )}
    </div>
  );
}
