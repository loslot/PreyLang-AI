"use client";

import { useEffect, useState } from "react";
import { fetchAreaSummary, type AreaSummary } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { PageHeader } from "@/components/admin/PageHeader";

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <span aria-hidden className="flex h-6 w-28 items-end gap-0.5">
      {values.map((v, i) => (
        <span key={i} className="flex-1 rounded-t-sm" style={{ height: `${Math.max(6, (v / max) * 100)}%`, background: v ? "#7DD3FC" : "#232B36" }} />
      ))}
    </span>
  );
}

export default function AreasPage() {
  const { t, lang } = usePrefs();
  const [data, setData] = useState<AreaSummary | null>(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    fetchAreaSummary().then(setData).catch(() => setData(null));
  }, []);
  const rows = data ? (showAll ? data.areas : data.areas.filter((a) => a.incidents_7d > 0)) : [];
  return (
    <>
      <PageHeader title={t(A.areas)} sub={data ? `${t(S.last7Days)} · ${formatDay(data.as_of, lang, "long")}` : t(S.noData)}>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="h-4 w-4 accent-[#7DD3FC]" />
          {lang === "km" ? "បង្ហាញតំបន់ទាំងអស់" : "Show all areas"}
        </label>
      </PageHeader>
      <div className="overflow-x-auto md:px-6">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-muted">
            <tr className="border-b border-edge">
              <th className="px-3 py-2 font-medium">{lang === "km" ? "តំបន់ការពារ" : "Protected area"}</th>
              <th className="px-3 py-2 text-right font-medium">{t(A.firesToday)}</th>
              <th className="px-3 py-2 text-right font-medium">7d</th>
              <th className="px-3 py-2 font-medium">{t(S.last7Days)}</th>
            </tr>
          </thead>
          <tbody>
            {data && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-muted">{lang === "km" ? "គ្មានភ្លើងក្នុងតំបន់ការពារ ៧ ថ្ងៃចុងក្រោយ" : "No fires in protected areas in the last 7 days"}</td>
              </tr>
            )}
            {rows.map((a) => (
              <tr key={a.name} className="border-b border-edge/60">
                <td className="px-3 py-2.5">
                  <span className="text-text">{a.name}</span>
                  <span className="block text-[13px] text-muted">{[a.category, a.province].filter(Boolean).join(" · ")}</span>
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-text">{a.incidents_today}</td>
                <td className="px-3 py-2.5 text-right font-mono text-text">{a.incidents_7d}</td>
                <td className="px-3 py-2.5"><Spark values={a.trend_7d} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
