"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { changePassword, deleteAccount, updateProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePrefs, type Lang } from "@/lib/prefs";
import { PasswordField } from "@/components/auth/PasswordField";
import { Req } from "@/components/ui/Required";

const T = {
  title: { km: "ការកំណត់គណនី", en: "Account settings" },
  confirmPw: { km: "បញ្ជាក់ពាក្យសម្ងាត់ថ្មី", en: "Confirm new password" },
  mismatch: { km: "ពាក្យសម្ងាត់មិនដូចគ្នាទេ", en: "Passwords do not match" },
  samePw: { km: "ពាក្យសម្ងាត់ថ្មីត្រូវតែខុសពីពាក្យសម្ងាត់បច្ចុប្បន្ន", en: "The new password must be different from the current one" },
  fillIn: { km: "សូមបំពេញ៖ ", en: "Please fill in: " },
  name: { km: "ឈ្មោះ", en: "Name" },
  email: { km: "អ៊ីមែល", en: "Email" },
  emailHint: { km: "បញ្ចូលពាក្យសម្ងាត់បច្ចុប្បន្នដើម្បីប្តូរអ៊ីមែល", en: "Enter your current password to change your email." },
  village: { km: "ភូមិ", en: "Village" },
  commune: { km: "ឃុំ/សង្កាត់", en: "Commune" },
  district: { km: "ស្រុក/ខណ្ឌ", en: "District" },
  province: { km: "ខេត្ត/រាជធានី", en: "Province" },
  language: { km: "ភាសា", en: "Language" },
  save: { km: "រក្សាទុក", en: "Save" },
  saved: { km: "បានរក្សាទុក", en: "Saved" },
  pwTitle: { km: "ប្តូរពាក្យសម្ងាត់", en: "Change password" },
  current: { km: "ពាក្យសម្ងាត់បច្ចុប្បន្ន", en: "Current password" },
  newPw: { km: "ពាក្យសម្ងាត់ថ្មី", en: "New password" },
  pwHint: { km: "យ៉ាងហោចណាស់ ១០ តួអក្សរ", en: "At least 10 characters" },
  pwChanged: { km: "បានប្តូរពាក្យសម្ងាត់។ ឧបករណ៍ផ្សេងទៀតត្រូវបានចាកចេញ។", en: "Password changed. Other devices were logged out." },
  resetHint: { km: "មិនចាំពាក្យសម្ងាត់ចាស់?", en: "Forgot your current password?" },
  deleteTitle: { km: "លុបគណនីរបស់ខ្ញុំ", en: "Delete my account" },
  deleteText: {
    km: "គណនី និងតំបន់ដែលអ្នកតាមដាននឹងត្រូវលុបជាអចិន្ត្រៃយ៍។ សូមវាយពាក្យសម្ងាត់ដើម្បីបញ្ជាក់។",
    en: "Your account and followed areas are deleted for good. Type your password to confirm.",
  },
  deleteBtn: { km: "លុបគណនីជាអចិន្ត្រៃយ៍", en: "Delete account for good" },
  confirm: { km: "តើអ្នកប្រាកដទេ? មិនអាចដកវិញបានទេ។", en: "Are you sure? This cannot be undone." },
};

type Msg = { ok: boolean; text: string } | null;

export function AccountSettings({ admin = false }: { admin?: boolean }) {
  const { t, lang, setLang } = usePrefs();
  const { me, refresh } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [location, setLocation] = useState({ village: "", commune: "", district: "", province: "" });
  const [nameMsg, setNameMsg] = useState<Msg>(null);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [confirmNext, setConfirmNext] = useState("");
  const [pwMsg, setPwMsg] = useState<Msg>(null);
  const [delPw, setDelPw] = useState("");
  const [delMsg, setDelMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (me) {
      setName(me.name);
      setEmail(me.email);
      setLocation({ village: me.village ?? "", commune: me.commune ?? "", district: me.district ?? "", province: me.province ?? "" });
    }
  }, [me]);

  async function run(id: string, fn: () => Promise<void>, set: (m: Msg) => void) {
    setBusy(id);
    set(null);
    try {
      await fn();
    } catch (e) {
      set({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  const input = "min-h-12 w-full rounded-md border border-edge bg-bg px-3 text-text";
  const btn = "surface inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-medium disabled:opacity-60";
  const msg = (m: Msg) => m && <p role={m.ok ? "status" : "alert"} className={`text-sm ${m.ok ? "text-accent" : "text-text"}`}>{m.text}</p>;

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 md:px-6">
      <h1 className="text-2xl font-semibold text-text">{t(T.title)}</h1>
      <p className="mt-1 font-mono text-sm text-muted">{me?.email}</p>

      <form
        className="mt-6 flex flex-col gap-4 border-t border-edge pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!admin) {
            const blank = [["name", name], ...Object.entries(location)].filter(([, v]) => !String(v).trim()).map(([k]) => t(T[k as keyof typeof T]));
            if (blank.length) return setNameMsg({ ok: false, text: t(T.fillIn) + blank.join(", ") });
          }
          if (email.trim().toLowerCase() !== me?.email && !emailPassword) {
            return setNameMsg({ ok: false, text: t(T.fillIn) + t(T.current) });
          }
          run("name", async () => {
            const emailChanged = email.trim().toLowerCase() !== me?.email;
            const locationUpdate = Object.fromEntries(Object.entries(location).filter(([, value]) => value.trim()).map(([key, value]) => [key, value.trim()])) as Partial<typeof location>;
            const profile = admin
              ? (emailChanged ? { email: email.trim(), current_password: emailPassword } : {})
              : { name, language: lang, ...locationUpdate, ...(emailChanged ? { email: email.trim(), current_password: emailPassword } : {}) };
            await updateProfile(profile);
            setEmailPassword("");
            await refresh();
            setNameMsg({ ok: true, text: t(T.saved) });
          }, setNameMsg);
        }}
      >
        {!admin && <label className="flex flex-col gap-1.5 text-sm text-muted">
          <span>{t(T.name)}<Req /></span>
          <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete="name" />
        </label>}
        <label className="flex flex-col gap-1.5 text-sm text-muted">
          <span>{t(T.email)}<Req /></span>
          <input required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete="email" />
        </label>
        {email.trim().toLowerCase() !== me?.email && <div><PasswordField id="email-password" label={t(T.current)} value={emailPassword} onChange={setEmailPassword} autoComplete="current-password" /><p className="mt-1 text-xs text-muted">{t(T.emailHint)}</p></div>}
        {!admin && (["village", "commune", "district", "province"] as const).map((key) => (
          <label key={key} className="flex flex-col gap-1.5 text-sm text-muted">
            <span>{t(T[key])}<Req /></span>
            <input required maxLength={100} value={location[key]} onChange={(e) => setLocation((old) => ({ ...old, [key]: e.target.value }))} className={input} autoComplete="off" />
          </label>
        ))}
        {!admin && <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm text-muted">{t(T.language)}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["km", "en"] as Lang[]).map((l) => (
              <label key={l} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 ${lang === l ? "border-accent text-text" : "border-edge text-muted"}`}>
                <input type="radio" name="lang" checked={lang === l} onChange={() => setLang(l)} className="accent-[#7DD3FC]" />
                <span lang={l}>{l === "km" ? "ខ្មែរ" : "English"}</span>
              </label>
            ))}
          </div>
        </fieldset>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy === "name"} className={`${btn} bg-accent text-bg`}>
            {busy === "name" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.save)}
          </button>
          {msg(nameMsg)}
        </div>
      </form>

      <form
        className="mt-8 flex flex-col gap-4 border-t border-edge pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (next !== confirmNext) return setPwMsg({ ok: false, text: t(T.mismatch) });
          if (next === cur) return setPwMsg({ ok: false, text: t(T.samePw) });
          run("pw", async () => {
            await changePassword(cur, next);
            setCur("");
            setNext("");
            setConfirmNext("");
            setPwMsg({ ok: true, text: t(T.pwChanged) });
          }, setPwMsg);
        }}
      >
        <h2 className="text-lg font-semibold text-text">{t(T.pwTitle)}</h2>
        <PasswordField id="cur" label={t(T.current)} value={cur} onChange={setCur} autoComplete="current-password" />
        <PasswordField id="new" label={t(T.newPw)} value={next} onChange={setNext} autoComplete="new-password" minLength={10}
          hint={t(T.pwHint)} error={next && cur && next === cur ? t(T.samePw) : null} />
        <PasswordField id="confirm-new" label={t(T.confirmPw)} value={confirmNext} onChange={setConfirmNext} autoComplete="new-password" minLength={10}
          error={confirmNext && confirmNext !== next ? t(T.mismatch) : null} />
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy === "pw" || !cur || next.length < 10 || confirmNext !== next || next === cur} className={`${btn} border border-edge text-text`}>
            {busy === "pw" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.pwTitle)}
          </button>
          {msg(pwMsg)}
        </div>
      </form>
      {!admin && <p className="mt-3 text-sm text-muted"><Link href="/forgot-password" className="text-accent underline-offset-2 hover:underline">{t(T.resetHint)}</Link></p>}

      {!admin && <form
        className="mt-8 flex flex-col gap-4 border-t border-edge pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!window.confirm(t(T.confirm))) return;
          run("del", async () => {
            await deleteAccount(delPw);
            window.location.assign("/");
          }, setDelMsg);
        }}
      >
        <h2 className="text-lg font-semibold text-text">{t(T.deleteTitle)}</h2>
        <p className="text-sm text-muted">{t(T.deleteText)}</p>
        <PasswordField id="del" label={t(T.current)} value={delPw} onChange={setDelPw} autoComplete="current-password" />
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy === "del" || !delPw} className={`${btn} border border-[#EF4444]/60 text-text`}>
            {busy === "del" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.deleteBtn)}
          </button>
          {msg(delMsg)}
        </div>
      </form>}
    </div>
  );
}
