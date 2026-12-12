"use client";

import { Info, MapPin, Pencil, Phone, Plus, Power, Send, Trash2, User, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createTeam, deleteTeam, fetchAreaSummary, fetchTeams, updateTeam, type Team } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN } from "@/components/admin/PageHeader";
import { Pagination } from "@/components/admin/IncidentTable";
import { MotionSwitch, ThemeSwitch } from "@/components/ui/TopBar";

type TeamForm = { name: string; leader: string; base_area: string; phone: string; telegram_chat_id: string };
const empty: TeamForm = { name: "", leader: "", base_area: "", phone: "", telegram_chat_id: "" };

const PAGE_SIZE = 10;
const CARD = "rounded-2xl border border-edge bg-panel shadow-[var(--shadow-card)]";
const BLUE = "#2563eb";
const FIELD =
  "h-12 w-full rounded-xl border border-edge bg-panel pl-12 pr-3 text-[15px] text-text shadow-sm transition-colors placeholder:text-muted/80 hover:border-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";
const ICON = "pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted";
const SMALL_BTN = "surface inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40";

function Field({ label, required, icon, children }: { label: string; required?: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-[15px] font-medium text-text">
        {label}
        {required && <span className="ml-0.5 text-[#dc2626]">*</span>}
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

  const load = useCallback(() => {
    fetchTeams().then(setTeams).catch((e) => setError(String(e.message)));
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
    setForm({ name: tm.name, leader: tm.leader ?? "", base_area: tm.base_area ?? "", phone: tm.phone ?? tm.contact ?? "", telegram_chat_id: tm.telegram_chat_id ?? "" });
    setError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function clearForm() { setEditing(null); setForm(empty); }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(null);
    const payload = { name: form.name.trim(), leader: form.leader.trim() || null, base_area: form.base_area.trim() || null,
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
    updateTeam(tm.id, { name: tm.name, base_area: tm.base_area, contact: tm.contact, leader: tm.leader, phone: tm.phone, telegram_chat_id: tm.telegram_chat_id, active: !tm.active })
      .then(load)
      .catch((e) => setError(e.message));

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
  const th = "whitespace-nowrap px-4 py-3 text-[15px] font-semibold text-text";
  const muted = <span className="text-muted">—</span>;

  return (
    <div className="relative min-h-full bg-bg">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 md:gap-5 md:p-6">
        {/* Header */}
        <header className="flex flex-wrap items-center gap-4 px-1 md:gap-5">
          <span
            aria-hidden
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md md:h-14 md:w-14"
            style={{ background: `linear-gradient(145deg, #3b82f6, ${BLUE} 60%, #1d4ed8)` }}
          >
            <Users className="h-6 w-6 md:h-7 md:w-7" fill="currentColor" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-text md:text-[28px]">{t(A.teams)}</h1>
            <p className="mt-0.5 text-[15px] text-muted">{km ? "គ្រប់គ្រងក្រុមល្បាត និងព័ត៌មានទំនាក់ទំនង" : "Manage ranger teams and their contact details"}</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <MotionSwitch />
            <span aria-hidden className="h-7 w-px bg-edge" />
            <ThemeSwitch />
          </div>
        </header>

        {/* Add / edit form */}
        <section ref={formRef} className={`${CARD} scroll-mt-4 overflow-hidden`}>
          <div className="flex items-center gap-3 border-b border-edge bg-accent/[0.06] px-5 py-4">
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full text-white" style={{ background: BLUE }}>
              {editing === null ? <Plus className="h-5 w-5" strokeWidth={2.6} /> : <Pencil className="h-4 w-4" strokeWidth={2.4} />}
            </span>
            <h2 className="text-xl font-bold text-text">
              {editing === null ? (km ? "បន្ថែមក្រុមថ្មី" : "Add New Team") : (km ? "កែប្រែក្រុម" : "Edit Team")}
            </h2>
          </div>
          <form onSubmit={save} className="grid grid-cols-1 gap-x-6 gap-y-4 p-5 md:grid-cols-2">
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
                  <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text">
                    <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </>
              ) : (
                <input maxLength={255} className={FIELD} placeholder={km ? "បញ្ចូលតំបន់មូលដ្ឋាន" : "Enter base area"} value={form.base_area} onChange={(e) => field("base_area", e.target.value)} />
              )}
            </Field>
            <Field label={km ? "ទូរស័ព្ទ (សម្រាប់ទាក់ទងដោយផ្ទាល់)" : "Phone (for manual contact)"} icon={<Phone aria-hidden className={ICON} />}>
              <input type="tel" maxLength={64} className={FIELD} placeholder={km ? "បញ្ចូលលេខទូរស័ព្ទ" : "Enter phone number"} value={form.phone} onChange={(e) => field("phone", e.target.value)} />
            </Field>
            <div className="md:col-span-2">
              <Field label={km ? "Telegram group chat ID ឬ @username" : "Telegram group chat ID or @username"} icon={<Send aria-hidden className={ICON} />}>
                <input maxLength={128} className={FIELD} placeholder={km ? "បញ្ចូល Telegram group chat ID ឬ @username" : "Enter Telegram group chat ID or @username"} value={form.telegram_chat_id} onChange={(e) => field("telegram_chat_id", e.target.value)} />
              </Field>
            </div>
            <p className="flex items-start gap-3 rounded-xl bg-accent/[0.07] px-4 py-3 text-sm text-text md:col-span-2">
              <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-white" fill={BLUE} />
              {km ? "ដើម្បីផ្ញើការងារដោយស្វ័យប្រវត្តិ សូមបន្ថែម bot ទៅក្នុងក្រុម Telegram។ លេខទូរស័ព្ទគឺសម្រាប់ទាក់ទងដោយដៃប៉ុណ្ណោះ។" : "For automatic task delivery, add your bot to the Telegram group first. A phone number is for manual calls only; a personal username alone cannot receive bot messages."}
            </p>
            {error && <p role="alert" className="rounded-xl bg-[#ef4444]/10 px-4 py-3 text-sm text-[#dc2626] md:col-span-2">{error}</p>}
            <div className="flex flex-wrap gap-2 md:col-span-2">
              <button disabled={saving} type="submit" className={`${BTN} rounded-xl px-5 text-[15px] font-semibold text-white shadow-sm hover:brightness-110`} style={{ background: "#1e40af" }}>
                <Send aria-hidden className="h-4 w-4" fill="currentColor" />
                {saving ? (km ? "កំពុងរក្សាទុក…" : "Saving…") : editing === null ? (km ? "បន្ថែមក្រុម" : "Add team") : (km ? "រក្សាទុកការកែប្រែ" : "Save changes")}
              </button>
              {editing !== null && (
                <button type="button" className={`${BTN} rounded-xl border border-edge bg-panel px-5 text-text`} onClick={clearForm}>
                  <X aria-hidden className="h-4 w-4" /> {km ? "បោះបង់" : "Cancel"}
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Existing teams */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
            <h2 className="flex items-center gap-3 text-xl font-bold text-text">
              <Users aria-hidden className="h-6 w-6" fill="currentColor" />
              {km ? "ក្រុមដែលមានស្រាប់" : "Existing Teams"}
            </h2>
            <span className="rounded-lg bg-raised px-3 py-1.5 text-sm text-text">
              {km ? `សរុប៖ ${list.length} ក្រុម` : `Total: ${list.length} ${list.length === 1 ? "team" : "teams"}`}
            </span>
          </div>

          <div className="overflow-x-auto px-5">
            <table className="w-full min-w-[960px] overflow-hidden rounded-xl text-left text-sm">
              <thead className="bg-raised/60">
                <tr>
                  <th scope="col" className={`${th} w-12`}>#</th>
                  <th scope="col" className={th}>{km ? "ឈ្មោះក្រុម" : "Team Name"}</th>
                  <th scope="col" className={th}>{km ? "ប្រធានក្រុម" : "Team Lead"}</th>
                  <th scope="col" className={th}>{km ? "តំបន់មូលដ្ឋាន" : "Base Area"}</th>
                  <th scope="col" className={th}>{km ? "ទូរស័ព្ទ" : "Phone"}</th>
                  <th scope="col" className={th}>{km ? "ក្រុម Telegram" : "Telegram Group"}</th>
                  <th scope="col" className={`${th} text-center`}>{km ? "សកម្មភាព" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {teams === null ? (
                  Array.from({ length: 3 }, (_, k) => (
                    <tr key={k} className="border-b border-edge/60">
                      {Array.from({ length: 7 }, (_, c) => (
                        <td key={c} className="px-4 py-3.5">
                          <span className="block h-3.5 animate-pulse rounded bg-raised" style={{ width: `${50 + ((k + c) % 4) * 12}%` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-muted">{t(A.noTeams)}</td>
                  </tr>
                ) : (
                  rows.map((tm, idx) => {
                    const phone = tm.phone ?? tm.contact;
                    return (
                      <tr key={tm.id} className={`border-b border-edge/60 text-[15px] last:border-0 ${editing === tm.id ? "bg-accent/[0.07]" : "hover:bg-raised/40"}`}>
                        <td className="px-4 py-3 text-text">{(current - 1) * PAGE_SIZE + idx + 1}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex flex-wrap items-center gap-2">
                            <Users aria-hidden className="h-4 w-4 text-text" fill="currentColor" />
                            <span className={tm.active ? "text-text" : "text-muted line-through"}>{tm.name}</span>
                            {!tm.active && <span className="rounded-full bg-raised px-2 py-0.5 text-xs font-medium text-muted">{km ? "បានបិទ" : "Inactive"}</span>}
                            {tm.open_incidents > 0 && (
                              <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                                {tm.open_incidents} {km ? "ករណីបើក" : "open"}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-text">{tm.leader || muted}</td>
                        <td className="px-4 py-3">
                          {tm.base_area ? (
                            <span className="inline-flex items-center gap-2 text-text">
                              <MapPin aria-hidden className="h-4 w-4 shrink-0 text-accent" />
                              {tm.base_area}
                            </span>
                          ) : muted}
                        </td>
                        <td className="px-4 py-3">
                          {phone ? (
                            <a href={`tel:${phone}`} className="inline-flex items-center gap-2 text-text underline-offset-2 hover:underline">
                              <Phone aria-hidden className="h-4 w-4 shrink-0 text-text" />
                              {phone}
                            </a>
                          ) : muted}
                        </td>
                        <td className="px-4 py-3">
                          {tm.telegram_chat_id ? (
                            <span className="inline-flex items-center gap-2 text-text">
                              <Send aria-hidden className="h-4 w-4 shrink-0" style={{ color: "#229ED9" }} fill="currentColor" />
                              {tm.telegram_chat_id}
                            </span>
                          ) : muted}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="flex items-center justify-end gap-2">
                            <button type="button" onClick={() => startEdit(tm)} className={`${SMALL_BTN} border-accent/40 text-accent hover:bg-accent/10`}>
                              <Pencil aria-hidden className="h-3.5 w-3.5" /> {km ? "កែប្រែ" : "Edit"}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleActive(tm)}
                              title={tm.active ? (km ? "បិទ" : "Deactivate") : (km ? "បើក" : "Activate")}
                              aria-label={tm.active ? (km ? "បិទ" : "Deactivate") : (km ? "បើក" : "Activate")}
                              className={`${SMALL_BTN} border-edge px-2 ${tm.active ? "text-muted hover:text-text" : "text-success"}`}
                            >
                              <Power aria-hidden className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={tm.open_incidents > 0}
                              title={tm.open_incidents > 0 ? (km ? "ដោះការចាត់តាំងករណីបើកសិន" : "Unassign or close open incidents first") : undefined}
                              onClick={() => { if (window.confirm(km ? `លុបក្រុម ${tm.name}?` : `Delete team ${tm.name}?`)) deleteTeam(tm.id).then(load).catch((e) => setError(e.message)); }}
                              className={`${SMALL_BTN} border-[#ef4444]/40 text-[#dc2626] hover:bg-[#ef4444]/10`}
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
            <div className="mt-2">
              <Pagination page={current} pageSize={PAGE_SIZE} total={list.length} onPage={setPage} noun={km ? "ក្រុម" : list.length === 1 ? "team" : "teams"} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
