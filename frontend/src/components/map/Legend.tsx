"use client";

import { M } from "@/lib/mapStrings";
import { usePrefs } from "@/lib/prefs";

/** Explains dot colour (how recent) and dot size (fire power). Fire colours only. */
export function Legend({ className = "" }: { className?: string }) {
  const { t } = usePrefs();
  const ages: [string, number, { km: string; en: string }][] = [
    ["#FCD34D", 1, M.last6h],
    ["#FB923C", 0.85, M.last24h],
    ["#F97316", 0.5, M.older],
  ];
  return (
    <div className={`flex flex-col gap-3 text-[13px] text-muted ${className}`}>
      <div>
        <p className="mb-1.5">{t(M.legendColor)}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {ages.map(([c, o, l]) => (
            <span key={c} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: c, opacity: o }} />
              {t(l)}
            </span>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5">{t(M.legendSize)}</p>
        <div className="flex items-end gap-4">
          {[[1, 5], [10, 10], [100, 18]].map(([mw, px]) => (
            <span key={mw} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="rounded-full bg-[#FB923C]" style={{ width: px, height: px }} />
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

