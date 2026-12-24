"use client";

import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import FireMap from "@/components/map/FireMap";
import { CAMBODIA_BOUNDS, DEFAULT_LAYERS, type Focus } from "@/components/map/mapTypes";
import { RISK_MAP_COLORS } from "@/components/map/riskColors";
import { RISK } from "@/components/ui/Risk";
import { fetchDetections, type Detection } from "@/lib/api";
import { CONFIDENCE, S } from "@/lib/mini/strings";
import { cambodiaTime } from "@/lib/time";
import { errorLabel, useMini } from "../context";
import { Choice, useLoad } from "../ui";
import { DataState, placeLabel, PROVINCES, type Bbox } from "./data";

const CAMBODIA: Bbox = [...CAMBODIA_BOUNDS[0], ...CAMBODIA_BOUNDS[1]];
/** As on the website, without the village names (a large download on a phone). */
const LAYERS = { ...DEFAULT_LAYERS, villages: false };
const PADDING = { top: 12, bottom: 12, left: 8, right: 8 };
const LEVELS = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "NONE"] as const;
const NONE: Detection[] = [];
const T = {
  risk: { km: "កម្រិតហានិភ័យ (AI)", en: "Risk level (AI)" },
  groups: { km: "លេខក្នុងរង្វង់ = ចំនួនចំណុចក្តៅក្នុងក្រុម", en: "Number in a circle = hotspots in that group" },
};

/** Real NASA detections only. An empty or old data set is said in words, never filled with samples. */
export default function MapScreen() {
  const { t, lang } = useMini();
  const [hours, setHours] = useState<"24" | "72" | "168">("24");
  const [province, setProvince] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Detection | null>(null);
  const { data, error, retry } = useLoad(() => fetchDetections({ hours: Number(hours) }), hours);
  const rows = useMemo(() => data ? data.features.map((f) => f.properties).filter((r) => !province || r.province === province) : NONE, [data, province]);
  const [focus, setFocus] = useState<(Focus & { key: number }) | null>(null);
  const fly = (bbox: Bbox) => setFocus((f) => ({ bbox, key: (f?.key ?? 0) + 1 }));
  const chooseProvince = (en: string) => {
    setProvince(en);
    setPicked(null);
    fly(PROVINCES.find((p) => p.en === en)?.bbox ?? CAMBODIA);
  };
  const q = query.trim().toLowerCase();
  const found = q.length < 2 ? [] : [
    ...PROVINCES.map((p) => ({ ...p, parent: p.en, sub: t(S.province) })),
    ...PROVINCES.flatMap((p) => p.districts.map((d) => ({ ...d, parent: p.en, sub: p[lang] }))),
  ].filter((x) => x.en.toLowerCase().includes(q) || x.km.includes(q)).slice(0, 6);

  return (
    <>
      <div className="relative z-10 space-y-2 px-4 pb-3">
        <h1 className="sr-only">{t(S.seeMap)}</h1>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label={t(S.province)} className="mini-field min-h-12! py-2!" value={province} onChange={(e) => chooseProvince(e.target.value)}>
            <option value="">{t(S.allCambodia)}</option>
            {PROVINCES.map((p) => <option key={p.en} value={p.en}>{p[lang]}</option>)}
          </select>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-4 h-4 w-4 text-faint" />
            <input type="search" aria-label={t(S.searchPlace)} placeholder={t({ km: "ស្វែងរក", en: "Search" })} value={query} onChange={(e) => setQuery(e.target.value)} className="mini-field min-h-12! py-2! pl-10!" />
          </div>
        </div>
        {q.length >= 2 && (
          <ul className="mini-card absolute inset-x-4 top-[52px] z-20 overflow-hidden py-1">
            {found.map((f) => (
              <li key={`${f.parent}-${f.en}`}>
                <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left hover:bg-raised" onClick={() => { setQuery(""); setProvince(f.parent); setPicked(null); fly(f.bbox); }}>
                  <span className="font-medium">{f[lang]}</span><span className="text-[14px] text-muted">{f.sub}</span>
                </button>
              </li>
            ))}
            {!found.length && <li className="px-4 py-3 text-muted">{t(S.noPlace)}</li>}
          </ul>
        )}
        <Choice label={t(S.statsAsk)} value={hours} onChange={(v) => { setHours(v); setPicked(null); }} options={[{ value: "24", label: t(S.h24) }, { value: "72", label: t(S.d3) }, { value: "168", label: t(S.d7) }]} />
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#07090c]">
        {/* The website's own map: satellite photo, fire groups with signal rings, risk colours, names in Khmer or English. */}
        <FireMap className="absolute inset-0" controls="simple" controlsClassName="right-3 top-3" popups={false}
          detections={rows} layers={LAYERS} province={province} focus={focus} padding={PADDING}
          selectedId={picked?.id ?? null} onSelect={setPicked} />
      </div>
      <section aria-live="polite" className="mini-safe-bottom relative max-h-[46%] shrink-0 overflow-y-auto border-t border-edge bg-panel px-4 pt-3">
        {picked ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[17px] font-semibold">{placeLabel(picked, lang)}</h2>
              <button type="button" aria-label={t(S.close)} onClick={() => setPicked(null)} className="-mr-1 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-2xl"><X aria-hidden className="h-5 w-5" /></button>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[15px]">
              {([
                [S.seenAt, cambodiaTime(picked.time_utc, lang)], [S.status, t(S.statusHot)], [S.satellite, picked.satellite_label],
                [T.risk, t(RISK[picked.risk_level ?? "NONE"].label)],
                [S.power, `${picked.frp.toFixed(1)} MW`], [S.confidence, t(CONFIDENCE[picked.confidence.toLowerCase()] ?? { km: picked.confidence, en: picked.confidence })],
                [S.coords, `${picked.lat.toFixed(3)}, ${picked.lon.toFixed(3)}`],
              ] as const).map(([l, v]) => <div key={l.en}><dt className="text-[13px] text-muted">{t(l)}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
            <p className="mt-2 text-[13.5px] text-muted">{t(S.notConfirmed)}. {t(S.source)}</p>
          </>
        ) : error ? (
          <button type="button" onClick={retry} className="min-h-11 w-full text-left text-(--color-danger-text)">{t(errorLabel(error))} <b>{t(S.retry)}</b></button>
        ) : !data ? <p role="status">{t(S.loading)}</p> : (
          <div className="space-y-1.5">
            {data.last_import_finished_at && <p className="text-[17px]"><b className="text-[22px]">{rows.length.toLocaleString("en-US")}</b> {t(S.points)}</p>}
            <DataState lastImport={data.last_import_finished_at} stale={data.stale} />
            {data.last_import_finished_at && !rows.length && <p className="text-[14.5px]">{t(S.noHotspots)}</p>}
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]"><span className="text-muted">{t(T.risk)}:</span>
              {LEVELS.map((k) => <span key={k} className="flex items-center gap-1.5"><i aria-hidden className="h-3 w-3 rounded-full border border-black/20" style={{ background: RISK_MAP_COLORS[k] }} />{t(RISK[k].label)}</span>)}</p>
            <p className="text-[13.5px] text-muted">{t(T.groups)}</p>
            <p className="text-[13.5px] text-muted">{t(S.notConfirmed)}. {t(S.source)}</p>
          </div>
        )}
      </section>
    </>
  );
}
