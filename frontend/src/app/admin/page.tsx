"use client";

import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminCheckKey,
  fetchImportRuns,
  getAdminKey,
  importCsv,
  importLive,
  importReplay,
  rescoreAll,
  setAdminKey,
  type ImportRun,
} from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { TopBar } from "@/components/ui/TopBar";
import AlertsPanel from "@/components/admin/AlertsPanel";

const T = {
  title: { km: "ប្រព័ន្ធ (អ្នកគ្រប់គ្រង)", en: "System (admin)" },
  localOnly: {
    km: "ទំព័រនេះសម្រាប់តែម៉ាស៊ីនក្នុងស្រុកប៉ុណ្ណោះ រហូតដល់មានការចូលគណនីអ្នកគ្រប់គ្រង។",
    en: "This page is for localhost only until manager login exists.",
  },
  key: { km: "កូនសោអ្នកគ្រប់គ្រង", en: "Admin key" },
  unlock: { km: "ដោះសោ", en: "Unlock" },
  lock: { km: "ចាក់សោ", en: "Lock" },
  wrongKey: { km: "កូនសោមិនត្រឹមត្រូវ", en: "Wrong key" },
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

export default function AdminPage() {
  const { t } = usePrefs();
  const [unlocked, setUnlocked] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [runs, setRuns] = useState<ImportRun[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadRuns = useCallback(() => {
    fetchImportRuns().then(setRuns).catch(() => setRuns([]));
  }, []);

  useEffect(() => {
    if (getAdminKey()) {
      setUnlocked(true);
      loadRuns();
    }
  }, [loadRuns]);

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setKeyError(null);
    try {
      if (await adminCheckKey(keyInput.trim())) {
        setAdminKey(keyInput.trim());
        setKeyInput("");
        setUnlocked(true);
        loadRuns();
      } else setKeyError(t(T.wrongKey));
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : String(err));
    }
  }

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
    "surface inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-line px-4 text-left text-mist disabled:opacity-50";

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <h1 className="text-2xl font-semibold text-mist">{t(T.title)}</h1>
        <p className="mt-1 text-moss">{t(T.localOnly)}</p>

        {!unlocked ? (
          <form onSubmit={unlock} className="mt-6 flex max-w-md flex-col gap-2">
            <label htmlFor="admin-key" className="text-mist">
              {t(T.key)}
            </label>
            <div className="flex gap-2">
              <input
                id="admin-key"
                type="password"
                autoComplete="off"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                className="min-h-12 min-w-0 flex-1 rounded-lg border border-line bg-canopy px-3 text-mist"
              />
              <button type="submit" className="surface min-h-12 rounded-lg bg-signal px-5 font-medium text-night">
                {t(T.unlock)}
              </button>
            </div>
            {keyError && (
              <p role="alert" className="text-mist">
                {keyError}
              </p>
            )}
          </form>
        ) : (
          <>
            <section className="mt-8">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-mist">{t(T.importTitle)}</h2>
                <button
                  type="button"
                  className="surface min-h-10 rounded-lg px-3 text-sm text-moss"
                  onClick={() => {
                    setAdminKey(null);
                    setUnlocked(false);
                  }}
                >
                  {t(T.lock)}
                </button>
              </div>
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
              <section role="status" className="mt-6 rounded-lg border border-line bg-canopy p-4">
                <h3 className="font-semibold text-mist">
                  {t(T.result)}: {result.label}
                </h3>
                {"error" in result ? (
                  <p className="mt-2 text-mist">
                    {t(T.failed)}: {result.error}
                  </p>
                ) : (
                  <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    {result.lines.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3 border-b border-line/50 py-1 text-sm">
                        <dt className="text-moss">{k}</dt>
                        <dd className="break-all text-right font-mono text-mist">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>
            )}

            <section className="mt-8">
              <h2 className="text-xl font-semibold text-mist">{t(T.runs)}</h2>
              <div className="mt-3 overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-canopy text-moss">
                    <tr>
                      {RUN_COLUMNS.map((h) => (
                        <th key={h.en} className="whitespace-nowrap px-3 py-2 font-medium">
                          {t(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="font-mono text-mist">
                    {runs.map((r) => (
                      <tr key={r.id} className="border-t border-line" title={r.message ?? undefined}>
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

            <AlertsPanel />
          </>
        )}
      </main>
    </div>
  );
}
