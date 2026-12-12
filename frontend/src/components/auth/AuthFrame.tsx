"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchPublicCells, fetchPublicOverview, type FireCell, type PublicOverview } from "@/lib/api";
import { formatDay, usePrefs } from "@/lib/prefs";
import { LangSwitch, Logo, ThemeSwitch } from "@/components/ui/TopBar";

const CellMap = dynamic(() => import("@/components/map/CellMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-panel" />,
});

const T = {
  live: { km: "ផែនទីភ្លើងផ្ទាល់", en: "Live fire map" },
  fires: { km: "ក្រឡាមានភ្លើង", en: "fire cells" },
  update: { km: "ធ្វើបច្ចុប្បន្នភាព", en: "Updated" },
  noData: { km: "គ្មានទិន្នន័យ", en: "No data" },
};

/** Live public map (0.25° cells, real data only) beside an auth form. Map hidden on phones. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const { t, lang } = usePrefs();
  const [cells, setCells] = useState<FireCell[]>([]);
  const [ov, setOv] = useState<PublicOverview | null>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (!wide) return; // phones: no map, keep the form fast
    Promise.all([fetchPublicCells(), fetchPublicOverview()])
      .then(([c, o]) => {
        setCells(c.cells);
        setOv(o);
      })
      .catch(() => undefined);
  }, [wide]);

  return (
    <div className="grid min-h-dvh bg-bg md:grid-cols-[minmax(0,1.15fr)_minmax(360px,480px)]">
      <div className="relative hidden min-h-[620px] overflow-hidden border-r border-edge md:block">
        {wide && <CellMap cells={cells} interactive={false} intro className="absolute inset-0" />}
        <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-edge bg-bg/85 px-3 py-2">
          <p className="label-caps">{t(T.live)}</p>
          {ov?.latest_date ? (
            <p className="mt-1 text-sm text-text">
              {formatDay(ov.latest_date, lang, "long")} · <span className="font-mono">{cells.length}</span> {t(T.fires)}
            </p>
          ) : (
            <p className="mt-1 text-sm text-text">{t(T.noData)}</p>
          )}
          {ov?.last_import_finished_at && (
            <p className="font-mono text-[13px] text-muted">
              {t(T.update)} {ov.last_import_finished_at.slice(0, 16).replace("T", " ")} UTC
            </p>
          )}
        </div>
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
      </main>
    </div>
  );
}
