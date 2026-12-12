"use client";

import { Ban, CalendarDays, Check, CircleCheck, CircleUserRound, Clock3, Copy, Crown, Eye, LockOpen, Mail, MapPin, Search, ShieldCheck, User, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { blockUser, fetchUsers, type UserRow } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { FilterSelect, SearchInput } from "@/components/admin/PageHeader";
import { Pagination } from "@/components/admin/IncidentTable";
import { MotionSwitch, ThemeSwitch } from "@/components/ui/TopBar";

const PAGE_SIZE = 10;
const BATCH = 50;
const MAX_USERS = 2000;
const CARD = "rounded-2xl border border-edge bg-panel shadow-[var(--shadow-card)]";
const BLUE = "#2563eb";
const GREEN = "#16a34a";
const RED = "#dc2626";
const VIOLET = "#7c3aed";
const AVATAR_COLORS = [BLUE, VIOLET, "#0891b2", "#db2777", "#ea580c", GREEN, "#4f46e5", "#0d9488"];
const ACT_BTN = "surface inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";

function when(iso: string | null) {
  return iso ? iso.slice(0, 16).replace("T", " ") : null;
}

function Avatar({ u, size = "md" }: { u: UserRow; size?: "md" | "lg" }) {
  const color = AVATAR_COLORS[u.id % AVATAR_COLORS.length];
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-sm ${size === "lg" ? "h-16 w-16 text-2xl" : "h-11 w-11 text-lg"}`}
      style={{ background: color }}
    >
      {(u.name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

function Pill({ color, icon, children }: { color: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-sm font-medium"
      style={{ color: `color-mix(in srgb, ${color} 80%, var(--color-text))`, background: `${color}1a` }}
    >
      {icon}
      {children}
    </span>
  );
}

function StatCard({ label, value, color, Icon }: { label: string; value: number | null; color: string; Icon: typeof Users }) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl border px-5 py-4 shadow-[var(--shadow-card)]"
      style={{ borderColor: `${color}26`, background: `linear-gradient(120deg, ${color}0d, ${color}1f)` }}
    >
      <Icon aria-hidden className="absolute right-5 top-1/2 h-14 w-14 -translate-y-1/2 opacity-[0.16]" style={{ color }} strokeWidth={1.75} />
      <div className="relative flex items-center gap-4">
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ background: `${color}22`, color }}>
          <Icon className="h-6 w-6" strokeWidth={2.4} />
        </span>
        <div>
          <p className="text-sm font-medium" style={{ color: `color-mix(in srgb, ${color} 70%, var(--color-text))` }}>
            {label}
          </p>
          <p className="text-2xl font-bold leading-tight text-text">{value ?? <span className="inline-block h-6 w-8 animate-pulse rounded bg-raised align-middle" />}</p>
        </div>
      </div>
    </div>
  );
}

/** Search, filter, view and block/unblock. Passwords are never sent to this page. */
export default function UsersPage() {
  const { t, lang } = usePrefs();
  const { me } = useAuth();
  const km = lang === "km";
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  // All users, in batches of the existing list endpoint, so the counts and filters cover everyone.
  const load = useCallback(async () => {
    try {
      const all: UserRow[] = [];
      for (let offset = 0; offset < MAX_USERS; offset += BATCH) {
        const r = await fetchUsers("", offset);
        all.push(...r.items);
        if (r.items.length < BATCH || all.length >= r.total) break;
      }
      setUsers(all);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setUsers((u) => u ?? []);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => setPage(1), [q, role, status]);

  async function toggle(u: UserRow) {
    if (!u.is_blocked && !window.confirm(km ? `បិទសិទ្ធិ ${u.name}?` : `Block ${u.name}? They will no longer be able to sign in.`)) return;
    setError(null);
    setBusy(u.id);
    try {
      const r = await blockUser(u.id, !u.is_blocked);
      setUsers((xs) => xs?.map((x) => (x.id === u.id ? { ...x, is_blocked: r.is_blocked } : x)) ?? xs);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  function copy(u: UserRow) {
    navigator.clipboard?.writeText(u.email).then(() => {
      setCopied(u.id);
      window.setTimeout(() => setCopied((c) => (c === u.id ? null : c)), 1500);
    });
  }

  const list = useMemo(() => users ?? [], [users]);
  const stats = users && {
    total: list.length,
    active: list.filter((u) => !u.is_blocked).length,
    blocked: list.filter((u) => u.is_blocked).length,
    admins: list.filter((u) => u.role === "MANAGER").length,
  };
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.filter((u) => {
      if (role && u.role !== role) return false;
      if (status === "active" && u.is_blocked) return false;
      if (status === "blocked" && !u.is_blocked) return false;
      return !s || u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s);
    });
  }, [list, q, role, status]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const selected = list.find((u) => u.id === viewing) ?? null;

  const roleLabel = (u: UserRow) => (u.role === "MANAGER" ? t(A.admin) : km ? "អ្នកប្រើ" : "User");
  const rolePill = (u: UserRow) =>
    u.role === "MANAGER" ? (
      <Pill color={BLUE} icon={<ShieldCheck aria-hidden className="h-4 w-4" fill="currentColor" stroke="var(--color-panel)" />}>{roleLabel(u)}</Pill>
    ) : (
      <Pill color={VIOLET} icon={<User aria-hidden className="h-4 w-4" fill="currentColor" />}>{roleLabel(u)}</Pill>
    );
  const statusPill = (u: UserRow) => (
    <Pill color={u.is_blocked ? RED : GREEN} icon={<span aria-hidden className="h-2 w-2 rounded-full" style={{ background: u.is_blocked ? RED : GREEN }} />}>
      {u.is_blocked ? t(A.blocked) : t(A.active)}
    </Pill>
  );
  const th = "whitespace-nowrap px-4 py-4 text-[15px] font-semibold text-text";

  return (
    <div className="relative min-h-full bg-bg">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 md:gap-5 md:p-6">
        {/* Header */}
        <header className="flex flex-wrap items-center gap-4 px-1 md:gap-5">
          <span
            aria-hidden
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md md:h-14 md:w-16"
            style={{ background: `linear-gradient(145deg, #3b82f6, ${BLUE} 60%, #1d4ed8)` }}
          >
            <CircleUserRound className="h-7 w-7 md:h-8 md:w-8" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-text md:text-[28px]">{t(A.users)}</h1>
            <p className="mt-0.5 text-[15px] text-accent">{km ? "គ្រប់គ្រងអ្នកប្រើ និងសិទ្ធិចូលប្រើ" : "Manage users and their access rights"}</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <MotionSwitch />
            <span aria-hidden className="h-7 w-px bg-edge" />
            <ThemeSwitch />
          </div>
        </header>

        {/* Stats */}
        <section aria-label={km ? "សង្ខេប" : "Summary"} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={km ? "អ្នកប្រើសរុប" : "Total Users"} value={stats?.total ?? null} color={BLUE} Icon={CircleUserRound} />
          <StatCard label={km ? "អ្នកប្រើសកម្ម" : "Active Users"} value={stats?.active ?? null} color={GREEN} Icon={CircleCheck} />
          <StatCard label={km ? "អ្នកប្រើដែលបានបិទ" : "Blocked Users"} value={stats?.blocked ?? null} color={RED} Icon={Ban} />
          <StatCard label={km ? "អ្នកគ្រប់គ្រង" : "Admins"} value={stats?.admins ?? null} color={VIOLET} Icon={Crown} />
        </section>

        {/* Filters */}
        <section aria-label="Filters" className={`${CARD} grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 md:p-4 lg:grid-cols-[minmax(0,34rem)_12rem_12rem]`}>
          <SearchInput
            label={km ? "ស្វែងរកតាមឈ្មោះ អ៊ីមែល…" : "Search by name, email…"}
            value={q}
            onChange={setQ}
            icon={<Search className="h-5 w-5" />}
            className="sm:col-span-2 lg:col-span-1"
          />
          <FilterSelect label={km ? "តួនាទី" : "Role"} value={role} onChange={setRole}>
            <option value="">{km ? "តួនាទីទាំងអស់" : "All Roles"}</option>
            <option value="MANAGER">{t(A.admin)}</option>
            <option value="USER">{km ? "អ្នកប្រើ" : "User"}</option>
          </FilterSelect>
          <FilterSelect label="Status" value={status} onChange={setStatus}>
            <option value="">{km ? "ស្ថានភាពទាំងអស់" : "All Status"}</option>
            <option value="active">{t(A.active)}</option>
            <option value="blocked">{t(A.blocked)}</option>
          </FilterSelect>
        </section>

        {error && <p role="alert" className="rounded-xl bg-[#ef4444]/10 px-4 py-3 text-sm text-[#dc2626]">{error}</p>}

        {/* Table */}
        <section aria-label={t(A.users)} className={`${CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-raised/50">
                <tr className="border-b border-edge">
                  <th scope="col" className={`${th} w-12`}>#</th>
                  <th scope="col" className={`${th} w-20`}>{km ? "រូប" : "Avatar"}</th>
                  <th scope="col" className={th}>{km ? "ឈ្មោះ" : "Name"}</th>
                  <th scope="col" className={th}>{km ? "អ៊ីមែល" : "Email"}</th>
                  <th scope="col" className={th}>{km ? "តួនាទី" : "Role"}</th>
                  <th scope="col" className={th}>{km ? "ចូលចុងក្រោយ" : "Last login"}</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>{km ? "សកម្មភាព" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {users === null ? (
                  Array.from({ length: 3 }, (_, k) => (
                    <tr key={k} className="border-b border-edge/60">
                      {Array.from({ length: 8 }, (_, c) => (
                        <td key={c} className="px-4 py-5">
                          <span className="block h-3.5 animate-pulse rounded bg-raised" style={{ width: `${50 + ((k + c) % 4) * 12}%` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-14 text-center text-muted">{km ? "រកមិនឃើញ" : "No users found"}</td>
                  </tr>
                ) : (
                  rows.map((u, idx) => {
                    const self = u.id === me?.id;
                    return (
                      <tr key={u.id} className="border-b border-edge/60 text-[15px] last:border-0 hover:bg-raised/40">
                        <td className="px-4 py-4 text-text">{(current - 1) * PAGE_SIZE + idx + 1}</td>
                        <td className="px-4 py-4"><Avatar u={u} /></td>
                        <td className="px-4 py-4">
                          <p className="font-semibold text-text">
                            {u.name}
                            {self && ` (${t(A.you)})`}
                          </p>
                          {self && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                              <ShieldCheck aria-hidden className="h-3.5 w-3.5" /> {km ? "គណនីរបស់អ្នក" : "Your account"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-2 text-text">
                            {u.email}
                            <button
                              type="button"
                              onClick={() => copy(u)}
                              aria-label={km ? "ចម្លងអ៊ីមែល" : `Copy email ${u.email}`}
                              title={km ? "ចម្លង" : "Copy"}
                              className="surface grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-raised hover:text-text"
                            >
                              {copied === u.id ? <Check aria-hidden className="h-4 w-4 text-success" /> : <Copy aria-hidden className="h-4 w-4" />}
                            </button>
                          </span>
                        </td>
                        <td className="px-4 py-4">{rolePill(u)}</td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-2 whitespace-nowrap text-text">
                            <Clock3 aria-hidden className="h-4 w-4 text-muted" />
                            {when(u.last_login_at) ?? <span className="text-muted">—</span>}
                          </span>
                        </td>
                        <td className="px-4 py-4">{statusPill(u)}</td>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-2">
                            <button type="button" onClick={() => setViewing(u.id)} className={`${ACT_BTN} border-edge bg-panel text-text hover:bg-raised`}>
                              <Eye aria-hidden className="h-4 w-4" /> {km ? "មើល" : "View"}
                            </button>
                            {!self &&
                              (u.is_blocked ? (
                                <button
                                  type="button"
                                  disabled={busy === u.id}
                                  onClick={() => toggle(u)}
                                  className={`${ACT_BTN} border-[#16a34a]/40 bg-[#16a34a]/10 text-[#15803d] hover:bg-[#16a34a]/15`}
                                >
                                  <LockOpen aria-hidden className="h-4 w-4" /> {t(A.unblock)}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy === u.id}
                                  onClick={() => toggle(u)}
                                  className={`${ACT_BTN} border-[#ef4444]/40 bg-[#ef4444]/10 text-[#dc2626] hover:bg-[#ef4444]/15`}
                                >
                                  <Ban aria-hidden className="h-4 w-4" /> {t(A.block)}
                                </button>
                              ))}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {users !== null && shown.length > 0 && (
            <Pagination page={current} pageSize={PAGE_SIZE} total={shown.length} onPage={setPage} noun={km ? "អ្នកប្រើ" : shown.length === 1 ? "user" : "users"} />
          )}
        </section>
      </div>

      {selected && (
        <UserDialog
          u={selected}
          self={selected.id === me?.id}
          rolePill={rolePill(selected)}
          statusPill={statusPill(selected)}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}

function UserDialog({
  u,
  self,
  rolePill,
  statusPill,
  onClose,
}: {
  u: UserRow;
  self: boolean;
  rolePill: React.ReactNode;
  statusPill: React.ReactNode;
  onClose: () => void;
}) {
  const { t, lang } = usePrefs();
  const km = lang === "km";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const row = (Icon: typeof Mail, label: string, value: React.ReactNode) => (
    <div className="flex items-center gap-3 py-3">
      <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted" />
      <dt className="w-32 shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-[15px] text-text">{value}</dd>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div aria-hidden className="absolute inset-0 bg-[#0f172a]/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="user-dialog-title" className={`${CARD} relative w-full max-w-md p-6`}>
        <button
          type="button"
          onClick={onClose}
          aria-label={km ? "បិទ" : "Close"}
          autoFocus
          className="surface absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text"
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-4">
          <Avatar u={u} size="lg" />
          <div className="min-w-0">
            <h2 id="user-dialog-title" className="truncate text-xl font-bold text-text">
              {u.name}
              {self && ` (${t(A.you)})`}
            </h2>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {rolePill}
              {statusPill}
            </div>
          </div>
        </div>
        <dl className="mt-5 divide-y divide-edge border-t border-edge">
          {row(Mail, km ? "អ៊ីមែល" : "Email", u.email)}
          {row(CalendarDays, km ? "បានចុះឈ្មោះ" : "Joined", when(u.created_at))}
          {row(Clock3, km ? "ចូលចុងក្រោយ" : "Last login", when(u.last_login_at) ?? "—")}
          {row(MapPin, km ? "តំបន់តាមដាន" : "Followed areas", u.followed_areas)}
        </dl>
      </div>
    </div>
  );
}
