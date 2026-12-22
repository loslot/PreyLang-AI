"use client";

import { num } from "@/lib/format";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import {
  BellRing,
  Bot,
  ChevronRight,
  CircleDashed,
  Flame,
  LocateFixed,
  MapPinned,
  Pencil,
  Send,
  ShieldAlert,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchDetections,
  fetchMyAreas,
  fetchMyOverview,
  fetchPublicCells,
  fetchWind,
  markSeen,
  saveMyAreas,
  type Detection,
  type FireCell,
  type MyOverview,
  type WindCell,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { DUR, EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { SAFETY_STEPS, U } from "@/lib/userStrings";
import { LD } from "@/lib/publicStrings";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { FireAnalytics } from "@/components/live/FireAnalytics";
import { AreaPicker } from "@/components/user/AreaPicker";
import { NearMe } from "@/components/user/NearMe";
import { Trend } from "@/components/user/Trend";
import { Welcome } from "@/components/user/Welcome";
import { ForecastHistory } from "@/components/user/ForecastHistory";
import { loadPlaces, type Place } from "@/components/map/MapSearch";
import { TimeSlider, type WindowHours } from "@/components/map/TimeSlider";
import { RiskKey } from "@/components/map/RiskKey";
import { DEFAULT_LAYERS, type Focus, type LayerKey } from "@/components/map/mapTypes";

// Same map as the public /map page: satellite basemap, fire clusters and rings, layer toggles.
const FireMap = dynamic(() => import("@/components/map/FireMap"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-panel" />,
});

const CARD = "rounded-card border border-edge bg-panel shadow-card";
const REFRESH_MS = 10 * 60_000;

const D = {
  hello: { km: "សួស្តី", en: "Hello" },
  following: { km: "តំបន់តាមដាន", en: "Areas followed" },
  firesInAreas: { km: "ភ្លើងក្នុងតំបន់ខ្ញុំថ្ងៃនេះ", en: "Fires in my areas today" },
  newSinceShort: { km: "ថ្មីតាំងពីលើកមុន", en: "New since last visit" },
  showOnMap: { km: "បង្ហាញលើផែនទី", en: "Show on map" },
  liveMap: { km: "ផែនទីភ្លើងផ្ទាល់", en: "Live fire map" },
  botNote: { km: "សួរ Bot អំពីភ្លើងក្នុងតំបន់របស់អ្នក", en: "Ask the bot about fires in your area" },
  nearMeTitle: { km: "នៅជិតខ្ញុំ", en: "Near me" },
};

function utc(iso: string | null): string | null {
  return iso ? `${iso.slice(0, 16).replace("T", " ")} UTC` : null;
}

function unionBox(boxes: Place["bbox"][]): Place["bbox"] | null {
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
}

function StatTile({ icon: Icon, label, value, tone = "accent" }: { icon: LucideIcon; label: string; value: React.ReactNode; tone?: "accent" | "fire" | "muted" }) {
  const toneCls = tone === "fire" ? "bg-fire/15 text-fire" : tone === "muted" ? "bg-raised text-muted" : "bg-accent/15 text-accent";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-edge bg-bg/40 p-3">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${toneCls}`}>
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block num text-xl font-semibold leading-tight text-text">{value}</span>
        <span className="block truncate text-[13px] text-muted">{label}</span>
      </span>
    </div>
  );
}

function CardTitle({ icon: Icon, children, action }: { icon: LucideIcon; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-base font-semibold text-text">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/15 text-accent">
          <Icon aria-hidden className="h-4 w-4" />
        </span>
        {children}
      </h2>
      {action}
    </div>
  );
}

export default function UserDashboard() {
  const { t, lang } = usePrefs();
  const { me, refresh } = useAuth();
  const [ov, setOv] = useState<MyOverview | null>(null);
  const [available, setAvailable] = useState<string[]>([]);
  const [cells, setCells] = useState<FireCell[]>([]);
  const [cellDate, setCellDate] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const seen = useRef(false);

  // Map state (mirrors /map)
  const [detections, setDetections] = useState<Detection[]>([]);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(DEFAULT_LAYERS);
  const [wind, setWind] = useState<WindCell[]>([]);
  const [windowHours, setWindowHours] = useState<WindowHours>(24);
  const [end, setEnd] = useState(0);
  const endRef = useRef(0);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [focus, setFocus] = useState<(Focus & { key: number }) | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  /** Position from the near-me check, shown on the map as "you are here" (never sent anywhere). */
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const framed = useRef(false);
  const [wide, setWide] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const load = useCallback(async () => {
    try {
      const [o, a, c] = await Promise.all([fetchMyOverview(), fetchMyAreas(), fetchPublicCells()]);
      setOv(o);
      setAvailable(a.available);
      setCells(c.cells);
      setCellDate(c.date);
      setFailed(false);
      if (!seen.current) {
        seen.current = true;
        markSeen().catch(() => undefined); // remember this visit for next time
      }
    } catch {
      setFailed(true);
    }
  }, []);

  const loadFires = useCallback(() => {
    const t0 = Date.now();
    fetchDetections({ hours: 168 })
      .then((det) => {
        setDetections(det.features.map((f) => f.properties));
        setEnd(t0);
        setCursor((c) => (c === 0 || c >= endRef.current - 60_000 ? t0 : c));
        endRef.current = t0;
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
    loadFires();
    loadPlaces().then(setPlaces).catch(() => undefined);
    const id = setInterval(() => {
      if (!document.hidden) loadFires();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [load, loadFires]);

  useEffect(() => {
    if (layers.wind && wind.length === 0) fetchWind().then((d) => setWind(d.cells)).catch(() => undefined);
  }, [layers.wind, wind.length]);

  async function saveAreas() {
    setSaving(true);
    try {
      await saveMyAreas(draft);
      setEditing(false);
      framed.current = false;
      setOv(await fetchMyOverview());
    } finally {
      setSaving(false);
    }
  }

  const followed = useMemo(() => ov?.followed ?? [], [ov]);
  const areaBox = useCallback(
    (name: string) => places.find((p) => p.type === "area" && p.name === name)?.bbox ?? null,
    [places],
  );
  const focusOn = (f: Focus) => setFocus({ ...f, key: Date.now() });

  // Frame the followed areas once they and the place index are loaded.
  useEffect(() => {
    if (framed.current || !places.length || !followed.length) return;
    const box = unionBox(followed.map(areaBox).filter((b): b is Place["bbox"] => !!b));
    if (box) {
      framed.current = true;
      setFocus({ bbox: box, key: Date.now() });
    }
  }, [places, followed, areaBox]);

  const start = end - windowHours * 3_600_000;
  const shown = useMemo(
    () => detections.filter((d) => {
      const ts = Date.parse(d.time_utc);
      return ts >= start && ts <= cursor;
    }),
    [detections, start, cursor],
  );

  const withFire = ov?.areas.filter((a) => (a.fires_today ?? 0) > 0) ?? [];
  const firesInAreas = ov?.areas.reduce((s, a) => s + (a.fires_today ?? 0), 0) ?? 0;
  const status = !ov ? null : followed.length === 0 ? "no_areas" : ov.status;
  const day = ov?.latest_date ? formatDay(ov.latest_date, lang, "long") : null;
  const hot = status === "fires_detected";
  const openEditor = () => { setDraft(followed); setEditing(true); };
  const scrollToMap = () => document.getElementById("map")?.scrollIntoView({ behavior: "smooth", block: "center" });

  const map = (
    <>
      <FireMap
        className="absolute inset-0"
        controlsClassName="bottom-24 right-3"
        detections={shown}
        now={cursor}
        layers={layers}
        onLayersChange={setLayers}
        riskCells={cells}
        wind={wind}
        focus={focus}
        selectedId={selected}
        onSelect={(d) => setSelected(d?.id ?? null)}
        here={here}
        padding={{ top: 60, bottom: 120, left: 30, right: 70 }}
      />
      <div className="hide-with-directions pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-2 rounded-full border border-edge bg-panel/90 px-3 py-1.5 text-[14px] text-text shadow-card backdrop-blur">
        <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-success" />
        {t(D.liveMap)}
        <span className="num text-muted">· {shown.length.toLocaleString("en-US")}</span>
      </div>
      <RiskKey className="hide-with-directions absolute left-3 top-14 z-20" />
      {end > 0 && (
        <div className="hide-with-directions absolute bottom-4 left-3 z-20 w-[min(400px,calc(100%-80px))]">
          <TimeSlider windowHours={windowHours} setWindowHours={setWindowHours} cursor={cursor} setCursor={setCursor}
            end={end} playing={playing} setPlaying={setPlaying} shown={shown.length} />
        </div>
      )}
    </>
  );

  return (
    <>
    <div className="mx-auto grid w-full max-w-[1500px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {me && !me.onboarded && available.length > 0 && (
        <Welcome
          available={available}
          initial={followed}
          onDone={async () => {
            await refresh();
            load();
          }}
        />
      )}

      <div className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
        {/* Status: one clear answer for the followed areas. Never "safe". */}
        <section
          aria-live="polite"
          className={`${CARD} relative overflow-hidden p-5 md:p-6`}
        >
          <div
            aria-hidden
            className={`pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl ${hot ? "bg-fire/25" : "bg-accent/15"}`}
          />
          <p className="relative flex items-center gap-2 text-sm text-muted">
            <Sparkles aria-hidden className="h-4 w-4 text-accent" />
            {t(D.hello)}{me?.name ? `, ${me.name}` : ""} · {t(U.myAreas)}
          </p>
          {failed ? (
            <p className="relative mt-3 text-xl text-text">{t(S.serverDown)}</p>
          ) : !status ? (
            <div className="mt-4 space-y-3">
              <div className="h-10 w-2/3 animate-pulse rounded-lg bg-raised" />
              <div className="grid grid-cols-3 gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-raised" />)}</div>
            </div>
          ) : (
            <motion.div className="relative" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.page, ease: EASE }}>
              <h1 className="mt-3 flex items-center gap-3 text-3xl font-semibold tracking-tight text-text md:text-4xl">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${hot ? "bg-fire/15 text-fire" : "bg-raised text-muted"}`}>
                  {hot ? <Flame aria-hidden className="h-7 w-7" /> : <CircleDashed aria-hidden className="h-7 w-7" />}
                </span>
                {hot ? t(U.statusFires) : status === "no_fires_detected" ? t(U.statusNone) : status === "no_data" ? t(U.statusNoData) : t(U.statusNoAreas)}
              </h1>

              {hot && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {withFire.map((a) => (
                    <button
                      key={a.name}
                      type="button"
                      onClick={() => { const b = areaBox(a.name); if (b) { focusOn({ bbox: b }); scrollToMap(); } }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-fire/40 bg-fire/10 px-3 py-1 text-sm text-text transition hover:border-fire"
                    >
                      <Flame aria-hidden className="h-3.5 w-3.5 text-fire" />
                      {a.name}
                      <span className="num text-fire">{a.fires_today}</span>
                    </button>
                  ))}
                </div>
              )}

              {status === "no_areas" && (
                <button type="button" onClick={openEditor} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-5 font-medium text-on-accent transition hover:brightness-110">
                  <MapPinned aria-hidden className="h-4 w-4" /> {t(U.follow)}
                </button>
              )}

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatTile icon={MapPinned} label={t(D.following)} value={followed.length} />
                <StatTile icon={Flame} tone={firesInAreas ? "fire" : "muted"} label={t(D.firesInAreas)} value={<RollingNumber value={firesInAreas} />} />
                <StatTile
                  icon={BellRing}
                  tone={ov?.new_since_last_visit ? "fire" : "muted"}
                  label={t(D.newSinceShort)}
                  value={ov?.previous_visit === null ? "—" : <RollingNumber value={ov?.new_since_last_visit ?? 0} />}
                />
              </div>

              <p className="mt-4 text-sm text-muted">
                {day && <>{t(U.nasaDay)} <span className="text-text">{day}</span> · </>}
                {t(U.lastUpdate)}: <span className="num text-text">{utc(ov?.last_import_finished_at ?? null) ?? "—"}</span>
                {ov?.stale && <span className="ml-1 text-warn">· {t(S.oldData)}</span>}
              </p>
              {ov?.previous_visit === null && <p className="mt-1 text-[14px] text-muted">{t(U.firstVisit)}</p>}
              {(status === "no_fires_detected" || hot) && (
                <p className="mt-3 flex gap-2 rounded-lg bg-raised/60 px-3 py-2 text-[14px] text-muted">
                  <ShieldAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" /> {t(U.missNote)}
                </p>
              )}
            </motion.div>
          )}
        </section>

        {/* Map on phones and tablets sits right under the status */}
        {wide === false && (
          <section id="map" className={`${CARD} relative h-[58vh] min-h-[380px] overflow-hidden`}>
            {map}
          </section>
        )}

        {/* Followed areas with a 7-day trend */}
        <section className={`${CARD} p-5 md:p-6`}>
          <CardTitle
            icon={MapPinned}
            action={
              <button type="button" onClick={openEditor}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-edge px-3 text-sm text-text transition hover:border-accent">
                <Pencil aria-hidden className="h-4 w-4" /> {followed.length ? t(U.editAreas) : t(U.follow)}
              </button>
            }
          >
            {t(U.myAreas)}
          </CardTitle>
          {ov && ov.areas.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {ov.areas.map((a) => {
                const fires = a.fires_today ?? 0;
                const box = areaBox(a.name);
                return (
                  <li key={a.name}>
                    <button
                      type="button"
                      disabled={!box}
                      onClick={() => { if (box) { focusOn({ bbox: box }); scrollToMap(); } }}
                      title={t(D.showOnMap)}
                      className="group flex w-full items-center gap-4 rounded-xl border border-edge bg-bg/40 px-4 py-3 text-left transition hover:border-accent/60 disabled:cursor-default"
                    >
                      <span aria-hidden className={`h-9 w-1 shrink-0 rounded-full ${fires > 0 ? "bg-fire" : "bg-edge"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-text">{a.name}</span>
                        <span className="text-sm text-muted">
                          {a.fires_today === null ? t(S.noDataDay) : <><span className={`num ${fires > 0 ? "text-fire" : "text-text"}`}>{num(a.fires_today)}</span> {t(U.firesToday)}</>}
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <Trend values={a.trend_7d} days={ov.days} />
                        <span className="text-[13px] text-faint">{t(U.trend7)}</span>
                      </span>
                      {box && <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-accent" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            ov && <p className="text-sm text-muted">{t(U.statusNoAreas)}</p>
          )}
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Is anything near me? (browser only) */}
          <section className={`${CARD} p-5`}>
            <CardTitle icon={LocateFixed}>{t(D.nearMeTitle)}</CardTitle>
            <NearMe
              cells={cells}
              date={cellDate}
              onHere={(h) => { setHere(h); if (h) { focusOn({ lat: h.lat, lon: h.lon, zoom: 9 }); scrollToMap(); } }}
            />
          </section>
          <div className={`${CARD} p-5`}>
            <ForecastHistory detections={cells.reduce((sum, cell) => sum + cell.detections, 0)} />
          </div>
        </div>

        {/* Safety steps */}
        <section className={`${CARD} p-5 md:p-6`}>
          <CardTitle icon={ShieldAlert}>{t(U.safetyTitle)}</CardTitle>
          <ol className="grid gap-2 sm:grid-cols-2">
            {SAFETY_STEPS.map((s, i) => (
              <li key={i} className="flex gap-3 rounded-xl bg-raised/50 p-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent font-mono text-sm font-semibold text-on-accent">{i + 1}</span>
                <span className="text-sm text-text">{t(s)}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Telegram: public channel + private chat with the bot */}
        {(ov?.telegram_channel_url || ov?.telegram_bot_url) ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {ov?.telegram_channel_url && (
              <a
                href={ov.telegram_channel_url}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center gap-4 rounded-card border border-accent/30 bg-gradient-to-r from-accent/15 via-panel to-panel p-5 shadow-card transition hover:border-accent"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-on-accent">
                  <Send aria-hidden className="h-5 w-5" />
                </span>
                <span className="flex-1">
                  <span className="block font-medium text-text">{t(U.telegram)}</span>
                  <span className="block text-sm text-muted">{t(U.telegramNote)}</span>
                </span>
                <ChevronRight aria-hidden className="h-5 w-5 text-muted transition group-hover:translate-x-0.5 group-hover:text-accent" />
              </a>
            )}
            {ov?.telegram_bot_url && (
              <a
                href={`${ov.telegram_bot_url}?start=dashboard`}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center gap-4 rounded-card border border-secondary/30 bg-gradient-to-r from-secondary/15 via-panel to-panel p-5 shadow-card transition hover:border-secondary"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-on-secondary">
                  <Bot aria-hidden className="h-5 w-5" />
                </span>
                <span className="flex-1">
                  <span className="block font-medium text-text">{t(LD.chatBot)}</span>
                  <span className="block text-sm text-muted">{t(D.botNote)}</span>
                </span>
                <ChevronRight aria-hidden className="h-5 w-5 text-muted transition group-hover:translate-x-0.5 group-hover:text-secondary" />
              </a>
            )}
          </div>
        ) : (
          <p className={`${CARD} flex items-center gap-3 p-5 text-sm text-muted`}>
            <Send aria-hidden className="h-5 w-5" /> {t(U.telegram)}: {t(U.telegramMissing)}
          </p>
        )}
      </div>

      {/* Desktop: map stays in view (header is h-16) */}
      <aside className="hidden p-6 pl-0 lg:block">
        <div className={`${CARD} sticky top-[88px] h-[calc(100dvh-112px)] overflow-hidden`}>{wide && map}</div>
      </aside>

      <AnimatePresence>
        {editing && (
          <motion.div className="fixed inset-0 z-50 grid place-items-end bg-bg/80 backdrop-blur-sm md:place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t(U.editAreas)}
              className="flex h-[80dvh] w-full max-w-lg flex-col rounded-t-2xl border border-edge bg-panel shadow-card md:h-[70dvh] md:rounded-2xl"
              initial={{ y: 40 }}
              animate={{ y: 0 }}
              exit={{ y: 40 }}
              transition={{ duration: DUR.panel, ease: EASE }}
            >
              <div className="flex items-center justify-between border-b border-edge px-4 py-3">
                <h2 className="font-semibold text-text">{t(U.editAreas)}</h2>
                <button type="button" onClick={() => setEditing(false)} aria-label={t(U.cancel)} className="grid h-11 w-11 place-items-center rounded-md text-muted" autoFocus>
                  <X aria-hidden className="h-5 w-5" />
                </button>
              </div>
              <div className="flex min-h-0 flex-1 flex-col p-4">
                <AreaPicker available={available} value={draft} onChange={setDraft} />
              </div>
              <div className="flex justify-end gap-2 border-t border-edge px-4 py-3">
                <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-lg px-4 text-sm text-muted hover:text-text">{t(U.cancel)}</button>
                <button type="button" disabled={saving} onClick={saveAreas} className="min-h-11 rounded-lg bg-accent px-5 text-sm font-medium text-on-accent disabled:opacity-60">{t(U.save)}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    <FireAnalytics />
    </>
  );
}
