"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fetchAdminUnits, type AdminUnit } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { Req } from "@/components/ui/Required";

/** A user's location as stored: official English names (empty string = not chosen). */
export type Location = { province: string; district: string; commune: string; village: string };
export const EMPTY_LOCATION: Location = { province: "", district: "", commune: "", village: "" };

const LEVELS = ["province", "district", "commune", "village"] as const;
type Level = (typeof LEVELS)[number];

const T = {
  province: { km: "ខេត្ត/រាជធានី", en: "Province" },
  district: { km: "ស្រុក/ខណ្ឌ", en: "District" },
  commune: { km: "ឃុំ/សង្កាត់", en: "Commune" },
  village: { km: "ភូមិ", en: "Village" },
  choose: { km: "ជ្រើសរើស…", en: "Select…" },
  first: {
    province: { km: "", en: "" },
    district: { km: "ជ្រើសខេត្តជាមុនសិន", en: "Select a province first" },
    commune: { km: "ជ្រើសស្រុកជាមុនសិន", en: "Select a district first" },
    village: { km: "ជ្រើសឃុំជាមុនសិន", en: "Select a commune first" },
  },
  loading: { km: "កំពុងផ្ទុក…", en: "Loading…" },
  failed: { km: "មិនអាចផ្ទុកបញ្ជីទីតាំងបានទេ។ សូមព្យាយាមម្តងទៀត។", en: "Could not load the location lists. Please try again." },
  retry: { km: "ព្យាយាមម្តងទៀត", en: "Try again" },
  saved: { km: "ទីតាំងដែលបានរក្សាទុក", en: "Saved location" },
  reselect: { km: "សូមជ្រើសម្តងទៀតពីបញ្ជី", en: "please select it again from the lists" },
};

// One request per parent code for the whole visit: the lists never change while the page is open.
const cache = new Map<string, Promise<AdminUnit[]>>();
function unitsUnder(parent: string): Promise<AdminUnit[]> {
  let p = cache.get(parent);
  if (!p) {
    p = fetchAdminUnits(parent).then((r) => r.items);
    p.catch(() => cache.delete(parent)); // let "Try again" refetch
    cache.set(parent, p);
  }
  return p;
}

const same = (unit: AdminUnit, name: string) => {
  const n = name.trim().toLowerCase();
  return !!n && (unit.en.toLowerCase() === n || unit.km === name.trim());
};

/**
 * Four linked dropdowns, province > district > commune > village, from the official MEF 2025 list.
 * Choose only, no typing. Names show in the site language; `onChange` always gets the English names.
 * A saved location that is not on the list (typed before the dropdowns) is shown so it can be chosen again.
 */
export function LocationSelect({ value, onChange, selectClassName, labelClassName, gridClassName, disabled = false }: {
  value: Location;
  onChange: (next: Location) => void;
  selectClassName: string;
  labelClassName: string;
  gridClassName?: string;
  disabled?: boolean;
}) {
  const { t, lang } = usePrefs();
  // codes[i] = chosen unit code at level i ("" = none); options[i] = choices at level i (null = not loaded / no parent)
  const [codes, setCodes] = useState<string[]>(["", "", "", ""]);
  const [options, setOptions] = useState<(AdminUnit[] | null)[]>([null, null, null, null]);
  const [loading, setLoading] = useState<number | null>(0);
  const [failed, setFailed] = useState(false);
  const [legacy, setLegacy] = useState<string | null>(null);
  const resolved = useRef("");

  // Load provinces, then walk down the saved location to preselect each level (runs again only when the
  // saved value changes from outside, e.g. account data arriving after first render).
  useEffect(() => {
    const key = LEVELS.map((l) => value[l]).join("|");
    if (key === resolved.current) return;
    let alive = true;
    (async () => {
      setFailed(false);
      try {
        setLoading(0);
        const nextOptions: (AdminUnit[] | null)[] = [await unitsUnder(""), null, null, null];
        if (!nextOptions[0]!.length) throw new Error("no provinces"); // list missing on the server
        const nextCodes = ["", "", "", ""];
        let parent = "";
        let missing = false;
        for (let i = 0; i < LEVELS.length; i++) {
          const list = i === 0 ? nextOptions[0]! : (nextOptions[i] = await unitsUnder(parent));
          const name = value[LEVELS[i]];
          const hit = name ? list.find((u) => same(u, name)) : undefined;
          if (!hit) { missing = !!name; break; }
          nextCodes[i] = hit.code;
          parent = hit.code;
        }
        if (!alive) return;
        resolved.current = key;
        setOptions(nextOptions);
        setCodes(nextCodes);
        const saved = LEVELS.map((l) => value[l]).filter(Boolean).reverse().join(", ");
        setLegacy(missing ? saved : null);
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(null);
      }
    })();
    return () => { alive = false; };
  }, [value]);

  async function pick(level: number, code: string) {
    const nextCodes = codes.map((c, i) => (i < level ? c : i === level ? code : ""));
    const nextOptions = options.map((o, i) => (i <= level ? o : null));
    setCodes(nextCodes);
    setOptions(nextOptions);
    setLegacy(null);
    const names = (i: number) => (nextCodes[i] ? options[i]?.find((u) => u.code === nextCodes[i])?.en ?? "" : "");
    const next: Location = { province: names(0), district: names(1), commune: names(2), village: names(3) };
    resolved.current = LEVELS.map((l) => next[l]).join("|");
    onChange(next);
    if (code && level < LEVELS.length - 1) {
      setLoading(level + 1);
      try {
        const list = await unitsUnder(code);
        setOptions((cur) => cur.map((o, i) => (i === level + 1 ? list : o)));
      } catch {
        setFailed(true);
      } finally {
        setLoading(null);
      }
    }
  }

  function retry() {
    resolved.current = "";
    setFailed(false);
    setOptions([null, null, null, null]);
    onChange({ ...value }); // new object: re-runs the loader
  }

  return (
    <div className="flex flex-col gap-3">
      {legacy && (
        <p className="rounded-xl border border-warn/40 bg-warn-soft px-3.5 py-2.5 text-[14px] text-text">
          {t(T.saved)}: <span className="font-medium">{legacy}</span> — {t(T.reselect)}
        </p>
      )}
      <div className={gridClassName ?? "grid grid-cols-1 gap-3 min-[400px]:grid-cols-2"}>
        {LEVELS.map((level: Level, i) => {
          const list = options[i];
          const waiting = loading === i;
          const off = disabled || !list || waiting;
          const placeholder = waiting ? t(T.loading) : !list && i > 0 ? t(T.first[level]) : t(T.choose);
          return (
            <label key={level} className={labelClassName}>
              <span>{t(T[level])}<Req /></span>
              <span className="relative block">
                <select
                  required
                  disabled={off}
                  value={codes[i]}
                  onChange={(e) => pick(i, e.target.value)}
                  className={`${selectClassName} w-full appearance-none pr-10 disabled:cursor-not-allowed disabled:opacity-60 ${codes[i] ? "" : "text-faint"}`}
                >
                  <option value="">{placeholder}</option>
                  {list?.map((u) => (
                    <option key={u.code} value={u.code} className="text-text" lang={lang}>
                      {lang === "km" ? u.km : u.en}
                    </option>
                  ))}
                </select>
                {waiting
                  ? <Loader2 aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-faint" />
                  : <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />}
              </span>
            </label>
          );
        })}
      </div>
      {failed && (
        <p role="alert" className="text-[14px] text-danger">
          {t(T.failed)}{" "}
          <button type="button" onClick={retry} className="font-medium text-accent underline-offset-4 hover:underline">{t(T.retry)}</button>
        </p>
      )}
    </div>
  );
}
