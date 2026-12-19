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

  return (
    <form onSubmit={submit} noValidate className="space-stagger flex flex-col gap-5" aria-busy={busy}>
      {oauthMsg && <Alert key={`o-${oauth}`}>{oauthMsg}</Alert>}
      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="text-[13px] font-medium text-[#cbd5e1]">{admin ? t(T.adminEmail) : t(T.email)}<Req /></label>
        <div className="space-field" data-invalid={fieldErr.email ? true : undefined}>
          <Mail aria-hidden className="space-field-icon" />
          <input
            id="email" type="email" inputMode="email" required autoComplete="username" maxLength={254} value={email}
            placeholder="name@example.com"
            aria-invalid={fieldErr.email ? true : undefined}
            aria-describedby={fieldErr.email ? "email-error" : undefined}
            onChange={(e) => { setEmail(e.target.value); if (fieldErr.email) setFieldErr((f) => ({ ...f, email: undefined })); }}
          />
        </div>
        {fieldErr.email && <p id="email-error" className="text-[13px] text-[#fca5a5]">{fieldErr.email}</p>}
      </div>
      <PasswordField
        id="password" label={t(T.password)} value={password} autoComplete="current-password" space
        error={fieldErr.password}
        onChange={(v) => { setPassword(v); if (fieldErr.password) setFieldErr((f) => ({ ...f, password: undefined })); }}
        labelAction={!admin ? <Link href="/forgot-password" className="space-link text-[13px]">{t(T.forgot)}</Link> : undefined}
      />
      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-[14px] text-[#cbd5e1] select-none">
        <input type="checkbox" className="space-check" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        {t(T.remember)}
      </label>
      {error && <Alert key={error}>{error}</Alert>}
      <button type="submit" disabled={busy} className="space-btn group mt-1">
        {busy ? <Loader2 aria-hidden className="h-[18px] w-[18px] animate-spin" /> : null}
        <span>{busy ? t(T.signingIn) : t(T.submit)}</span>
        {!busy && <ArrowRight aria-hidden className="h-[18px] w-[18px] transition-transform duration-300 group-hover:translate-x-1" />}
      </button>
      {!admin && (
        <p className="text-center text-[14px] text-[#94a3b8]">
          {t(T.noAccount)} <Link href="/register" className="space-link font-medium">{t(T.register)}</Link>
        </p>
      )}
    </form>
  );
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="space-alert">
      <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[#f87171]" />
      <span>{children}</span>
    </p>
  );
}
