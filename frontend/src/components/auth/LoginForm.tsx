"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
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
  forgot: { km: "ភ្លេចពាក្យសម្ងាត់?", en: "Forgot your password?" },
  oauthFailed: { km: "ការចូលតាមអ្នកផ្តល់សេវាមិនបានសម្រេច។ សូមព្យាយាមម្តងទៀត។", en: "Provider sign-in failed. Please try again." },
  oauthUnavailable: { km: "ការចូលនេះមិនទាន់បានកំណត់រចនាសម្ព័ន្ធទេ។", en: "Social sign-in is not configured yet." },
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
      await login(email.trim(), password);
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

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm text-muted">{admin ? t({ km: "អ៊ីមែលអ្នកគ្រប់គ្រង", en: "Admin email" }) : t(T.email)}<Req /></label>
        <input id="email" type="email" required autoComplete="username" maxLength={254} value={email}
          onChange={(e) => setEmail(e.target.value)} className="min-h-12 rounded-md border border-edge bg-bg px-3 text-text focus:border-accent" />
      </div>
      <PasswordField id="password" label={t(T.password)} value={password} onChange={setPassword} autoComplete="current-password" />
      {error && <p role="alert" className="rounded-md border border-[#EF4444]/40 px-3 py-2 text-sm text-text">{error}</p>}
      <button type="submit" disabled={busy} className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-accent font-medium text-bg disabled:opacity-60">
        {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.submit)}
      </button>
      {!admin && <p className="text-sm text-muted">{t(T.noAccount)} <Link href="/register" className="text-accent underline-offset-2 hover:underline">{t(T.register)}</Link></p>}
      {!admin && <p className="text-sm text-muted"><Link href="/forgot-password" className="text-accent underline-offset-2 hover:underline">{t(T.forgot)}</Link></p>}
      {!admin && params.get("oauth") === "failed" && <p role="alert" className="text-sm text-text">{t(T.oauthFailed)}</p>}
      {!admin && params.get("oauth") === "unavailable" && <p role="alert" className="text-sm text-text">{t(T.oauthUnavailable)}</p>}
    </form>
  );
}
