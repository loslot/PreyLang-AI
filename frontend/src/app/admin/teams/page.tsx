"use client";

import { Loader2, MapPin, Navigation, Pencil, Phone, Plus, Power, Send, Trash2, User, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createTeam, deleteTeam, fetchAreaSummary, fetchAutoAssign, fetchTeams, isTelegramChatId, runAutoAssign, setTeamActive, updateTeam, type AutoAssignStatus, type Team } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN, BTN_PRIMARY, btn, INPUT, INPUT_ICON, PageHeader, SelectChevron } from "@/components/admin/PageHeader";
import { Pagination } from "@/components/admin/IncidentTable";
import { Banner, Card, CardHeader, Chip, EmptyState, TABLE, TD, TH, THEAD, TR, TableSkeleton } from "@/components/admin/ui";
import { RequiredLegend } from "@/components/ui/Required";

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

// Phone: Cambodia only. The form keeps the digits after +855 (no leading 0); saved as "+855" + digits.
const KH_CODE = "+855";
/** Any stored number ("012 345 678", "+855 12 345 678") -> the digits after +855. */
function toLocalDigits(phone: string): string {
  let d = phone.replace(/\D/g, "");
  // Only a full international number loses its 855 (Cellcard numbers can start with 85 themselves).
  if (d.length > 9 && d.startsWith("855")) d = d.slice(3);
  return d.replace(/^0+/, "").slice(0, 9);
}

function Field({ label, required, icon, children }: { label: string; required?: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[14px] font-medium text-text">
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
    setForm({ name: tm.name, leader: tm.leader ?? "", base_area: tm.base_area ?? "", phone: toLocalDigits(tm.phone ?? tm.contact ?? ""), telegram_chat_id: tm.telegram_chat_id ?? "", location: fmtLoc(tm) });
    setError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function clearForm() { setEditing(null); setForm(empty); }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const missing = ([
      ["name", km ? "ឈ្មោះក្រុម" : "Team name"],
      ["leader", km ? "ប្រធានក្រុម" : "Team lead"],
      ["base_area", km ? "តំបន់មូលដ្ឋាន" : "Base area"],
      ["phone", km ? "ទូរស័ព្ទ" : "Phone"],
      ["telegram_chat_id", "Telegram group chat ID"],
    ] as [keyof TeamForm, string][]).filter(([k]) => !form[k].trim()).map(([, label]) => label);
    if (missing.length) {
      setError((km ? "សូមបំពេញ៖ " : "Please fill in: ") + missing.join(", "));
      return;
    }
    if (areaNames.length && !areaNames.includes(form.base_area)) {
      setError(km ? "សូមជ្រើសតំបន់មូលដ្ឋានពីបញ្ជី។" : "Please select the base area from the list.");
      return;
    }
    if (!/^[1-9][0-9]{7,8}$/.test(form.phone)) {
      setError(km ? "លេខទូរស័ព្ទមិនត្រឹមត្រូវ៖ បញ្ចូលលេខ ៨ ឬ ៩ ខ្ទង់ បន្ទាប់ពី +855 (ឧ. 12 345 678)។" : "Phone number is not valid: enter the 8 or 9 digits after +855 (e.g. 12 345 678).");
      return;
    }
    const chat = form.telegram_chat_id.trim();
    const owner = teams?.find((x) => x.id !== editing && x.telegram_chat_id?.trim() === chat);
    if (owner) {
      setError(km
        ? `ក្រុម Telegram នេះត្រូវបានប្រើដោយក្រុម «${owner.name}» រួចហើយ។ ក្រុមនីមួយៗត្រូវការក្រុម Telegram ផ្ទាល់ខ្លួន។`
        : `This Telegram group is already used by team "${owner.name}". Each team needs its own group.`);
      return;
    }
    if (!isTelegramChatId(chat)) {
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
    const payload = { base_lat: loc[0], base_lon: loc[1], name: form.name.trim(), leader: form.leader.trim(), base_area: form.base_area.trim(),
      phone: KH_CODE + form.phone, contact: KH_CODE + form.phone, telegram_chat_id: chat,
      active: teams?.find((x) => x.id === editing)?.active ?? true };
    try {
      if (editing === null) await createTeam(payload);
      else await updateTeam(editing, payload);
      clearForm(); load();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setSaving(false); }
  }

  const toggleActive = (tm: Team) =>
    setTeamActive(tm.id, !tm.active)
      .then(load)
      .catch((e) => setError(e.message));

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

  function confirmDelete(tm: Team) {
    const n = tm.open_incidents;
    const msg = n > 0
      ? (km
        ? `ក្រុម ${tm.name} មានករណីបើក ${n}។ ដកក្រុមចេញពីករណីទាំងនោះ (របាយការណ៍ត្រូវរក្សាទុក) ហើយលុបក្រុម?`
        : `Team ${tm.name} has ${n} open incident(s). Remove the team from them (field reports are kept) and delete it?`)
      : (km ? `លុបក្រុម ${tm.name}?` : `Delete team ${tm.name}?`);
    if (window.confirm(msg)) deleteTeam(tm.id, n > 0).then(load).catch((e) => setError(e.message));
  }

  function renderActions(tm: Team) {
    return (
      <>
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
        <button type="button" onClick={() => confirmDelete(tm)} className={btn("danger", "sm")}>
          <Trash2 aria-hidden className="h-3.5 w-3.5" /> {km ? "លុប" : "Delete"}
        </button>
      </>
    );
  }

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
          <Field label={km ? "ប្រធានក្រុម" : "Team lead"} required icon={<User aria-hidden className={ICON} />}>
            <input required maxLength={100} className={FIELD} placeholder={km ? "បញ្ចូលឈ្មោះប្រធានក្រុម" : "Enter team lead name"} value={form.leader} onChange={(e) => field("leader", e.target.value)} />
          </Field>
          <Field label={km ? "តំបន់មូលដ្ឋាន" : "Base area"} required icon={<MapPin aria-hidden className={ICON} />}>
            {areaOptions.length > 0 ? (
              <>
                <select
                  required
                  className={`${FIELD} appearance-none pr-10 ${form.base_area ? "" : "text-muted"}`}
                  value={form.base_area}
                  onChange={(e) => field("base_area", e.target.value)}
                >
                  <option value="">{km ? "ជ្រើសរើសតំបន់មូលដ្ឋាន" : "Select base area"}</option>
                  {areaOptions.map((a) => (
                    <option key={a} value={a} className="text-text">
                      {a}{areaNames.includes(a) ? "" : km ? " (មិនមានក្នុងបញ្ជី — សូមជ្រើសថ្មី)" : " (not in list — choose again)"}
                    </option>
                  ))}
                </select>
                <SelectChevron />
              </>
            ) : (
              <input required maxLength={255} className={FIELD} placeholder={km ? "បញ្ចូលតំបន់មូលដ្ឋាន" : "Enter base area"} value={form.base_area} onChange={(e) => field("base_area", e.target.value)} />
            )}
          </Field>
          <Field label={km ? "ទូរស័ព្ទ (សម្រាប់ទាក់ទងដោយផ្ទាល់)" : "Phone (for manual contact)"} required icon={<Phone aria-hidden className={ICON} />}>
            <span aria-hidden className="num pointer-events-none absolute left-10 top-1/2 -translate-y-1/2 border-r border-edge pr-2 text-[15px] font-medium text-muted">{KH_CODE}</span>
            <input
              required
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              pattern="[1-9][0-9]{7,8}"
              aria-label={km ? "លេខទូរស័ព្ទ បន្ទាប់ពី +855" : "Phone number after +855"}
              className={`${FIELD} num pl-[5.5rem]`}
              placeholder="12 345 678"
              value={form.phone}
              // Digits only: drops letters, signs and spaces as they are typed or pasted, plus the
              // leading 0 or 855 people often add, since +855 is already shown.
              onChange={(e) => field("phone", toLocalDigits(e.target.value))}
            />
          </Field>
          <div className="md:col-span-2">
            <Field label={km ? "ទីតាំងប៉ុស្តិ៍ឧទ្យានុរក្ស (ស្រេចចិត្ត — ច្បាស់ជាង)" : "Ranger station location (optional — more precise)"} icon={<Navigation aria-hidden className={ICON} />}>
              <input className={FIELD} placeholder="12.54321, 105.12345" value={form.location} onChange={(e) => field("location", e.target.value)} />
            </Field>
            <p className="mt-1 text-[14px] text-muted">{km
              ? "ក្រុមត្រូវបានផ្គូផ្គងតាម តំបន់មូលដ្ឋាន ខាងលើ៖ ភ្លើងក្នុងតំបន់នោះ → ក្រុមនេះមុនគេ។ បើស្គាល់ទីតាំងប៉ុស្តិ៍ពិតប្រាកដ ចុចខាងស្តាំលើវាក្នុង Google Maps ចម្លងលេខ រួចបិទភ្ជាប់នៅទីនេះ។"
              : "Teams are matched by the Base area above: a fire inside that area goes to this team first. If you know the exact ranger station, right-click it in Google Maps, copy the numbers and paste them here for more precise distances."}</p>
          </div>
          <div className="md:col-span-2">
            <Field label={km ? "Telegram group numeric chat ID" : "Telegram group numeric chat ID"} required icon={<Send aria-hidden className={ICON} />}>
              <input required maxLength={128} inputMode="numeric" className={FIELD} placeholder="-1001234567890" value={form.telegram_chat_id} onChange={(e) => field("telegram_chat_id", e.target.value)} />
            </Field>
          </div>
          <RequiredLegend className="md:col-span-2" />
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
        <div className="flex flex-col gap-3 p-5 text-[15px]">
          <p className="text-muted">
            {km
              ? `ពីរដងក្នុងមួយថ្ងៃ (០៦:០០ និង ១៧:០០) ករណីថ្មីដែលមានឱកាស ≥ ${auto?.min_score_pct ?? 55}% ត្រូវចាត់តាំងទៅក្រុមសកម្មដែលនៅជិតបំផុត (ក្នុង ${auto?.max_km ?? 150} គ.ម) ហើយផ្ញើទីតាំង និងតំណរាយការណ៍ឯកជនទៅក្រុម Telegram របស់ក្រុមនោះ។`
              : `Twice a day (06:00 and 17:00 Cambodia time; nothing 20:00–06:00), new incidents with a ≥ ${auto?.min_score_pct ?? 55}% chance are assigned to the nearest active team (within ${auto?.max_km ?? 150} km), and that team's Telegram group gets the exact location and private report link.`}
            {auto && !auto.enabled && (km ? " បើកដោយដាក់ AUTO_ASSIGN_ENABLED=true ក្នុង backend/.env។" : " Turn on with AUTO_ASSIGN_ENABLED=true in backend/.env.")}
          </p>
          {auto && auto.teams_with_location === 0 && (
            <Banner tone="info">{km ? "មិនទាន់មានក្រុមណាមានតំបន់មូលដ្ឋាន ឬទីតាំងទេ — កែប្រែក្រុម ហើយជ្រើសតំបន់មូលដ្ឋាន។" : "No team has a base area or station location yet — edit a team and select its base area."}</Banner>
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
        <div className="hidden overflow-x-auto xl:block">
          <table className={TABLE}>
            <thead className={THEAD}>
              <tr>
                <th scope="col" className={`${TH} w-10 px-3 2xl:w-12 2xl:px-4`}>#</th>
                <th scope="col" className={`${TH} px-3 2xl:px-4`}>{km ? "ឈ្មោះក្រុម" : "Team name"}</th>
                <th scope="col" className={`${TH} px-3 2xl:px-4`}>{km ? "ប្រធានក្រុម" : "Team lead"}</th>
                <th scope="col" className={`${TH} px-3 2xl:px-4`}>{km ? "តំបន់មូលដ្ឋាន" : "Base area"}</th>
                <th scope="col" className={`${TH} px-3 2xl:px-4`}>{km ? "ទូរស័ព្ទ" : "Phone"}</th>
                <th scope="col" className={`${TH} px-3 2xl:px-4`}>{km ? "ក្រុម Telegram" : "Telegram group"}</th>
                <th scope="col" className={`${TH} px-3 2xl:px-4`}>{t(A.status)}</th>
                <th scope="col" className={`${TH} px-3 text-center 2xl:px-4`}>{km ? "សកម្មភាព" : "Actions"}</th>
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
                  const twin = tm.telegram_chat_id && list.find((x) => x.id !== tm.id && x.telegram_chat_id === tm.telegram_chat_id);
                  const badChat = Boolean(tm.telegram_chat_id && !isTelegramChatId(tm.telegram_chat_id));
                  return (
                    <tr key={tm.id} className={`${TR} ${editing === tm.id ? "bg-raised/60" : ""} ${tm.active ? "" : "opacity-60"}`}>
                      <td className={`${TD} num px-3 text-muted 2xl:px-4`}>{(current - 1) * PAGE_SIZE + idx + 1}</td>
                      <td className={`${TD} px-3 2xl:px-4`}>
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <Users aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                          <span className="font-semibold text-text">{tm.name}</span>
                          {tm.open_incidents > 0 && (
                            <Chip variant="new">
                              <span className="num">{tm.open_incidents}</span> {km ? "ករណីបើក" : "open"}
                            </Chip>
                          )}
                        </span>
                      </td>
                      <td className={`${TD} px-3 text-text 2xl:px-4`}>{tm.leader || muted}</td>
                      <td className={`${TD} max-w-[200px] px-3 2xl:px-4`}>
                        {tm.base_area ? (
                          <span className="inline-flex items-center gap-1.5 text-text">
                            <MapPin aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                            <span className="min-w-0 break-words">{tm.base_area}</span>
                          </span>
                        ) : muted}
                        {fmtLoc(tm) ? (
                          <p className="num mt-1 text-[14px] text-muted">{km ? "ប៉ុស្តិ៍៖ " : "Station: "}{fmtLoc(tm)}</p>
                        ) : !tm.base_area ? (
                          <p className="mt-1 text-[14px] text-danger">{km ? "មិនអាចផ្គូផ្គងដោយស្វ័យប្រវត្តិ" : "Cannot be auto-matched"}</p>
                        ) : null}
                      </td>
                      <td className={`${TD} whitespace-nowrap px-3 2xl:px-4`}>
                        {phone ? (
                          <a href={`tel:${phone}`} className="num inline-flex items-center gap-1.5 text-text underline-offset-2 hover:underline">
                            <Phone aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                            {phone}
                          </a>
                        ) : muted}
                      </td>
                      <td className={`${TD} px-3 2xl:px-4`}>
                        {tm.telegram_chat_id ? (
                          <span className="num inline-flex items-center gap-1.5 text-secondary">
                            <Send aria-hidden className="h-[15px] w-[15px] shrink-0" />
                            <span className="break-all">{tm.telegram_chat_id}</span>
                          </span>
                        ) : muted}
                        {twin && (
                          <p className="mt-1 text-[14px] text-danger">
                            {km ? `⚠ ក្រុមដូចគ្នានឹង «${twin.name}» — កែប្រែ ហើយប្រើក្រុមផ្សេង` : `⚠ Same group as "${twin.name}" — edit and use a different group`}
                          </p>
                        )}
                        {badChat && (
                          <p className="mt-1 text-[14px] text-danger">{km ? "⚠ Chat ID មិនត្រឹមត្រូវ — ចុច កែប្រែ ហើយបញ្ចូលលេខ ID (-100…)" : "⚠ Invalid Telegram chat ID — click Edit and enter the numeric ID (-100…)"}</p>
                        )}
                      </td>
                      <td className={`${TD} px-3 2xl:px-4`}>
                        {tm.active ? <Chip variant="new">{t(A.active)}</Chip> : <Chip variant="closed">{km ? "បានផ្អាក" : "Paused"}</Chip>}
                      </td>
                      <td className={`${TD} whitespace-nowrap px-3 2xl:px-4`}>
                        <span className="flex items-center justify-center gap-1.5">
                          {renderActions(tm)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ul className="flex flex-col divide-y divide-edge xl:hidden">
          {teams === null ? (
            Array.from({ length: 3 }, (_, k) => (
              <li key={k} className="flex flex-col gap-2.5 p-4 sm:p-5">
                <span className="h-4 w-1/2 animate-pulse rounded bg-raised" />
                <span className="h-3.5 w-2/3 animate-pulse rounded bg-raised" />
                <span className="h-8 w-44 animate-pulse rounded bg-raised" />
              </li>
            ))
          ) : rows.length === 0 ? (
            <li>
              <EmptyState icon={Users} title={km ? "មិនទាន់មានក្រុម" : "No teams yet"}>
                {km ? "បន្ថែមក្រុមល្បាតដំបូងរបស់អ្នកខាងលើ។" : "Add your first ranger team above."}
              </EmptyState>
            </li>
          ) : (
            rows.map((tm, idx) => {
              const phone = tm.phone ?? tm.contact;
              const twin = tm.telegram_chat_id && list.find((x) => x.id !== tm.id && x.telegram_chat_id === tm.telegram_chat_id);
              const badChat = Boolean(tm.telegram_chat_id && !isTelegramChatId(tm.telegram_chat_id));
              return (
                <li
                  key={tm.id}
                  className={`flex flex-col gap-3 p-4 transition-colors sm:p-5 md:flex-row md:items-start md:justify-between md:gap-4 ${editing === tm.id ? "bg-raised/60" : ""} ${tm.active ? "" : "opacity-60"}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num text-[13px] text-muted">#{(current - 1) * PAGE_SIZE + idx + 1}</span>
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-text">
                        <Users aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                        <span className="break-words">{tm.name}</span>
                      </span>
                      {tm.active ? <Chip variant="new">{t(A.active)}</Chip> : <Chip variant="closed">{km ? "បានផ្អាក" : "Paused"}</Chip>}
                      {tm.open_incidents > 0 && (
                        <Chip variant="new">
                          <span className="num">{tm.open_incidents}</span> {km ? "ករណីបើក" : "open"}
                        </Chip>
                      )}
                    </div>

                    <div className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                      <p className="flex min-w-0 items-center gap-1.5 text-text">
                        <User aria-hidden className="h-[15px] w-[15px] shrink-0 text-muted" />
                        <span className="truncate">{tm.leader || muted}</span>
                      </p>
                      <p className="flex min-w-0 items-center gap-1.5 text-text">
                        <Phone aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                        {phone ? (
                          <a href={`tel:${phone}`} className="num truncate underline-offset-2 hover:underline">
                            {phone}
                          </a>
                        ) : muted}
                      </p>
                      <div className="min-w-0 sm:col-span-2">
                        <p className="flex min-w-0 items-start gap-1.5 text-text">
                          <MapPin aria-hidden className="mt-0.5 h-[15px] w-[15px] shrink-0 text-accent" />
                          <span className="min-w-0 break-words">{tm.base_area || muted}</span>
                        </p>
                        {fmtLoc(tm) ? (
                          <p className="num mt-0.5 pl-5 text-[14px] text-muted">{km ? "ប៉ុស្តិ៍៖ " : "Station: "}{fmtLoc(tm)}</p>
                        ) : !tm.base_area ? (
                          <p className="mt-0.5 pl-5 text-[14px] text-danger">{km ? "មិនអាចផ្គូផ្គងដោយស្វ័យប្រវត្តិ" : "Cannot be auto-matched"}</p>
                        ) : null}
                      </div>
                      <div className="min-w-0 sm:col-span-2">
                        <p className="flex min-w-0 items-center gap-1.5 text-secondary">
                          <Send aria-hidden className="h-[15px] w-[15px] shrink-0" />
                          <span className="num min-w-0 break-all">{tm.telegram_chat_id || muted}</span>
                        </p>
                        {twin && (
                          <p className="mt-0.5 pl-5 text-[14px] text-danger">
                            {km ? `⚠ ក្រុមដូចគ្នានឹង «${twin.name}» — កែប្រែ ហើយប្រើក្រុមផ្សេង` : `⚠ Same group as "${twin.name}" — edit and use a different group`}
                          </p>
                        )}
                        {badChat && (
                          <p className="mt-0.5 pl-5 text-[14px] text-danger">{km ? "⚠ Chat ID មិនត្រឹមត្រូវ — ចុច កែប្រែ ហើយបញ្ចូលលេខ ID (-100…)" : "⚠ Invalid Telegram chat ID — click Edit and enter the numeric ID (-100…)"}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 md:shrink-0 md:justify-end">
                    {renderActions(tm)}
                  </div>
                </li>
              );
            })
          )}
        </ul>
        {list.length > 0 && (
          <Pagination page={current} pageSize={PAGE_SIZE} total={list.length} onPage={setPage} noun={km ? "ក្រុម" : list.length === 1 ? "team" : "teams"} />
        )}
      </Card>
    </>
  );
}
