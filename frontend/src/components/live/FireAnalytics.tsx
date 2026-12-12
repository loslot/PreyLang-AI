"use client";

import { motion } from "motion/react";
import { Download, RotateCcw, RotateCw, ShieldCheck, TriangleAlert, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  exportDetectionsUrl,
  fetchSummary,
  type SatelliteCode,
  type Summary,
  type SummaryFilters,
} from "@/lib/api";
import { EASE, formatDay, usePrefs } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";
import { useOnline } from "@/lib/useOnline";
import { loadPlaces, type Place } from "@/components/map/MapSearch";
import { RollingNumber } from "@/components/ui/RollingNumber";

const T = {
  title: { km: "ស្ថិតិ និងការវិភាគភ្លើងព្រៃកម្ពុជា", en: "Cambodia fire analytics" },
  sub: { km: "ទិន្នន័យផ្កាយរណប NOAA-20 និង NOAA-21 · ប្រភព៖ NASA FIRMS, ODC, geoBoundaries", en: "NOAA-20 & NOAA-21 detections · Sources: NASA FIRMS, ODC, geoBoundaries" },
  from: { km: "ចាប់ពីថ្ងៃ", en: "From" },
  to: { km: "ដល់ថ្ងៃ", en: "To" },
  province: { km: "ខេត្ត", en: "Province" },
  district: { km: "ស្រុក / ក្រុង", en: "District" },
  commune: { km: "ឃុំ / សង្កាត់", en: "Commune" },
  satellite: { km: "ផ្កាយរណប", en: "Satellite" },
  allProv: { km: "ខេត្តទាំងអស់", en: "All provinces" },
  allDist: { km: "ស្រុកទាំងអស់", en: "All districts" },
  allComm: { km: "ឃុំទាំងអស់", en: "All communes" },
  allSat: { km: "ផ្កាយរណបទាំងអស់", en: "All satellites" },
  protectedOnly: { km: "តែក្នុងតំបន់ការពារ", en: "Protected areas only" },
  reset: { km: "សម្អាតតម្រង", en: "Reset" },
  excel: { km: "ទាញយក Excel", en: "Excel" },
  totalAlerts: { km: "ការរកឃើញសរុប", en: "Total detections" },
  districtsAffected: { km: "ស្រុកដែលរងផលប៉ះពាល់", en: "Districts affected" },
  communesAffected: { km: "ឃុំដែលរងផលប៉ះពាល់", en: "Communes affected" },
  inProtected: { km: "ក្នុងតំបន់ការពារ", en: "In protected areas" },
  overTime: { km: "ការរកឃើញតាមថ្ងៃ", en: "Detections over time" },
  bySat: { km: "តាមផ្កាយរណប", en: "By satellite" },
  topDistricts: { km: "ស្រុកកំពូលទាំង ១០", en: "Top 10 districts" },
  topCommunes: { km: "ឃុំកំពូលទាំង ១០", en: "Top 10 communes" },
  topProtected: { km: "តំបន់ការពារកំពូល", en: "Top protected areas" },
  colCommune: { km: "ឃុំ", en: "Commune" },
  colDistrict: { km: "ស្រុក", en: "District" },
  colAlerts: { km: "ចំនួន", en: "Detections" },
  colFrp: { km: "FRP (MW)", en: "FRP (MW)" },
  lastUpdate: { km: "ធ្វើបច្ចុប្បន្នភាពចុងក្រោយ", en: "Last update" },
  noData: { km: "ផ្កាយរណបមិនបានរកឃើញភ្លើងសម្រាប់តម្រងនេះទេ", en: "No fires detected by satellite for these filters" },
  error: { km: "មិនអាចផ្ទុកស្ថិតិបានទេ។", en: "Could not load analytics." },
  retry: { km: "ព្យាយាមម្តងទៀត", en: "Try again" },
  offline: { km: "អ្នកកំពុងក្រៅបណ្តាញ។", en: "You are offline." },
  totalFrp: { km: "កម្លាំងភ្លើងសរុប", en: "Total fire power" },
};

const EMPTY_FILTERS: SummaryFilters = {
  from: "",
  to: "",
  province: "",
  district: "",
  commune: "",
  satellite: "",
  protected_only: false,
};

export function FireAnalytics({ className = "" }: { className?: string }) {
  const { t, lang, reduceMotion } = usePrefs();
  const online = useOnline();
  const [places, setPlaces] = useState<Place[]>([]);
  const [filters, setFilters] = useState<SummaryFilters>(EMPTY_FILTERS);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    loadPlaces().then(setPlaces).catch(() => undefined);
  }, []);

  const load = useCallback((f: SummaryFilters, signal?: AbortSignal) => {
    setLoading(true);
    fetchSummary(f, signal)
      .then((res) => {
        setSummary(res);
        setError(false);
        if (!f.from && !f.to && res.range.date_from && res.range.date_to) {
          setFilters((prev) =>
            prev.from || prev.to ? prev : { ...prev, from: res.range.date_from, to: res.range.date_to },
          );
        }
      })
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    load(filters, ctrl.signal);
    return () => ctrl.abort();
  }, [filters, load]);

  const provinces = useMemo(
    () => Array.from(new Set(places.filter((p) => p.type === "province").map((p) => p.name))).sort(),
    [places],
  );
  const districts = useMemo(
    () =>
      Array.from(
        new Set(
          places
            .filter((p) => p.type === "district" && (!filters.province || p.province === filters.province))
            .map((p) => p.name),
        ),
      ).sort(),
    [places, filters.province],
  );
  const communes = useMemo(
    () =>
      Array.from(
        new Set(
          places
            .filter(
              (p) =>
                p.type === "commune" &&
                (!filters.province || p.province === filters.province) &&
                (!filters.district || p.district === filters.district),
            )
            .map((p) => p.name),
        ),
      ).sort(),
    [places, filters.province, filters.district],
  );

  const selectCls =
    "min-h-11 rounded-[12px] border border-edge bg-bg px-3 text-[14px] text-text focus:border-accent focus:outline-none";

  const n20 = summary?.by_satellite.find((s) => s.satellite === "N20")?.detections ?? 0;
  const n21 = summary?.by_satellite.find((s) => s.satellite === "N21")?.detections ?? 0;

  return (
    <section className={`border-t border-edge bg-bg px-4 py-8 md:px-6 ${className}`}>
      <div className="mx-auto max-w-[1400px]">
        {/* Header + Export */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[24px] font-semibold text-text md:text-[32px]">{t(T.title)}</h2>
            <p className="mt-1 text-[14px] text-muted">{t(T.sub)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {summary?.last_import_utc && (
              <span className="text-[13px] text-muted">
                {t(T.lastUpdate)}:{" "}
                <span className="num text-text">{cambodiaTime(summary.last_import_utc, lang)} ICT</span>
              </span>
            )}
            <a
              href={exportDetectionsUrl(filters)}
              download
              className="surface inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-edge bg-panel px-4 text-[15px] font-medium text-accent hover:border-accent"
            >
              <Download aria-hidden className="h-4 w-4" />
              {t(T.excel)}
            </a>
          </div>
        </div>

        {!online && (
          <p role="status" className="mt-4 flex items-center gap-2 rounded-[12px] border border-edge bg-panel px-4 py-2.5 text-[14px] text-muted">
            <WifiOff aria-hidden className="h-4 w-4" /> {t(T.offline)}
          </p>
        )}

        {/* Filters */}
        <div className="mt-5 grid gap-3 rounded-[12px] border border-edge bg-panel p-4 sm:grid-cols-2 lg:grid-cols-6">
          <label className="flex flex-col gap-1">
            <span className="text-[13px] text-muted">{t(T.from)}</span>
            <input
              type="date"
              value={filters.from ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
              className={`${selectCls} num`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] text-muted">{t(T.to)}</span>
            <input
              type="date"
              value={filters.to ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
              className={`${selectCls} num`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] text-muted">{t(T.province)}</span>
            <select
              value={filters.province ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, province: e.target.value, district: "", commune: "" }))}
              className={selectCls}
            >
              <option value="">{t(T.allProv)}</option>
              {provinces.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] text-muted">{t(T.district)}</span>
            <select
              value={filters.district ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, district: e.target.value, commune: "" }))}
              className={selectCls}
            >
              <option value="">{t(T.allDist)}</option>
              {districts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] text-muted">{t(T.commune)}</span>
            <select
              value={filters.commune ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, commune: e.target.value }))}
              className={selectCls}
            >
              <option value="">{t(T.allComm)}</option>
              {communes.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] text-muted">{t(T.satellite)}</span>
            <select
              value={filters.satellite ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, satellite: e.target.value as SatelliteCode | "" }))}
              className={selectCls}
            >
              <option value="">{t(T.allSat)}</option>
              <option value="N20">NOAA-20</option>
              <option value="N21">NOAA-21</option>
            </select>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-6">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-[14px] text-text">
              <input
                type="checkbox"
                checked={Boolean(filters.protected_only)}
                onChange={(e) => setFilters((f) => ({ ...f, protected_only: e.target.checked }))}
                className="h-4 w-4 accent-[#7DD3FC]"
              />
              {t(T.protectedOnly)}
            </label>
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] border border-edge px-3 text-[14px] text-muted hover:text-text"
            >
              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
              {t(T.reset)}
            </button>
          </div>
        </div>

        {error && !summary && (
          <div role="alert" className="mt-5 flex items-center justify-between gap-3 rounded-[12px] border border-edge bg-panel p-4">
            <span className="flex items-center gap-2 text-[15px] text-text">
              <TriangleAlert aria-hidden className="h-4 w-4 text-fire-medium" />
              {t(T.error)}
            </span>
            <button
              type="button"
              onClick={() => load(filters)}
              className="inline-flex min-h-10 items-center gap-2 rounded-[12px] border border-edge px-3 text-[14px] text-accent"
            >
              <RotateCw aria-hidden className="h-4 w-4" />
              {t(T.retry)}
            </button>
          </div>
        )}

        {/* 4 KPI cards */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: t(T.totalAlerts),
              val: summary?.total ?? null,
              sub: summary ? `${t(T.totalFrp)}: ${Math.round(summary.total_frp).toLocaleString("en-US")} MW` : undefined,
            },
            { label: t(T.districtsAffected), val: summary?.districts_affected ?? null },
            { label: t(T.communesAffected), val: summary?.communes_affected ?? null },
            { label: t(T.inProtected), val: summary?.in_protected_areas ?? null, green: true },
          ].map((k, idx) => (
            <div key={idx} className="rounded-[12px] border border-edge bg-panel p-5 shadow-[var(--shadow-card)]">
              <p className="flex items-center gap-1.5 text-[14px] text-muted">
                {k.green && <ShieldCheck aria-hidden className="h-4 w-4 text-success" />}
                {k.label}
              </p>
              {loading && !summary ? (
                <div className="mt-3 h-11 w-24 animate-pulse rounded-[8px] bg-raised" />
              ) : (
                <p className="num mt-2 text-[40px] font-semibold leading-none text-text md:text-[44px]">
                  <RollingNumber value={k.val} />
                </p>
              )}
              {k.sub && <p className="mt-2 text-[13px] text-faint num">{k.sub}</p>}
            </div>
          ))}
        </div>

        {/* Empty state when filters match 0 detections */}
        {!loading && summary && summary.total === 0 ? (
          <div className="mt-5 rounded-[12px] border border-edge bg-panel p-8 text-center text-[15px] text-muted">
            {t(T.noData)}
          </div>
        ) : (
          <>
            {/* Row 1: Alerts Over Time + Alerts by Satellite */}
            <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="rounded-[12px] border border-edge bg-panel p-5 shadow-[var(--shadow-card)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[16px] font-semibold text-text">{t(T.overTime)}</h3>
                  <div className="flex items-center gap-4 text-[13px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" /> NOAA-20
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-success" /> NOAA-21
                    </span>
                  </div>
                </div>
                {loading && !summary ? (
                  <div className="mt-4 h-56 animate-pulse rounded-[8px] bg-raised" />
                ) : (
                  <TimelineChart data={summary?.timeline ?? []} lang={lang} reduceMotion={reduceMotion} />
                )}
              </div>

              <div className="rounded-[12px] border border-edge bg-panel p-5 shadow-[var(--shadow-card)]">
                <h3 className="text-[16px] font-semibold text-text">{t(T.bySat)}</h3>
                {loading && !summary ? (
                  <div className="mt-4 h-56 animate-pulse rounded-[8px] bg-raised" />
                ) : (
                  <SatelliteDonut n20={n20} n21={n21} reduceMotion={reduceMotion} />
                )}
              </div>
            </div>

            {/* Row 2: Top 10 Districts + Top 10 Communes */}
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div className="rounded-[12px] border border-edge bg-panel p-5 shadow-[var(--shadow-card)]">
                <h3 className="text-[16px] font-semibold text-text">{t(T.topDistricts)}</h3>
                {loading && !summary ? (
                  <div className="mt-4 h-64 animate-pulse rounded-[8px] bg-raised" />
                ) : (
                  <ul className="mt-4 flex flex-col gap-2.5">
                    {(summary?.top_districts ?? []).map((d, i) => {
                      const max = Math.max(1, ...(summary?.top_districts.map((x) => x.detections) ?? [1]));
                      return (
                        <li key={`${d.name}-${d.province ?? ""}`}>
                          <button
                            type="button"
                            onClick={() =>
                              setFilters((f) => ({
                                ...f,
                                province: d.province ?? f.province,
                                district: f.district === d.name ? "" : d.name,
                                commune: "",
                              }))
                            }
                            className="flex w-full flex-col gap-1 rounded-[8px] px-2 py-1 text-left hover:bg-raised"
                          >
                            <span className="flex items-baseline justify-between gap-2 text-[14px]">
                              <span className="truncate text-text" lang="en">
                                <span className="num mr-2 text-faint">{i + 1}</span>
                                {d.name}
                                {d.province && <span className="ml-1.5 text-[13px] text-faint">({d.province})</span>}
                              </span>
                              <span className="num shrink-0 text-text">{d.detections.toLocaleString("en-US")}</span>
                            </span>
                            <span className="block h-1.5 overflow-hidden rounded-full bg-bg">
                              <motion.span
                                className="block h-full origin-left rounded-full bg-accent"
                                style={{ width: `${(d.detections / max) * 100}%` }}
                                initial={reduceMotion ? false : { scaleX: 0 }}
                                whileInView={{ scaleX: 1 }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.45, ease: EASE, delay: i * 0.03 }}
                              />
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="rounded-[12px] border border-edge bg-panel p-5 shadow-[var(--shadow-card)]">
                <h3 className="text-[16px] font-semibold text-text">{t(T.topCommunes)}</h3>
                {loading && !summary ? (
                  <div className="mt-4 h-64 animate-pulse rounded-[8px] bg-raised" />
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[14px]">
                      <thead>
                        <tr className="border-b border-edge text-[13px] text-muted">
                          <th className="py-2 pr-3 font-medium">{t(T.colCommune)}</th>
                          <th className="py-2 pr-3 font-medium">{t(T.colDistrict)}</th>
                          <th className="py-2 pr-3 text-right font-medium">{t(T.colAlerts)}</th>
                          <th className="py-2 text-right font-medium">{t(T.colFrp)}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-edge">
                        {(summary?.top_communes ?? []).map((c) => (
                          <tr key={`${c.name}-${c.district ?? ""}-${c.province ?? ""}`} className="hover:bg-raised/60">
                            <td className="py-2 pr-3 text-text" lang="en">{c.name}</td>
                            <td className="py-2 pr-3 text-muted" lang="en">{c.district ?? "—"}</td>
                            <td className="num py-2 pr-3 text-right text-text">{c.detections.toLocaleString("en-US")}</td>
                            <td className="num py-2 text-right text-muted">{c.frp.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Row 3: Top Protected Areas */}
            {(summary?.top_protected_areas.length ?? 0) > 0 && (
              <div className="mt-5 rounded-[12px] border border-edge bg-panel p-5 shadow-[var(--shadow-card)]">
                <h3 className="text-[16px] font-semibold text-text">{t(T.topProtected)}</h3>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {summary?.top_protected_areas.slice(0, 10).map((a) => (
                    <div key={a.name} className="rounded-[12px] border border-edge bg-bg p-3.5">
                      <p className="truncate text-[14px] font-medium text-text" lang="en" title={a.name}>
                        {a.name}
                      </p>
                      <p className="num mt-1 text-[20px] font-semibold text-success">
                        {a.detections.toLocaleString("en-US")}
                      </p>
                      <p className="num text-[12px] text-faint">{a.frp.toFixed(0)} MW</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function TimelineChart({
  data,
  lang,
  reduceMotion,
}: {
  data: Summary["timeline"];
  lang: "km" | "en";
  reduceMotion: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <p className="py-12 text-center text-[14px] text-muted">—</p>;

  const w = 640;
  const h = 210;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxY = Math.max(1, ...data.map((d) => Math.max(d.N20 ?? 0, d.N21 ?? 0)));

  const xAt = (i: number) => padL + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const yAt = (v: number) => padT + plotH - (v / maxY) * plotH;

  const pathFor = (key: "N20" | "N21") => {
    let d = "";
    data.forEach((row, i) => {
      const val = row[key];
      if (val === null) return;
      d += `${d === "" ? "M" : " L"} ${xAt(i).toFixed(1)} ${yAt(val).toFixed(1)}`;
    });
    return d;
  };

  const active = hover !== null ? data[hover] : data[data.length - 1];

  return (
    <div className="mt-3">
      <p className="mb-2 h-5 text-[13px] text-muted" aria-live="polite">
        {active && (
          <>
            <span>{formatDay(active.date, lang, "short")}</span> ·{" "}
            {active.N20 === null && active.N21 === null ? (
              <span>{lang === "km" ? "គ្មានទិន្នន័យ" : "No data"}</span>
            ) : (
              <>
                <span className="num text-accent">NOAA-20: {active.N20 ?? 0}</span> ·{" "}
                <span className="num text-success">NOAA-21: {active.N21 ?? 0}</span>
              </>
            )}
          </>
        )}
      </p>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-52 w-full overflow-visible">
        {[0, 0.5, 1].map((f) => {
          const y = padT + plotH * (1 - f);
          return (
            <g key={f}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#232B36" strokeDasharray={f > 0 ? "3 3" : undefined} />
              <text x={padL - 6} y={y + 4} textAnchor="end" fill="#6B7686" fontSize="11" className="num">
                {Math.round(maxY * f)}
              </text>
            </g>
          );
        })}
        <motion.path
          d={pathFor("N20")}
          fill="none"
          stroke="#7DD3FC"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduceMotion ? false : { pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, ease: EASE }}
        />
        <motion.path
          d={pathFor("N21")}
          fill="none"
          stroke="#4ADE80"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduceMotion ? false : { pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.1 }}
        />
        {data.map((row, i) => {
          const x = xAt(i);
          const showTick = data.length <= 10 || i === 0 || i === data.length - 1 || i % Math.ceil(data.length / 6) === 0;
          return (
            <g key={row.date} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={x - 14} y={padT} width={28} height={plotH + 20} fill="transparent" />
              {row.N20 !== null && <circle cx={x} cy={yAt(row.N20)} r={hover === i ? 4.5 : 3} fill="#7DD3FC" />}
              {row.N21 !== null && <circle cx={x} cy={yAt(row.N21)} r={hover === i ? 4.5 : 3} fill="#4ADE80" />}
              {showTick && (
                <text x={x} y={h - 6} textAnchor="middle" fill="#6B7686" fontSize="11" className="num">
                  {row.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function SatelliteDonut({ n20, n21, reduceMotion }: { n20: number; n21: number; reduceMotion: boolean }) {
  const total = n20 + n21;
  const r = 54;
  const c = 2 * Math.PI * r;
  const p20 = total ? n20 / total : 0;
  const dash20 = p20 * c;

  return (
    <div className="mt-4 flex flex-col items-center gap-4">
      <div className="relative h-40 w-40">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx={70} cy={70} r={r} fill="none" stroke="#141A22" strokeWidth={18} />
          {total > 0 && (
            <>
              <motion.circle
                cx={70}
                cy={70}
                r={r}
                fill="none"
                stroke="#4ADE80"
                strokeWidth={18}
                strokeDasharray={`${c} ${c}`}
                initial={reduceMotion ? false : { strokeDashoffset: c }}
                whileInView={{ strokeDashoffset: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, ease: EASE }}
              />
              <motion.circle
                cx={70}
                cy={70}
                r={r}
                fill="none"
                stroke="#7DD3FC"
                strokeWidth={18}
                strokeDasharray={`${dash20} ${c}`}
                initial={reduceMotion ? false : { strokeDashoffset: dash20 }}
                whileInView={{ strokeDashoffset: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, ease: EASE }}
              />
            </>
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="num text-[22px] font-semibold text-text">{total.toLocaleString("en-US")}</span>
          <span className="text-[12px] text-muted">VIIRS</span>
        </div>
      </div>

      <div className="grid w-full grid-cols-2 gap-2 text-[14px]">
        <div className="rounded-[10px] border border-edge bg-bg p-3">
          <span className="flex items-center gap-1.5 text-[13px] text-muted">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" /> NOAA-20
          </span>
          <p className="num mt-1 text-[18px] font-semibold text-text">
            {n20.toLocaleString("en-US")}{" "}
            <span className="text-[13px] font-normal text-muted">({total ? Math.round((n20 / total) * 100) : 0}%)</span>
          </p>
        </div>
        <div className="rounded-[10px] border border-edge bg-bg p-3">
          <span className="flex items-center gap-1.5 text-[13px] text-muted">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-success" /> NOAA-21
          </span>
          <p className="num mt-1 text-[18px] font-semibold text-text">
            {n21.toLocaleString("en-US")}{" "}
            <span className="text-[13px] font-normal text-muted">({total ? Math.round((n21 / total) * 100) : 0}%)</span>
          </p>
        </div>
      </div>
    </div>
  );
}
