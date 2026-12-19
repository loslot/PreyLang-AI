"use client";

import dynamic from "next/dynamic";
import { AnimatePresence } from "motion/react";
import { Download, Flame, LayoutGrid, Navigation, RotateCw, TriangleAlert } from "lucide-react";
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
import { TimeRiver, type RiverDay } from "@/components/manager/TimeRiver";
import type { MapPadding } from "@/components/manager/MapView";
import { ActivityFeed } from "./ActivityFeed";
import { OverviewCharts } from "./Charts";
import { IncidentDrawer } from "./IncidentDrawer";
import { BTN_OUTLINE, btn, PageHeader } from "./PageHeader";
import { StatusLine } from "./StatusLine";
import { Card, CardHeader, EmptyState } from "./ui";
import { RISK_MAP_COLORS } from "@/components/map/riskColors";
import { RISK } from "@/components/ui/Risk";
import { FireAnalytics } from "@/components/live/FireAnalytics";

// MapLibre loads only where the map is used.
const MapView = dynamic(() => import("@/components/manager/MapView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-raised" />,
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
    () => (mobile ? { top: 12, bottom: 12, left: 12, right: 12 } : { top: 72, bottom: 48, left: 24, right: 24 }),
    [mobile],
  );

  const stale = Boolean(status?.stale);

  return (
    <>
      <PageHeader icon={LayoutGrid} title={t(A.overview)} sub={t(A.subOverview)}>
        {list && list.total > 0 && (
          <a href={exportIncidentsUrl({ date_from: day ?? undefined, date_to: day ?? undefined })} className={BTN_OUTLINE} download>
            <Download aria-hidden className="h-[18px] w-[18px]" /> Excel
          </a>
        )}
      </PageHeader>

      {failed && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-text">
          <TriangleAlert aria-hidden className="h-4 w-4 text-warn" /> {t(S.serverDown)}
          <button type="button" onClick={loadTop} className={`${btn("default", "sm")} ml-auto`}>
            <RotateCw aria-hidden className="h-4 w-4" /> {t(S.tryAgain)}
          </button>
        </div>
      )}

      <StatusLine data={overview} stale={stale} />

      <Card className="mt-4 p-4">
        <CardHeader title={t({ km: "លទ្ធផលគំរូ XGBoost រដូវ ២០២៤", en: "Season 2024 XGBoost benchmark" })} sub={t({ km: "ការវាយតម្លៃលើរដូវដែលមិនបានប្រើហ្វឹកហាត់ · បង្គត់ ៣ ខ្ទង់", en: "Held-out evaluation · values rounded to three decimals" })} />
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          {[["Accuracy", "0.720"], ["Precision", "0.761"], ["Recall", "0.895"], ["F1", "0.823"], ["ROC-AUC", "0.726"], ["PR-AUC", "0.881"], ["Brier", "0.176"]].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-raised px-3 py-2">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="num text-lg font-semibold text-text">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">{t({ km: "XGBoost បានបន្ថែម ROC-AUC +0.226 និង PR-AUC +0.155 ធៀបនឹង baseline; ROC-AUC ស្មើ Random Forest ហើយ PR-AUC ខ្ពស់ជាង +0.001។ Brier 0.176 កំហុសប្រូបាប៊ីលីតេទាបជាង 12% ធៀបនឹង baseline 0.200។ ជ្រើសរើសដោយសារ regularization, ការគ្រប់គ្រងតម្លៃខ្វះ, ការដាក់ប្រើស្រាល និងការពន្យល់ SHAP / What-If។", en: "XGBoost: +0.226 ROC-AUC and +0.155 PR-AUC vs. baseline; ROC-AUC ties Random Forest and PR-AUC is +0.001. Brier 0.176 means 12% lower probability error than baseline 0.200. Selected for regularization, missing-value handling, lighter deployment, and SHAP / What-If explainability." })}</p>
      </Card>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_300px] wide:grid-cols-[300px_minmax(0,1fr)_290px]">
        {/* Map: full width on top below 1200px, centre column above */}
        <section className="relative order-first h-[46vh] min-h-[320px] overflow-hidden rounded-card border border-edge bg-raised shadow-card md:h-[440px] md:[grid-column:1/-1] wide:order-none wide:h-auto wide:min-h-[480px] wide:[grid-column:2/3] wide:[grid-row:1]">
          <MapView incidents={items} ranked={ranked} selectedId={selectedId} onSelect={setSelectedId} padding={padding} />
          <div className="pointer-events-none absolute left-4 top-4 rounded-2xl border border-edge bg-panel/95 px-4 py-2.5 shadow-card backdrop-blur">
            <p className="label-caps !text-[12px]">{day ? formatDay(day, lang, "long") : t(S.noData)}</p>
            <p className="text-[13px] font-semibold text-text">
              <span className="num">{list ? list.total : "—"}</span> {t(A.firesWord)}
            </p>
          </div>
          <div className="pointer-events-none absolute bottom-9 right-4 flex max-w-[calc(100%-2rem)] flex-wrap justify-end gap-x-3 gap-y-1 rounded-2xl border border-edge bg-panel/95 px-3.5 py-2 text-[13px] text-text shadow-card backdrop-blur sm:gap-4 sm:rounded-full sm:px-4">
            {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-white/80" style={{ background: RISK_MAP_COLORS[k] }} />
                {t(RISK[k].label)}
              </span>
            ))}
          </div>
        </section>

        {/* Go Here First */}
        <Card
          as="aside"
          id="go-here-first"
          className="flex max-h-[520px] min-h-[320px] min-w-0 flex-col overflow-hidden wide:[grid-column:1/2] wide:[grid-row:1]"
        >
          <CardHeader
            size="lg"
            icon={Navigation}
            title={t(S.goHereFirst)}
            sub={ranked ? t(S.rankedByPriority) : status && !status.model_loaded ? `${t(S.modelNotReady)} — ${t(A.goHereFirstSub)}` : t(A.question)}
          />
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
            {!list && !failed ? (
              <ListSkeleton />
            ) : !day ? (
              <EmptyState icon={Flame} title={t(S.noData)} />
            ) : items.length === 0 ? (
              <EmptyState icon={Flame} title={t(S.noFiresDay)} />
            ) : (
              <GoHereFirstList items={items} ranked={ranked} selectedId={selectedId} onSelect={setSelectedId} />
            )}
          </div>
        </Card>

        {/* Live activity */}
        <Card as="aside" className="flex max-h-[520px] min-h-[280px] min-w-0 flex-col overflow-hidden wide:[grid-column:3/4] wide:[grid-row:1]">
          <ActivityFeed items={activity} onOpenIncident={(id) => items.some((i) => i.id === id) && setSelectedId(id)} />
        </Card>
      </div>

      {/* 7-day time river */}
      {river.length > 0 && (
        <Card className="mt-8">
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
        </Card>
      )}

      <OverviewCharts data={overview} />
      <FireAnalytics bare />

      <AnimatePresence>
        {selected && (
          <IncidentDrawer key="drawer" incident={selected} ranked={ranked} place={null} onClose={() => setSelectedId(null)} onChanged={replace} />
        )}
      </AnimatePresence>
    </>
  );
}
