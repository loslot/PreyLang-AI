"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { ChevronUp } from "lucide-react";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchPublicCells,
  fetchPublicDays,
  type FireCell,
  type Freshness,
} from "@/lib/api";
import { EASE, formatDay, usePrefs } from "@/lib/prefs";
import { P } from "@/lib/publicStrings";
import { SCORE_MEANING } from "@/lib/scoreLabels";
import { RiskBadge, riskStyle } from "@/components/ui/Risk";
import { NearMe } from "@/components/user/NearMe";
import { PublicHeader } from "@/components/public/PublicHeader";
import { hhmm } from "@/lib/time";

const CellMap = dynamic(() => import("@/components/map/CellMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-canopy" />,
});

type Day = { date: string; detections: number | null; cells: number | null };

function MapScreen() {
  const { t, lang } = usePrefs();
  const near = useSearchParams().get("near") === "1";
  const [days, setDays] = useState<Day[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const [data, setData] = useState<
    (Freshness & { date: string | null; cells: FireCell[] }) | null
  >(null);
  const [failed, setFailed] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [open, setOpen] = useState(near);
  const nearRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    fetchPublicDays(7)
      .then(setDays)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    setSel(null);
    fetchPublicCells(day)
      .then((d) => {
        setData(d);
        setFailed(false);
        if (!day && d.date) setDay(d.date);
      })
      .catch(() => setFailed(true));
  }, [day]);
  useEffect(() => {
    if (near) nearRef.current?.scrollIntoView({ block: "nearest" });
  }, [near, data]);

  const cells = useMemo(() => data?.cells ?? [], [data]);
  // Order: by score when the model gives one; otherwise by detection time (no rank without a model).
  const order = useMemo(() => {
    const idx = cells.map((_, i) => i);
    if (data?.model_loaded && cells.some((c) => c.score !== null))
      idx.sort((a, b) => (cells[b].score ?? -1) - (cells[a].score ?? -1));
    return idx;
  }, [cells, data]);
  const updated = data?.last_import_finished_at
    ? `${data.last_import_finished_at.slice(0, 16).replace("T", " ")} UTC`
    : "—";

  const panel = (
    <>
      <div className="border-b border-line px-4 py-3">
        <p className="label-caps">{t(P.forDay)}</p>
        <p className="mt-0.5 text-mist">
          {data?.date ? formatDay(data.date, lang, "long") : t(P.noData)} ·{" "}
          <span className="font-mono">{cells.length}</span> {t(P.cells)}
        </p>
        <p className="font-mono text-xs text-moss">
          {t(P.updated)} {updated}
          {data?.stale && <span className="text-[#F2C14E]"> · {t(P.old)}</span>}
        </p>
        {days.length > 0 && (
          <div
            className="scroll-quiet mt-3 flex gap-1 overflow-x-auto"
            role="group"
            aria-label={t(P.days)}
          >
            {days.map((d) => (
              <button
                key={d.date}
                type="button"
                aria-pressed={day === d.date}
                onClick={() => setDay(d.date)}
                className={`surface flex min-h-12 min-w-12 shrink-0 flex-col items-center justify-center rounded-md border px-2 ${day === d.date ? "border-signal text-mist" : "border-line text-moss"}`}
              >
                <span className="text-[11px]">
                  {formatDay(d.date, lang, "tiny")}
                </span>
                <span className="font-mono text-xs">
                  {d.cells === null ? "—" : d.cells}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div
        ref={nearRef}
        className={`border-b border-line px-4 py-3 ${near ? "bg-raised" : ""}`}
      >
        <NearMe cells={cells} date={data?.date ?? null} onHere={setHere} />
      </div>
      <p className="border-b border-line px-4 py-2 text-xs text-moss">
        {t(P.cellNote)} {t(P.missNote)}
      </p>
      {failed ? (
        <p className="px-4 py-6 text-mist">{t(P.noData)}</p>
      ) : cells.length === 0 && data ? (
        <p className="px-4 py-6 text-mist">{t(P.noFires)}</p>
      ) : (
        <ul aria-label={t(P.list)}>
          {order.map((i) => {
            const c = cells[i];
            return (
              <li key={`${c.lat},${c.lon}`} className="border-b border-line/60">
                <button
                  type="button"
                  aria-pressed={sel === i}
                  onClick={() => setSel(sel === i ? null : i)}
                  className={`surface flex w-full flex-col gap-1.5 px-4 py-3 text-left ${sel === i ? "bg-raised" : ""}`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-mist">
                      {c.areas[0] ?? t(P.outside)}
                    </span>
                    {c.risk_level && <RiskBadge level={c.risk_level} />}
                  </span>
                  <span className="text-sm text-moss">
                    <span className="font-mono text-mist">
                      {hhmm(c.first_time_utc)}
                    </span>{" "}
                    UTC ·{" "}
                    <span className="font-mono text-mist">{c.detections}</span>{" "}
                    {t(P.detections)}
                  </span>
                  {c.score === null ? (
                    <span className="text-xs text-moss">{t(P.noScore)}</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                        <motion.span
                          className="block h-full origin-left rounded-full"
                          style={{
                            background: riskStyle(c.risk_level).color,
                            width: `${Math.round(c.score * 100)}%`,
                          }}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 0.4, ease: EASE }}
                        />
                      </span>
                      <span
                        className="font-mono text-sm text-mist"
                        title={t(SCORE_MEANING)}
                      >
                        {Math.round(c.score * 100)}%
                      </span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {data?.model_loaded && (
        <p className="px-4 py-3 text-xs text-moss">% = {t(SCORE_MEANING)}</p>
      )}
    </>
  );

  return (
    <div className="flex h-dvh flex-col bg-night">
      <PublicHeader />
      <div className="relative flex min-h-0 flex-1">
        {wide && (
          <aside className="scroll-quiet w-[360px] shrink-0 overflow-y-auto border-r border-line bg-canopy">
            {panel}
          </aside>
        )}
        <div className="relative min-w-0 flex-1">
          <CellMap
            cells={cells}
            here={here}
            selected={sel}
            onSelect={(i) => {
              setSel(i);
              if (i !== null) setOpen(true);
            }}
            fitPadding={wide === false ? { top: 20, bottom: 150, left: 16, right: 16 } : 24}
            className="absolute inset-0"
          />
        </div>
        {/* Phone/tablet: bottom sheet over the map */}
        {wide === false && (
          <section
            aria-label={t(P.list)}
            className="sheet absolute inset-x-0 bottom-0 z-20 flex h-[62dvh] flex-col rounded-t-xl border-t border-line bg-canopy"
            style={{
              transform: open
                ? "translateY(0)"
                : "translateY(calc(100% - 132px))",
            }}
          >
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              className="flex min-h-11 w-full shrink-0 items-center justify-center gap-2 text-sm text-moss"
            >
              <span aria-hidden className="h-1 w-10 rounded-full bg-line" />
              <ChevronUp
                aria-hidden
                className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
              />
              <span className="sr-only">{open ? t(P.close) : t(P.list)}</span>
            </button>
            <div
              className={`scroll-quiet min-h-0 flex-1 ${open ? "overflow-y-auto" : "overflow-hidden"}`}
            >
              {panel}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default function PublicMapPage() {
  return (
    <Suspense>
      <MapScreen />
    </Suspense>
  );
}
