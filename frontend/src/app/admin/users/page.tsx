"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { blockUser, fetchUsers, type UserRow } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN_GHOST, INPUT, PageHeader } from "@/components/admin/PageHeader";

/** Search, block/unblock. Passwords are never sent to this page. */
export default function UsersPage() {
  const { t, lang } = usePrefs();
  const { me } = useAuth();
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ total: number; items: UserRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((query: string) => {
    fetchUsers(query).then(setData).catch((e) => setError(String(e.message)));
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => load(q), 250);
    return () => window.clearTimeout(id);
  }, [q, load]);

  async function toggle(u: UserRow) {
    setError(null);
    try {
      await blockUser(u.id, !u.is_blocked);
      load(q);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <PageHeader title={t(A.users)} sub={data ? `${data.total}` : undefined}>
        <label className="relative flex items-center">
          <Search aria-hidden className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
          <span className="sr-only">{t(A.search)}</span>
          <input type="search" className={`${INPUT} w-64 pl-9`} placeholder={lang === "km" ? "ឈ្មោះ ឬអ៊ីមែល" : "Name or email"} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </PageHeader>
      {error && <p role="alert" className="px-6 pt-3 text-text">{error}</p>}
      <div className="overflow-x-auto md:px-6">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-muted">
            <tr className="border-b border-edge">
              <th className="px-3 py-2 font-medium">{lang === "km" ? "ឈ្មោះ" : "Name"}</th>
              <th className="px-3 py-2 font-medium">{lang === "km" ? "អ៊ីមែល" : "Email"}</th>
              <th className="px-3 py-2 font-medium">{lang === "km" ? "តួនាទី" : "Role"}</th>
              <th className="px-3 py-2 font-medium">{lang === "km" ? "ចូលចុងក្រោយ" : "Last login"}</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {data?.items.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-6 text-muted">{lang === "km" ? "រកមិនឃើញ" : "No users found"}</td></tr>
            )}
            {data?.items.map((u) => {
              const self = u.id === me?.id;
              return (
                <tr key={u.id} className="border-b border-edge/60">
                  <td className="px-3 py-2.5 text-text">{u.name}{self && <span className="text-muted"> ({t(A.you)})</span>}</td>
                  <td className="px-3 py-2.5 font-mono text-muted">{u.email}</td>
                  <td className="px-3 py-2.5 text-text">{u.role === "MANAGER" ? t(A.admin) : lang === "km" ? "អ្នកប្រើ" : "User"}</td>
                  <td className="px-3 py-2.5 font-mono text-muted">{u.last_login_at ? u.last_login_at.slice(0, 16).replace("T", " ") : "—"}</td>
                  <td className="px-3 py-2.5">{u.is_blocked ? <span className="text-[#F97316]">{t(A.blocked)}</span> : <span className="text-muted">{t(A.active)}</span>}</td>
                  <td className="px-3 py-2.5 text-right">
                    {!self && (
                      <button type="button" className={BTN_GHOST} onClick={() => toggle(u)}>
                        {u.is_blocked ? t(A.unblock) : t(A.block)}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
