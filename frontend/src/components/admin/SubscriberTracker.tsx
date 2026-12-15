"use client";

import { Link2, Link2Off, Loader2, RefreshCw, ShieldCheck, Users, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { fetchTelegramTracking, type TelegramTracking } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { cambodiaTime } from "@/lib/time";

const T = {
  title: { km: "តាមដានអ្នកជាវ និងក្រុមអ្នកល្បាត", en: "Subscribers & ranger groups" },
  refresh: { km: "ធ្វើបច្ចុប្បន្នភាព", en: "Refresh" },
  close: { km: "បិទ", en: "Close" },
  subs: { km: "អ្នកជាវ Bot", en: "Bot subscribers" },
  total: { km: "សរុប", en: "Total" },
  new7: { km: "ថ្មី ៧ ថ្ងៃ", en: "New, 7 days" },
  new30: { km: "ថ្មី ៣០ ថ្ងៃ", en: "New, 30 days" },
  withAreas: { km: "តាមដានតំបន់", en: "Following areas" },
  growth: { km: "កំណើន ៣០ ថ្ងៃ", en: "Growth, last 30 days" },
  lang: { km: "ភាសា", en: "Language" },
  topAreas: { km: "តំបន់ដែលគេតាមដានច្រើន", en: "Most followed areas" },
  noAreas: { km: "មិនទាន់មានការតាមដានតំបន់ទេ", en: "No area subscriptions yet" },
  rangers: { km: "ក្រុមអ្នកល្បាត", en: "Ranger groups" },
  active: { km: "សកម្ម", en: "Active" },
  linked: { km: "ភ្ជាប់ Telegram", en: "Telegram linked" },
  unlinked: { km: "សកម្ម តែមិនទាន់ភ្ជាប់", en: "Active, not linked" },
  noTeams: { km: "មិនទាន់មានក្រុមទេ", en: "No ranger groups yet" },
  manage: { km: "គ្រប់គ្រងក្រុម", en: "Manage teams" },
  team: { km: "ក្រុម", en: "Group" },
  telegram: { km: "Telegram", en: "Telegram" },
  open: { km: "ករណីបើក", en: "Open incidents" },
  tasks: { km: "ភារកិច្ចបានផ្ញើ", en: "Tasks sent" },
  last: { km: "ផ្ញើចុងក្រោយ", en: "Last task" },
  inactive: { km: "អសកម្ម", en: "Inactive" },
  never: { km: "មិនទាន់", en: "Never" },
  privacy: {
    km: "បង្ហាញតែចំនួនសរុប — មិនបង្ហាញ Telegram ID របស់អ្នកជាវទេ។",
    en: "Counts only — subscriber Telegram IDs are never shown.",
  },
};

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="rounded-[12px] border border-edge bg-bg p-3">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={`num mt-1 text-[22px] font-semibold ${tone ?? "text-text"}`}>{value}</p>
    </div>
  );
}

export default function SubscriberTracker({ onClose }: { onClose: () => void }) {
  const { t, lang } = usePrefs();
  const [data, setData] = useState<TelegramTracking | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchTelegramTracking()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const s = data?.subscribers;
  const r = data?.ranger_groups;
  const maxNew = s ? Math.max(1, ...s.growth_30d.map((g) => g.new)) : 1;
  const fmt = (n: number) => n.toLocaleString("en-US");

  return (
    <section aria-label={t(T.title)} className="mt-4 rounded-[12px] border border-accent/40 bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold text-text">{t(T.title)}</h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="surface inline-flex min-h-10 items-center gap-1.5 rounded-[12px] border border-edge px-3 text-[14px] text-text disabled:opacity-50"
          >
            {loading ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <RefreshCw aria-hidden className="h-4 w-4" />}
            {t(T.refresh)}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(T.close)}
            className="surface inline-flex min-h-10 items-center rounded-[12px] border border-edge px-3 text-text"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mt-3 text-[14px] text-fire-critical">{error}</p>}
      {!data && !error && <p className="mt-3 text-[14px] text-muted">…</p>}

      {s && r && (
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          {/* Subscribers */}
          <div>
            <h4 className="flex items-center gap-1.5 text-[15px] font-semibold text-text">
              <Users aria-hidden className="h-4 w-4" /> {t(T.subs)}
            </h4>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Stat label={t(T.total)} value={fmt(s.total)} />
              <Stat label={t(T.withAreas)} value={fmt(s.with_area_subscriptions)} />
              <Stat label={t(T.new7)} value={`+${fmt(s.new_7d)}`} tone="text-success" />
              <Stat label={t(T.new30)} value={`+${fmt(s.new_30d)}`} tone="text-success" />
            </div>

            <p className="mt-3 text-[13px] text-muted">{t(T.growth)}</p>
            <div className="mt-1 flex h-16 items-end gap-[2px]" role="img" aria-label={t(T.growth)}>
              {s.growth_30d.map((g) => (
                <div
                  key={g.date}
                  title={`${g.date}: +${g.new} (${g.total})`}
                  className="flex-1 rounded-t-[2px] bg-accent"
                  style={{ height: `${g.new ? Math.max(8, (g.new / maxNew) * 100) : 3}%`, opacity: g.new ? 1 : 0.25 }}
                />
              ))}
            </div>

            <p className="mt-3 text-[13px] text-muted">
              {t(T.lang)}:{" "}
              {Object.entries(s.by_language).length === 0
                ? "—"
                : Object.entries(s.by_language).map(([k, v]) => `${k.toUpperCase()} ${fmt(v)}`).join(" · ")}
            </p>

            <p className="mt-3 text-[13px] text-muted">{t(T.topAreas)}</p>
            {s.top_areas.length === 0 ? (
              <p className="mt-1 text-[14px] text-muted">{t(T.noAreas)}</p>
            ) : (
              <ul className="mt-1 divide-y divide-edge text-[14px]">
                {s.top_areas.map((a) => (
                  <li key={a.area} className="flex justify-between py-1.5">
                    <span className="text-text">{a.area}</span>
                    <span className="num text-muted">{fmt(a.count)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[12px] text-faint">{t(T.privacy)}</p>
          </div>

          {/* Ranger groups */}
          <div>
            <div className="flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-[15px] font-semibold text-text">
                <ShieldCheck aria-hidden className="h-4 w-4" /> {t(T.rangers)}
              </h4>
              <Link href="/admin/teams" className="text-[13px] text-accent hover:underline">{t(T.manage)}</Link>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Stat label={t(T.total)} value={fmt(r.total)} />
              <Stat label={t(T.active)} value={fmt(r.active)} />
              <Stat label={t(T.linked)} value={fmt(r.telegram_linked)} tone="text-success" />
              <Stat label={t(T.unlinked)} value={fmt(r.active_unlinked)} tone={r.active_unlinked ? "text-fire-medium" : undefined} />
            </div>

            {r.groups.length === 0 ? (
              <p className="mt-3 text-[14px] text-muted">{t(T.noTeams)}</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="text-muted">
                    <tr>
                      <th className="py-1.5 pr-2 font-normal">{t(T.team)}</th>
                      <th className="py-1.5 pr-2 font-normal">{t(T.telegram)}</th>
                      <th className="py-1.5 pr-2 text-right font-normal">{t(T.open)}</th>
                      <th className="py-1.5 pr-2 text-right font-normal">{t(T.tasks)}</th>
                      <th className="py-1.5 font-normal">{t(T.last)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-edge">
                    {r.groups.map((g) => (
                      <tr key={g.id} className={g.active ? "" : "opacity-60"}>
                        <td className="py-1.5 pr-2 text-text">
                          {g.name}
                          {!g.active && <span className="ml-1 text-muted">({t(T.inactive)})</span>}
                          {g.base_area && <span className="block text-[12px] text-muted">{g.base_area}</span>}
                        </td>
                        <td className="py-1.5 pr-2">
                          {g.telegram_linked ? (
                            <Link2 aria-label={t(T.linked)} className="h-4 w-4 text-success" />
                          ) : (
                            <Link2Off aria-label={t(T.unlinked)} className="h-4 w-4 text-fire-medium" />
                          )}
                        </td>
                        <td className="num py-1.5 pr-2 text-right text-text">{g.open_incidents}</td>
                        <td className="num py-1.5 pr-2 text-right text-text">{g.tasks_sent}</td>
                        <td className="num py-1.5 text-muted">
                          {g.last_task_at ? `${cambodiaTime(g.last_task_at, lang)} ICT` : t(T.never)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
