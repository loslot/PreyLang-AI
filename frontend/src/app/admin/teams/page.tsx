"use client";

import { Crosshair, Loader2, MapPin, Navigation, Pencil, Phone, Plus, Power, Send, Trash2, User, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createTeam, deleteTeam, fetchAreaSummary, fetchAutoAssign, fetchTeams, isTelegramChatId, runAutoAssign, updateTeam, type AutoAssignStatus, type Team } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN, BTN_PRIMARY, btn, INPUT, INPUT_ICON, PageHeader, SelectChevron } from "@/components/admin/PageHeader";
import { Pagination } from "@/components/admin/IncidentTable";
import { Banner, Card, CardHeader, Chip, EmptyState, TABLE, TD, TH, THEAD, TR, TableSkeleton } from "@/components/admin/ui";

type TeamForm = { name: string; leader: string; base_area: string; phone: string; telegram_chat_id: string; location: string };
const empty: TeamForm = { name: "", leader: "", base_area: "", phone: "", telegram_chat_id: "", location: "" };

/** "12.5432, 105.1234" (as copied from Google Maps) -> [lat, lon]; "" -> [null, null]; invalid -> undefined. */
function parseLocation(v: string): [number | null, number | null] | undefined {
  const s = v.trim();
  if (!s) return [null, null];
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return undefined;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : undefined;
}
const fmtLoc = (tm: Pick<Team, "base_lat" | "base_lon">) =>
  tm.base_lat != null && tm.base_lon != null ? `${tm.base_lat.toFixed(5)}, ${tm.base_lon.toFixed(5)}` : "";

const PAGE_SIZE = 10;
const FIELD = `${INPUT} pl-10`;
const ICON = INPUT_ICON;

function Field({ label, required, icon, children }: { label: string; required?: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-text">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      <span className="relative block">
        {icon}
        {children}
      </span>
    </label>
  );
}

export default function TeamsPage() {
  const { t, lang } = usePrefs();
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [form, setForm] = useState<TeamForm>(empty);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [areaNames, setAreaNames] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const formRef = useRef<HTMLElement>(null);
  const [auto, setAuto] = useState<AutoAssignStatus | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoNote, setAutoNote] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const load = useCallback(() => {
    fetchTeams().then(setTeams).catch((e) => setError(String(e.message)));
    fetchAutoAssign().then(setAuto).catch(() => setAuto(null));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    fetchAreaSummary()
      .then((s) => setAreaNames([...new Set(s.areas.map((a) => a.name))].sort()))
      .catch(() => setAreaNames([]));
  }, []);

  const field = (key: keyof TeamForm, value: string) => setForm((v) => ({ ...v, [key]: value }));
  function startEdit(tm: Team) {
    setEditing(tm.id);
    setForm({ name: tm.name, leader: tm.leader ?? "", base_area: tm.base_area ?? "", phone: tm.phone ?? tm.contact ?? "", telegram_chat_id: tm.telegram_chat_id ?? "", location: fmtLoc(tm) });
    setError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function clearForm() { setEditing(null); setForm(empty); }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const chat = form.telegram_chat_id.trim();
    if (chat && !isTelegramChatId(chat)) {
      setError(lang === "km"
        ? "តំណអញ្ជើញ Telegram ឬ @username មិនអាចទទួលសារ bot បានទេ។ ប្រើលេខ chat ID របស់ក្រុម (ជាទូទៅចាប់ផ្តើមដោយ -100)។"
        : "Telegram invite links cannot receive bot messages. Use the group's numeric chat ID (usually starts with -100).");
      return;
    }
    const loc = parseLocation(form.location);
    if (!loc) {
      setError(lang === "km" ? "ទីតាំងមិនត្រឹមត្រូវ។ ប្រើទម្រង់ 12.5432, 105.1234" : "Invalid location. Use the format 12.5432, 105.1234 (latitude, longitude).");
      return;
    }
    setSaving(true);
    const payload = { base_lat: loc[0], base_lon: loc[1], name: form.name.trim(), leader: form.leader.trim() || null, base_area: form.base_area.trim() || null,
      phone: form.phone.trim() || null, contact: form.phone.trim() || null, telegram_chat_id: form.telegram_chat_id.trim() || null,
      active: teams?.find((x) => x.id === editing)?.active ?? true };
    try {
      if (editing === null) await createTeam(payload);
      else await updateTeam(editing, payload);
      clearForm(); load();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setSaving(false); }
  }

  const toggleActive = (tm: Team) =>
    updateTeam(tm.id, { name: tm.name, base_area: tm.base_area, contact: tm.contact, leader: tm.leader, phone: tm.phone, telegram_chat_id: isTelegramChatId(tm.telegram_chat_id) ? tm.telegram_chat_id : null, base_lat: tm.base_lat, base_lon: tm.base_lon, active: !tm.active })
      .then(load)
      .catch((e) => setError(e.message));

  function useMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { field("location", `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`); setLocating(false); },
      (e) => { setError(e.message); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function runAuto() {
    if (!window.confirm(lang === "km" ? "ចាត់តាំងក្រុមជិតបំផុត ហើយផ្ញើការងារទៅក្រុម Telegram ឥឡូវនេះ?" : "Assign the nearest teams and send their private tasks now?")) return;
    setAutoBusy(true); setAutoNote(null); setError(null);
    try {
      const r = await runAutoAssign();
      setAutoNote(lang === "km"
        ? `បានចាត់តាំង ${r.assigned.length} · បានផ្ញើ ${r.sent.length} · បរាជ័យ ${r.failed.length} · គ្មានក្រុមក្បែរ ${r.no_team_in_range.length}`
        : `Assigned ${r.assigned.length} · sent ${r.sent.length} · not delivered ${r.failed.length} · no team in range ${r.no_team_in_range.length}`);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setAutoBusy(false); }
  }

  const km = lang === "km";
  // Keep a saved value selectable even if it is not one of today's known areas.
  const areaOptions = useMemo(
    () => (form.base_area && !areaNames.includes(form.base_area) ? [form.base_area, ...areaNames] : areaNames),
    [areaNames, form.base_area],
  );

  const list = teams ?? [];
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const muted = <span className="text-muted">—</span>;

  return (
    <>
      <PageHeader icon={Users} title={t(A.teams)} sub={t(A.subTeams)} />

      {/* Add / edit form */}
      <Card ref={formRef} className="scroll-mt-4 overflow-hidden">
        <CardHeader
          icon={editing === null ? Plus : Pencil}
          iconClass="rounded-full bg-accent text-on-accent"
          title={editing === null ? (km ? "បន្ថែមក្រុមថ្មី" : "Add new team") : (km ? "កែប្រែក្រុម" : "Edit team")}
        />
        <form onSubmit={save} className="grid grid-cols-1 gap-x-4 gap-y-4 p-5 md:grid-cols-2">
          <Field label={km ? "ឈ្មោះក្រុម" : "Team name"} required icon={<Users aria-hidden className={ICON} />}>
            <input required maxLength={100} className={FIELD} placeholder={km ? "បញ្ចូលឈ្មោះក្រុម" : "Enter team name"} value={form.name} onChange={(e) => field("name", e.target.value)} />
          </Field>
          <Field label={km ? "ប្រធានក្រុម (ស្រេចចិត្ត)" : "Team lead (optional)"} icon={<User aria-hidden className={ICON} />}>
            <input maxLength={100} className={FIELD} placeholder={km ? "បញ្ចូលឈ្មោះប្រធានក្រុម" : "Enter team lead name"} value={form.leader} onChange={(e) => field("leader", e.target.value)} />
          </Field>
          <Field label={km ? "តំបន់មូលដ្ឋាន" : "Base area"} icon={<MapPin aria-hidden className={ICON} />}>
            {areaOptions.length > 0 ? (
              <>
                <select
                  className={`${FIELD} appearance-none pr-10 ${form.base_area ? "" : "text-muted"}`}
                  value={form.base_area}
                  onChange={(e) => field("base_area", e.target.value)}
                >
                  <option value="">{km ? "ជ្រើសរើសតំបន់មូលដ្ឋាន" : "Select base area"}</option>
                  {areaOptions.map((a) => (
                    <option key={a} value={a} className="text-text">
                      {a}
                    </option>
                  ))}
                </select>
                <SelectChevron />
              </>
            ) : (
              <input maxLength={255} className={FIELD} placeholder={km ? "បញ្ចូលតំបន់មូលដ្ឋាន" : "Enter base area"} value={form.base_area} onChange={(e) => field("base_area", e.target.value)} />
            )}
          </Field>
          <Field label={km ? "ទូរស័ព្ទ (សម្រាប់ទាក់ទងដោយផ្ទាល់)" : "Phone (for manual contact)"} icon={<Phone aria-hidden className={ICON} />}>
            <input type="tel" inputMode="tel" maxLength={64} className={FIELD} placeholder={km ? "បញ្ចូលលេខទូរស័ព្ទ" : "Enter phone number"} value={form.phone} onChange={(e) => field("phone", e.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Field label={km ? "ទីតាំងមូលដ្ឋានក្រុម (រយៈទទឹង, រយៈបណ្តោយ) — សម្រាប់ចាត់តាំងក្រុមជិតបំផុត" : "Team base location (latitude, longitude) — used to assign the nearest team"} icon={<Navigation aria-hidden className={ICON} />}>
              <span className="flex gap-2">
                <input className={FIELD} placeholder="12.54321, 105.12345" value={form.location} onChange={(e) => field("location", e.target.value)} />
                <button type="button" onClick={useMyLocation} disabled={locating} className={`${BTN} shrink-0`}>
                  {locating ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Crosshair aria-hidden className="h-4 w-4" />}
                  {km ? "ទីតាំងខ្ញុំ" : "Use my location"}
                </button>
              </span>
            </Field>
            <p className="mt-1 text-[13px] text-muted">{km ? "ចុចខាងស្តាំលើទីតាំងក្នុង Google Maps ដើម្បីចម្លងលេខ រួចបិទភ្ជាប់នៅទីនេះ។" : "In Google Maps, right-click the ranger station to copy its numbers, then paste them here."}</p>
          </div>
          <div className="md:col-span-2">
            <Field label={km ? "Telegram group numeric chat ID" : "Telegram group numeric chat ID"} icon={<Send aria-hidden className={ICON} />}>
              <input maxLength={128} inputMode="numeric" className={FIELD} placeholder="-1001234567890" value={form.telegram_chat_id} onChange={(e) => field("telegram_chat_id", e.target.value)} />
            </Field>
          </div>
          <Banner tone="info" className="md:col-span-2">
            {km ? "បន្ថែម bot ទៅក្នុងក្រុម រួចផ្ញើ /chatid ក្នុងក្រុម ដើម្បីយកលេខ ID។ បញ្ចូលលេខ ID (ជាទូទៅចាប់ផ្តើមដោយ -100) នៅទីនេះ។ តំណអញ្ជើញ ឬ @username មិនអាចប្រើសម្រាប់ផ្ញើសារបានទេ។" : "Add the bot to the group, then send /chatid there to get its ID. Enter the numeric ID here (usually starts with -100). Invite links and @usernames cannot be used as message destinations."}
          </Banner>
          {error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger md:col-span-2">{error}</p>}
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <button disabled={saving} type="submit" className={BTN_PRIMARY}>
              <Send aria-hidden className="h-4 w-4" />
              {saving ? (km ? "កំពុងរក្សាទុក…" : "Saving…") : editing === null ? (km ? "បន្ថែមក្រុម" : "Add team") : (km ? "រក្សាទុកការកែប្រែ" : "Save changes")}
            </button>
            {editing !== null && (
              <button type="button" className={BTN} onClick={clearForm}>
                <X aria-hidden className="h-4 w-4" /> {km ? "បោះបង់" : "Cancel"}
              </button>
            )}
          </div>
        </form>
      </Card>

      {/* Automatic nearest-team dispatch */}
      <Card className="mt-8 overflow-hidden">
        <CardHeader
          icon={Navigation}
          title={km ? "ចាត់តាំងក្រុមជិតបំផុតដោយស្វ័យប្រវត្តិ" : "Automatic nearest-team dispatch"}
          right={<Chip variant={auto?.enabled ? "new" : "closed"}>{auto === null ? "…" : auto.enabled ? (km ? "បើក" : "On") : (km ? "បិទ" : "Off")}</Chip>}
        />
        <div className="flex flex-col gap-3 p-5 text-[14px]">
          <p className="text-muted">
            {km
              ? `បន្ទាប់ពីទាញទិន្នន័យ NASA នីមួយៗ ករណីថ្មីដែលមានឱកាស ≥ ${auto?.min_score_pct ?? 55}% ត្រូវចាត់តាំងទៅក្រុមសកម្មដែលនៅជិតបំផុត (ក្នុង ${auto?.max_km ?? 150} គ.ម) ហើយផ្ញើទីតាំង និងតំណរាយការណ៍ឯកជនទៅក្រុម Telegram របស់ក្រុមនោះ។`
              : `After each NASA import, new incidents with a ≥ ${auto?.min_score_pct ?? 55}% chance are assigned to the nearest active team (within ${auto?.max_km ?? 150} km), and that team's Telegram group gets the exact location and private report link.`}
            {auto && !auto.enabled && (km ? " បើកដោយដាក់ AUTO_ASSIGN_ENABLED=true ក្នុង backend/.env។" : " Turn on with AUTO_ASSIGN_ENABLED=true in backend/.env.")}
          </p>
          {auto && auto.teams_with_location === 0 && (
            <Banner tone="info">{km ? "មិនទាន់មានក្រុមណាមានទីតាំងមូលដ្ឋានទេ — កែប្រែក្រុម ហើយបញ្ចូលទីតាំង។" : "No team has a base location yet — edit a team and add its location."}</Banner>
          )}
          {auto && auto.pending.length > 0 ? (
            <ul className="divide-y divide-edge rounded-xl border border-edge">
              {auto.pending.map((p) => (
                <li key={p.incident_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="text-text">#{p.incident_id} · {p.area} · <span className="num">{p.score_pct}%</span></span>
                  <span className={p.team_name ? (p.can_send ? "text-text" : "text-danger") : "text-muted"}>
                    {p.team_name
                      ? `→ ${p.team_name} (~${Math.round(p.distance_km ?? 0)} km)${p.can_send ? "" : km ? " · គ្មាន chat ID" : " · no valid chat ID"}`
                      : km ? "គ្មានក្រុមក្នុងចម្ងាយ" : "no team in range"}
                  </span>
                </li>
              ))}
            </ul>
          ) : auto && <p className="text-muted">{km ? "គ្មានករណីថ្មីដែលត្រូវចាត់តាំងទេ។" : "No new incidents waiting for a team."}</p>}
          {autoNote && <p role="status" className="text-accent">{autoNote}</p>}
          <div>
            <button type="button" onClick={runAuto} disabled={autoBusy || !auto?.pending.some((p) => p.team_id)} className={BTN_PRIMARY}>
              {autoBusy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Send aria-hidden className="h-4 w-4" />}
              {km ? "ចាត់តាំង និងផ្ញើឥឡូវនេះ" : "Assign & send now"}
            </button>
          </div>
        </div>
      </Card>

      {/* Existing teams */}
      <Card className="mt-8 overflow-hidden">
        <CardHeader
          icon={Users}
          title={km ? "ក្រុមដែលមានស្រាប់" : "Existing teams"}
          right={<Chip variant="closed">{km ? `សរុប៖ ${list.length} ក្រុម` : `Total: ${list.length} ${list.length === 1 ? "team" : "teams"}`}</Chip>}
        />
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[1040px]`}>
            <thead className={THEAD}>
              <tr>
                <th scope="col" className={`${TH} w-12`}>#</th>
                <th scope="col" className={TH}>{km ? "ឈ្មោះក្រុម" : "Team name"}</th>
                <th scope="col" className={TH}>{km ? "ប្រធានក្រុម" : "Team lead"}</th>
                <th scope="col" className={TH}>{km ? "តំបន់មូលដ្ឋាន" : "Base area"}</th>
                <th scope="col" className={TH}>{km ? "ទូរស័ព្ទ" : "Phone"}</th>
                <th scope="col" className={TH}>{km ? "ក្រុម Telegram" : "Telegram group"}</th>
                <th scope="col" className={TH}>{t(A.status)}</th>
                <th scope="col" className={`${TH} text-center`}>{km ? "សកម្មភាព" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              {teams === null ? (
                <TableSkeleton rows={3} cols={8} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState icon={Users} title={km ? "មិនទាន់មានក្រុម" : "No teams yet"}>
                      {km ? "បន្ថែមក្រុមល្បាតដំបូងរបស់អ្នកខាងលើ។" : "Add your first ranger team above."}
                    </EmptyState>
                  </td>
                </tr>
              ) : (
                rows.map((tm, idx) => {
                  const phone = tm.phone ?? tm.contact;
                  return (
                    <tr key={tm.id} className={`${TR} ${editing === tm.id ? "bg-raised/60" : ""} ${tm.active ? "" : "opacity-60"}`}>
                      <td className={`${TD} num text-muted`}>{(current - 1) * PAGE_SIZE + idx + 1}</td>
                      <td className={TD}>
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <Users aria-hidden className="h-[15px] w-[15px] text-accent" />
                          <span className="font-semibold text-text">{tm.name}</span>
                          {tm.open_incidents > 0 && (
                            <Chip variant="new">
                              <span className="num">{tm.open_incidents}</span> {km ? "ករណីបើក" : "open"}
                            </Chip>
                          )}
                        </span>
                      </td>
                      <td className={`${TD} text-text`}>{tm.leader || muted}</td>
                      <td className={TD}>
                        {tm.base_area ? (
                          <span className="inline-flex items-center gap-1.5 text-text">
                            <MapPin aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                            {tm.base_area}
                          </span>
                        ) : muted}
                        {fmtLoc(tm) ? (
                          <p className="num mt-1 text-xs text-muted">{fmtLoc(tm)}</p>
                        ) : (
                          <p className="mt-1 text-xs text-muted">{km ? "គ្មានទីតាំង" : "No location"}</p>
                        )}
                      </td>
                      <td className={TD}>
                        {phone ? (
                          <a href={`tel:${phone}`} className="num inline-flex items-center gap-1.5 text-text underline-offset-2 hover:underline">
                            <Phone aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                            {phone}
                          </a>
                        ) : muted}
                      </td>
                      <td className={TD}>
                        {tm.telegram_chat_id ? (
                          <span className="inline-flex items-center gap-1.5 text-secondary">
                            <Send aria-hidden className="h-[15px] w-[15px] shrink-0" />
                            {tm.telegram_chat_id}
                          </span>
                        ) : muted}
                        {tm.telegram_chat_id && !isTelegramChatId(tm.telegram_chat_id) && (
                          <p className="mt-1 text-xs text-danger">{km ? "⚠ Chat ID មិនត្រឹមត្រូវ — ចុច កែប្រែ ហើយបញ្ចូលលេខ ID (-100…)" : "⚠ Invalid Telegram chat ID — click Edit and enter the numeric ID (-100…)"}</p>
                        )}
                      </td>
                      <td className={TD}>
                        {tm.active ? <Chip variant="new">{t(A.active)}</Chip> : <Chip variant="closed">{km ? "បានផ្អាក" : "Paused"}</Chip>}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>
                        <span className="flex items-center justify-center gap-1.5">
                          <button type="button" onClick={() => startEdit(tm)} className={btn("outline", "sm")}>
                            <Pencil aria-hidden className="h-3.5 w-3.5" /> {km ? "កែប្រែ" : "Edit"}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleActive(tm)}
                            title={tm.active ? (km ? "ផ្អាក" : "Pause") : (km ? "បើក" : "Activate")}
                            aria-label={tm.active ? (km ? "ផ្អាក" : "Pause") : (km ? "បើក" : "Activate")}
                            className={`${btn("default", "sm")} ${tm.active ? "" : "!text-accent"}`}
                          >
                            <Power aria-hidden className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={tm.open_incidents > 0}
                            title={tm.open_incidents > 0 ? (km ? "ដោះការចាត់តាំងករណីបើកសិន" : "Unassign or close open incidents first") : undefined}
                            onClick={() => { if (window.confirm(km ? `លុបក្រុម ${tm.name}?` : `Delete team ${tm.name}?`)) deleteTeam(tm.id).then(load).catch((e) => setError(e.message)); }}
                            className={btn("danger", "sm")}
                          >
                            <Trash2 aria-hidden className="h-3.5 w-3.5" /> {km ? "លុប" : "Delete"}
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {list.length > 0 && (
          <Pagination page={current} pageSize={PAGE_SIZE} total={list.length} onPage={setPage} noun={km ? "ក្រុម" : list.length === 1 ? "team" : "teams"} />
        )}
      </Card>
    </>
  );
}
