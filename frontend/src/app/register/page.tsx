"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { register } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { PasswordField } from "@/components/auth/PasswordField";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { Req, RequiredLegend } from "@/components/ui/Required";

const T = {
  title: { km: "បង្កើតគណនី", en: "Create an account" },
  lead: {
    km: "តាមដានតំបន់ការពារ និងមើលថាតើ NASA រកឃើញភ្លើងនៅជិតអ្នកឬអត់។",
    en: "Follow protected areas and see whether NASA detects fire near you.",
  },
  name: { km: "ឈ្មោះ", en: "Name" },
  email: { km: "អ៊ីមែល", en: "Email" },
  village: { km: "ភូមិ", en: "Village" },
  commune: { km: "ឃុំ/សង្កាត់", en: "Commune" },
  district: { km: "ស្រុក/ខណ្ឌ", en: "District" },
  province: { km: "ខេត្ត/រាជធានី", en: "Province" },
  password: { km: "ពាក្យសម្ងាត់", en: "Password" },
  confirm: { km: "បញ្ជាក់ពាក្យសម្ងាត់", en: "Confirm password" },
  mismatch: { km: "ពាក្យសម្ងាត់មិនដូចគ្នាទេ", en: "Passwords do not match" },
  blank: { km: "សូមបំពេញ៖ ", en: "Please fill in: " },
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
  const [location, setLocation] = useState({ village: "", commune: "", district: "", province: "" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const blank = [["name", name], ...Object.entries(location)].filter(([, v]) => !v.trim()).map(([k]) => t(T[k as keyof typeof T]));
    if (blank.length) return setError(t(T.blank) + blank.join(", "));
    if (password !== confirm) return setError(t(T.mismatch));
    setBusy(true);
    try {
      // The server always creates a User; no role is sent.
      const me = await register({ name: name.trim(), email: email.trim(), password, language: lang, ...location });
      router.replace(me.home);
      router.refresh();
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(status === 409 ? t(T.exists) : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const input = "min-h-12 rounded-md border border-edge bg-bg px-3 text-text focus:border-accent";
  return (
    <AuthFrame>
      <h1 className="text-2xl font-semibold text-text">{t(T.title)}</h1>
      <p className="mb-6 mt-1 text-sm text-muted">{t(T.lead)}</p>
      <SocialAuthButtons />
      <form onSubmit={submit} className="flex flex-col gap-4">
        <RequiredLegend />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="name" className="text-sm text-muted">{t(T.name)}<Req /></label>
          <input id="name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-sm text-muted">{t(T.email)}<Req /></label>
          <input id="email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </div>
        {(["village", "commune", "district", "province"] as const).map((key, index) => (
          <label key={key} className="flex flex-col gap-1.5 text-sm text-muted">
            <span>{t(T[key])}<Req /></span>
            <input required maxLength={100} value={location[key]} onChange={(e) => setLocation((old) => ({ ...old, [key]: e.target.value }))} className={input}
              autoComplete={(["address-line2", "address-level3", "address-level2", "address-level1"] as const)[index]} />
          </label>
        ))}
        <PasswordField id="password" label={t(T.password)} value={password} onChange={setPassword} autoComplete="new-password" minLength={10} hint={t(T.hint)} />
        <PasswordField id="confirm" label={t(T.confirm)} value={confirm} onChange={setConfirm} autoComplete="new-password" minLength={10}
          error={confirm && confirm !== password ? t(T.mismatch) : null} />
        {error && <p role="alert" className="rounded-md border border-[#EF4444]/40 px-3 py-2 text-sm text-text">{error}</p>}
        <button type="submit" disabled={busy || password.length < 10 || confirm !== password} className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-accent font-medium text-bg disabled:opacity-60">
          {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.submit)}
        </button>
        <p className="text-sm text-muted">
          {t(T.have)} <Link href="/login" className="text-accent underline-offset-2 hover:underline">{t(T.login)}</Link>
        </p>
      </form>
    </AuthFrame>
  );
}
