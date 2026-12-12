"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Suspense, useState } from "react";
import { login } from "@/lib/api";
import { safeNext } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { PasswordField } from "@/components/auth/PasswordField";

const T = {
  title: { km: "ចូលគណនី", en: "Log in" },
  email: { km: "អ៊ីមែល", en: "Email" },
  password: { km: "ពាក្យសម្ងាត់", en: "Password" },
  submit: { km: "ចូល", en: "Log in" },
  noAccount: { km: "មិនទាន់មានគណនី?", en: "No account yet?" },
  register: { km: "បង្កើតគណនី", en: "Create an account" },
  forgot: {
    km: "ភ្លេចពាក្យសម្ងាត់? សូមសុំតំណកំណត់ឡើងវិញពីអ្នកគ្រប់គ្រង។",
    en: "Forgot your password? Ask an admin for a reset link.",
  },
  wrong: { km: "អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ", en: "Wrong email or password" },
};

function LoginForm() {
  const { t } = usePrefs();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const me = await login(email, password);
      const next = safeNext(params.get("next"), me.home);
      // Only follow ?next inside the area this role may open.
      router.replace(next.startsWith(me.home) ? next : me.home);
      router.refresh();
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(status === 401 ? t(T.wrong) : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate={false}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm text-muted">{t(T.email)}</label>
        <input
          id="email" type="email" required autoComplete="email" maxLength={254} value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-12 rounded-md border border-edge bg-bg px-3 text-text focus:border-accent"
        />
      </div>
      <PasswordField id="password" label={t(T.password)} value={password} onChange={setPassword} autoComplete="current-password" />
      {error && <p role="alert" className="rounded-md border border-[#EF4444]/40 px-3 py-2 text-sm text-text">{error}</p>}
      <button type="submit" disabled={busy} className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-accent font-medium text-bg disabled:opacity-60">
        {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.submit)}
      </button>
      <p className="text-sm text-muted">
        {t(T.noAccount)} <Link href="/register" className="text-accent underline-offset-2 hover:underline">{t(T.register)}</Link>
      </p>
      <p className="text-[13px] text-muted">{t(T.forgot)}</p>
    </form>
  );
}

export default function LoginPage() {
  const { t } = usePrefs();
  return (
    <AuthFrame>
      <h1 className="mb-6 text-2xl font-semibold text-text">{t(T.title)}</h1>
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthFrame>
  );
}
