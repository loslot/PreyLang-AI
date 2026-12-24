"use client";

import maplibregl, { type GeoJSONSource } from "maplibre-gl";
import type * as GeoJSON from "geojson";
import { Minus, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchDetections, type Detection } from "@/lib/api";
import { CONFIDENCE, S } from "@/lib/mini/strings";
import { cambodiaTime } from "@/lib/time";
import { BASE_SOURCES, buildBaseStyle, outlineStyle } from "@/components/map/basemaps";
import { errorLabel, useMini } from "../context";
import { Choice, Note, useLoad } from "../ui";
import { DataState, placeLabel, PROVINCES, type Bbox } from "./data";

const CAMBODIA: Bbox = [102.3, 9.9, 107.7, 14.8];
const COLORS = { low: "#F6C744", mid: "#FB923C", high: "#EF4444" };

/** Real NASA detections only. An empty or old data set is said in words, never filled with samples. */
export default function MapScreen() {
  const { t, lang } = useMini();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  /** Counts finished styles: each new style starts empty and needs the dots again. */
  const [styles, setStyles] = useState(0);
  const [broken, setBroken] = useState(false);
  const [hours, setHours] = useState<"24" | "72" | "168">("24");
  const [province, setProvince] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Detection | null>(null);
  const { data, error, retry } = useLoad(() => fetchDetections({ hours: Number(hours) }), hours);
  const rows = useMemo(() => (data?.features ?? []).map((f) => f.properties).filter((r) => !province || r.province === province), [data, province]);
  const rowsRef = useRef<Detection[]>([]);
  rowsRef.current = rows;

  useEffect(() => {
    if (!box.current) return;
    const abort = new AbortController();
    let m: maplibregl.Map | null = null;
    let fellBack = false;
    (async () => {
      // The same satellite map as the website (Sentinel-2 photo + Cambodia border); plain outline if it can't load.
      const style = await buildBaseStyle("satellite", abort.signal).catch(() => outlineStyle());
      if (abort.signal.aborted || !box.current) return;
      try {
        m = new maplibregl.Map({ container: box.current, style, bounds: CAMBODIA, fitBoundsOptions: { padding: 16 }, minZoom: 4, maxZoom: 16, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
      } catch {
        setBroken(true);
        return;
      }
      map.current = m;
      m.touchZoomRotate.disableRotation();
      // The photo credit starts folded behind the ⓘ button, so it doesn't cover the map on a phone.
      m.once("load", () => box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
      m.on("error", (e) => {
        const src = (e as unknown as { sourceId?: string }).sourceId;
        if (!fellBack && src && BASE_SOURCES.has(src)) {
          fellBack = true; // no map pictures: keep the border and the real points
          m?.setStyle(outlineStyle());
        }
      });
      m.on("style.load", () => {
        if (!m || m.getSource("fires")) return;
        m.addSource("provinces", { type: "geojson", data: "/geo/provinces.geojson" });
        m.addLayer({ id: "provinces", type: "line", source: "provinces", paint: { "line-color": "#BDF6FF", "line-opacity": 0.4, "line-width": 0.8 } });
        m.addLayer({ id: "province-on", type: "line", source: "provinces", filter: ["==", ["get", "name"], ""], paint: { "line-color": "#08CBD8", "line-width": 3 } });
        m.addSource("fires", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "fires", type: "circle", source: "fires", paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 4.5, 10, 9],
          "circle-color": ["step", ["get", "frp"], COLORS.low, 5, COLORS.mid, 20, COLORS.high],
          "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 1.5,
        } });
        setStyles((n) => n + 1);
      });
      // A finger is bigger than a dot: look in a small square around the tap.
      m.on("click", (e) => {
        if (!m?.getLayer("fires")) return;
        const p = e.point;
        const hit = m.queryRenderedFeatures([[p.x - 12, p.y - 12], [p.x + 12, p.y + 12]], { layers: ["fires"] })[0];
        setPicked(hit ? rowsRef.current.find((r) => r.id === hit.properties.id) ?? null : null);
      });
    })();
    return () => {
      abort.abort();
      m?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!styles) return;
    const fc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: rows.map((r) => ({ type: "Feature", geometry: { type: "Point", coordinates: [r.lon, r.lat] }, properties: { id: r.id, frp: r.frp } })),
    };
    (map.current?.getSource("fires") as GeoJSONSource | undefined)?.setData(fc);
    map.current?.setFilter("province-on", ["==", ["get", "name"], province]);
  }, [rows, styles, province]);

  const fly = (b: Bbox) => map.current?.fitBounds(b, { padding: 40, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900 });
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
        <div ref={box} className="absolute! inset-0" />
        {broken && <div className="absolute inset-x-4 top-4"><Note tone="warn">{t(S.mapFail)}</Note></div>}
        <div className="absolute right-3 top-3 grid gap-2">
          {[[S.zoomIn, Plus, 1], [S.zoomOut, Minus, -1]].map(([label, Icon, d]) => {
            const I = Icon as typeof Plus;
            return <button key={d as number} type="button" aria-label={t(label as typeof S.zoomIn)} onClick={() => map.current?.zoomTo(map.current.getZoom() + (d as number))} className="mini-card grid h-12 w-12 place-items-center"><I aria-hidden className="h-5 w-5" /></button>;
          })}
        </div>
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
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]"><span className="text-muted">{t(S.power)}:</span>
              {([[S.powerLow, COLORS.low], [S.powerMid, COLORS.mid], [S.powerHigh, COLORS.high]] as const).map(([l, c]) => <span key={c} className="flex items-center gap-1.5"><i aria-hidden className="h-3 w-3 rounded-full" style={{ background: c }} />{t(l)}</span>)}</p>
            <p className="text-[13.5px] text-muted">{t(S.notConfirmed)}. {t(S.source)}</p>
          </div>
        )}
      </section>
    </>
  );
}
