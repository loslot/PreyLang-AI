"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { login } from "@/lib/api";
import { safeNext } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { PasswordField } from "@/components/auth/PasswordField";
import { Req } from "@/components/ui/Required";

const T = {
  email: { km: "អ៊ីមែល", en: "Email" },
  adminEmail: { km: "អ៊ីមែលអ្នកគ្រប់គ្រង", en: "Admin email" },
  password: { km: "ពាក្យសម្ងាត់", en: "Password" },
  submit: { km: "ចូល", en: "Log in" },
  signingIn: { km: "កំពុងចូល…", en: "Signing in…" },
  noAccount: { km: "មិនទាន់មានគណនី?", en: "No account yet?" },
  register: { km: "បង្កើតគណនី", en: "Create an account" },
  forgot: { km: "ភ្លេចពាក្យសម្ងាត់?", en: "Forgot password?" },
  remember: { km: "ចងចាំអ៊ីមែលរបស់ខ្ញុំ", en: "Remember my email" },
  oauthFailed: { km: "ការចូលតាមអ្នកផ្តល់សេវាមិនបានសម្រេច។ សូមព្យាយាមម្តងទៀត។", en: "Provider sign-in failed. Please try again." },
  oauthUnavailable: { km: "ការចូលនេះមិនទាន់បានកំណត់រចនាសម្ព័ន្ធទេ។", en: "Social sign-in is not configured yet." },
  wrong: { km: "អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ", en: "Wrong email or password" },
  needEmail: { km: "សូមបញ្ចូលអ៊ីមែល", en: "Please enter your email" },
  badEmail: { km: "អ៊ីមែលនេះមិនត្រឹមត្រូវ", en: "That email doesn't look right" },
  needPassword: { km: "សូមបញ្ចូលពាក្យសម្ងាត់", en: "Please enter your password" },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm({ admin = false }: { admin?: boolean }) {
  const { t } = usePrefs();
  const router = useRouter();
  const params = useSearchParams();
  const rememberKey = admin ? "preylang_admin_login_email" : "preylang_login_email";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});

  // "Remember me" keeps only the email on this device; the session itself is unchanged.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(rememberKey);
      if (saved) { setEmail(saved); setRemember(true); }
    } catch { /* storage blocked */ }
  }, [rememberKey]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const em = email.trim();
    const errs: typeof fieldErr = {};
    if (!em) errs.email = t(T.needEmail);
    else if (!EMAIL_RE.test(em)) errs.email = t(T.badEmail);
    if (!password) errs.password = t(T.needPassword);
    setFieldErr(errs);
    if (errs.email || errs.password) return;
    setBusy(true);
    try {
      await login(em, password);
      try {
        if (remember) localStorage.setItem(rememberKey, em);
        else localStorage.removeItem(rememberKey);
      } catch { /* storage blocked */ }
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

  const oauth = !admin ? params.get("oauth") : null;
  const oauthMsg = oauth === "failed" ? t(T.oauthFailed) : oauth === "unavailable" ? t(T.oauthUnavailable) : null;

  const link = "font-medium text-accent underline-offset-4 hover:underline";
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5" aria-busy={busy}>
      {oauthMsg && <Alert key={`o-${oauth}`} tone="warn">{oauthMsg}</Alert>}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm font-medium text-text">{admin ? t(T.adminEmail) : t(T.email)}<Req /></label>
        <div className="relative">
          <Mail aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
          <input
            id="email" type="email" inputMode="email" required autoComplete="username" maxLength={254} value={email}
            placeholder={admin ? "admin@example.org" : "you@example.com"}
            aria-invalid={fieldErr.email ? true : undefined}
            aria-describedby={fieldErr.email ? "email-error" : undefined}
            onChange={(e) => { setEmail(e.target.value); if (fieldErr.email) setFieldErr((f) => ({ ...f, email: undefined })); }}
            className={`min-h-12 w-full rounded-xl border bg-bg pl-11 pr-3 text-text placeholder:text-faint transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 ${fieldErr.email ? "border-danger" : "border-edge"}`}
          />
        </div>
        {fieldErr.email && <p id="email-error" className="text-[14px] text-danger">{fieldErr.email}</p>}
      </div>
      <PasswordField
        id="password" label={t(T.password)} value={password} autoComplete="current-password" icon
        error={fieldErr.password}
        onChange={(v) => { setPassword(v); if (fieldErr.password) setFieldErr((f) => ({ ...f, password: undefined })); }}
        labelAction={!admin ? <Link href="/forgot-password" className={`text-[14px] ${link}`}>{t(T.forgot)}</Link> : undefined}
      />
      <label className="flex w-fit cursor-pointer select-none items-center gap-2.5 text-sm text-text">
        <input type="checkbox" className="h-4 w-4 rounded border-edge accent-accent" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        {t(T.remember)}
      </label>
      {error && <Alert key={error}>{error}</Alert>}
      <button
        type="submit" disabled={busy}
        className="auth3d-key group mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-on-accent focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60"
      >
        {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
        <span>{busy ? t(T.signingIn) : t(T.submit)}</span>
        {!busy && <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
      </button>
      {!admin && (
        <p className="rounded-xl border border-edge bg-panel px-4 py-3 text-center text-sm text-muted">
          {t(T.noAccount)} <Link href="/register" className={link}>{t(T.register)}</Link>
        </p>
      )}
    </form>
  );
}

function Alert({ children, tone = "danger" }: { children: React.ReactNode; tone?: "danger" | "warn" }) {
  const cls = tone === "warn" ? "border-warn/40 bg-warn-soft" : "border-danger/40 bg-danger-soft";
  return (
    <p role="alert" className={`flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm text-text ${cls}`}>
      <AlertCircle aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${tone === "warn" ? "text-warn" : "text-danger"}`} />
      <span>{children}</span>
    </p>
  );
}
