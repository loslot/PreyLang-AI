"use client";

import { Ban, CalendarDays, Check, CircleCheck, CircleUserRound, Clock3, Copy, Crown, Eye, LockOpen, Mail, MapPin, Search, Shield, Trash2, User, UserCog, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { blockUser, deleteUser, fetchUsers, type UserRow } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { btn, FilterSelect, PageHeader, SearchInput } from "@/components/admin/PageHeader";
import { Pagination } from "@/components/admin/IncidentTable";
import { CARD, Card, Chip, EmptyState, StatCard, TABLE, TD, TH, THEAD, TR, TableSkeleton } from "@/components/admin/ui";

const PAGE_SIZE = 10;
const BATCH = 50;
const MAX_USERS = 2000;
// Theme tokens only (docs/AGENT.md); never fire-*/danger/warn, which carry meaning.
const AVATAR_COLORS = ["bg-accent/20 text-accent", "bg-secondary-soft text-secondary", "bg-indigo-soft text-indigo", "bg-amber-soft text-amber"];

function when(iso: string | null) {
  return iso ? iso.slice(0, 16).replace("T", " ") : null;
}

function Avatar({ u, size = "md" }: { u: UserRow; size?: "md" | "lg" }) {
  const color = AVATAR_COLORS[u.id % AVATAR_COLORS.length];
  const dims = size === "lg" ? "h-16 w-16 text-2xl" : "h-[34px] w-[34px] text-sm";
  const [failed, setFailed] = useState<string | null>(null);
  if (u.photo_url && failed !== u.photo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- private, cookie-authenticated image; next/image would proxy it
      <img src={u.photo_url} alt="" loading="lazy" onError={() => setFailed(u.photo_url)} className={`shrink-0 rounded-full object-cover ${dims}`} />
    );
  }
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-semibold ${color} ${dims}`}>
      {(u.name.trim()[0] ?? "?").toUpperCase()}
    </span>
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

  async function remove(u: UserRow) {
    const confirm = km ? `លុបគណនី ${u.email} ជាអចិន្ត្រៃយ៍?` : `Permanently delete ${u.email}?`;
    if (!window.confirm(confirm)) return;
    setError(null);
    setBusy(u.id);
    try {
      await deleteUser(u.id);
      setViewing((v) => (v === u.id ? null : v));
      setUsers((xs) => xs?.filter((x) => x.id !== u.id) ?? xs);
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
      <Chip variant="new" icon={Shield}>{roleLabel(u)}</Chip>
    ) : (
      <Chip variant="team" icon={User}>{roleLabel(u)}</Chip>
    );
  const statusPill = (u: UserRow) => (
    <Chip variant={u.is_blocked ? "bad" : "new"}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${u.is_blocked ? "bg-danger" : "bg-accent"}`} />
      {u.is_blocked ? t(A.blocked) : t(A.active)}
    </Chip>
  );

  return (
    <>
      <PageHeader icon={UserCog} title={t(A.users)} sub={t(A.subUsers)} />

      {/* Stats */}
      <section aria-label={km ? "សង្ខេប" : "Summary"} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4 xl:gap-6">
        <StatCard label={km ? "អ្នកប្រើសរុប" : "Total users"} value={stats?.total} loading={!stats} tone="green" icon={CircleUserRound} />
        <StatCard label={km ? "អ្នកប្រើសកម្ម" : "Active users"} value={stats?.active} loading={!stats} tone="teal" icon={CircleCheck} />
        <StatCard label={km ? "អ្នកប្រើដែលបានបិទ" : "Blocked users"} value={stats?.blocked} loading={!stats} tone="red" icon={Ban} />
        <StatCard label={km ? "អ្នកគ្រប់គ្រង" : "Admins"} value={stats?.admins} loading={!stats} tone="amber" icon={Crown} />
      </section>

      {/* Filters */}
      <Card aria-label="Filters" className="my-6 grid grid-cols-1 gap-3 p-4 sm:my-8 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1fr)] lg:p-6">
        <SearchInput
          label={km ? "ស្វែងរកតាមឈ្មោះ អ៊ីមែល…" : "Search by name, email…"}
          value={q}
          onChange={setQ}
          icon={<Search />}
          className="sm:col-span-2 lg:col-span-1"
        />
        <FilterSelect label={km ? "តួនាទី" : "Role"} value={role} onChange={setRole}>
          <option value="">{km ? "តួនាទីទាំងអស់" : "All roles"}</option>
          <option value="MANAGER">{t(A.admin)}</option>
          <option value="USER">{km ? "អ្នកប្រើ" : "User"}</option>
        </FilterSelect>
        <FilterSelect label={t(A.status)} value={status} onChange={setStatus}>
          <option value="">{km ? "ស្ថានភាពទាំងអស់" : "All status"}</option>
          <option value="active">{t(A.active)}</option>
          <option value="blocked">{t(A.blocked)}</option>
        </FilterSelect>
      </Card>

      {error && <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

      {/* Table (desktop) + Cards (mobile/tablet) */}
      <Card aria-label={t(A.users)} className="overflow-hidden">
        <div className="hidden overflow-x-auto lg:block">
          <table className={TABLE}>
            <thead className={THEAD}>
              <tr>
                <th scope="col" className={`${TH} w-10 px-3 xl:w-12 xl:px-5`}>#</th>
                <th scope="col" className={`${TH} px-3 xl:px-5`}>{km ? "អ្នកប្រើ" : "User"}</th>
                <th scope="col" className={`${TH} px-3 xl:px-5`}>{km ? "អ៊ីមែល" : "Email"}</th>
                <th scope="col" className={`${TH} px-3 xl:px-5`}>{km ? "តួនាទី" : "Role"}</th>
                <th scope="col" className={`${TH} hidden px-3 xl:table-cell xl:px-5`}>{km ? "ចូលចុងក្រោយ" : "Last login"}</th>
                <th scope="col" className={`${TH} px-3 xl:px-5`}>{t(A.status)}</th>
                <th scope="col" className={`${TH} px-3 xl:px-5`}>{km ? "សកម្មភាព" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              {users === null ? (
                <TableSkeleton rows={3} cols={7} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState icon={Search} title={km ? "រកមិនឃើញ" : "No users match"} />
                  </td>
                </tr>
              ) : (
                rows.map((u, idx) => {
                  const self = u.id === me?.id;
                  return (
                    <tr key={u.id} className={TR}>
                      <td className={`${TD} num px-3 text-muted xl:px-5`}>{(current - 1) * PAGE_SIZE + idx + 1}</td>
                      <td className={`${TD} px-3 xl:px-5`}>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Avatar u={u} />
                          <span className="min-w-0">
                            <span className="block max-w-[170px] truncate font-semibold text-text xl:max-w-[220px]">
                              {u.name}
                              {self && ` (${t(A.you)})`}
                            </span>
                            {self && <span className="block text-[14px] text-accent">{km ? "គណនីរបស់អ្នក" : "Your account"}</span>}
                          </span>
                        </span>
                      </td>
                      <td className={`${TD} px-3 xl:px-5`}>
                        <span className="inline-flex max-w-[190px] items-center gap-1.5 text-text xl:max-w-[260px]">
                          <span className="min-w-0 truncate" title={u.email}>{u.email}</span>
                          <button
                            type="button"
                            onClick={() => copy(u)}
                            aria-label={km ? "ចម្លងអ៊ីមែល" : `Copy email ${u.email}`}
                            title={km ? "ចម្លង" : "Copy"}
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-text"
                          >
                            {copied === u.id ? <Check aria-hidden className="h-4 w-4 text-accent" /> : <Copy aria-hidden className="h-4 w-4" />}
                          </button>
                        </span>
                      </td>
                      <td className={`${TD} px-3 xl:px-5`}>{rolePill(u)}</td>
                      <td className={`${TD} num hidden whitespace-nowrap px-3 text-muted xl:table-cell xl:px-5`}>{when(u.last_login_at) ?? "—"}</td>
                      <td className={`${TD} px-3 xl:px-5`}>{statusPill(u)}</td>
                      <td className={`${TD} whitespace-nowrap px-3 xl:px-5`}>
                        <span className="flex items-center gap-1.5">
                          <button type="button" onClick={() => setViewing(u.id)} className={btn("default", "sm")}>
                            <Eye aria-hidden className="h-4 w-4" /> {km ? "មើល" : "View"}
                          </button>
                          {!self && u.role === "USER" &&
                            (u.is_blocked ? (
                              <button type="button" disabled={busy === u.id} onClick={() => toggle(u)} className={btn("outline", "sm")}>
                                <LockOpen aria-hidden className="h-4 w-4" /> {t(A.unblock)}
                              </button>
                            ) : (
                              <button type="button" disabled={busy === u.id} onClick={() => toggle(u)} className={btn("danger", "sm")}>
                                <Ban aria-hidden className="h-4 w-4" /> {t(A.block)}
                              </button>
                            ))}
                          {!self && u.role === "USER" && (
                            <button
                              type="button"
                              disabled={busy === u.id}
                              onClick={() => remove(u)}
                              aria-label={km ? "លុបអ្នកប្រើ" : `Delete ${u.email}`}
                              title={km ? "លុបអ្នកប្រើ" : "Delete user"}
                              className={btn("danger", "sm")}
                            >
                              <Trash2 aria-hidden className="h-4 w-4" />
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ul className="flex flex-col divide-y divide-edge lg:hidden">
          {users === null ? (
            Array.from({ length: 4 }, (_, k) => (
              <li key={k} className="flex items-center gap-3 p-4">
                <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-raised" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="h-4 w-2/3 animate-pulse rounded bg-raised" />
                  <span className="h-3 w-1/2 animate-pulse rounded bg-raised" />
                  <span className="h-6 w-3/4 animate-pulse rounded bg-raised" />
                </div>
              </li>
            ))
          ) : rows.length === 0 ? (
            <li>
              <EmptyState icon={Search} title={km ? "រកមិនឃើញ" : "No users match"} />
            </li>
          ) : (
            rows.map((u, idx) => {
              const self = u.id === me?.id;
              return (
                <li key={u.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Avatar u={u} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="num text-[13px] text-muted">#{(current - 1) * PAGE_SIZE + idx + 1}</span>
                        <span className="min-w-0 truncate font-semibold text-text">
                          {u.name}
                          {self && ` (${t(A.you)})`}
                        </span>
                        {self && <span className="text-[13px] font-medium text-accent">{km ? "គណនីរបស់អ្នក" : "Your account"}</span>}
                      </div>
                      <div className="mt-1 flex min-w-0 items-center gap-1 text-sm text-muted">
                        <span className="min-w-0 truncate text-text" title={u.email}>{u.email}</span>
                        <button
                          type="button"
                          onClick={() => copy(u)}
                          aria-label={km ? "ចម្លងអ៊ីមែល" : `Copy email ${u.email}`}
                          title={km ? "ចម្លង" : "Copy"}
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-text"
                        >
                          {copied === u.id ? <Check aria-hidden className="h-4 w-4 text-accent" /> : <Copy aria-hidden className="h-4 w-4" />}
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {rolePill(u)}
                        {statusPill(u)}
                        <span className="num text-[13px] text-muted">
                          {km ? "ចូលចុងក្រោយ៖ " : "Last login: "}
                          {when(u.last_login_at) ?? "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-[46px] sm:shrink-0 sm:pl-0">
                    <button type="button" onClick={() => setViewing(u.id)} className={btn("default", "sm")}>
                      <Eye aria-hidden className="h-4 w-4" /> {km ? "មើល" : "View"}
                    </button>
                    {!self && u.role === "USER" &&
                      (u.is_blocked ? (
                        <button type="button" disabled={busy === u.id} onClick={() => toggle(u)} className={btn("outline", "sm")}>
                          <LockOpen aria-hidden className="h-4 w-4" /> {t(A.unblock)}
                        </button>
                      ) : (
                        <button type="button" disabled={busy === u.id} onClick={() => toggle(u)} className={btn("danger", "sm")}>
                          <Ban aria-hidden className="h-4 w-4" /> {t(A.block)}
                        </button>
                      ))}
                    {!self && u.role === "USER" && (
                      <button
                        type="button"
                        disabled={busy === u.id}
                        onClick={() => remove(u)}
                        aria-label={km ? "លុបអ្នកប្រើ" : `Delete ${u.email}`}
                        title={km ? "លុបអ្នកប្រើ" : "Delete user"}
                        className={btn("danger", "sm")}
                      >
                        <Trash2 aria-hidden className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>
        {users !== null && shown.length > 0 && (
          <Pagination page={current} pageSize={PAGE_SIZE} total={shown.length} onPage={setPage} noun={km ? "អ្នកប្រើ" : shown.length === 1 ? "user" : "users"} />
        )}
      </Card>

      {selected && (
        <UserDialog
          u={selected}
          self={selected.id === me?.id}
          rolePill={rolePill(selected)}
          statusPill={statusPill(selected)}
          onClose={() => setViewing(null)}
        />
      )}
    </>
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
    <div className="flex items-start gap-3 py-3 sm:items-center">
      <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted sm:mt-0" />
      <dt className="w-24 shrink-0 text-sm text-muted sm:w-32">{label}</dt>
      <dd className="min-w-0 flex-1 break-all text-[16px] text-text sm:break-words">{value}</dd>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div aria-hidden className="absolute inset-0 bg-[rgb(10_20_15/0.4)]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="user-dialog-title" className={`${CARD} relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto p-5 sm:p-6`}>
        <button
          type="button"
          onClick={onClose}
          aria-label={km ? "បិទ" : "Close"}
          autoFocus
          className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-[10px] text-muted transition-colors hover:bg-raised hover:text-text"
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-4 pr-10">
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
