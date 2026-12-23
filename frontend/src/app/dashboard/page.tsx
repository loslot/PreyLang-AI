"use client";

import { num } from "@/lib/format";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import {
  Bot,
  ChevronRight,
  CircleDashed,
  Flame,
  LocateFixed,
  MapPinned,
  Pencil,
  Phone,
  Send,
  ShieldAlert,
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
import { cambodiaTime } from "@/lib/time";
import { SAFETY_STEPS, U } from "@/lib/userStrings";
import { LD } from "@/lib/publicStrings";
import { Reveal } from "@/components/ui/Reveal";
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
  areasWithFires: { km: "តំបន់មានភ្លើង", en: "Areas with fires" },
  call: { km: "ទូរស័ព្ទ ១១៨", en: "Call 118" },
  showOnMap: { km: "បង្ហាញលើផែនទី", en: "Show on map" },
  liveMap: { km: "ផែនទីភ្លើងផ្ទាល់", en: "Live fire map" },
  botNote: { km: "សួរ Bot អំពីភ្លើងក្នុងតំបន់របស់អ្នក", en: "Ask the bot about fires in your area" },
  nearMeTitle: { km: "នៅជិតខ្ញុំ", en: "Near me" },
};

function unionBox(boxes: Place["bbox"][]): Place["bbox"] | null {
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
}

/** One number in the status strip. The label wraps instead of being cut off. */
function Stat({ label, value, hot = false }: { label: string; value: React.ReactNode; hot?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end gap-1 px-3 first:pl-0 last:pr-0 sm:px-5">
      <dt className="text-[13px] leading-snug text-muted">{label}</dt>
      <dd className={`num flex h-8 items-center text-2xl font-semibold leading-none ${hot ? "text-fire" : "text-text"}`}>{value}</dd>
    </div>
  );
}

function LinkCard({ href, icon: Icon, title, note }: { href: string; icon: LucideIcon; title: string; note: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`${CARD} group flex flex-1 items-center gap-4 p-5 transition-colors hover:border-accent/60`}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-text">{title}</span>
        <span className="block text-sm text-muted">{note}</span>
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-accent" />
    </a>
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
  // Areas with fires first; the rest keep their order.
  const areas = [...(ov?.areas ?? [])].sort((a, b) => (b.fires_today ?? 0) - (a.fires_today ?? 0));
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
        <Reveal distance={24}>
          <section
            aria-live="polite"
            className={`${CARD} p-5 md:p-6`}
          >
            <p className="text-sm text-muted">{t(D.hello)}{me?.name ? `, ${me.name}` : ""}</p>
            {failed ? (
              <p className="mt-3 text-xl text-text">{t(S.serverDown)}</p>
            ) : !status ? (
              <div className="mt-4 space-y-3">
                <div className="h-10 w-2/3 animate-pulse rounded-lg bg-raised" />
                <div className="grid grid-cols-3 gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-raised" />)}</div>
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.page, ease: EASE }}>
                <div className="mt-3 flex items-center gap-4">
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${hot ? "bg-fire/15 text-fire" : "bg-raised text-muted"}`}>
                    {hot ? <Flame aria-hidden className="h-6 w-6" /> : <CircleDashed aria-hidden className="h-6 w-6" />}
                  </span>
                  <div className="min-w-0">
                    <h1 className="text-2xl font-semibold leading-tight tracking-tight text-text md:text-3xl">
                      {hot ? t(U.statusFires) : status === "no_fires_detected" ? t(U.statusNone) : status === "no_data" ? t(U.statusNoData) : t(U.statusNoAreas)}
                    </h1>
                    {hot && (
                      <p className="mt-0.5 text-sm text-muted">
                        {t(D.areasWithFires)}: <span className="num text-text">{withFire.length} / {followed.length}</span>
                      </p>
                    )}
                  </div>
                </div>

                {status === "no_areas" && (
                  <button type="button" onClick={openEditor} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-5 font-medium text-on-accent transition hover:brightness-110">
                    <MapPinned aria-hidden className="h-4 w-4" /> {t(U.follow)}
                  </button>
                )}

                {followed.length > 0 && (
                  <dl className="mt-5 grid grid-cols-3 divide-x divide-edge border-y border-edge py-4">
                    <Stat label={t(D.firesInAreas)} hot={firesInAreas > 0} value={status === "no_data" ? "—" : <RollingNumber value={firesInAreas} />} />
                    <Stat
                      label={t(D.newSinceShort)}
                      hot={!!ov?.new_since_last_visit}
                      value={ov?.previous_visit === null ? "—" : <RollingNumber value={ov?.new_since_last_visit ?? 0} />}
                    />
                    <Stat label={t(D.following)} value={followed.length} />
                  </dl>
                )}

                <p className="mt-4 text-sm text-muted">
                  {day && <>{t(U.nasaDay)} <span className="text-text">{day}</span> · </>}
                  {t(U.lastUpdate)}: <span className="num text-text">{ov?.last_import_finished_at ? `${cambodiaTime(ov.last_import_finished_at, lang)} ICT` : "—"}</span>
                  {ov?.stale && <span className="ml-1 text-warn">· {t(S.oldData)}</span>}
                </p>
                {ov?.previous_visit === null && <p className="mt-1 text-[14px] text-muted">{t(U.firstVisit)}</p>}
                {(status === "no_fires_detected" || hot) && (
                  <p className="mt-2 flex gap-2 text-[14px] text-muted">
                    <ShieldAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" /> {t(U.missNote)}
                  </p>
                )}
              </motion.div>
            )}
          </section>
        </Reveal>

        {/* Map on phones and tablets sits right under the status */}
        {wide === false && (
          <section id="map" className={`${CARD} relative h-[58vh] min-h-[380px] overflow-hidden`}>
            {map}
          </section>
        )}

        {/* Followed areas with a 7-day trend */}
        <Reveal distance={24} delay={0.08}>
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
              <ul className="-mx-3 divide-y divide-edge border-t border-edge">
                {areas.map((a) => {
                  const fires = a.fires_today ?? 0;
                  const box = areaBox(a.name);
                  return (
                    <li key={a.name}>
                      <button
                        type="button"
                        disabled={!box}
                        onClick={() => { if (box) { focusOn({ bbox: box }); scrollToMap(); } }}
                        title={t(D.showOnMap)}
                        className="group flex w-full items-center gap-3 px-3 py-3.5 text-left transition-colors enabled:hover:bg-raised/50 disabled:cursor-default"
                      >
                        <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${fires > 0 ? "bg-fire" : "bg-edge"}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium leading-snug text-text">{a.name}</span>
                          <span className="text-sm text-muted">
                            {a.fires_today === null ? t(S.noDataDay) : <><span className={`num ${fires > 0 ? "text-fire" : "text-text"}`}>{num(a.fires_today)}</span> {t(U.firesToday)}</>}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <Trend values={a.trend_7d} days={ov.days} />
                          <span className="text-[13px] text-faint">{t(U.trend7)}</span>
                        </span>
                        <ChevronRight aria-hidden className={`h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-accent ${box ? "" : "invisible"}`} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              ov && <p className="text-sm text-muted">{t(U.statusNoAreas)}</p>
            )}
          </section>
        </Reveal>

        {/* Is anything near me? (browser only) */}
        <Reveal distance={24} delay={0.08}>
          <section className={`${CARD} p-5 md:p-6`}>
            <CardTitle icon={LocateFixed}>{t(D.nearMeTitle)}</CardTitle>
            <NearMe
              cells={cells}
              date={cellDate}
              onHere={(h) => { setHere(h); if (h) { focusOn({ lat: h.lat, lon: h.lon, zoom: 9 }); scrollToMap(); } }}
            />
          </section>
        </Reveal>
      </div>

      {/* Desktop: map stays in view (header is h-16) */}
      <aside className="hidden p-6 pl-0 lg:block">
        <div className={`${CARD} sticky top-[88px] h-[calc(100dvh-112px)] overflow-hidden`}>{wide && map}</div>
      </aside>

      {/* Full width below the map: what to do, then forecast and Telegram */}
      <div className="flex min-w-0 flex-col gap-4 px-4 pb-6 md:px-6 lg:col-span-2">
        <Reveal distance={24}>
          <section className={`${CARD} p-5 md:p-6`}>
            <CardTitle
              icon={ShieldAlert}
              action={
                <a href="tel:118" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-on-accent transition hover:brightness-110">
                  <Phone aria-hidden className="h-4 w-4" /> {t(D.call)}
                </a>
              }
            >
              {t(U.safetyTitle)}
            </CardTitle>
            <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-5">
              {SAFETY_STEPS.map((s, i) => (
                <li key={i} className="flex gap-3 lg:flex-col lg:gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/15 font-mono text-sm font-semibold text-accent">{i + 1}</span>
                  <span className="text-sm text-text">{t(s)}</span>
                </li>
              ))}
            </ol>
          </section>
        </Reveal>

        <Reveal stagger={0.1} distance={24} className="grid gap-4 lg:grid-cols-2">
          <div className={`${CARD} p-5 md:p-6`}>
            <ForecastHistory detections={cells.reduce((sum, cell) => sum + cell.detections, 0)} />
          </div>
          {/* Telegram: public channel + private chat with the bot */}
          <div className="flex flex-col gap-4">
            {ov?.telegram_channel_url && <LinkCard href={ov.telegram_channel_url} icon={Send} title={t(U.telegram)} note={t(U.telegramNote)} />}
            {ov?.telegram_bot_url && <LinkCard href={`${ov.telegram_bot_url}?start=dashboard`} icon={Bot} title={t(LD.chatBot)} note={t(D.botNote)} />}
            {!ov?.telegram_channel_url && !ov?.telegram_bot_url && (
              <p className={`${CARD} flex items-center gap-3 p-5 text-sm text-muted`}>
                <Send aria-hidden className="h-5 w-5" /> {t(U.telegram)}: {t(U.telegramMissing)}
              </p>
            )}
          </div>
        </Reveal>
      </div>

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
