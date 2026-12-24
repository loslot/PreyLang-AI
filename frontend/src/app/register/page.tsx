"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Loader2, Mail, MapPin, UserPlus, UserRound } from "lucide-react";
import { useState } from "react";
import { register, sendRegisterCode } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { AuthCard3D } from "@/components/auth/AuthCard3D";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { PasswordField } from "@/components/auth/PasswordField";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { EmailCodeField, sendCodeError, WRONG_CODE } from "@/components/auth/EmailCodeField";
import { Req, RequiredLegend } from "@/components/ui/Required";
import { EMPTY_LOCATION, LocationSelect, type Location } from "@/components/ui/LocationSelect";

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
  next: { km: "បន្ត", en: "Continue" },
  codeTitle: { km: "បញ្ជាក់អ៊ីមែលរបស់អ្នក", en: "Confirm your email" },
  codeLead: { km: "បញ្ចូលលេខកូដដែលយើងបានផ្ញើ ដើម្បីបង្កើតគណនី។", en: "Enter the code we emailed you to create your account." },
  edit: { km: "ត្រឡប់ទៅកែព័ត៌មាន", en: "Back to edit details" },
  have: { km: "មានគណនីរួចហើយ?", en: "Already have an account?" },
  login: { km: "ចូល", en: "Log in" },
  exists: { km: "អ៊ីមែលនេះមានគណនីរួចហើយ", en: "An account with this email already exists" },
};

export default function RegisterPage() {
  const { t, lang } = usePrefs();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [location, setLocation] = useState<Location>(EMPTY_LOCATION);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState<"details" | "code">("details");
  const [codeFor, setCodeFor] = useState(""); // address the last code was sent to
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    const address = email.trim();
    setError(null);
    try {
      await sendRegisterCode(address);
      setCodeFor(address);
      setCode("");
    } catch (err) {
      const known = sendCodeError(err);
      const status = (err as { status?: number }).status;
      setError(status === 409 ? t(T.exists) : known ? t(known) : err instanceof Error ? err.message : String(err));
      throw err;
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const blank = [["name", name], ...Object.entries(location)].filter(([, v]) => !v.trim()).map(([k]) => t(T[k as keyof typeof T]));
    if (blank.length) return setError(t(T.blank) + blank.join(", "));
    if (password !== confirm) return setError(t(T.mismatch));
    setBusy(true);
    if (step === "details") {
      try {
        if (codeFor !== email.trim()) await sendCode(); // going back without changing the email keeps the code
        setStep("code");
      } catch {
        // sendCode shows the reason
      }
      return setBusy(false);
    }
    try {
      // The server always creates a User; no role is sent.
      const me = await register({ name: name.trim(), email: email.trim(), email_code: code, password, language: lang, ...location });
      router.replace(me.home);
      router.refresh();
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(status === 409 ? t(T.exists) : status === 400 ? t(WRONG_CODE) : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const input =
    "min-h-12 w-full rounded-xl border border-edge bg-bg px-3 text-text placeholder:text-faint transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15";
  const iconCls = "pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint";
  const label = "text-sm font-medium text-text";
  const link = "font-medium text-accent underline-offset-4 hover:underline";
  return (
    <SpaceAuthLayout>
      <AuthCard3D>
        <AuthHeading icon={step === "code" ? Mail : UserPlus} title={t(step === "code" ? T.codeTitle : T.title)} subtitle={t(step === "code" ? T.codeLead : T.lead)} />
        {step === "details" && <SocialAuthButtons />}
        <form onSubmit={submit} className="flex flex-col gap-5">
          {step === "code" ? (
            <EmailCodeField key={codeFor} email={codeFor} value={code} onChange={setCode} onResend={sendCode} inputClassName={input} />
          ) : (<>
          <RequiredLegend />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="name" className={label}>{t(T.name)}<Req /></label>
            <div className="relative">
              <UserRound aria-hidden className={iconCls} />
              <input id="name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={`${input} pl-11`} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className={label}>{t(T.email)}<Req /></label>
            <div className="relative">
              <Mail aria-hidden className={iconCls} />
              <input id="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" value={email}
                onChange={(e) => setEmail(e.target.value)} className={`${input} pl-11`} />
            </div>
          </div>

          <PasswordField id="password" label={t(T.password)} value={password} onChange={setPassword} autoComplete="new-password" minLength={10} hint={t(T.hint)} icon />
          <PasswordField id="confirm" label={t(T.confirm)} value={confirm} onChange={setConfirm} autoComplete="new-password" minLength={10} icon
            error={confirm && confirm !== password ? t(T.mismatch) : null} />

          <fieldset className="rounded-2xl border border-edge bg-raised/40 p-4">
            <legend className="flex items-center gap-1.5 px-1.5 text-sm font-medium text-text">
              <MapPin aria-hidden className="h-4 w-4 text-accent" /> {t(T.where)}
            </legend>
            <LocationSelect value={location} onChange={setLocation}
              selectClassName={`${input} min-h-11`} labelClassName="flex flex-col gap-1.5 text-[14px] text-muted"
              gridClassName="grid grid-cols-1 gap-3" />
          </fieldset>
          </>)}

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft px-3.5 py-3 text-sm text-text">
              <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> {error}
            </p>
          )}

          <button
            type="submit" disabled={busy || password.length < 10 || confirm !== password || (step === "code" && code.length !== 6)}
            className="auth3d-key group mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-on-accent focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60"
          >
            {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
            {t(step === "code" ? T.submit : T.next)}
            {!busy && <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
          </button>

          {step === "code" && (
            <button type="button" disabled={busy} onClick={() => { setStep("details"); setError(null); }}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 text-sm ${link}`}>
              <ArrowLeft aria-hidden className="h-4 w-4" /> {t(T.edit)}
            </button>
          )}

          <p className="rounded-xl border border-edge bg-panel px-4 py-3 text-center text-sm text-muted">
            {t(T.have)} <Link href="/login" className={link}>{t(T.login)}</Link>
          </p>
        </form>
      </AuthCard3D>
    </SpaceAuthLayout>
  );
}
