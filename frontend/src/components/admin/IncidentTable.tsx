"use client";

import { ChevronLeft, ChevronRight, Clock3, MapPin, MoreHorizontal, CircleUserRound } from "lucide-react";
import type { Incident } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import type { District } from "@/lib/places";
import { usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { placeName } from "@/components/manager/GoHereFirst";
import { KEEP_DRAWER_OPEN } from "./IncidentDrawer";
import { PriorityBadge, ScoreBadge, StatusBadge } from "./IncidentBadges";

type T = ReturnType<typeof usePrefs>["t"];

export function placeLine(i: Incident, d: District | null | undefined): string {
  if (d) return `${d.name}, ${d.province}`;
  return `${i.latitude.toFixed(3)}, ${i.longitude.toFixed(3)}`;
}

function hhmm(i: Incident) {
  return i.local_time.length > 10 ? i.local_time.slice(11, 16) : i.local_time;
}

function Sanctuary({ i, t }: { i: Incident; t: T }) {
  return i.protected_area_name ? (
    <span className="text-text">{i.protected_area_name}</span>
  ) : (
    <span className="text-muted">{placeName(i, t)}</span>
  );
}

interface Props {
  rows: Incident[];
  /** Row number of the first row (1-based), used when the model ranking is off. */
  offset: number;
  ranked: boolean;
  loading: boolean;
  places: Map<number, District | null>;
  selectedId: number | null;
  onSelect: (id: number) => void;
  empty: React.ReactNode;
}

const COLS = 9;

export function IncidentTable({ rows, offset, ranked, loading, places, selectedId, onSelect, empty }: Props) {
  const { t } = usePrefs();
  const keep = { [KEEP_DRAWER_OPEN]: "" };

  const th = "whitespace-nowrap px-4 py-4 text-[15px] font-semibold text-text";
  const action = (i: Incident, sel = false) => (
    <button
      type="button"
      {...keep}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(i.id);
      }}
      aria-label={`${t(A.openDetails)}: ${placeName(i, t)}`}
      className={`surface grid h-8 w-10 place-items-center rounded-lg transition-colors ${
        sel ? "bg-accent/15 text-accent" : "bg-raised/70 text-text hover:bg-accent/10 hover:text-accent"
      }`}
    >
      <MoreHorizontal aria-hidden className="h-5 w-5" />
    </button>
  );

  return (
    <>
      {/* Tablet and desktop: table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="bg-raised/40">
            <tr className="border-b border-edge">
              <th scope="col" className={`${th} w-12`}>#</th>
              <th scope="col" className={th}>{t(A.place)}</th>
              <th scope="col" className={th}>{t(A.sanctuary)}</th>
              <th scope="col" className={`${th} text-center`}>{t(S.chanceTomorrow)}</th>
              <th scope="col" className={`${th} text-center`}>{t(S.priority)}</th>
              <th scope="col" className={th}>{t(S.localTime)}</th>
              <th scope="col" className={th}>{t(A.teams)}</th>
              <th scope="col" className={th}>{t(A.status)}</th>
              <th scope="col" className={`${th} text-center`}>{t(A.action)}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 6 }, (_, k) => (
                <tr key={k} className="border-b border-edge/60">
                  {Array.from({ length: COLS }, (_, c) => (
                    <td key={c} className="px-4 py-4">
                      <span className="block h-3.5 animate-pulse rounded bg-raised" style={{ width: `${50 + ((k + c) % 4) * 12}%` }} />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={COLS} className="px-4 py-14 text-center">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((i, idx) => {
                const sel = i.id === selectedId;
                return (
                  <tr
                    key={i.id}
                    {...keep}
                    onClick={() => onSelect(i.id)}
                    aria-selected={sel}
                    className={`group cursor-pointer border-b border-edge/60 transition-colors last:border-0 ${
                      sel ? "bg-accent/[0.07] shadow-[inset_3px_0_0_var(--color-accent)]" : "even:bg-raised/25 hover:bg-raised/60"
                    }`}
                  >
                    <td className="px-4 py-3 text-[15px] font-semibold text-text">{ranked ? i.priority_rank : offset + idx}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        {...keep}
                        title={placeLine(i, places.get(i.id))}
                        className="inline-flex items-center gap-2 text-left text-[15px] text-text underline-offset-2 hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(i.id);
                        }}
                      >
                        <MapPin aria-hidden className="h-4 w-4 shrink-0 text-text" fill="currentColor" stroke="var(--color-panel)" />
                        {places.get(i.id)?.name ?? placeLine(i, places.get(i.id))}
                      </button>
                    </td>
                    <td className="max-w-[18rem] px-4 py-3 text-[15px]">
                      <Sanctuary i={i} t={t} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ScoreBadge level={i.risk_level} score={i.max_score} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <PriorityBadge score={i.priority_score} showLabel />
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2 font-mono text-[15px] text-text">
                        <Clock3 aria-hidden className="h-4 w-4 text-muted" />
                        {hhmm(i)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2 text-text">
                        <CircleUserRound aria-hidden className="h-5 w-5 text-muted" strokeWidth={1.75} />
                        {i.team_name ? (
                          <span>{i.team_name}</span>
                        ) : (
                          <span className="sr-only">{t(A.unassigned)}</span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={i.status} />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <span className="inline-flex justify-center">{action(i, sel)}</span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Phones: cards */}
      <ul className="flex flex-col divide-y divide-edge md:hidden">
        {loading ? (
          Array.from({ length: 4 }, (_, k) => (
            <li key={k} className="flex flex-col gap-2 p-4">
              <span className="h-4 w-2/3 animate-pulse rounded bg-raised" />
              <span className="h-3 w-1/2 animate-pulse rounded bg-raised" />
              <span className="h-5 w-3/4 animate-pulse rounded bg-raised" />
            </li>
          ))
        ) : rows.length === 0 ? (
          <li className="px-4 py-12 text-center">{empty}</li>
        ) : (
          rows.map((i, idx) => {
            const sel = i.id === selectedId;
            return (
              <li key={i.id} {...keep}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={sel}
                  onClick={() => onSelect(i.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(i.id);
                    }
                  }}
                  className={`flex cursor-pointer gap-3 p-4 transition-colors ${sel ? "bg-accent/10" : "active:bg-raised/60"}`}
                >
                  <span className="mt-0.5 grid h-7 min-w-7 place-items-center rounded-md bg-raised px-1.5 font-mono text-xs font-semibold text-text">
                    {ranked ? i.priority_rank : offset + idx}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate">
                        <Sanctuary i={i} t={t} />
                      </p>
                      <span className="shrink-0 font-mono text-xs text-muted">{hhmm(i)}</span>
                    </div>
                    <p className="truncate text-sm text-muted">{placeLine(i, places.get(i.id))}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={i.status} />
                      <ScoreBadge level={i.risk_level} score={i.max_score} />
                      <PriorityBadge score={i.priority_score} showLabel />
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {t(A.teams)}: {i.team_name ?? t(A.unassigned)}
                    </p>
                  </div>
                </div>
              </li>
            );
          })
        )}
      </ul>
    </>
  );
}

/** Page list with ellipses: 1 … 4 5 6 … 12 */
function pageList(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, k) => k + 1);
  const out: (number | "…")[] = [1];
  const lo = Math.max(2, page - 1);
  const hi = Math.min(pages - 1, page + 1);
  if (lo > 2) out.push("…");
  for (let p = lo; p <= hi; p++) out.push(p);
  if (hi < pages - 1) out.push("…");
  out.push(pages);
  return out;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  noun,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  /** What is being counted; defaults to "incidents". */
  noun?: string;
}) {
  const { t } = usePrefs();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn =
    "num inline-flex h-[34px] min-w-[34px] items-center justify-center rounded-lg border px-2 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center gap-2.5 border-t border-edge px-4 py-3 text-[13px] text-muted">
      <p aria-live="polite">
        {t(A.showing)} <span className="num">{from}–{to}</span> {t(A.of)} <span className="num">{total}</span> {noun ?? t(A.incidentsWord)}
      </p>
      <div className="ml-auto flex items-center gap-1">
        <button type="button" className={`${btn} border-edge bg-panel text-text hover:bg-raised`} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t(A.prevPage)}>
          <ChevronLeft aria-hidden className="h-4 w-4" />
        </button>
        {pageList(page, pages).map((p, k) =>
          p === "…" ? (
            <span key={`e${k}`} aria-hidden className={`${btn} border-edge bg-panel opacity-40`}>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p)}
              aria-current={p === page ? "page" : undefined}
              aria-label={`Page ${p}`}
              className={`${btn} ${p === page ? "border-accent bg-accent text-on-accent" : "border-edge bg-panel text-text hover:bg-raised"}`}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className={`${btn} border-edge bg-panel text-text hover:bg-raised`} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t(A.nextPage)}>
          <ChevronRight aria-hidden className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
