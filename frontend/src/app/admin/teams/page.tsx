"use client";

import { useCallback, useEffect, useState } from "react";
import { createTeam, deleteTeam, fetchTeams, updateTeam, type Team } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN_GHOST, BTN_PRIMARY, INPUT, PageHeader } from "@/components/admin/PageHeader";

type TeamForm = { name: string; leader: string; base_area: string; phone: string; telegram_chat_id: string };
const empty: TeamForm = { name: "", leader: "", base_area: "", phone: "", telegram_chat_id: "" };

export default function TeamsPage() {
  const { t, lang } = usePrefs();
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [form, setForm] = useState<TeamForm>(empty);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => {
    fetchTeams().then(setTeams).catch((e) => setError(String(e.message)));
  }, []);
  useEffect(load, [load]);

  const field = (key: keyof TeamForm, value: string) => setForm((v) => ({ ...v, [key]: value }));
  function startEdit(tm: Team) {
    setEditing(tm.id);
    setForm({ name: tm.name, leader: tm.leader ?? "", base_area: tm.base_area ?? "", phone: tm.phone ?? tm.contact ?? "", telegram_chat_id: tm.telegram_chat_id ?? "" });
    setError(null);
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

  const km = lang === "km";
  return <>
    <PageHeader title={t(A.teams)} sub={km ? "គ្រប់គ្រងក្រុមល្បាត និងព័ត៌មានទំនាក់ទំនង" : "Manage ranger teams and their contact details"} />
    <div className="mx-auto w-full max-w-5xl px-4 py-4 md:px-6">
      <form onSubmit={save} className="grid grid-cols-1 gap-3 border-b border-edge pb-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm text-muted">{km ? "ឈ្មោះក្រុម" : "Team name"}<input required maxLength={100} className={INPUT} value={form.name} onChange={(e) => field("name", e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-sm text-muted">{km ? "ប្រធានក្រុម" : "Team lead (optional)"}<input maxLength={100} className={INPUT} value={form.leader} onChange={(e) => field("leader", e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-sm text-muted">{km ? "តំបន់មូលដ្ឋាន" : "Base area"}<input maxLength={255} className={INPUT} value={form.base_area} onChange={(e) => field("base_area", e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-sm text-muted">{km ? "ទូរស័ព្ទ (សម្រាប់ទាក់ទងដោយផ្ទាល់)" : "Phone (for manual contact)"}<input maxLength={64} className={INPUT} value={form.phone} onChange={(e) => field("phone", e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-sm text-muted sm:col-span-2">{km ? "Telegram group chat ID ឬ @username" : "Telegram group chat ID or @username"}<input maxLength={128} className={INPUT} placeholder="-100… or @groupname" value={form.telegram_chat_id} onChange={(e) => field("telegram_chat_id", e.target.value)} /></label>
        <p className="text-sm text-muted sm:col-span-2">{km ? "ដើម្បីផ្ញើការងារដោយស្វ័យប្រវត្តិ សូមបន្ថែម bot ទៅក្នុងក្រុម Telegram។ លេខទូរស័ព្ទគឺសម្រាប់ទាក់ទងដោយដៃប៉ុណ្ណោះ។" : "For automatic task delivery, add your bot to the Telegram group first. A phone number is for manual calls only; a personal username alone cannot receive bot messages."}</p>
        <div className="flex gap-2 sm:col-span-2"><button disabled={saving} type="submit" className={BTN_PRIMARY}>{saving ? (km ? "កំពុងរក្សាទុក…" : "Saving…") : editing === null ? (km ? "បន្ថែមក្រុម" : "Add team") : (km ? "រក្សាទុកការកែប្រែ" : "Save changes")}</button>{editing !== null && <button type="button" className={BTN_GHOST} onClick={clearForm}>{km ? "បោះបង់" : "Cancel"}</button>}</div>
      </form>
      {error && <p role="alert" className="mt-3 text-text">{error}</p>}
      {teams && teams.length === 0 && <p className="py-6 text-muted">{t(A.noTeams)}</p>}
      <ul className="divide-y divide-edge">
        {teams?.map((tm) => <li key={tm.id} className="flex flex-wrap items-center gap-3 py-4">
          <div className="min-w-0 flex-1">
            <p className={tm.active ? "text-text" : "text-muted line-through"}>{tm.name}{tm.leader ? ` · ${tm.leader}` : ""}</p>
            <p className="text-sm text-muted">{[tm.base_area, tm.phone ?? tm.contact, tm.telegram_chat_id].filter(Boolean).join(" · ") || "—"}</p>
          </div>
          <span className="font-mono text-sm text-muted">{tm.open_incidents} {km ? "ករណីបើក" : "open"}</span>
          <button type="button" className={BTN_GHOST} onClick={() => startEdit(tm)}>{km ? "កែប្រែ" : "Edit"}</button>
          <button type="button" className={BTN_GHOST} onClick={() => updateTeam(tm.id, { name: tm.name, base_area: tm.base_area, contact: tm.contact, leader: tm.leader, phone: tm.phone, telegram_chat_id: tm.telegram_chat_id, active: !tm.active }).then(load).catch((e) => setError(e.message))}>{tm.active ? (km ? "បិទ" : "Deactivate") : (km ? "បើក" : "Activate")}</button>
          <button type="button" className={BTN_GHOST} disabled={tm.open_incidents > 0} title={tm.open_incidents > 0 ? (km ? "ដោះការចាត់តាំងករណីបើកសិន" : "Unassign or close open incidents first") : undefined} onClick={() => { if (window.confirm(km ? `លុបក្រុម ${tm.name}?` : `Delete team ${tm.name}?`)) deleteTeam(tm.id).then(load).catch((e) => setError(e.message)); }}>{km ? "លុប" : "Delete"}</button>
        </li>)}
      </ul>
    </div>
  </>;
}
