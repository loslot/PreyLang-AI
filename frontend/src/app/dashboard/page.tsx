"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import { CircleDashed, Flame, Pencil, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchMyAreas,
  fetchMyOverview,
  fetchPublicCells,
  markSeen,
  saveMyAreas,
  type FireCell,
  type MyOverview,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { DUR, EASE, formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { SAFETY_STEPS, U } from "@/lib/userStrings";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { FireAnalytics } from "@/components/live/FireAnalytics";
import { AreaPicker } from "@/components/user/AreaPicker";
import { NearMe } from "@/components/user/NearMe";
import { Trend } from "@/components/user/Trend";
import { Welcome } from "@/components/user/Welcome";
import { ForecastHistory } from "@/components/user/ForecastHistory";

const CellMap = dynamic(() => import("@/components/map/CellMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-panel" />,
});

function utc(iso: string | null): string | null {
  return iso ? `${iso.slice(0, 16).replace("T", " ")} UTC` : null;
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
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const seen = useRef(false);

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

  useEffect(() => {
    load();
  }, [load]);

  async function saveAreas() {
    setSaving(true);
    try {
      await saveMyAreas(draft);
      setEditing(false);
      setOv(await fetchMyOverview());
    } finally {
      setSaving(false);
    }
  }

  const followed = ov?.followed ?? [];
  const withFire = ov?.areas.filter((a) => (a.fires_today ?? 0) > 0) ?? [];
  const status = !ov ? null : followed.length === 0 ? "no_areas" : ov.status;
  const day = ov?.latest_date ? formatDay(ov.latest_date, lang, "long") : null;

  return (
    <>
    <div className="mx-auto grid w-full max-w-[1400px] gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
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

      <div className="flex min-w-0 flex-col">
        {/* One large status for followed areas. Never "safe". */}
        <section aria-live="polite" className="border-b border-edge px-5 py-8 md:px-8 md:py-10">
          <p className="label-caps">{t(U.myAreas)}</p>
          {failed ? (
            <p className="mt-2 text-xl text-text">{t(S.serverDown)}</p>
          ) : !status ? (
            <div className="mt-3 h-10 w-2/3 rounded bg-raised" />
          ) : (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.page, ease: EASE }}>
              <h1 className="mt-2 flex items-center gap-3 text-3xl font-semibold text-text md:text-4xl">
                {status === "fires_detected" ? (
                  <Flame aria-hidden className="h-8 w-8 shrink-0 text-[#F97316]" />
                ) : (
                  <CircleDashed aria-hidden className="h-8 w-8 shrink-0 text-muted" />
                )}
                {status === "fires_detected" ? t(U.statusFires) : status === "no_fires_detected" ? t(U.statusNone) : status === "no_data" ? t(U.statusNoData) : t(U.statusNoAreas)}
              </h1>
              {status === "fires_detected" && (
                <p className="mt-2 text-text">
                  <span className="font-mono text-lg">{withFire.length}</span> {t(U.areasWithFire)}: {withFire.map((a) => a.name).join(", ")}
                </p>
              )}
              {status === "no_areas" && (
                <button type="button" onClick={() => { setDraft(followed); setEditing(true); }} className="surface mt-4 inline-flex min-h-12 items-center gap-2 rounded-md bg-accent px-5 font-medium text-bg">
                  {t(U.follow)}
                </button>
              )}
              <p className="mt-3 text-sm text-muted">
                {day && <>{t(U.nasaDay)} <span className="text-text">{day}</span> · </>}
                {t(U.lastUpdate)}: <span className="font-mono text-text">{utc(ov?.last_import_finished_at ?? null) ?? "—"}</span>
                {ov?.stale && <span className="ml-1 text-[#FB923C]">· {t(S.oldData)}</span>}
              </p>
              {(status === "no_fires_detected" || status === "fires_detected") && <p className="mt-2 text-[13px] text-muted">{t(U.missNote)}</p>}
            </motion.div>
          )}
        </section>

        {/* Map on phones sits right under the status */}
        <section id="map" className="relative h-[46vh] min-h-[300px] border-b border-edge lg:hidden">
          <CellMap cells={cells} followed={followed} here={here} className="absolute inset-0" />
        </section>

        {/* Followed areas with a 7-day trend */}
        <section className="border-b border-edge px-5 py-6 md:px-8 md:py-7">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-text">{t(U.myAreas)}</h2>
            <button
              type="button"
              onClick={() => { setDraft(followed); setEditing(true); }}
              className="surface inline-flex min-h-10 items-center gap-2 rounded-md border border-edge px-3 text-sm text-text"
            >
              <Pencil aria-hidden className="h-4 w-4" /> {followed.length ? t(U.editAreas) : t(U.follow)}
            </button>
          </div>
          {ov && ov.areas.length > 0 && (
            <ul className="mt-5 divide-y divide-edge border-y border-edge">
              {ov.areas.map((a) => (
                <li key={a.name} className="flex items-center gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-text">{a.name}</p>
                    <p className="text-sm text-muted">
                      {a.fires_today === null ? t(S.noDataDay) : <><span className="font-mono text-text">{a.fires_today}</span> {t(U.firesToday)}</>}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Trend values={a.trend_7d} days={ov.days} />
                    <span className="text-[13px] text-muted">{t(U.trend7)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="grid gap-0 md:grid-cols-2">
          {/* New since last visit */}
          <section className="border-b border-edge px-5 py-6 md:border-r md:px-8 md:py-7">
            <h2 className="label-caps">{t(U.newSince)}</h2>
            {ov && (ov.previous_visit === null ? (
              <p className="mt-2 text-text">{t(U.firstVisit)}</p>
            ) : ov.new_since_last_visit ? (
              <p className="mt-2 text-text">
                <span className="text-3xl font-medium"><RollingNumber value={ov.new_since_last_visit} /></span>{" "}
                {t(U.newFires)}
              </p>
            ) : (
              <p className="mt-2 text-text">{t(U.nothingNew)}</p>
            ))}
            {ov?.previous_visit && <p className="mt-1 font-mono text-[13px] text-muted">{utc(ov.previous_visit)}</p>}
          </section>
          {/* Is anything near me? (browser only) */}
          <section className="border-b border-edge px-5 py-6 md:px-8 md:py-7">
            <NearMe cells={cells} date={cellDate} onHere={setHere} />
          </section>

        <ForecastHistory detections={cells.reduce((sum, cell) => sum + cell.detections, 0)} />
        </div>

        {/* Safety steps */}
        <section className="border-b border-edge px-5 py-6 md:px-8 md:py-7">
          <h2 className="text-lg font-semibold text-text">{t(U.safetyTitle)}</h2>
          <ol className="mt-3 flex flex-col gap-3">
            {SAFETY_STEPS.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-edge font-mono text-sm text-text">{i + 1}</span>
                <span className="text-text">{t(s)}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Telegram */}
        <section className="px-5 py-6 md:px-8 md:py-7">
          {ov?.telegram_channel_url ? (
            <a
              href={ov.telegram_channel_url}
              target="_blank"
              rel="noreferrer"
              className="surface flex min-h-14 items-center gap-3 rounded-md border border-edge px-4"
            >
              <Send aria-hidden className="h-5 w-5 text-accent" />
              <span>
                <span className="block text-text">{t(U.telegram)}</span>
                <span className="block text-sm text-muted">{t(U.telegramNote)}</span>
              </span>
            </a>
          ) : (
            <p className="flex items-center gap-3 text-sm text-muted">
              <Send aria-hidden className="h-5 w-5" /> {t(U.telegram)}: {t(U.telegramMissing)}
            </p>
          )}
        </section>
      </div>

      {/* Desktop: map stays in view */}
      <aside className="hidden border-l border-edge lg:block">
        <div className="sticky top-14 h-[calc(100dvh-56px)]">
          <CellMap cells={cells} followed={followed} here={here} className="absolute inset-0" />
          <p className="pointer-events-none absolute bottom-3 left-3 max-w-xs rounded-md border border-edge bg-bg/85 px-3 py-2 text-[13px] text-muted">
            {t(U.cellNote)}
          </p>
        </div>
      </aside>

      <AnimatePresence>
        {editing && (
          <motion.div className="fixed inset-0 z-50 grid place-items-end bg-bg/80 md:place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t(U.editAreas)}
              className="flex h-[80dvh] w-full max-w-lg flex-col rounded-t-xl border border-edge bg-panel md:h-[70dvh] md:rounded-xl"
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
                <button type="button" onClick={() => setEditing(false)} className="surface min-h-11 rounded-md px-4 text-sm text-muted">{t(U.cancel)}</button>
                <button type="button" disabled={saving} onClick={saveAreas} className="surface min-h-11 rounded-md bg-accent px-5 text-sm font-medium text-bg disabled:opacity-60">{t(U.save)}</button>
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
