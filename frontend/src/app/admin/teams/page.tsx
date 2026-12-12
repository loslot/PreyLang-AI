"use client";

import { useCallback, useEffect, useState } from "react";
import { createTeam, fetchTeams, updateTeam, type Team } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN_GHOST, BTN_PRIMARY, INPUT, PageHeader } from "@/components/admin/PageHeader";

export default function TeamsPage() {
  const { t, lang } = usePrefs();
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [name, setName] = useState("");
  const [base, setBase] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetchTeams().then(setTeams).catch((e) => setError(String(e.message)));
  }, []);
  useEffect(load, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createTeam({ name, base_area: base || null, contact: contact || null, active: true });
      setName("");
      setBase("");
      setContact("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <PageHeader title={t(A.teams)} sub={lang === "km" ? "ក្រុមល្បាតដែលអាចចាត់ទៅករណីភ្លើង" : "Patrol teams you can assign to fires"} />
      <div className="mx-auto w-full max-w-5xl px-4 py-4 md:px-6">
        <form onSubmit={add} className="flex flex-wrap items-end gap-2 border-b border-edge pb-4">
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm text-muted">
            {lang === "km" ? "ឈ្មោះក្រុម" : "Team name"}
            <input required maxLength={100} className={INPUT} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm text-muted">
            {lang === "km" ? "មូលដ្ឋាន" : "Base area"}
            <input maxLength={255} className={INPUT} value={base} onChange={(e) => setBase(e.target.value)} />
          </label>
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm text-muted">
            {lang === "km" ? "ទំនាក់ទំនង" : "Contact"}
            <input maxLength={255} className={INPUT} value={contact} onChange={(e) => setContact(e.target.value)} />
          </label>
          <button type="submit" className={BTN_PRIMARY}>
            {lang === "km" ? "បន្ថែមក្រុម" : "Add team"}
          </button>
        </form>
        {error && <p role="alert" className="mt-2 text-text">{error}</p>}
        {teams && teams.length === 0 && <p className="py-6 text-muted">{t(A.noTeams)}</p>}
        <ul className="divide-y divide-edge">
          {teams?.map((tm) => (
            <li key={tm.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className={tm.active ? "text-text" : "text-muted line-through"}>{tm.name}</p>
                <p className="text-sm text-muted">{[tm.base_area, tm.contact].filter(Boolean).join(" · ") || "—"}</p>
              </div>
              <span className="font-mono text-sm text-muted">
                {tm.open_incidents} {lang === "km" ? "ករណីបើក" : "open"}
              </span>
              <button
                type="button"
                className={BTN_GHOST}
                onClick={() => updateTeam(tm.id, { name: tm.name, base_area: tm.base_area, contact: tm.contact, active: !tm.active }).then(load)}
              >
                {tm.active ? (lang === "km" ? "បិទ" : "Deactivate") : (lang === "km" ? "បើក" : "Activate")}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
