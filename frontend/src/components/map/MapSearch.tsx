"use client";

import { Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { L } from "@/lib/liveStrings";
import { usePrefs } from "@/lib/prefs";
import type * as GeoJSON from "geojson";

export interface Place {
  type: "province" | "district" | "commune" | "area";
  name: string;
  district?: string | null;
  province?: string | null;
  bbox: [number, number, number, number];
}

let cache: Promise<Place[]> | null = null;

function bboxOf(geom: GeoJSON.Geometry): [number, number, number, number] {
  let w = 180, s = 90, e = -180, n = -90;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") {
      const [x, y] = c as number[];
      w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  if ("coordinates" in geom) walk(geom.coordinates);
  return [w, s, e, n];
}

/** Provinces, districts, communes (geoBoundaries) and protected areas (ODC), loaded once. */
export function loadPlaces(): Promise<Place[]> {
  cache ??= Promise.all([
    fetch("/geo/admin_index.json").then((r) => r.json() as Promise<Place[]>),
    fetch("/geo/protected_areas.geojson").then((r) => r.json() as Promise<GeoJSON.FeatureCollection>),
  ])
    .then(([admin, pa]) => [
      ...admin,
      ...pa.features
        .filter((f) => f.geometry && f.properties?.name)
        .map((f) => ({ type: "area" as const, name: String(f.properties!.name), bbox: bboxOf(f.geometry) })),
    ])
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}

const ORDER = { province: 0, area: 1, district: 2, commune: 3 };

/**
 * Place search. With `collapsible` (phones) it starts as a round search button and opens into
 * the input when pressed; it folds back after a pick, on the close button, or on blur when empty.
 */
export function MapSearch({ onPick, className = "", collapsible = false }: { onPick: (p: Place) => void; className?: string; collapsible?: boolean }) {
  const { t } = usePrefs();
  const [places, setPlaces] = useState<Place[]>([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState(!collapsible);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (collapsible && expanded) input.current?.focus();
  }, [collapsible, expanded]);

  const collapse = () => {
    if (!collapsible) return;
    setOpen(false);
    setExpanded(false);
  };

  useEffect(() => {
    loadPlaces().then(setPlaces).catch(() => undefined);
  }, []);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return places
      .filter((p) => p.name.toLowerCase().includes(s))
      .sort((a, b) => {
        const pa = a.name.toLowerCase().startsWith(s) ? 0 : 1;
        const pb = b.name.toLowerCase().startsWith(s) ? 0 : 1;
        return pa - pb || ORDER[a.type] - ORDER[b.type] || a.name.localeCompare(b.name);
      })
      .slice(0, 8);
  }, [q, places]);

  const pick = (p: Place) => {
    onPick(p);
    setQ(p.name);
    setOpen(false);
    input.current?.blur();
    collapse();
  };

  if (!expanded) {
    return (
      <button type="button" onClick={() => setExpanded(true)} aria-label={t(L.searchPlaceholder)} title={t(L.searchPlaceholder)}
        className={`pointer-events-auto grid h-9 w-9 place-items-center rounded-full border border-edge bg-panel/95 text-text shadow-(--shadow-card) backdrop-blur transition-colors hover:bg-raised ${className}`}>
        <Search aria-hidden className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div className={`pointer-events-auto relative ${className}`}>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && results[active] ? `${id}-${active}` : undefined}
        aria-label={t(L.searchPlaceholder)}
        placeholder={t(L.searchPlaceholder)}
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          const empty = !e.currentTarget.value.trim();
          setTimeout(() => { setOpen(false); if (empty) collapse(); }, 150);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && results[active]) { e.preventDefault(); pick(results[active]); }
          else if (e.key === "Escape") { setOpen(false); collapse(); }
        }}
        className={`w-full rounded-[12px] border border-edge bg-bg pl-9 pr-9 text-text placeholder:text-faint focus:border-accent focus:outline-none ${collapsible ? "min-h-10 text-[14px] shadow-(--shadow-card)" : "min-h-11 text-[15px]"}`}
      />
      {(q || collapsible) && (
        <button type="button" aria-label={t(L.close)} onMouseDown={(e) => e.preventDefault()}
          onClick={() => { if (q) { setQ(""); input.current?.focus(); } else collapse(); }}
          className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center text-faint hover:text-text">
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
      {open && q.trim().length >= 2 && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-[12px] border border-edge bg-panel py-1 shadow-[var(--shadow-card)]">
          {results.length === 0 && <li className="px-3 py-2 text-[14px] text-muted">{t(L.searchNone)}</li>}
          {results.map((p, i) => (
            <li key={`${p.type}-${p.name}-${p.district ?? ""}-${i}`} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2 ${i === active ? "bg-raised" : ""}`}>
              <span className="min-w-0">
                <span className="block truncate text-[15px] text-text" lang="en">{p.name}</span>
                {(p.district || p.province) && (
                  <span className="block truncate text-[13px] text-faint" lang="en">{[p.district, p.province].filter(Boolean).join(", ")}</span>
                )}
              </span>
              <span className="shrink-0 text-[13px] text-muted">{t(L.kind[p.type])}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
