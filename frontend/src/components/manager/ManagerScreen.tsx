"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import { CloudOff, RotateCw, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchIncidentDates,
  fetchIncidents,
  fetchStatus,
  type DateCount,
  type IncidentListResponse,
  type StatusResponse,
} from "@/lib/api";
import { DUR, EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { TopBar } from "@/components/ui/TopBar";
import { GoHereFirstList, ListSkeleton } from "./GoHereFirst";
import { IncidentPanel } from "./IncidentPanel";
import { TimeRiver, type RiverDay } from "./TimeRiver";
import type { MapPadding } from "./MapView";

// The map (MapLibre, ~250 kB gz) loads only on this screen, after the list.
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-night" />,
});

const LIST_W = 380;
const PANEL_W = 400;
const RIVER_H = 92;
const PLAY_STEP_MS = 1600;

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    setMobile(mq.matches);
    const on = (e: MediaQueryListEvent) => setMobile(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return mobile;
}

function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

type Load = "loading" | "ready" | "error";

export default function ManagerScreen() {
  const { t, lang } = usePrefs();
  const mobile = useIsMobile();
  const online = useOnline();

  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [dates, setDates] = useState<DateCount[]>([]);
  const [boot, setBoot] = useState<Load>("loading");
  const [day, setDay] = useState<string | null>(null);
  const [list, setList] = useState<IncidentListResponse | null>(null);
  const [listState, setListState] = useState<Load>("loading");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const loadBoot = useCallback(async () => {
    setBoot("loading");
    try {
      const [st, ds] = await Promise.all([fetchStatus(), fetchIncidentDates(7)]);
      setStatus(st);
      setDates(ds);
      setDay((cur) => cur ?? st.latest_data_date ?? ds[0]?.date ?? null);
      setBoot("ready");
    } catch {
      setBoot("error");
    }
  }, []);

  useEffect(() => {
    loadBoot();
  }, [loadBoot]);

  useEffect(() => {
    if (!day) return;
    const ctrl = new AbortController();
    setListState("loading");
    fetchIncidents(day, ctrl.signal)
      .then((res) => {
        setList(res);
        setListState("ready");
      })
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setListState("error");
      });
    return () => ctrl.abort();
  }, [day, reloadKey]);

  // Rank only when the model is ready and gave scores; otherwise newest first, no rank.
  const ranked = Boolean(status?.model_loaded && list?.items.some((i) => i.max_score !== null));
  const items = useMemo(() => {
    if (!list) return [];
    if (ranked) return list.items;
    return [...list.items].sort((a, b) => b.last_time_utc.localeCompare(a.last_time_utc));
  }, [list, ranked]);

  const river: RiverDay[] = useMemo(() => {
    const latest = status?.latest_data_date;
    if (!latest) return [];
    const byDate = new Map(dates.map((d) => [d.date, d.incidents]));
    return Array.from({ length: 7 }, (_, k) => {
      const date = addDays(latest, k - 6);
      return { date, incidents: byDate.has(date) ? byDate.get(date)! : null };
    });
  }, [dates, status?.latest_data_date]);

  const selectDay = useCallback((d: string) => {
    setSelectedId(null);
    setDay(d);
  }, []);

  // Play through the days; pauses when the tab is hidden.
  useEffect(() => {
    if (!playing) return;
    const days = river.filter((d) => d.incidents !== null).map((d) => d.date);
    if (days.length < 2) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setSelectedId(null);
      setDay((cur) => days[(days.indexOf(cur ?? "") + 1) % days.length]);
    }, PLAY_STEP_MS);
    return () => window.clearInterval(id);
  }, [playing, river]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  const padding: MapPadding = useMemo(
    () =>
      mobile
        ? { top: 8, bottom: 8, left: 8, right: 8 }
        : { top: 24, bottom: RIVER_H + 24, left: LIST_W + 24, right: (selected ? PANEL_W : 0) + 24 },
    [mobile, selected],
  );

  const dayLabel = day ? formatDay(day, lang, "long") : "";

  return (
    <motion.div
      className="fixed inset-0 flex flex-col bg-night"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: DUR.page, ease: EASE }}
    >
      <a
        href="#go-here-first"
        className="sr-only z-50 rounded-md bg-signal px-3 py-2 text-night focus:not-sr-only focus:absolute focus:left-3 focus:top-3"
      >
        {t(S.skipToList)}
      </a>
      <TopBar>
        {status?.latest_detection_utc && (
          <p className="hidden truncate text-sm text-moss lg:block">
            {t(S.latestNasa)}: <span className="font-mono text-mist">{status.latest_detection_utc}</span>
          </p>
        )}
      </TopBar>

      {!online && (
        <p role="status" className="flex items-center gap-2 border-b border-line bg-canopy px-4 py-2 text-sm text-mist">
          <CloudOff aria-hidden className="h-4 w-4" /> {t(S.offline)}
        </p>
      )}

      <main className="relative flex min-h-0 flex-1 flex-col md:block">
        {/* Map: edge to edge on desktop; top third on phones */}
        <section className="relative order-1 h-[34vh] shrink-0 md:absolute md:inset-0 md:h-auto">
          <MapView incidents={items} ranked={ranked} selectedId={selectedId} onSelect={setSelectedId} padding={padding} />
        </section>

        {/* Go Here First */}
        <aside
          id="go-here-first"
          tabIndex={-1}
          className="order-3 flex min-h-0 flex-1 flex-col bg-canopy md:absolute md:left-0 md:top-0 md:z-10 md:w-[380px] md:border-r md:border-line"
          style={mobile ? undefined : { bottom: RIVER_H }}
        >
          <header className="border-b border-line px-4 pb-3 pt-3">
            <h1 className="text-xl font-semibold text-mist">{t(S.goHereFirst)}</h1>
            {day && (
              <p className="text-sm text-moss">
                {dayLabel}
                {list && listState === "ready" && (
                  <>
                    {" · "}
                    <span className="font-mono text-mist">{list.total}</span> {t(S.incidents)}
                  </>
                )}
              </p>
            )}
            {status && !status.model_loaded ? (
              <p className="mt-2 flex items-start gap-2 rounded-md border border-line bg-night px-3 py-2 text-sm text-mist">
                <TriangleAlert aria-hidden className="mt-1 h-4 w-4 shrink-0 text-moss" />
                {t(S.modelNotReady)}
              </p>
            ) : (
              ranked && <p className="text-sm text-moss">{t(S.rankedByPriority)}</p>
            )}
            {status?.stale && status.last_successful_import?.finished_at && (
              <p className="mt-2 rounded-md border border-line bg-night px-3 py-2 text-sm text-mist">
                {t(S.oldData)} · {t(S.lastUpdate)}:{" "}
                <span className="font-mono">
                  {status.last_successful_import.finished_at.slice(0, 16).replace("T", " ")} UTC
                </span>
              </p>
            )}
            {status?.latest_detection_utc && (
              <p className="mt-1 text-sm text-moss lg:hidden">
                {t(S.latestNasa)}: <span className="font-mono">{status.latest_detection_utc}</span>
              </p>
            )}
          </header>

          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto pt-2">
            {boot === "error" || listState === "error" ? (
              <div role="alert" className="flex flex-col items-start gap-3 px-4 py-6">
                <p className="text-mist">{t(S.serverDown)}</p>
                <button
                  type="button"
                  onClick={() => (boot === "error" ? loadBoot() : setReloadKey((k) => k + 1))}
                  className="surface inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 text-mist"
                >
                  <RotateCw aria-hidden className="h-4 w-4" /> {t(S.tryAgain)}
                </button>
              </div>
            ) : boot === "loading" || (listState === "loading" && !list) ? (
              <>
                <p className="sr-only" role="status">
                  {t(S.loading)}
                </p>
                <ListSkeleton />
              </>
            ) : !day ? (
              <p className="px-4 py-6 text-mist">{t(S.noData)}</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-mist">{t(S.noFiresDay)}</p>
            ) : (
              <GoHereFirstList items={items} ranked={ranked} selectedId={selectedId} onSelect={setSelectedId} />
            )}
          </div>
        </aside>

        {/* 7-day time river */}
        {river.length > 0 && (
          <div className="order-2 md:absolute md:inset-x-0 md:bottom-0 md:z-10">
            <TimeRiver
              days={river}
              selected={day}
              onSelect={selectDay}
              playing={playing}
              onTogglePlay={() => setPlaying((p) => !p)}
            />
          </div>
        )}

        <AnimatePresence>
          {selected && (
            <IncidentPanel
              key="panel"
              incident={selected}
              ranked={ranked}
              mobile={mobile}
              onClose={() => setSelectedId(null)}
            />
          )}
        </AnimatePresence>
      </main>
    </motion.div>
  );
}
