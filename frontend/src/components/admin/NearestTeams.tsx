"use client";

import { Check, Loader2, MapPin, Navigation, X } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchTeamRanking, type TeamRanking } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { btn } from "./PageHeader";

/**
 * "Nearest" button: opens every active team ranked by distance to the fire
 * (same order as automatic dispatch), so the admin can compare before assigning.
 * Choosing a row only selects that team; the admin still presses Assign.
 */
export function NearestTeams({
  incidentId,
  selectedId,
  onPick,
  disabled,
}: {
  incidentId: number;
  selectedId: string;
  onPick: (teamId: string) => void;
  disabled?: boolean;
}) {
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<TeamRanking | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A different incident means different distances.
  useEffect(() => {
    setOpen(false);
    setData(null);
    setError(null);
  }, [incidentId]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    fetchTeamRanking(incidentId)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [open, incidentId]);

  const panelId = `nearest-teams-${incidentId}`;

  return (
    <div>
      <button
        type="button"
        className={`${btn("default")} w-full`}
        aria-expanded={open}
        aria-controls={panelId}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X aria-hidden className="h-4 w-4" /> : <Navigation aria-hidden className="h-4 w-4" />}{" "}
        {open ? t({ km: "បិទបញ្ជីក្រុមជិតបំផុត", en: "Hide nearest teams" }) : t({ km: "ក្រុមជិតបំផុត", en: "Nearest teams" })}
      </button>

      {open && (
        <div id={panelId} className="mt-2 rounded-[12px] border border-edge bg-panel p-2">
          {error ? (
            <p role="alert" className="px-2 py-2 text-sm text-danger">
              {error}
            </p>
          ) : !data ? (
            <p className="flex items-center gap-2 px-2 py-2 text-sm text-muted" aria-busy="true">
              <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> {t({ km: "កំពុងគណនាចម្ងាយ…", en: "Measuring distances…" })}
            </p>
          ) : data.ranked.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted">
              {t({
                km: "គ្មានក្រុមណាមានទីតាំងមូលដ្ឋាន ឬតំបន់មូលដ្ឋានទេ។ សូមកំណត់វានៅទំព័រក្រុម។",
                en: "No team has a base location or base area yet. Set one on the Teams page.",
              })}
            </p>
          ) : (
            <ol className="flex flex-col gap-1" aria-label={t({ km: "ក្រុមតាមលំដាប់ចម្ងាយ", en: "Teams ranked by distance" })}>
              {data.ranked.map((r) => {
                const selected = selectedId === String(r.team_id);
                return (
                  <li key={r.team_id}>
                    <button
                      type="button"
                      onClick={() => onPick(String(r.team_id))}
                      aria-pressed={selected}
                      className={`flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors ${
                        selected ? "bg-accent/10 ring-1 ring-accent" : "hover:bg-raised"
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`num grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${
                          r.rank === 1 ? "bg-accent text-on-accent" : "bg-raised text-muted"
                        }`}
                      >
                        {r.rank}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-text">
                          <span className="sr-only">#{r.rank} </span>
                          {r.team_name}
                          {r.is_assigned && (
                            <span className="ml-2 rounded-full bg-raised px-2 py-0.5 text-[12px] font-medium text-muted">
                              {t({ km: "បានចាត់តាំង", en: "Assigned" })}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[13px] text-muted">
                          {r.same_area
                            ? t({ km: "មូលដ្ឋាននៅក្នុងតំបន់ភ្លើងនេះ", en: "Based in this fire's area" })
                            : r.basis === "station"
                              ? t({ km: "ពីស្ថានីយមូលដ្ឋាន", en: "From base station" })
                              : t({ km: `ពីព្រំតំបន់ ${r.base_area ?? ""}`, en: `From edge of ${r.base_area ?? "base area"}` })}
                          {!r.has_telegram && ` · ${t({ km: "គ្មាន Telegram", en: "No Telegram" })}`}
                        </span>
                      </span>
                      <span className="num flex shrink-0 items-center gap-1 text-sm font-semibold text-text">
                        <MapPin aria-hidden className="h-3.5 w-3.5 text-muted" />
                        {r.distance_km < 0.5 ? t({ km: "< 1 គ.ម", en: "< 1 km" }) : t({ km: `${Math.round(r.distance_km)} គ.ម`, en: `${Math.round(r.distance_km)} km` })}
                      </span>
                      {selected && <Check aria-hidden className="h-4 w-4 shrink-0 text-accent" strokeWidth={3} />}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {data && data.unranked.length > 0 && (
            <p className="mt-1 border-t border-edge px-2 pt-2 text-[13px] text-muted">
              {t({ km: "គ្មានទីតាំង (មិនអាចវាស់ចម្ងាយ)៖ ", en: "No location (distance unknown): " })}
              {data.unranked.map((u) => u.team_name).join(", ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
