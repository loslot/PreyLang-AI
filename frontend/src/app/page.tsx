"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { ChevronUp, ChevronsLeft, ChevronsRight, Info, WifiOff } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchDetections,
  fetchPublicCells,
  fetchPublicOverview,
  fetchSummary,
  fetchWind,
  type Detection,
  type FireCell,
  type PublicOverview,
  type Summary,
  type WindCell,
} from "@/lib/api";
import { L } from "@/lib/liveStrings";
import { usePrefs } from "@/lib/prefs";
import { useOnline } from "@/lib/useOnline";
import { PublicHeader } from "@/components/public/PublicHeader";
import { LandingContent } from "@/components/public/LandingContent";
import { CambodiaNow } from "@/components/live/CambodiaNow";
import { NearMeLive } from "@/components/live/NearMeLive";
import { Legend } from "@/components/map/Legend";
import { RiskKey } from "@/components/map/RiskKey";
import { MapSearch, loadPlaces, type Place } from "@/components/map/MapSearch";
import { TimeSlider, type WindowHours } from "@/components/map/TimeSlider";
import { DEFAULT_LAYERS, type Focus, type LayerKey } from "@/components/map/mapTypes";
import { SCORE_MEANING } from "@/lib/scoreLabels";

const FireMap = dynamic(() => import("@/components/map/FireMap"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-panel" />,
});

const REFRESH_MS = 10 * 60_000;

function MapScreen() {
  const { t } = usePrefs();
  const params = useSearchParams();
  const near = params.get("near") === "1";
  /** Deep link from the globe or fire lists below the map: /?fire=<detection id>. */
  const fireParam = Number(params.get("fire")) || null;
  const fireLinkDone = useRef<number | null>(null);
  const online = useOnline();
  const [detections, setDetections] = useState<Detection[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(DEFAULT_LAYERS);
  const [risk, setRisk] = useState<FireCell[]>([]);
  const [wind, setWind] = useState<WindCell[]>([]);
  const [windowHours, setWindowHours] = useState<WindowHours>(24);
  const [end, setEnd] = useState(0);
  const endRef = useRef(0);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [focus, setFocus] = useState<(Focus & { key: number }) | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  /** Position from "Is anything near me?", shown on the map as "you are here" (never sent anywhere). */
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [sheet, setSheet] = useState(near);
  const [wide, setWide] = useState<boolean | null>(null);
  /** Desktop side panel: closed by default so the map gets the full width. */
  const [side, setSide] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    const t0 = Date.now();
    Promise.all([fetchDetections({ hours: 168 }), fetchSummary({ hours: 24 }), fetchPublicOverview().catch(() => null)])
      .then(([det, sum, ov]) => {
        setDetections(det.features.map((f) => f.properties));
        setSummary(sum);
        setOverview(ov);
        setError(false);
        setEnd(t0);
        setCursor((c) => (c === 0 || c >= endRef.current - 60_000 ? t0 : c));
        endRef.current = t0;
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (!document.hidden) load();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (layers.risk && risk.length === 0) fetchPublicCells(null).then((d) => setRisk(d.cells)).catch(() => undefined);
    if (layers.wind && wind.length === 0) fetchWind().then((d) => setWind(d.cells)).catch(() => undefined);
  }, [layers, risk.length, wind.length]);

  const start = end - windowHours * 3_600_000;
  const shown = useMemo(
    () => detections.filter((d) => {
      const ts = Date.parse(d.time_utc);
      return ts >= start && ts <= cursor;
    }),
    [detections, start, cursor],
  );
  const scored = useMemo(
    () => shown.filter((d) => d.satellite === "N20" && d.score !== null)
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 5),
    [shown],
  );

  // Open the fire picked below the map once the data is in, widening the time window if needed.
  // The content below shares this page, so a new ?fire= also scrolls back up to the map.
  useEffect(() => {
    if (!fireParam || fireLinkDone.current === fireParam || detections.length === 0 || !end) return;
    const d = detections.find((x) => x.id === fireParam);
    fireLinkDone.current = fireParam;
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (!d) return;
    const age = end - Date.parse(d.time_utc);
    if (age > 24 * 3_600_000) setWindowHours(age > 72 * 3_600_000 ? 168 : 72);
    setCursor(end);
    setSelected(d.id);
  }, [fireParam, detections, end]);

  // "Is anything near me?" from below the map: back up to the map with the panel open.
  useEffect(() => {
    if (!near) return;
    window.scrollTo({ top: 0, behavior: "smooth" });
    setSheet(true);
  }, [near]);

  const focusOn = (f: Focus) => setFocus({ ...f, key: Date.now() });
  const pickPlace = (p: Place) => {
    focusOn({ bbox: p.bbox });
    if (wide === false) setSheet(false);
  };
  const showLargest = () => {
    const d = summary?.largest;
    if (!d) return;
    if (!shown.some((x) => x.id === d.id)) {
      setWindowHours(24);
      setCursor(end);
    }
    setSelected(d.id);
    if (wide === false) setSheet(false);
  };
  const showProvince = async (name: string) => {
    const places = await loadPlaces().catch(() => []);
    const p = places.find((x) => x.type === "province" && x.name === name);
    if (p) pickPlace(p);
  };

  const card = "rounded-xl border border-edge bg-raised p-4";
  const panel = (
    <div className="stagger-in flex flex-col gap-4 p-4">
      {!online && (
        <p role="status" className="flex items-center gap-2 rounded-[10px] border border-edge bg-raised px-3 py-2.5 text-[15px] text-text">
          <WifiOff aria-hidden className="h-4 w-4 text-muted" /> {t(L.offline)}
        </p>
      )}
      <CambodiaNow summary={summary} loading={loading} error={error} onRetry={load} onLargest={showLargest}
        onProvince={(p) => showProvince(p.name)} telegramUrl={overview?.telegram_channel_url} botUrl={overview?.telegram_bot_url} stale={overview?.stale} />
      <section className={card}>
        <NearMeLive detections={detections} autoFocus={near}
          onHere={(h) => {
            setHere({ lat: h.lat, lon: h.lon });
            if (h.nearest) setSelected(h.nearest.id);
            else focusOn({ lat: h.lat, lon: h.lon, zoom: 9 });
            if (wide === false) setSheet(false);
          }} />
      </section>
      <section className="flex flex-col gap-2 border-t border-edge pt-4">
        <h2 className="label-caps">{t({ km: "ពិន្ទុ AI ថ្ងៃស្អែក (NOAA-20)", en: "Next-day AI scores (NOAA-20)" })}</h2>
        <p className="text-[13px] text-muted">{t(SCORE_MEANING)}</p>
        {scored.length === 0 ? (
          <p className="text-sm text-muted">{t({ km: "មិនមានពិន្ទុ NOAA-20 ក្នុងរយៈពេលនេះទេ។", en: "No NOAA-20 model scores in this time window." })}</p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {scored.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => { setSelected(d.id); if (wide === false) setSheet(false); }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-[10px] border border-edge bg-raised px-3 py-2.5 text-left transition-colors hover:border-accent">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-text">{[d.province, d.district].filter(Boolean).join(" · ") || d.satellite_label}</span>
                    <span className="num text-[13px] text-muted">{new Date(d.time_utc).toLocaleString("en-GB", { timeZone: "Asia/Phnom_Penh", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })} ICT</span>
                  </span>
                  <span className="num text-[17px] font-semibold text-fire-medium">{Math.round((d.score ?? 0) * 100)}%</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className={card}>
        <Legend />
      </section>
      <section className="border-t border-edge pt-4">
        <h2 className="label-caps flex items-center gap-1.5"><Info aria-hidden className="h-3.5 w-3.5" /> {t(L.limitTitle)}</h2>
        <p className="mt-2 text-[14px] text-muted">{t(L.limitText)}</p>
        <p className="num mt-2 text-[13px] text-faint">{t(L.sources)}: NASA FIRMS (NOAA-20/21); Open-Meteo (CC BY 4.0); ODC protected areas, management zones &amp; community protected areas; geoBoundaries; OpenFreeMap / OpenStreetMap (ODbL); EOX Sentinel-2 cloudless (CC BY-NC-SA 4.0); MEF DataEF Cambodia Villages List 2025 (names/codes only; no village coordinates).</p>
      </section>
    </div>
  );

  return (
    <div>
    <PublicHeader />
    {/* Map fills the screen under the sticky 64px header. */}
    <div className="flex h-[calc(100dvh-4rem)] flex-col">
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {wide && (
          <aside id="map-side" aria-label={t(L.rightNow)} inert={!side}
            className={`shrink-0 overflow-hidden bg-panel transition-[width] duration-300 ease-out motion-reduce:transition-none ${side ? "w-95 border-r border-edge" : "w-0"}`}>
            <div className="scroll-quiet flex h-full w-95 flex-col overflow-y-auto">
              <div className="sticky top-0 z-10 bg-panel px-4 pb-1 pt-4">
                <MapSearch onPick={pickPlace} />
              </div>
              {panel}
            </div>
          </aside>
        )}
        <div className="relative min-w-0 flex-1">
          {wide && (
            <button type="button" onClick={() => setSide(!side)} aria-expanded={side} aria-controls="map-side"
              aria-label={side ? t({ km: "លាក់ផ្ទាំងចំហៀង", en: "Hide side panel" }) : t({ km: "បង្ហាញផ្ទាំងចំហៀង", en: "Show side panel" })}
              title={side ? t({ km: "លាក់ផ្ទាំងចំហៀង", en: "Hide side panel" }) : t({ km: "បង្ហាញផ្ទាំងចំហៀង", en: "Show side panel" })}
              className="absolute left-0 top-1/2 z-30 flex h-[300px] w-5 -translate-y-1/2 items-center justify-center rounded-r-md border border-l-0 border-edge bg-panel text-muted shadow-(--shadow-card) opacity-50 transition-[color,opacity] hover:text-text hover:opacity-100 focus-visible:opacity-100">
              {side ? <ChevronsLeft aria-hidden className="h-4 w-4 shrink-0" /> : <ChevronsRight aria-hidden className="h-4 w-4 shrink-0" />}
            </button>
          )}
          <FireMap
            className="absolute inset-0"
            hash
            controlsClassName={wide === false ? "bottom-[104px] right-3" : "bottom-10 right-3"}
            detections={shown}
            now={cursor}
            layers={layers}
            onLayersChange={setLayers}
            riskCells={risk}
            wind={wind}
            focus={focus}
            selectedId={selected}
            onSelect={(d) => setSelected(d?.id ?? null)}
            here={here}
            padding={wide === false ? { top: 72, bottom: 160, left: 16, right: 16 } : { top: 40, bottom: 140, left: 40, right: 80 }}
          />
          <RiskKey className={`hide-with-directions float-in absolute z-20 ${wide ? "left-4 top-4" : "left-3 top-3"}`} />
          {wide === false && (
            <div className="float-in pointer-events-none absolute inset-x-3 top-3 z-20">
              <MapSearch onPick={pickPlace} collapsible className="ml-auto" />
            </div>
          )}
          {end > 0 && <div className={`hide-with-directions float-in absolute z-20 ${wide ? "bottom-10 left-4 w-[min(400px,calc(100%-96px))]" : "inset-x-3 bottom-25.5 mr-12"}`}>
            <TimeSlider windowHours={windowHours} setWindowHours={setWindowHours} cursor={cursor} setCursor={setCursor}
              end={end} playing={playing} setPlaying={setPlaying} shown={shown.length} />
          </div>}
        </div>

        {wide === false && (
          <section aria-label={t(L.rightNow)}
            className="sheet absolute inset-x-0 bottom-0 z-30 flex h-[78dvh] flex-col rounded-t-[16px] border-t border-edge bg-panel shadow-(--shadow-card)"
            style={{ transform: sheet ? "translateY(0)" : "translateY(calc(100% - 88px))" }}>
            <button type="button" onClick={() => setSheet(!sheet)} aria-expanded={sheet}
              aria-label={sheet ? t(L.sheetClose) : t(L.sheetOpen)}
              className="flex h-22 w-full shrink-0 flex-col justify-center gap-1.5 px-5 text-left">
              <span className="mx-auto flex items-center gap-1.5 text-muted">
                <span aria-hidden className="h-1 w-10 rounded-full bg-edge" />
                <ChevronUp aria-hidden className={`h-4 w-4 transition-transform ${sheet ? "rotate-180" : ""}`} />
              </span>
              <span className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[16px] font-semibold text-text">
                  <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-success" />
                  {t(L.rightNow)}
                </span>
                <span className="num text-[19px] font-semibold text-text">
                  {loading && !summary ? "…" : (summary?.total ?? 0).toLocaleString("en-US")}{" "}
                  <span className="font-sans text-[14px] font-normal text-muted">{t(L.detections)}</span>
                </span>
              </span>
            </button>
            <div className={`scroll-quiet min-h-0 flex-1 border-t border-edge ${sheet ? "overflow-y-auto" : "overflow-hidden"}`}>{panel}</div>
          </section>
        )}
      </div>
    </div>
    <LandingContent />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense>
      <MapScreen />
    </Suspense>
  );
}
