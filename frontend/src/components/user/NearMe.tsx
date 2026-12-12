"use client";

import { Loader2, LocateFixed } from "lucide-react";
import { useState } from "react";
import type { FireCell } from "@/lib/api";
import { formatDay, usePrefs } from "@/lib/prefs";
import { U } from "@/lib/userStrings";

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = 6371;
  const p1 = (a.lat * Math.PI) / 180;
  const p2 = (b.lat * Math.PI) / 180;
  const dp = p2 - p1;
  const dl = ((b.lon - a.lon) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

type Result =
  | { kind: "ok"; nearest: number | null; within50: number }
  | { kind: "error"; message: string };

/**
 * Runs only after a tap. The position is used in this browser to measure the distance
 * to fire cells already loaded on the page. It is never sent to the server or stored.
 */
export function NearMe({ cells, date, onHere }: {
  cells: FireCell[]; date: string | null; onHere?: (p: { lat: number; lon: number } | null) => void;
}) {
  const { t, lang } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  function check() {
    if (!("geolocation" in navigator)) {
      setResult({ kind: "error", message: t(U.noGeo) });
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        const dists = cells.map((c) => km(here, c));
        const nearest = dists.length ? Math.min(...dists) : null;
        setResult({ kind: "ok", nearest: nearest !== null && nearest <= 100 ? nearest : null, within50: dists.filter((d) => d <= 50).length });
        onHere?.(here);
        setBusy(false);
      },
      (err) => {
        setResult({ kind: "error", message: err.code === err.PERMISSION_DENIED ? t(U.denied) : t(U.noGeo) });
        setBusy(false);
      },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={check}
        disabled={busy}
        className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-accent/60 px-4 font-medium text-text disabled:opacity-60"
      >
        {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <LocateFixed aria-hidden className="h-4 w-4 text-accent" />}
        {busy ? t(U.checking) : t(U.nearMe)}
      </button>
      <div aria-live="polite">
        {result?.kind === "ok" && (
          <p className="text-sm text-text">
            {result.nearest === null ? (
              t(U.noneWithin)
            ) : (
              <>
                {t(U.nearest)}: {t(U.about)} <span className="font-mono">{Math.round(result.nearest)}</span> {t(U.kmAway)} ·{" "}
                <span className="font-mono">{result.within50}</span> {t(U.within50)}
              </>
            )}
            {date && <span className="block text-[13px] text-muted">{formatDay(date, lang, "long")}</span>}
          </p>
        )}
        {result?.kind === "error" && <p className="text-sm text-text">{result.message}</p>}
      </div>
      <p className="text-[13px] text-muted">{t(U.nearMeNote)}</p>
    </div>
  );
}
