"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Mail, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { login } from "@/lib/api";
import { safeNext } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { PasswordField } from "@/components/auth/PasswordField";
import { Req } from "@/components/ui/Required";

const T = {
  email: { km: "អ៊ីមែល", en: "Email" },
  password: { km: "ពាក្យសម្ងាត់", en: "Password" },
  submit: { km: "ចូល", en: "Log in" },
  noAccount: { km: "មិនទាន់មានគណនី?", en: "No account yet?" },
  register: { km: "បង្កើតគណនី", en: "Create an account" },
  oauthFailed: { km: "ការចូលតាមអ្នកផ្តល់សេវាមិនបានសម្រេច។ សូមព្យាយាមម្តងទៀត។", en: "Provider sign-in failed. Please try again." },
  oauthUnavailable: { km: "ការចូលនេះមិនទាន់បានកំណត់រចនាសម្ព័ន្ធទេ។", en: "Social sign-in is not configured yet." },
  forgotShort: { km: "ភ្លេចពាក្យសម្ងាត់?", en: "Forgot password?" },
  signingIn: { km: "កំពុងចូល…", en: "Signing in…" },
  adminNote: { km: "តំបន់សុវត្ថិភាព សម្រាប់តែបុគ្គលិកដែលមានសិទ្ធិប៉ុណ្ណោះ។", en: "Secure area for authorised staff only." },
  notAdmin: { km: "មិនមែនជាអ្នកគ្រប់គ្រង?", en: "Not an admin?" },
  userLogin: { km: "ចូលជាអ្នកប្រើ", en: "User sign in" },
  wrong: { km: "អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ", en: "Wrong email or password" },
};

export function LoginForm({ admin = false }: { admin?: boolean }) {
  const { t } = usePrefs();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError(t({ km: "សូមបំពេញអ៊ីមែល និងពាក្យសម្ងាត់", en: "Please enter your email and password" }));
      return;
    }
    setBusy(true);
    try {
      const me = await login(email.trim(), password);
      if (!admin && me.role === "MANAGER") {
        // Admin signed in on the user page: the API gave them an admin session.
        router.replace("/admin/dashboard");
        router.refresh();
        return;
      }
      const home = admin ? "/admin/dashboard" : "/dashboard";
      const next = safeNext(params.get("next"), home);
      router.replace(next.startsWith(admin ? "/admin/" : "/dashboard") ? next : home);
      router.refresh();
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(status === 401 ? t(T.wrong) : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const oauth = params.get("oauth");
  const link = "font-medium text-accent underline-offset-4 hover:underline";

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {!admin && (oauth === "failed" || oauth === "unavailable") && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn-soft px-3.5 py-3 text-sm text-text">
          <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          {oauth === "failed" ? t(T.oauthFailed) : t(T.oauthUnavailable)}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm font-medium text-text">
          {admin ? t({ km: "អ៊ីមែលអ្នកគ្រប់គ្រង", en: "Admin email" }) : t(T.email)}<Req />
        </label>
        <div className="relative">
          <Mail aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
          <input
            id="email" type="email" required autoComplete="username" maxLength={254} value={email}
            placeholder={admin ? "admin@example.org" : "you@example.com"}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={error ? true : undefined}
            className={`min-h-12 w-full rounded-xl border bg-bg pl-11 pr-3 text-text placeholder:text-faint transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 ${error ? "border-danger" : "border-edge"}`}
          />
        </div>
      </div>

      <PasswordField
        id="password" label={t(T.password)} value={password} onChange={setPassword} autoComplete="current-password" icon
        labelAction={!admin && <Link href="/forgot-password" className={`text-[13px] ${link}`}>{t(T.forgotShort)}</Link>}
      />

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft px-3.5 py-3 text-sm text-text">
          <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> {error}
        </p>
      )}

      <button
        type="submit" disabled={busy}
        className="auth3d-key group mt-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-on-accent focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60"
      >
        {busy ? (
          <><Loader2 aria-hidden className="h-4 w-4 animate-spin" /> {t(T.signingIn)}</>
        ) : (
          <>{t(T.submit)} <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></>
        )}
      </button>

      {admin ? (
        <p className="flex items-center gap-2 rounded-xl bg-raised/60 px-3.5 py-3 text-[13px] text-muted">
          <ShieldCheck aria-hidden className="h-4 w-4 shrink-0 text-indigo" /> {t(T.adminNote)}
        </p>
      ) : (
        <p className="rounded-xl border border-edge bg-panel px-4 py-3 text-center text-sm text-muted">
          {t(T.noAccount)} <Link href="/register" className={link}>{t(T.register)}</Link>
        </p>
      )}

      {admin && (
        <p className="text-center text-[13px] text-muted">
          {t(T.notAdmin)} <Link href="/login" className={link}>{t(T.userLogin)}</Link>
        </p>
      )}
    </form>
  );
}
