"use client";

import { M } from "@/lib/mapStrings";
import { RISK } from "@/components/ui/Risk";
import { GROUP_LEVELS, RISK_MAP_COLORS } from "./FireMap";
import { usePrefs } from "@/lib/prefs";

/** Explains dot colour (risk level from the model), fading (age) and dot size (fire power). */
export function Legend({ className = "" }: { className?: string }) {
  const { t } = usePrefs();
  const levels = (["CRITICAL", "HIGH", "MEDIUM", "LOW", "NONE"] as const).map((k) => [RISK_MAP_COLORS[k], RISK[k].label] as const);
  return (
    <div className={`flex flex-col gap-3 text-[13px] text-muted ${className}`}>
      <div>
        <p className="mb-1.5">{t({ km: "ពណ៌ = កម្រិតហានិភ័យ (AI)", en: "Colour = risk level (AI)" })}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {levels.map(([c, l]) => (
            <span key={c} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-3 w-3 rounded-full border border-white/70" style={{ background: c }} />
              {t(l)}
            </span>
          ))}
        </div>
        <p className="mt-1.5 text-[12px] text-faint">{t({ km: "ចំណុចស្រអាប់ = ចាស់ជាង", en: "Faded dot = older" })}</p>
      </div>
      <div>
        <p className="mb-1.5">{t({ km: "ពណ៌រង្វង់លេខ = ចំនួនភ្លើងក្នុងក្រុម", en: "Numbered circle colour = fires in the group" })}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const).map((k, i) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-3 w-3 rounded-full border border-white/70" style={{ background: RISK_MAP_COLORS[k] }} />
              <span className="num">{i < 3 ? `${GROUP_LEVELS[i]}–${GROUP_LEVELS[i + 1] - 1}` : `${GROUP_LEVELS[3]}+`}</span>
            </span>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5">{t(M.legendSize)}</p>
        <div className="flex items-end gap-4">
          {[[1, 5], [10, 10], [100, 18]].map(([mw, px]) => (
            <span key={mw} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="rounded-full bg-[#94A3B8]" style={{ width: px, height: px }} />
              <span className="num">{mw} MW</span>
            </span>
          ))}
        </div>
      </div>
      <p className="flex items-center gap-2">
        <span aria-hidden className="h-3 w-3 border border-[#FB923C] bg-[#FB923C]/15" />
        {t(M.footprint)}
      </p>
      <p className="flex items-center gap-2">
        <span aria-hidden className="h-3 w-3 rounded-full border-2 border-[#EF4444]" />
        {t(M.critical)}
      </p>
    </div>
  );
}

