"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
import { formatDay, usePrefs } from "@/lib/prefs";

type Run = { at: string; horizon: number; detections: number; range: string };
const KEY = "preylang_dashboard_history_v1";

/** Keeps local, device-only view/forecast requests. Forecast availability is explicitly bounded by the model. */
export function ForecastHistory({ detections }: { detections: number }) {
  const { lang } = usePrefs();
  const [horizon, setHorizon] = useState(1);
  const [runs, setRuns] = useState<Run[]>([]);
  useEffect(() => {
    try { setRuns(JSON.parse(localStorage.getItem(KEY) || "[]") as Run[]); } catch { setRuns([]); }
  }, []);
  const record = (days: number) => {
    const next = [{ at: new Date().toISOString(), horizon: days, detections, range: "current dashboard snapshot" }, ...runs].slice(0, 20);
    setRuns(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    setHorizon(days);
  };
  const km = lang === "km";
  return (
    <section aria-labelledby="forecast-history-title">
      <h2 id="forecast-history-title" className="flex items-center gap-2 text-base font-semibold text-text">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/15 text-accent"><CalendarDays aria-hidden className="h-4 w-4" /></span>
        {km ? "ទស្សន៍ទាយ និងប្រវត្តិ" : "Forecast & history"}</h2>
      <p className="mt-3 text-sm text-muted">{km ? "ជ្រើសរើសថ្ងៃខាងមុខ។ ម៉ូដែលបច្ចុប្បន្នព្យាករណ៍តែថ្ងៃបន្ទាប់ប៉ុណ្ណោះ។" : "Choose a future day. The current model supports the next day only."}</p>
      <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-label={km ? "ថ្ងៃព្យាករណ៍" : "Forecast day"}>
        {Array.from({ length: 7 }, (_, i) => i + 1).map((days) => (
          <button key={days} type="button" aria-pressed={horizon === days} onClick={() => record(days)}
            className={`min-h-11 whitespace-nowrap rounded-lg border px-1 text-sm ${horizon === days ? "border-accent bg-raised text-text" : "border-edge text-muted"}`}>
            +{days} {km ? "ថ្ងៃ" : days === 1 ? "day" : "days"}
          </button>
        ))}
      </div>
      <p className="mt-3 rounded-lg border border-edge bg-raised px-3 py-2 text-sm text-muted" role="status">
        {horizon === 1
          ? (km ? "ពិន្ទុហានិភ័យថ្ងៃស្អែកមានលើចំណុច NOAA-20 ដែលបានវាយតម្លៃក្នុងផែនទី។" : "Tomorrow’s risk scores are shown for scored NOAA-20 detections on the map.")
          : (km ? `មិនមានម៉ូដែលព្យាករណ៍ ${horizon} ថ្ងៃទេ។ មិនមានការប៉ាន់ស្មានបន្ថែម។` : `No ${horizon}-day model forecast is available; no extrapolated estimate is shown.`)}
      </p>
      <div className="mt-4 flex items-center gap-2 text-sm font-medium text-text"><Clock3 aria-hidden className="h-4 w-4" />{km ? "ប្រវត្តិលើឧបករណ៍នេះ" : "Local history"}</div>
      {runs.length === 0 ? <p className="mt-2 text-sm text-muted">{km ? "ប្រវត្តិនឹងបង្ហាញនៅពេលជ្រើសរើសថ្ងៃ។" : "Selections will appear here when you choose a forecast day."}</p> : (
        <ul className="mt-2 divide-y divide-edge border-y border-edge">
          {runs.slice(0, 5).map((run, i) => <li key={`${run.at}-${i}`} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span className="text-text">+{run.horizon} {km ? "ថ្ងៃ" : run.horizon === 1 ? "day" : "days"} · {run.detections} {km ? "ការរកឃើញក្នុងទិដ្ឋភាព" : "detections in view"}</span>
            <time className="font-mono text-[14px] text-muted" dateTime={run.at}>{formatDay(run.at.slice(0, 10), lang, "short")} {run.at.slice(11, 16)} UTC</time>
          </li>)}
        </ul>
      )}
      <p className="mt-2 text-[14px] text-faint">{km ? "ប្រវត្តិនេះរក្សាទុកតែក្នុង browser នេះ។" : "History is stored only in this browser."}</p>
    </section>
  );
}
