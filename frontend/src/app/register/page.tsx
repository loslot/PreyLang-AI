"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Mail, MapPin, UserRound } from "lucide-react";
import { useState } from "react";
import { register } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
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
  where: { km: "ទីតាំងរបស់អ្នក", en: "Where you live" },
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

  const label = "text-[13px] font-medium text-[#cbd5e1]";
  return (
    <SpaceAuthLayout>
      <div className="space-stagger mb-7">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#38bdf8]">{t({ km: "គណនីថ្មី", en: "New account" })}</p>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-tight text-white">{t(T.title)}</h1>
        <p className="mt-2 text-[15px] text-[#94a3b8]">{t(T.lead)}</p>
      </div>
      <SocialAuthButtons space />
      <form onSubmit={submit} className="space-stagger flex flex-col gap-5" aria-busy={busy}>
        <div className="text-[13px] text-[#94a3b8]"><RequiredLegend /></div>
        <div className="flex flex-col gap-2">
          <label htmlFor="name" className={label}>{t(T.name)}<Req /></label>
          <div className="space-field">
            <UserRound aria-hidden className="space-field-icon" />
            <input id="name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="email" className={label}>{t(T.email)}<Req /></label>
          <div className="space-field">
            <Mail aria-hidden className="space-field-icon" />
            <input id="email" type="email" inputMode="email" required maxLength={254} autoComplete="email" placeholder="name@example.com" value={email}
              onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>

        <fieldset className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <legend className="flex items-center gap-1.5 px-1.5 text-[13px] font-medium text-[#cbd5e1]">
            <MapPin aria-hidden className="h-4 w-4 text-[#38bdf8]" /> {t(T.where)}
          </legend>
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            {(["village", "commune", "district", "province"] as const).map((key, index) => (
              <label key={key} className="flex flex-col gap-1.5 text-[13px] text-[#94a3b8]">
                <span>{t(T[key])}<Req /></span>
                <span className="space-field">
                  <input required maxLength={100} value={location[key]} onChange={(e) => setLocation((old) => ({ ...old, [key]: e.target.value }))}
                    style={{ paddingLeft: 14, minHeight: 46 }}
                    autoComplete={(["address-line2", "address-level3", "address-level2", "address-level1"] as const)[index]} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <PasswordField id="password" label={t(T.password)} value={password} onChange={setPassword} autoComplete="new-password" minLength={10} hint={t(T.hint)} space />
        <PasswordField id="confirm" label={t(T.confirm)} value={confirm} onChange={setConfirm} autoComplete="new-password" minLength={10} space
          error={confirm && confirm !== password ? t(T.mismatch) : null} />

        {error && (
          <p role="alert" className="space-alert">
            <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[#f87171]" />
            <span>{error}</span>
          </p>
        )}

        <button type="submit" disabled={busy || password.length < 10 || confirm !== password} className="space-btn group mt-1">
          {busy ? <Loader2 aria-hidden className="h-[18px] w-[18px] animate-spin" /> : null}
          <span>{t(T.submit)}</span>
          {!busy && <ArrowRight aria-hidden className="h-[18px] w-[18px] transition-transform duration-300 group-hover:translate-x-1" />}
        </button>

        <p className="text-center text-[14px] text-[#94a3b8]">
          {t(T.have)} <Link href="/login" className="space-link font-medium">{t(T.login)}</Link>
        </p>
      </form>
    </SpaceAuthLayout>
  );
}
