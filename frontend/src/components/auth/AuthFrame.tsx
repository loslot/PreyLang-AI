"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchDetections, fetchPublicOverview, type Detection, type PublicOverview } from "@/lib/api";
import { formatDay, usePrefs } from "@/lib/prefs";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";
import { Legend } from "@/components/map/Legend";
const EarthBackground = dynamic(() => import("@/components/auth/EarthBackground"), { ssr: false });

// Same map as the public /map page: satellite basemap, fire clusters and rings.
const FireMap = dynamic(() => import("@/components/map/FireMap"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-panel" />,
});

const T = {
  live: { km: "ផែនទីភ្លើងផ្ទាល់", en: "Live fire map" },
  fires: { km: "ចំណុចភ្លើង ២៤ ម៉ោង", en: "fire detections · 24 h" },
  update: { km: "ធ្វើបច្ចុប្បន្នភាព", en: "Updated" },
  noData: { km: "គ្មានទិន្នន័យ", en: "No data" },
};

/** Live public fire map (same style as /map) beside an auth form. Map hidden on phones. */
export function AuthFrame({ children, earth = false }: { children: React.ReactNode; earth?: boolean }) {
  const { t, lang } = usePrefs();
  const [detections, setDetections] = useState<Detection[]>([]);
  const [ov, setOv] = useState<PublicOverview | null>(null);
  const [now, setNow] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (!wide || earth) return; // phones: no map, keep the form fast
    const t0 = Date.now();
    Promise.all([fetchDetections({ hours: 24 }), fetchPublicOverview()])
      .then(([det, o]) => {
        setDetections(det.features.map((f) => f.properties));
        setOv(o);
        setNow(t0);
      })
      .catch(() => undefined);
  }, [wide]);

  return (
    <div className="grid min-h-dvh bg-bg md:grid-cols-[minmax(0,1.15fr)_minmax(360px,480px)]">
      <div className={`relative hidden min-h-[620px] overflow-hidden border-r border-edge md:block ${earth ? "bg-[#02050a]" : ""}`}>
        {earth && wide ? <EarthBackground /> : wide && (
          <FireMap
            className="absolute inset-0"
            controls={false}
            detections={detections}
            now={now || undefined}
            selectedId={selected}
            onSelect={(d) => setSelected(d?.id ?? null)}
            padding={{ top: 90, bottom: 40, left: 40, right: 40 }}
          />
        )}
        {!earth && <div className="pointer-events-none absolute left-4 top-4 z-20 rounded-xl border border-edge bg-panel/90 px-4 py-3 shadow-card backdrop-blur">
          <p className="flex items-center gap-2 text-sm font-semibold text-text">
            <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-success" />
            {t(T.live)}
          </p>
          {ov?.latest_date ? (
            <p className="mt-1 text-sm text-text">
              {formatDay(ov.latest_date, lang, "long")} · <span className="num">{detections.length.toLocaleString("en-US")}</span>{" "}
              <span className="text-muted">{t(T.fires)}</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-text">{t(T.noData)}</p>
          )}
          {ov?.last_import_finished_at && (
            <p className="num text-[12px] text-muted">
              {t(T.update)} {ov.last_import_finished_at.slice(0, 16).replace("T", " ")} UTC
            </p>
          )}
        </div>}
        {!earth && <div className="absolute bottom-4 left-4 z-20 hidden w-64 rounded-xl border border-edge bg-panel/90 p-3 shadow-card backdrop-blur lg:block">
          <Legend />
        </div>}
      </div>
      <main className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Logo className="h-7 w-7" />
            <span className="font-semibold text-text" lang="en">PreyLang-AI</span>
          </Link>
          <div className="flex items-center gap-2"><ThemeSwitch /><LangSwitch /></div>
        </div>
        <div className="my-auto w-full max-w-sm self-center py-10">{children}</div>
        {earth && !wide && <div className="relative -mx-6 h-64 overflow-hidden bg-[#02050a] sm:-mx-10">
          <EarthBackground />
        </div>}
      </main>
    </div>
  );
}
