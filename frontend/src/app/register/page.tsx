"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { register } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { PasswordField } from "@/components/auth/PasswordField";

const T = {
  title: { km: "បង្កើតគណនី", en: "Create an account" },
  lead: {
    km: "តាមដានតំបន់ការពារ និងមើលថាតើ NASA រកឃើញភ្លើងនៅជិតអ្នកឬអត់។",
    en: "Follow protected areas and see whether NASA detects fire near you.",
  },
  name: { km: "ឈ្មោះ", en: "Name" },
  email: { km: "អ៊ីមែល", en: "Email" },
  password: { km: "ពាក្យសម្ងាត់", en: "Password" },
  hint: { km: "យ៉ាងហោចណាស់ ១០ តួអក្សរ", en: "At least 10 characters" },
  submit: { km: "បង្កើតគណនី", en: "Create account" },
  have: { km: "មានគណនីរួចហើយ?", en: "Already have an account?" },
  login: { km: "ចូល", en: "Log in" },
  exists: { km: "អ៊ីមែលនេះមានគណនីរួចហើយ", en: "An account with this email already exists" },
};

export default function RegisterPage() {
  const { t, lang } = usePrefs();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // The server always creates a User; no role is sent.
      const me = await register(name.trim(), email.trim(), password, lang);
      router.replace(me.home);
      router.refresh();
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(status === 409 ? t(T.exists) : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const input = "min-h-12 rounded-md border border-line bg-night px-3 text-mist focus:border-signal";
  return (
    <AuthFrame>
      <h1 className="text-2xl font-semibold text-mist">{t(T.title)}</h1>
      <p className="mb-6 mt-1 text-sm text-moss">{t(T.lead)}</p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="name" className="text-sm text-moss">{t(T.name)}</label>
          <input id="name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-sm text-moss">{t(T.email)}</label>
          <input id="email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </div>
        <PasswordField id="password" label={t(T.password)} value={password} onChange={setPassword} autoComplete="new-password" minLength={10} hint={t(T.hint)} />
        {error && <p role="alert" className="rounded-md border border-[#FF5147]/40 px-3 py-2 text-sm text-mist">{error}</p>}
        <button type="submit" disabled={busy || password.length < 10} className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-signal font-medium text-night disabled:opacity-60">
          {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.submit)}
        </button>
        <p className="text-sm text-moss">
          {t(T.have)} <Link href="/login" className="text-signal underline-offset-2 hover:underline">{t(T.login)}</Link>
        </p>
      </form>
    </AuthFrame>
  );
}
