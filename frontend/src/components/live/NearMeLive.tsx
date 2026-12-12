"use client";

import { Loader2, LocateFixed } from "lucide-react";
import { useState } from "react";
import type { Detection } from "@/lib/api";
import { L } from "@/lib/liveStrings";
import { usePrefs } from "@/lib/prefs";

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = 6371;
  const p1 = (a.lat * Math.PI) / 180;
  const p2 = (b.lat * Math.PI) / 180;
  const dl = ((b.lon - a.lon) * Math.PI) / 180;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/**
 * Runs only after a tap. The position is compared in this browser with the NASA detections of
 * the last 24 h already on the page. It is never sent to the server or stored.
 */
export function NearMeLive({ detections, onHere, autoFocus = false }: {
  detections: Detection[];
  onHere?: (p: { lat: number; lon: number; nearest: Detection | null }) => void;
  autoFocus?: boolean;
}) {
  const { t } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ n: number; nearest: number | null } | { error: string } | null>(null);

  function check() {
    if (!("geolocation" in navigator)) return setRes({ error: t(L.geoNone) });
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        const day = Date.now() - 24 * 3_600_000;
        let best: Detection | null = null;
        let bestKm = Infinity;
        let n = 0;
        for (const d of detections) {
          if (Date.parse(d.time_utc) < day) continue;
          const k = km(here, d);
          if (k <= 50) n++;
          if (k < bestKm) { bestKm = k; best = d; }
        }
        setRes({ n, nearest: Number.isFinite(bestKm) && bestKm <= 50 ? bestKm : null });
        onHere?.({ ...here, nearest: bestKm <= 50 ? best : null });
        setBusy(false);
      },
      (err) => {
        setRes({ error: err.code === err.PERMISSION_DENIED ? t(L.geoDenied) : t(L.geoNone) });
        setBusy(false);
      },
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 15_000 },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={check} disabled={busy} autoFocus={autoFocus}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] border border-edge bg-raised px-4 text-[15px] font-medium text-text transition-colors hover:border-accent disabled:opacity-60">
        {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <LocateFixed aria-hidden className="h-4 w-4 text-accent" />}
        {t(L.nearMe)}
      </button>
      <div aria-live="polite" className="text-[14px]">
        {res && "error" in res && <p className="text-text">{res.error}</p>}
        {res && "n" in res && (
          res.n === 0 ? (
            <p className="text-text">{t(L.nearNone)}</p>
          ) : (
            <p className="text-text">
              <span className="num">{res.n}</span> {t(L.nearSome)}
              {res.nearest !== null && <> · {t(L.nearest)} <span className="num">{res.nearest.toFixed(1)}</span> {t(L.kmAway)}</>}
            </p>
          )
        )}
        {res && <p className="mt-1 text-[13px] text-muted">{t(L.emergency)}</p>}
      </div>
      <p className="text-[13px] text-faint">{t(L.nearPrivacy)}</p>
    </div>
  );
}
