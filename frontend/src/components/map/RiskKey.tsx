"use client";

import { RISK } from "@/components/ui/Risk";
import { usePrefs } from "@/lib/prefs";
import { RISK_MAP_COLORS } from "./riskColors";

/** Score bands, the same cut-offs as the backend (ml_service.score_to_risk_level). */
const BANDS = [
  { k: "LOW", range: "0–29%", short: "<30" },
  { k: "MEDIUM", range: "30–54%", short: "30+" },
  { k: "HIGH", range: "55–79%", short: "55+" },
  { k: "CRITICAL", range: "80–100%", short: "80+" },
] as const;

const TITLE = { km: "កម្រិតហានិភ័យ", en: "Fire risk" };
const NOTE = { km: "ឱកាសភ្លើងនៅថ្ងៃស្អែក (AI)", en: "AI chance of fire here tomorrow" };

function Dot({ k, size = "h-3 w-3" }: { k: (typeof BANDS)[number]["k"]; size?: string }) {
  return <span aria-hidden className={`${size} shrink-0 rounded-full border border-white/70`} style={{ background: RISK_MAP_COLORS[k] }} />;
}

/**
 * Small one-line key on the map: what each fire risk colour means (AI score bands).
 * Phones show short bands ("55+") so the line fits beside the search button.
 */
export function RiskKey({ className = "" }: { className?: string }) {
  const { t } = usePrefs();
  return (
    <p className={`pointer-events-auto flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg border border-edge bg-panel/95 px-1.5 py-0.5 text-[10px] text-text shadow-(--shadow-card) backdrop-blur sm:gap-2.5 sm:rounded-xl sm:px-2.5 sm:py-1 sm:text-[12px] ${className}`}
      title={t(NOTE)} aria-label={`${t(TITLE)}: ${BANDS.map((b) => `${t(RISK[b.k].label)} ${b.range}`).join(", ")}`}>
      {BANDS.map((b) => (
        <span key={b.k} aria-hidden className="inline-flex items-center gap-1">
          <Dot k={b.k} size="h-2 w-2 sm:h-2.5 sm:w-2.5" />
          {t(RISK[b.k].label)}
          <span className="num text-muted sm:hidden">{b.short}</span>
          <span className="num hidden text-muted sm:inline">{b.range}</span>
        </span>
      ))}
    </p>
  );
}
