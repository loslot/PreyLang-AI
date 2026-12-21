"use client";

import { Check, CloudDownload, History, Loader2, RefreshCw, Server, Upload, X, type LucideIcon } from "lucide-react";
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
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, Chip, EmptyState, TABLE, TD, TH, THEAD, TR } from "@/components/admin/ui";

const T = {
  title: { km: "ប្រព័ន្ធ", en: "System" },
  health: { km: "ស្ថានភាពប្រព័ន្ធ", en: "System Health" },
  model: { km: "គំរូ", en: "Model" },
  border: { km: "ព្រំដែន", en: "Border Filter" },
  liveImport: { km: "នាំចូលស្វ័យប្រវត្តិ", en: "Live Import" },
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

/** Every word starts with a capital: "load_error" -> "Load Error", "every 3 h" -> "Every 3 h" (units stay), "ok" -> "OK". */
function niceValue(v: string): string {
  if (v.toLowerCase() === "ok") return "OK";
  return v
    .replace(/_/g, " ")
    .split(" ")
    .map((w) => (w === "h" || !w ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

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

  const health: [string, string, "ok" | "warn" | "info", string][] = status
    ? [
        [t(T.model), status.model_loaded ? "NOAA-20 XGBoost · ok" : status.model_status, status.model_loaded ? "ok" : "warn", t(status.model_loaded ? A.hintModelOk : A.hintModelBad)],
        [t(T.border), status.border_filter, "info", t(A.hintBorder)],
        [t(T.liveImport), status.live_import_enabled ? `every ${status.live_import_interval_hours} h · NOAA-20` : "off", status.live_import_enabled ? "ok" : "warn", t(status.live_import_enabled ? A.hintLiveOn : A.hintLiveOff)],
        ["Telegram", status.telegram_configured ? "ok" : "not set", status.telegram_configured ? "ok" : "warn", t(status.telegram_configured ? A.hintTelegramOk : A.hintTelegramBad)],
        [t(T.data), status.stale ? "old" : "fresh", status.stale ? "warn" : "ok", t(status.stale ? A.hintDataOld : A.hintDataOk)],
      ]
    : [];
  const DOT = { ok: "bg-accent", warn: "bg-warn", info: "bg-secondary" } as const;
  const actions: { id: string; label: string; hint: string; Icon: LucideIcon; onClick: () => void }[] = [
    { id: "live", label: t(T.live), hint: t(A.hintLive), Icon: CloudDownload, onClick: () => run("live", t(T.live), importLive) },
    { id: "replay", label: t(T.replay), hint: t(A.hintReplay), Icon: History, onClick: () => run("replay", t(T.replay), importReplay) },
    { id: "csv", label: t(T.csv), hint: t(A.hintCsv), Icon: Upload, onClick: () => fileRef.current?.click() },
    { id: "rescore", label: t(T.rescore), hint: t(A.hintRescore), Icon: RefreshCw, onClick: () => run("rescore", t(T.rescore), rescoreAll) },
  ];

  return (
    <>
      <PageHeader icon={Server} title={t(T.title)} sub={t(A.subSystem)} />

      <section  aria-labelledby="sys-health">
        <h2 id="sys-health" className="mb-2.5 text-base font-semibold text-text">{t(T.health)}</h2>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-4">
          {status === null
            ? Array.from({ length: 5 }, (_, k) => <div key={k} className="h-[88px] animate-pulse rounded-[14px] border border-edge bg-panel" />)
            : health.map(([k, v, tone, hint]) => (
                <div key={k} className="rounded-[14px] border border-edge bg-panel px-4 py-3.5">
                  <dt className="text-sm font-semibold text-text">{k}</dt>
                  <dd className="mt-1 flex items-center gap-2 font-mono text-sm font-medium text-text">
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} />
                    <span className="truncate" title={v}>{niceValue(v)}</span>
                  </dd>
                  <dd className="mt-1 text-[14px] text-muted">{niceValue(hint)}</dd>
                </div>
              ))}
        </dl>
      </section>

      <section className="mt-10" aria-labelledby="sys-import">
        <h2 id="sys-import" className="mb-2.5 text-base font-semibold text-text">{t(T.importTitle)}</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-4">
          {actions.map(({ id, label, hint, Icon, onClick }) => (
            <button
              key={id}
              type="button"
              disabled={!!busy}
              onClick={onClick}
              className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-edge bg-panel p-4 text-left transition-[border-color,transform] duration-150 ease-forest hover:border-accent active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-raised text-accent">
                {busy === id ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5" />}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-text">{label}</span>
                <span className="block text-[14px] text-muted">{hint}</span>
              </span>
            </button>
          ))}
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-label={t(T.csv)}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (!/\.csv$/i.test(f.name)) {
                setResult({ label: t(T.csv), error: t({ km: "សូមជ្រើសឯកសារ .csv", en: "Please choose a .csv file" }) });
                return;
              }
              if (f.size === 0 || f.size > 25 * 1024 * 1024) {
                setResult({ label: t(T.csv), error: t({ km: "ឯកសារត្រូវតែមានទិន្នន័យ និងមិនលើស 25 MB", en: "The file must not be empty and must be 25 MB or less" }) });
                return;
              }
              run("csv", t(T.csv), () => importCsv(f));
            }}
          />
        </div>
      </section>

      {result && (
        <Card role="status" className="mt-8 p-6">
          <h3 className="font-semibold text-text">
            {t(T.result)}: {result.label}
          </h3>
          {"error" in result ? (
            <p className="mt-2 text-danger">
              {t(T.failed)}: {result.error}
            </p>
          ) : (
            <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {result.lines.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-edge py-1 text-sm">
                  <dt className="text-muted">{k}</dt>
                  <dd className="break-all text-right font-mono text-text">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      )}

      <section className="mt-10" aria-labelledby="sys-runs">
        <h2 id="sys-runs" className="mb-2.5 text-base font-semibold text-text">{t(T.runs)}</h2>
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className={`${TABLE} min-w-[760px]`}>
              <thead className={THEAD}>
                <tr>
                  {RUN_COLUMNS.map((h, i) => (
                    <th key={h.en} scope="col" className={`${TH} ${i >= 4 ? "text-right" : ""}`}>
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {runs.length === 0 && (
                  <tr>
                    <td colSpan={RUN_COLUMNS.length}>
                      <EmptyState icon={History} title={t(T.none)} />
                    </td>
                  </tr>
                )}
                {runs.map((r) => (
                  <tr key={r.id} className={TR} title={r.message ?? undefined}>
                    <td className={`${TD} num`}>{r.id}</td>
                    <td className={`${TD} num whitespace-nowrap`}>{r.started_at.slice(0, 16).replace("T", " ")}</td>
                    <td className={TD}><Chip variant="closed">{r.trigger}</Chip></td>
                    <td className={TD}>
                      {r.status === "ok" || r.status === "success" ? (
                        <Chip variant="new" icon={Check}>{r.status}</Chip>
                      ) : r.status === "running" ? (
                        <Chip variant="team" icon={Loader2}>{r.status}</Chip>
                      ) : (
                        <Chip variant="bad" icon={X}>{r.status}</Chip>
                      )}
                    </td>
                    {[r.rows_read, r.cambodia_rows, r.inserted, r.updated, r.scored].map((v, i) => (
                      <td key={i} className={`${TD} num text-right`}>{v.toLocaleString("en-US")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
    </>
  );
}
