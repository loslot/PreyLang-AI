"use client";

import { useState } from "react";
import { fetchPublicDays, fetchSummary } from "@/lib/api";
import { S } from "@/lib/mini/strings";
import { formatDay } from "@/lib/prefs";
import { errorLabel, useMini } from "../context";
import { Choice, Failed, Loading, Note, Say, useLoad } from "../ui";
import { DataState, isStale, provinceName } from "./data";

export function Stats() {
  const { t, lang } = useMini();
  const [hours, setHours] = useState<"24" | "168" | "720">("168");
  const { data: s, error, retry } = useLoad(() => fetchSummary({ hours: Number(hours) }), hours);
  const { data: days } = useLoad(() => fetchPublicDays(30), "days");
  const sorted = [...(days ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const peak = Math.max(1, ...sorted.map((d) => d.detections ?? 0));
  const top = s?.top_provinces.slice(0, 5) ?? [];
  return (
    <div className="space-y-3">
      <Say>{t(S.statsAsk)}</Say>
      <Choice label={t(S.statsAsk)} value={hours} onChange={setHours} options={[{ value: "24", label: t(S.h24) }, { value: "168", label: t(S.d7) }, { value: "720", label: t(S.d30) }]} />
      {error ? <Failed text={t(errorLabel(error))} onRetry={retry} /> : !s ? <Loading /> : (
        <>
          <DataState lastImport={s.last_import_utc} stale={isStale(s.last_import_utc)} />
          {s.last_import_utc && (
            <>
              <section className="mini-card px-5 py-4">
                <p className="text-[42px] font-bold leading-tight">{s.total.toLocaleString("en-US")}</p>
                <p className="text-muted">{t(S.detections)}</p>
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-edge pt-3">
                  <p><b className="text-[20px]">{s.in_protected_areas.toLocaleString("en-US")}</b><span className="block text-[14px] text-muted">{t(S.inProtected)}</span></p>
                  <p><b className="text-[20px]">{s.provinces_affected}</b><span className="block text-[14px] text-muted">{t(S.provincesHit)}</span></p>
                </div>
              </section>
              {top.length > 0 && (
                <section className="mini-card px-5 py-4">
                  <h2 className="mb-2 text-[17px] font-semibold">{t(S.topProvinces)}</h2>
                  <ul className="space-y-3">
                    {top.map((p) => (
                      <li key={p.name}>
                        <p className="flex justify-between"><span>{provinceName(p.name, lang)}</span><b>{p.detections}</b></p>
                        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${(p.detections / top[0].detections) * 100}%` }} /></div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {sorted.length > 0 && (
                <section className="mini-card px-5 py-4">
                  <h2 className="mb-3 text-[17px] font-semibold">{t(S.daily)}</h2>
                  <p className="text-[13px] text-muted">{peak}</p>
                  <div role="img" aria-label={`${t(S.daily)}: ${sorted.filter((d) => d.detections !== null).map((d) => `${formatDay(d.date, lang, "short")} ${d.detections}`).join(", ")}`} className="flex h-32 items-end gap-[3px] border-b border-t border-edge">
                    {sorted.map((d) => (
                      <div key={d.date} title={`${formatDay(d.date, lang, "short")}: ${d.detections ?? "—"}`} className="min-w-0 flex-1 rounded-t-[4px] bg-accent"
                        style={{ height: d.detections === null ? 0 : `${Math.max(2, (d.detections / peak) * 100)}%` }} />
                    ))}
                  </div>
                  <p className="mt-1.5 flex justify-between text-[13px] text-muted"><span>{formatDay(sorted[0].date, lang, "short")}</span><span>{formatDay(sorted[sorted.length - 1].date, lang, "short")}</span></p>
                  {sorted.some((d) => d.detections === null) && <p className="mt-2 text-[13.5px] text-muted">{t(S.missingDay)}</p>}
                </section>
              )}
            </>
          )}
          <Note>{t(S.season)}</Note>
          <p className="px-1 text-[13.5px] text-muted">{t(S.notConfirmed)}. {t(S.source)}</p>
        </>
      )}
    </div>
  );
}
