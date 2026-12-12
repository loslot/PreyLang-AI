"use client";

import dynamic from "next/dynamic";
import { AnimatePresence } from "motion/react";
import { Download, RotateCw, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  exportIncidentsUrl,
  fetchActivity,
  fetchAdminOverview,
  fetchIncidents,
  fetchStatus,
  type ActivityItem,
  type AdminOverview,
  type Incident,
  type IncidentListResponse,
  type StatusResponse,
} from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { GoHereFirstList, ListSkeleton } from "@/components/manager/GoHereFirst";
import { IncidentPanel } from "@/components/manager/IncidentPanel";
import { TimeRiver, type RiverDay } from "@/components/manager/TimeRiver";
import type { MapPadding } from "@/components/manager/MapView";
import { ActivityFeed } from "./ActivityFeed";
import { OverviewCharts } from "./Charts";
import { StatusLine } from "./StatusLine";
import { Workflow } from "./Workflow";
import { FireAnalytics } from "@/components/live/FireAnalytics";

// MapLibre loads only where the map is used.
const MapView = dynamic(() => import("@/components/manager/MapView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-bg" />,
});

const PLAY_STEP_MS = 1600;
const REFRESH_MS = 60_000;

function useMedia(q: string): boolean {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(q);
    setM(mq.matches);
    const on = (e: MediaQueryListEvent) => setM(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

export default function Overview() {
  const { t, lang } = usePrefs();
  const mobile = useMedia("(max-width: 767px)");
  const wide = useMedia("(min-width: 1024px)");

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [activity, setActivity] = useState<ActivityItem[] | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [list, setList] = useState<IncidentListResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [tick, setTick] = useState(0);

  // Top line, freshness and live activity; refreshed every minute while the tab is visible.
  const loadTop = useCallback(async () => {
    try {
      const [ov, st, act] = await Promise.all([fetchAdminOverview(7), fetchStatus(), fetchActivity(30)]);
      setOverview(ov);
      setStatus(st);
      setActivity(act);
      setDay((cur) => cur ?? ov.latest_date);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    loadTop();
    const id = window.setInterval(() => {
      if (!document.hidden) {
        loadTop();
        setTick((n) => n + 1);
      }
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadTop]);

  useEffect(() => {
    if (!day) return;
    const ctrl = new AbortController();
    fetchIncidents(day, ctrl.signal)
      .then(setList)
      .catch((e) => (e as Error).name !== "AbortError" && setFailed(true));
    return () => ctrl.abort();
  }, [day, tick]);

  const ranked = Boolean(status?.model_loaded && list?.items.some((i) => i.max_score !== null));
  const items = useMemo(() => {
    if (!list) return [];
    if (ranked) return list.items;
    // No model -> no score and no rank: newest first.
    return [...list.items].sort((a, b) => b.last_time_utc.localeCompare(a.last_time_utc));
  }, [list, ranked]);

  const river: RiverDay[] = useMemo(
    () => (overview?.fires_per_day ?? []).map((d) => ({ date: d.date, incidents: d.fires })),
    [overview],
  );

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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelectedId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const replace = useCallback((updated: Incident) => {
    setList((l) => (l ? { ...l, items: l.items.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)) } : l));
    loadTop();
  }, [loadTop]);

  const padding: MapPadding = useMemo(
    () =>
      mobile
        ? { top: 12, bottom: 12, left: 12, right: 12 }
        : { top: 24, bottom: 24, left: 24, right: (selected ? (wide ? 120 : 420) : 0) + 24 },
    [mobile, wide, selected],
  );

  const stale = Boolean(status?.stale);

  return (
    <div className="flex flex-col">
      <div className="flex flex-col lg:h-[calc(100dvh-56px)] lg:min-h-[680px]">
      <StatusLine data={overview} stale={stale} />

      {failed && (
        <div role="alert" className="flex items-center gap-3 border-b border-edge bg-panel px-4 py-2 text-sm text-text">
          <TriangleAlert aria-hidden className="h-4 w-4 text-[#FB923C]" /> {t(S.serverDown)}
          <button type="button" onClick={loadTop} className="surface ml-auto inline-flex min-h-9 items-center gap-2 rounded-md border border-edge px-3">
            <RotateCw aria-hidden className="h-4 w-4" /> {t(S.tryAgain)}
          </button>
        </div>
      )}

      <div
        className="relative grid grid-cols-1 md:grid-cols-[320px_minmax(0,1fr)] md:grid-rows-[560px_360px_auto] lg:min-h-0 lg:flex-1 lg:grid-cols-[340px_minmax(0,1fr)_300px] lg:grid-rows-[minmax(0,1fr)_auto]"
      >
        {/* Center: large live map */}
        <section className="relative order-1 h-[46vh] min-h-[300px] md:order-2 md:col-start-2 md:row-start-1 md:h-auto">
          <MapView incidents={items} ranked={ranked} selectedId={selectedId} onSelect={setSelectedId} padding={padding} />
          <div className="pointer-events-none absolute left-3 top-3 rounded-md border border-edge bg-bg/85 px-3 py-2">
            <p className="label-caps">{day ? formatDay(day, lang, "long") : t(S.noData)}</p>
            <p className="text-sm text-text">
              <span className="font-mono">{list ? list.total : "—"}</span> {t(S.incidents)}
            </p>
          </div>
        </section>

        {/* Left: Go Here First */}
        <aside
          id="go-here-first"
          className="order-3 flex min-h-[320px] flex-col border-edge bg-panel md:order-1 md:row-span-2 md:row-start-1 md:min-h-0 md:border-r lg:row-span-1"
        >
          <header className="flex items-start justify-between gap-2 border-b border-edge px-4 py-3">
            <div>
              <h1 className="text-lg font-semibold text-text">{t(S.goHereFirst)}</h1>
              <p className="text-[13px] text-muted">{ranked ? t(S.rankedByPriority) : status && !status.model_loaded ? t(S.modelNotReady) : t(A.question)}</p>
            </div>
            {list && list.total > 0 && (
              <a
                href={exportIncidentsUrl({ date_from: day ?? undefined, date_to: day ?? undefined })}
                className="surface inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-edge px-2.5 text-[13px] text-text"
                download
              >
                <Download aria-hidden className="h-3.5 w-3.5" /> Excel
              </a>
            )}
          </header>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto pt-2 md:max-h-none">
            {!list && !failed ? (
              <ListSkeleton />
            ) : !day ? (
              <p className="px-4 py-6 text-text">{t(S.noData)}</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-text">{t(S.noFiresDay)}</p>
            ) : (
              <GoHereFirstList items={items} ranked={ranked} selectedId={selectedId} onSelect={setSelectedId} />
            )}
          </div>
        </aside>

        {/* Right: live activity */}
        <aside className="order-4 flex max-h-[420px] min-h-[240px] flex-col border-t border-edge bg-panel md:col-start-2 md:row-start-2 md:max-h-none md:min-h-0 lg:col-start-3 lg:row-start-1 lg:border-l lg:border-t-0">
          <ActivityFeed items={activity} onOpenIncident={(id) => items.some((i) => i.id === id) && setSelectedId(id)} />
        </aside>

        <AnimatePresence>
          {selected && (
            <IncidentPanel
              key="panel"
              incident={selected}
              ranked={ranked}
              mobile={mobile}
              onClose={() => setSelectedId(null)}
              className="fixed inset-x-0 bottom-16 top-[18vh] z-30 rounded-t-xl md:absolute md:inset-x-auto md:bottom-[92px] md:right-0 md:top-0 md:z-20 md:w-[420px] md:rounded-none"
              actions={<Workflow incident={selected} onChanged={replace} />}
            />
          )}
        </AnimatePresence>

        {/* 7-day time bar */}
        {river.length > 0 && (
          <div className="order-2 md:order-5 md:col-span-full md:row-start-3 lg:row-start-2">
            <TimeRiver
              days={river}
              selected={day}
              onSelect={(d) => {
                setSelectedId(null);
                setDay(d);
              }}
              playing={playing}
              onTogglePlay={() => setPlaying((p) => !p)}
            />
          </div>
        )}
      </div>
      </div>

      <OverviewCharts data={overview} />
      <FireAnalytics />
    </div>
  );
}
