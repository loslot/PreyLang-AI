"use client";

import { AnimatePresence } from "motion/react";
import { CalendarDays, Download, Search, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { exportIncidentsUrl, fetchIncidentDates, fetchIncidents, fetchStatus, type DateCount, type Incident } from "@/lib/api";
import { A, STATUS_ORDER, statusLabel } from "@/lib/adminStrings";
import { districtAt, loadDistricts, type District } from "@/lib/places";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { BTN, FilterSelect, SearchInput } from "@/components/admin/PageHeader";
import { IncidentDrawer } from "@/components/admin/IncidentDrawer";
import { IncidentTable, Pagination, placeLine } from "@/components/admin/IncidentTable";
import { RISK } from "@/components/ui/Risk";

const RISKS = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "NONE"] as const;
const PAGE_SIZE = 10;
const CARD = "rounded-2xl border border-edge bg-panel shadow-[var(--shadow-card)]";
const GREEN = "#16a34a";
const BLUE = "#2563eb";

function localIsoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function IncidentsPage() {
  const { t, lang } = usePrefs();
  const [dates, setDates] = useState<DateCount[]>([]);
  const [day, setDay] = useState<string>("");
  const [status, setStatus] = useState("");
  const [risk, setRisk] = useState("");
  const [area, setArea] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Incident[] | null>(null);
  const [ranked, setRanked] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [today, setToday] = useState("");
  const [shapes, setShapes] = useState<Awaited<ReturnType<typeof loadDistricts>> | null>(null);

  useEffect(() => {
    setToday(localIsoDate());
    fetchIncidentDates(30).then((d) => {
      setDates(d);
      if (d[0]) setDay(d[0].date);
      else setItems([]);
    });
    fetchStatus().then((s) => setRanked(s.model_loaded)).catch(() => setRanked(false));
    loadDistricts().then(setShapes).catch(() => setShapes([]));
  }, []);

  const load = useCallback(() => {
    if (!day) return;
    setItems(null);
    fetchIncidents(day)
      .then((r) => setItems(r.items))
      .catch(() => setItems([]));
  }, [day]);
  useEffect(load, [load]);

  // Any filter change starts from page 1.
  useEffect(() => setPage(1), [day, status, risk, area, query]);

  const places = useMemo(() => {
    const m = new Map<number, District | null>();
    if (shapes) for (const i of items ?? []) m.set(i.id, districtAt(shapes, i.latitude, i.longitude));
    return m;
  }, [items, shapes]);

  const areas = useMemo(() => [...new Set((items ?? []).map((i) => i.protected_area_name).filter(Boolean) as string[])].sort(), [items]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((i) => {
      if (status && i.status !== status) return false;
      if (risk && (risk === "NONE" ? i.risk_level !== null : i.risk_level !== risk)) return false;
      if (area && i.protected_area_name !== area) return false;
      if (!q) return true;
      const p = places.get(i.id);
      return [i.protected_area_name ?? t(S.outsidePA), p?.name, p?.province, placeLine(i, p), i.team_name, `#${i.id}`]
        .filter(Boolean)
        .some((s) => s!.toLowerCase().includes(q));
    });
  }, [items, status, risk, area, query, places, t]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  // Kept from the full day's list, so a workflow step that changes status never drops the open drawer.
  const selected = (items ?? []).find((i) => i.id === selectedId) ?? null;
  const isRanked = ranked && (items ?? []).some((i) => i.max_score !== null);
  const filtered = !!(status || risk || area || query);

  const clearFilters = () => {
    setStatus("");
    setRisk("");
    setArea("");
    setQuery("");
  };

  const onChanged = useCallback(
    (u: Incident) => setItems((xs) => xs?.map((x) => (x.id === u.id ? { ...x, ...u } : x)) ?? xs),
    [],
  );
  const onClose = useCallback(() => setSelectedId(null), []);

  const empty =
    items && items.length === 0 ? (
      <p className="text-muted">{day ? t(S.noFiresDay) : t(S.noData)}</p>
    ) : (
      <div className="flex flex-col items-center gap-3">
        <p className="text-muted">{t(A.noMatch)}</p>
        {filtered && (
          <button type="button" onClick={clearFilters} className="text-sm font-medium text-accent underline-offset-2 hover:underline">
            {t(A.clearFilters)}
          </button>
        )}
      </div>
    );

  return (
    <div className="relative min-h-full bg-bg">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 md:gap-5 md:p-6">
        {/* Header */}
        <header className={`${CARD} flex flex-wrap items-center justify-between gap-4 px-5 py-4 md:px-7 md:py-5`}>
          <div className="flex min-w-0 items-center gap-4 md:gap-5">
            <span
              aria-hidden
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md md:h-14 md:w-14"
              style={{ background: `linear-gradient(145deg, #3b82f6, ${BLUE} 60%, #1d4ed8)` }}
            >
              <ShieldAlert className="h-6 w-6 md:h-7 md:w-7" fill="currentColor" stroke={BLUE} strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-text md:text-[28px]">{t(A.incidents)}</h1>
              <p className="mt-0.5 text-[15px] text-muted">
                {today ? formatDay(today, lang, "long") : " "}
                {day && day !== today && (
                  <span className="ml-2 inline-flex items-center rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                    {t(A.viewing)}: {formatDay(day, lang, "short")}
                  </span>
                )}
              </p>
            </div>
          </div>
          <a
            className={`${BTN} rounded-xl border px-5 text-[15px] shadow-sm transition-colors hover:brightness-95 ${!day ? "pointer-events-none opacity-50" : ""}`}
            style={{
              borderColor: `${GREEN}80`,
              background: `${GREEN}14`,
              color: `color-mix(in srgb, ${GREEN} 80%, var(--color-text))`,
            }}
            href={exportIncidentsUrl({ date_from: day, date_to: day, status, risk_level: risk, protected_area: area })}
            aria-disabled={!day}
            download
          >
            <Download aria-hidden className="h-5 w-5" /> {t(A.exportExcel)}
          </a>
        </header>

        {/* Filters */}
        <section aria-label="Filters" className={`${CARD} grid grid-cols-1 gap-3 bg-raised/30 p-3 sm:grid-cols-2 md:p-4 lg:grid-cols-[repeat(4,minmax(0,13.5rem))_minmax(16rem,1fr)]`}>
          <FilterSelect label={t(S.chooseDay)} value={day} onChange={setDay} icon={<CalendarDays className="h-5 w-5 text-accent" />}>
            {dates.length === 0 && <option value="">{t(S.noData)}</option>}
            {dates.map((d) => (
              <option key={d.date} value={d.date}>
                {formatDay(d.date, lang, "short")} • {d.incidents}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label={t(A.status)} value={status} onChange={setStatus}>
            <option value="">{t(A.allStatuses)}</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {t(statusLabel(s))}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label={t(A.riskLevel)} value={risk} onChange={setRisk}>
            <option value="">{t(A.allRisks)}</option>
            {RISKS.map((r) => (
              <option key={r} value={r}>
                {t(RISK[r].label)}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label={t(A.areas)} value={area} onChange={setArea}>
            <option value="">{t(A.allAreas)}</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </FilterSelect>
          <SearchInput
            label={t(A.searchIncidents)}
            value={query}
            onChange={setQuery}
            icon={<Search className="h-5 w-5" />}
            className="sm:col-span-2 lg:col-span-1 lg:ml-auto lg:w-full lg:max-w-[20rem]"
          />
        </section>

        {/* Table */}
        <section aria-label={t(A.incidents)} className={`${CARD} overflow-hidden`}>
          <IncidentTable
            rows={pageRows}
            offset={(current - 1) * PAGE_SIZE + 1}
            ranked={isRanked}
            loading={items === null}
            places={places}
            selectedId={selectedId}
            onSelect={setSelectedId}
            empty={empty}
          />
          {items !== null && shown.length > 0 && <Pagination page={current} pageSize={PAGE_SIZE} total={shown.length} onPage={setPage} />}
        </section>
      </div>

      <AnimatePresence>
        {selected && (
          <IncidentDrawer
            key="drawer"
            incident={selected}
            ranked={isRanked}
            place={places.get(selected.id) ?? null}
            onClose={onClose}
            onChanged={onChanged}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
