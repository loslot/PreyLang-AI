"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchReports, reviewReport, type FieldReport } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN_GHOST, PageHeader } from "@/components/admin/PageHeader";

const KIND = {
  fire: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" },
  farm_burning: { km: "ដុតចម្ការ", en: "Farm burning" },
  false_alarm: { km: "ការប្រកាសខុស", en: "False alarm" },
  put_out: { km: "បានពន្លត់", en: "Put out" },
};

export default function ReportsPage() {
  const { t, lang } = usePrefs();
  const [onlyNew, setOnlyNew] = useState(true);
  const [rows, setRows] = useState<FieldReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetchReports(onlyNew).then(setRows).catch((e) => setError(String(e.message)));
  }, [onlyNew]);
  useEffect(() => {
    load();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <>
      <PageHeader title={t(A.reports)} sub={lang === "km" ? "របាយការណ៍ពីក្រុមល្បាតតាមតំណ Telegram" : "Field reports from rangers via their Telegram link"}>
        <div role="group" className="flex rounded-md border border-edge p-0.5">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={onlyNew === v}
              onClick={() => setOnlyNew(v)}
              className={`min-h-10 rounded px-3 text-sm ${onlyNew === v ? "bg-text text-bg" : "text-muted"}`}
            >
              {v ? t(A.toReview) : lang === "km" ? "ទាំងអស់" : "All"}
            </button>
          ))}
        </div>
      </PageHeader>
      <div className="mx-auto w-full max-w-5xl px-4 py-4 md:px-6">
        {error && <p role="alert" className="text-text">{error}</p>}
        {rows && rows.length === 0 && <p className="py-6 text-muted">{lang === "km" ? "គ្មានរបាយការណ៍ត្រូវពិនិត្យ" : "Nothing to review"}</p>}
        <ul className="divide-y divide-edge border-y border-edge">
          {rows?.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-text">
                  {t(KIND[r.kind])} <span className="font-mono text-muted">· #{r.incident_id ?? "—"}</span>
                </p>
                {r.note && <p className="text-sm text-muted">{r.note}</p>}
                <p className="font-mono text-[13px] text-muted">
                  {r.created_at.slice(0, 16).replace("T", " ")} UTC{r.reporter ? ` · ${r.reporter}` : ""}
                </p>
                {r.has_photo && (
                  <a className="text-sm text-accent underline" href={`/api/v1/reports/${r.id}/photo`} target="_blank" rel="noreferrer">
                    {lang === "km" ? "មើលរូបថត" : "View photo"}
                  </a>
                )}
              </div>
              {r.reviewed_at ? (
                <span className="flex items-center gap-1 text-sm text-muted">
                  <Check aria-hidden className="h-4 w-4 text-accent" /> {t(A.done)}
                </span>
              ) : (
                <button type="button" className={BTN_GHOST} onClick={() => reviewReport(r.id).then(load)}>
                  {t(A.markReviewed)}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
