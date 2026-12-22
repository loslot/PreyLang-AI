"use client";

import { Bike, Car, ExternalLink, Flame, Footprints, Loader2, LocateFixed, MapPin, Route as RouteIcon, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { M } from "@/lib/mapStrings";
import { usePrefs } from "@/lib/prefs";
import {
  RouteError,
  TRAVEL_MODES,
  distanceText,
  durationText,
  fetchRoute,
  googleDirectionsUrl,
  stepText,
  type Route,
  type TravelMode,
} from "@/lib/routing";

const D = M.dir;
const MODE_ICON = { car: Car, bike: Bike, foot: Footprints } satisfies Record<TravelMode, unknown>;

export interface DirectionsTarget {
  to: [number, number];
  name: string;
}

export type StartSource = "gps" | "map";

interface Props {
  target: DirectionsTarget;
  start: [number, number] | null;
  startSource: StartSource | null;
  picking: boolean;
  onStart: (start: [number, number] | null, source: StartSource | null) => void;
  onPicking: (on: boolean) => void;
  onRoute: (route: Route | null) => void;
  onStep: (at: [number, number]) => void;
  onClose: () => void;
}

type Status = "idle" | "locating" | "geoDenied" | "loading" | "noRoute" | "failed" | "ready";

/** Directions card on the map: start (GPS or a map click), travel mode, route summary and steps. */
export function DirectionsPanel({ target, start, startSource, picking, onStart, onPicking, onRoute, onStep, onClose }: Props) {
  const { t, lang } = usePrefs();
  const [mode, setMode] = useState<TravelMode>("car");
  const [status, setStatus] = useState<Status>("idle");
  const [route, setRoute] = useState<Route | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onRouteRef = useRef(onRoute);
  onRouteRef.current = onRoute;

  const locate = () => {
    onPicking(false);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStatus("geoDenied");
      onPicking(true);
      return;
    }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (p) => onStart([p.coords.longitude, p.coords.latitude], "gps"),
      () => {
        setStatus("geoDenied");
        onPicking(true);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  };

  // Ask for the location once when the panel opens (the user just pressed "Directions").
  useEffect(() => {
    if (!start) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Route whenever the start, the destination or the mode changes.
  useEffect(() => {
    if (!start) {
      setRoute(null);
      onRouteRef.current(null);
      return;
    }
    const ctrl = new AbortController();
    setStatus("loading");
    fetchRoute(start, target.to, mode, ctrl.signal)
      .then((r) => {
        setRoute(r);
        setStatus("ready");
        onRouteRef.current(r);
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setRoute(null);
        onRouteRef.current(null);
        setStatus(e instanceof RouteError && e.kind === "noroute" ? "noRoute" : "failed");
      });
    return () => ctrl.abort();
  }, [start, target.to, mode, attempt]);

  const startLabel =
    status === "locating" ? t(D.locating) : startSource === "gps" ? t(D.myLocation) : startSource === "map" ? t(D.pointOnMap) : "—";
  const fill = (s: string, d: number) => s.replace("{d}", distanceText(d, lang));
  const iconBtn =
    "inline-flex min-h-7 items-center gap-1 rounded-md border border-edge px-2 text-[11px] font-medium text-text hover:bg-raised focus-visible:outline-2 focus-visible:outline-accent";

  return (
    <section
      aria-label={t(M.directions)}
      lang={lang}
      className="flex max-h-full flex-col overflow-hidden rounded-[10px] border border-edge bg-panel/97 text-text shadow-(--shadow-card) backdrop-blur"
    >
      <header className="flex items-center gap-2 border-b border-edge px-2 py-1">
        <RouteIcon aria-hidden className="h-3.5 w-3.5 text-accent" />
        <h2 className="flex-1 text-[13px] font-semibold">{t(M.directions)}</h2>
        <button type="button" onClick={onClose} aria-label={t(D.close)} title={t(D.close)} className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text">
          <X aria-hidden className="h-4 w-4" />
        </button>
      </header>

      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {/* From / to */}
        <div className="grid grid-cols-[18px_1fr] items-center gap-x-2 gap-y-1 text-[12px]">
          <span aria-hidden className="mx-auto h-3 w-3 rounded-full border-[3px] border-accent bg-panel" />
          <p className="min-w-0 truncate">
            <span className="text-muted">{t(D.from)}: </span>
            {startLabel}
          </p>
          <span aria-hidden className="mx-auto h-3 w-px bg-edge" />
          <span />
          <Flame aria-hidden className="mx-auto h-4 w-4 text-[#F97316]" />
          <p className="min-w-0 truncate">
            <span className="text-muted">{t(D.to)}: </span>
            {target.name}
          </p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" className={`${iconBtn} ${startSource === "gps" ? "text-accent" : ""}`} onClick={locate}>
            <LocateFixed aria-hidden className="h-3.5 w-3.5" />
            {t(D.useMyLocation)}
          </button>
          <button type="button" aria-pressed={picking} className={`${iconBtn} ${picking ? "border-accent text-accent" : ""}`} onClick={() => onPicking(!picking)}>
            <MapPin aria-hidden className="h-3.5 w-3.5" />
            {t(D.chooseOnMap)}
          </button>
        </div>
        {(picking || status === "geoDenied") && (
          <p role="status" className="mt-2 rounded-lg bg-raised px-2 py-1.5 text-[11px] text-text">
            {status === "geoDenied" ? t(D.geoDenied) : t(D.pickHint)}
          </p>
        )}

        {/* Travel mode */}
        <div role="radiogroup" aria-label={t(M.directions)} className="mt-2 grid grid-cols-3 gap-0.5 rounded-lg border border-edge p-0.5">
          {TRAVEL_MODES.map((m) => {
            const Icon = MODE_ICON[m];
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`flex min-h-7 items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium ${mode === m ? "bg-accent text-on-accent" : "text-muted hover:bg-raised hover:text-text"}`}
              >
                <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t(D.modes[m])}</span>
              </button>
            );
          })}
        </div>

        {/* Result */}
        <div className="mt-2" aria-live="polite">
          {status === "loading" && (
            <p className="flex items-center gap-2 text-[12px] text-muted">
              <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
              {t(D.loading)}
            </p>
          )}
          {(status === "noRoute" || status === "failed") && (
            <div className="rounded-lg border border-edge px-2 py-1.5 text-[11px]">
              <p className="flex items-start gap-2">
                <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                {status === "noRoute" ? t(D.noRoute) : t(D.failed)}
              </p>
              {status === "failed" && (
                <button type="button" className={`${iconBtn} mt-2`} onClick={() => setAttempt((n) => n + 1)}>
                  {t(D.retry)}
                </button>
              )}
            </div>
          )}
          {status === "ready" && route && (
            <>
              <p className="flex items-baseline gap-2">
                <span className="num text-[16px] font-semibold text-accent">{durationText(route.duration, lang)}</span>
                <span className="num text-[12px] text-muted">{distanceText(route.distance, lang)}</span>
              </p>
              {route.startOffRoad > 150 && (
                <p className="mt-1 flex items-start gap-2 text-[11px] text-muted">
                  <span aria-hidden className="mt-2 w-4 shrink-0 border-t-2 border-dashed border-current" />
                  {fill(t(D.offRoadStart), route.startOffRoad)}
                </p>
              )}
              {route.offRoad > 50 && (
                <p className="mt-1 flex items-start gap-2 text-[11px] text-text">
                  <span aria-hidden className="mt-2 w-4 shrink-0 border-t-2 border-dashed border-[#F97316]" />
                  {fill(t(D.offRoadEnd), route.offRoad)}
                </p>
              )}
              <h3 className="mt-2 text-[11px] font-semibold text-muted">{t(D.steps)}</h3>
              <ol className="mt-1 divide-y divide-edge">
                {route.steps.map((s, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => onStep(s.location)} className="flex w-full items-start gap-2 py-1.5 text-left text-[12px] hover:bg-raised">
                      <span className="num w-4 shrink-0 text-right text-[10px] text-muted">{i + 1}</span>
                      <span className="min-w-0 flex-1">{stepText(s, lang, i === route.steps.length - 1, t(D.fire))}</span>
                      {s.distance > 0 && <span className="num shrink-0 text-[10px] text-muted">{distanceText(s.distance, lang)}</span>}
                    </button>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-[10px] text-muted">{t(D.note)}</p>
            </>
          )}
        </div>
      </div>

      <footer className="border-t border-edge px-2 py-0.5">
        <a
          href={googleDirectionsUrl(target.to, mode, startSource === "map" ? start : null)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-7 items-center gap-1 text-[11px] font-medium text-accent hover:underline"
        >
          <ExternalLink aria-hidden className="h-3.5 w-3.5" />
          {t(D.google)}
        </a>
      </footer>
    </section>
  );
}
