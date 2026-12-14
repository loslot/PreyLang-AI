"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { fetchMe, logout as apiLogout, updateProfile, type Me } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";

interface Auth {
  me: Me | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

/** Who is logged in. Pages are already guarded on the server (middleware.ts); this is for display. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const { lang, setLang } = usePrefs();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setMe(await fetchMe());
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Use the account's saved language once, on load.
  const [langApplied, setLangApplied] = useState(false);
  useEffect(() => {
    if (me && !langApplied) {
      setLang(me.language);
      setLangApplied(true);
    }
  }, [me, langApplied, setLang]);

  // Later switches are saved to the account, so the choice follows the person.
  useEffect(() => {
    if (me && langApplied && me.language !== lang) {
      updateProfile({ language: lang })
        .then(setMe)
        .catch(() => undefined);
    }
  }, [lang, me, langApplied]);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      setMe(null);
      router.replace(isAdmin ? "/admin/login" : "/login");
      router.refresh();
    }
  }, [isAdmin, router]);

  return <AuthContext.Provider value={{ me, loading, refresh, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** Only allow in-app paths after login (no open redirects). */
export function safeNext(next: string | null, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
