"use client";

import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { U } from "@/lib/userStrings";
import { usePrefs } from "@/lib/prefs";

/** Searchable multi-select of protected areas. */
export function AreaPicker({ available, value, onChange, max = 20 }: {
  available: string[]; value: string[]; onChange: (v: string[]) => void; max?: number;
}) {
  const { t } = usePrefs();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const hits = needle ? available.filter((a) => a.toLowerCase().includes(needle)) : available;
    return [...hits].sort((a, b) => Number(value.includes(b)) - Number(value.includes(a)) || a.localeCompare(b));
  }, [available, q, value]);
  const toggle = (a: string) =>
    onChange(value.includes(a) ? value.filter((x) => x !== a) : value.length < max ? [...value, a] : value);
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <label className="relative flex items-center">
        <Search aria-hidden className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
        <span className="sr-only">{t(U.searchAreas)}</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t(U.searchAreas)}
          className="min-h-11 w-full rounded-md border border-edge bg-bg pl-9 pr-3 text-sm text-text placeholder:text-muted/70"
        />
      </label>
      <p className="text-[14px] text-muted">
        <span className="font-mono text-text">{value.length}</span> {t(U.chosen)} · max {max}
      </p>
      <ul className="scroll-quiet min-h-0 flex-1 overflow-y-auto rounded-md border border-edge" role="group" aria-label={t(U.follow)}>
        {list.map((a) => {
          const on = value.includes(a);
          return (
            <li key={a} className="border-b border-edge/60 last:border-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(a)}
                className="surface flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm"
              >
                <span
                  aria-hidden
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${on ? "border-accent bg-accent text-on-accent" : "border-edge"}`}
                >
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                <span className={on ? "text-text" : "text-muted"}>{a}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
