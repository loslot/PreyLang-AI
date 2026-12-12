"use client";

import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchImportRuns,
  fetchStatus,
  importCsv,
  importLive,
  importReplay,
  rescoreAll,
  type ImportRun,
  type StatusResponse,
} from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/admin/PageHeader";

const T = {
  title: { km: "ប្រព័ន្ធ", en: "System" },
  health: { km: "ស្ថានភាពប្រព័ន្ធ", en: "System health" },
  model: { km: "គំរូ", en: "Model" },
  border: { km: "ព្រំដែន", en: "Border filter" },
  liveImport: { km: "នាំចូលស្វ័យប្រវត្តិ", en: "Live import" },
  data: { km: "ទិន្នន័យ", en: "Data" },
  none: { km: "មិនទាន់មានការនាំចូលទេ", en: "No imports yet" },
  importTitle: { km: "នាំចូលទិន្នន័យ NASA", en: "Import NASA data" },
  live: { km: "ទាញយកទិន្នន័យ NASA ថ្មីបំផុត", en: "Download latest NASA data" },
  replay: { km: "ផ្ទុកទិន្នន័យសាកល្បង (គ្មានអ៊ីនធឺណិត)", en: "Load replay data (offline)" },
  csv: { km: "ផ្ទុកឯកសារ CSV របស់ FIRMS", en: "Upload a FIRMS CSV" },
  rescore: { km: "គណនាពិន្ទុឡើងវិញទាំងអស់", en: "Re-score everything" },
  runs: { km: "ការនាំចូលថ្មីៗ", en: "Recent imports" },
  result: { km: "លទ្ធផល", en: "Result" },
  failed: { km: "បរាជ័យ", en: "Failed" },
};

const RUN_COLUMNS = [
  { km: "#", en: "#" },
  { km: "ពេលវេលា (UTC)", en: "When (UTC)" },
  { km: "ប្រភេទ", en: "Trigger" },
  { km: "ស្ថានភាព", en: "Status" },
  { km: "បានអាន", en: "Read" },
  { km: "កម្ពុជា", en: "Cambodia" },
  { km: "ថ្មី", en: "New" },
  { km: "បានធ្វើបច្ចុប្បន្នភាព", en: "Updated" },
  { km: "បានដាក់ពិន្ទុ", en: "Scored" },
];

type Result = { label: string; lines: [string, string | number][] } | { label: string; error: string };

export default function SystemPage() {
  const { t } = usePrefs();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [runs, setRuns] = useState<ImportRun[]>([]);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadRuns = useCallback(() => {
    fetchImportRuns().then(setRuns).catch(() => setRuns([]));
    fetchStatus().then(setStatus).catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  async function run(id: string, label: string, fn: () => Promise<object>) {
    setBusy(id);
    setResult(null);
    try {
      const r = await fn();
      const lines = Object.entries(r as Record<string, unknown>)
        .filter(([, v]) => v !== null && (typeof v !== "object" || !Array.isArray(v) || v.length < 12))
        .map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : (v as string | number)] as [string, string | number]);
      setResult({ label, lines });
    } catch (err) {
      setResult({ label, error: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
      loadRuns();
    }
  }

  const btn =
    "surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-edge px-4 text-left text-text disabled:opacity-50";
  const health: [string, string, boolean][] = status
    ? [
        [t(T.model), status.model_loaded ? "NOAA-20 XGBoost · ok" : status.model_status, status.model_loaded],
        [t(T.border), status.border_filter, status.border_filter === "polygon"],
        [t(T.liveImport), status.live_import_enabled ? `every ${status.live_import_interval_hours} h · NOAA-20` : "off", status.live_import_enabled],
        ["Telegram", status.telegram_configured ? "ok" : "not set", status.telegram_configured],
        [t(T.data), status.stale ? "old" : "fresh", !status.stale],
      ]
    : [];

  return (
    <>
      <PageHeader title={t(T.title)} />
      <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6">
        <section>
          <h2 className="label-caps">{t(T.health)}</h2>
          <dl className="mt-2 grid border-l border-t border-edge sm:grid-cols-2 lg:grid-cols-5">
            {health.map(([k, v, ok]) => (
              <div key={k} className="border-b border-r border-edge px-3 py-2.5">
                <dt className="text-[13px] text-muted">{k}</dt>
                <dd className="flex items-center gap-2 font-mono text-sm text-text">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: ok ? "#7DD3FC" : "#FB923C" }} />
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-text">{t(T.importTitle)}</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" disabled={!!busy} className={btn} onClick={() => run("live", t(T.live), importLive)}>
              {busy === "live" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.live)}
            </button>
            <button type="button" disabled={!!busy} className={btn} onClick={() => run("replay", t(T.replay), importReplay)}>
              {busy === "replay" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.replay)}
            </button>
            <button type="button" disabled={!!busy} className={btn} onClick={() => fileRef.current?.click()}>
              {busy === "csv" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.csv)}
            </button>
            <button type="button" disabled={!!busy} className={btn} onClick={() => run("rescore", t(T.rescore), rescoreAll)}>
              {busy === "rescore" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.rescore)}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              aria-label={t(T.csv)}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) run("csv", t(T.csv), () => importCsv(f));
              }}
            />
          </div>
        </section>

        {result && (
          <section role="status" className="mt-6 rounded-md border border-edge bg-panel p-4">
            <h3 className="font-semibold text-text">
              {t(T.result)}: {result.label}
            </h3>
            {"error" in result ? (
              <p className="mt-2 text-text">
                {t(T.failed)}: {result.error}
              </p>
            ) : (
              <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {result.lines.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-edge/50 py-1 text-sm">
                    <dt className="text-muted">{k}</dt>
                    <dd className="break-all text-right font-mono text-text">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-text">{t(T.runs)}</h2>
          <div className="mt-3 overflow-x-auto rounded-md border border-edge">
            <table className="w-full text-left text-sm">
              <thead className="bg-panel text-muted">
                <tr>
                  {RUN_COLUMNS.map((h) => (
                    <th key={h.en} className="whitespace-nowrap px-3 py-2 font-medium">
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-mono text-text">
                {runs.length === 0 && (
                  <tr>
                    <td colSpan={RUN_COLUMNS.length} className="px-3 py-4 font-sans text-muted">
                      {t(T.none)}
                    </td>
                  </tr>
                )}
                {runs.map((r) => (
                  <tr key={r.id} className="border-t border-edge" title={r.message ?? undefined}>
                    <td className="px-3 py-2">{r.id}</td>
                    <td className="whitespace-nowrap px-3 py-2">{r.started_at.slice(0, 16).replace("T", " ")}</td>
                    <td className="px-3 py-2">{r.trigger}</td>
                    <td className="px-3 py-2">{r.status}</td>
                    <td className="px-3 py-2">{r.rows_read}</td>
                    <td className="px-3 py-2">{r.cambodia_rows}</td>
                    <td className="px-3 py-2">{r.inserted}</td>
                    <td className="px-3 py-2">{r.updated}</td>
                    <td className="px-3 py-2">{r.scored}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
