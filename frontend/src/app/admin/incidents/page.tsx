"use client";

import { AnimatePresence } from "motion/react";
import { CalendarDays, Download, Flame, Search, SearchX, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { exportIncidentsUrl, fetchIncidentDates, fetchIncidents, fetchStatus, type DateCount, type Incident } from "@/lib/api";
import { A, STATUS_ORDER, statusLabel } from "@/lib/adminStrings";
import { districtAt, loadDistricts, type District } from "@/lib/places";
import { formatDay, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { BTN_OUTLINE, BTN_PRIMARY, FilterSelect, PageHeader, SearchInput } from "@/components/admin/PageHeader";
import { Card, Chip, EmptyState } from "@/components/admin/ui";
import { IncidentDrawer } from "@/components/admin/IncidentDrawer";
import { IncidentTable, Pagination, placeLine } from "@/components/admin/IncidentTable";
import { RISK } from "@/components/ui/Risk";

const RISKS = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "NONE"] as const;
const PAGE_SIZE = 10;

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
    // Deep link from a field report: /admin/incidents?date=YYYY-MM-DD&incident=ID opens that incident.
    const q = new URLSearchParams(window.location.search);
    const linkDate = /^\d{4}-\d{2}-\d{2}$/.test(q.get("date") ?? "") ? q.get("date")! : "";
    const linkId = Number(q.get("incident"));
    if (Number.isInteger(linkId) && linkId > 0) setSelectedId(linkId);
    // A linked (older) date must be in the day list, so look further back then.
    fetchIncidentDates(linkDate ? 120 : 30).then((d) => {
      setDates(d);
      if (linkDate) setDay(linkDate);
      else if (d[0]) setDay(d[0].date);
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
      <EmptyState icon={Flame} title={day ? t(S.noFiresDay) : t(S.noData)} />
    ) : (
      <EmptyState
        icon={SearchX}
        title={t(A.noMatch)}
        action={
          filtered && (
            <button type="button" onClick={clearFilters} className={BTN_OUTLINE}>
              {t(A.clearFilters)}
            </button>
          )
        }
      />
    );

  return (
    <>
      <PageHeader
        icon={Flame}
        title={t(A.incidents)}
        sub={
          <>
            {t(A.subIncidents)}
            {day && (
              <>
                {" · "}
                <Chip variant="new" className="align-middle">
                  {t(A.viewing)}: {formatDay(day, lang, "short")}
                  {day === today ? ` (${t(A.today)})` : ""}
                </Chip>
              </>
            )}
          </>
        }
      >
        <a
          className={`${BTN_PRIMARY} ${!day ? "pointer-events-none opacity-50" : ""}`}
          href={exportIncidentsUrl({ date_from: day, date_to: day, status, risk_level: risk, protected_area: area })}
          aria-disabled={!day}
          download
        >
          <Download aria-hidden className="h-[18px] w-[18px]" /> {t(A.exportExcel)}
        </a>
      </PageHeader>

      {/* Filters */}
      <Card aria-label="Filters" className="mb-6 grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center lg:p-6">
        <FilterSelect solid label={t(S.chooseDay)} value={day} onChange={setDay} icon={<CalendarDays />} className="lg:w-[13.5rem]">
          {dates.length === 0 && <option value="">{t(S.noData)}</option>}
          {dates.map((d) => (
            <option key={d.date} value={d.date}>
              {formatDay(d.date, lang, "short")} {d.date.slice(0, 4)}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect solid label={t(A.status)} value={status} onChange={setStatus} className="lg:w-[10.5rem]">
          <option value="">{t(A.allStatuses)}</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {t(statusLabel(s))}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect solid label={t(A.riskLevel)} value={risk} onChange={setRisk} className="lg:w-[10.5rem]">
          <option value="">{t(A.allRisks)}</option>
          {RISKS.map((r) => (
            <option key={r} value={r}>
              {t(RISK[r].label)}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect solid label={t(A.areas)} value={area} onChange={setArea} className="lg:w-[10.5rem]">
          <option value="">{t(A.allAreas)}</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </FilterSelect>
        <div className="flex gap-3 sm:col-span-2 lg:min-w-[16rem] lg:flex-1">
          <SearchInput
            label={t(A.searchIncidents)}
            value={query}
            onChange={setQuery}
            icon={<Search />}
            className="flex-1"
            inputClassName="border-accent/70"
          />
          <button
            type="button"
            onClick={clearFilters}
            disabled={!filtered}
            aria-label={t(A.clearFilters)}
            title={t(A.clearFilters)}
            className="grid min-h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-accent text-on-accent transition-[filter,opacity] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
      </Card>

      {/* Table */}
      <Card aria-label={t(A.incidents)} className="overflow-hidden">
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
      </Card>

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
    </>
  );
}
