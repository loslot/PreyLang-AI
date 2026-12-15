"use client";

import { CheckCircle2, CircleAlert, KeyRound, Languages, Loader2, MapPin, Save, ShieldCheck, Trash2, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { changePassword, deleteAccount, updateProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePrefs, type Lang } from "@/lib/prefs";
import { PasswordField } from "@/components/auth/PasswordField";
import { Req } from "@/components/ui/Required";
import { CARD } from "@/components/public/LandingParts";

const T = {
  title: { km: "ការកំណត់គណនី", en: "Account settings" },
  profile: { km: "ព័ត៌មានផ្ទាល់ខ្លួន", en: "Profile" },
  locationTitle: { km: "ទីតាំងរបស់អ្នក", en: "Your location" },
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

  const input = "min-h-12 w-full rounded-md border border-edge bg-bg px-3 text-text transition-colors focus:border-accent";
  const field = "flex flex-col gap-1.5 text-sm text-muted";
  const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-medium transition-[filter,background-color,border-color] disabled:opacity-60";
  const msg = (m: Msg) =>
    m && (
      <p role={m.ok ? "status" : "alert"} className={`inline-flex items-center gap-1.5 text-sm ${m.ok ? "text-accent" : "text-danger"}`}>
        {m.ok ? <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" /> : <CircleAlert aria-hidden className="h-4 w-4 shrink-0" />}
        {m.text}
      </p>
    );
  const sectionHead = (Icon: LucideIcon, title: string, sub?: string, danger = false) => (
    <div className="flex items-start gap-3">
      <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${danger ? "bg-danger-soft text-danger" : "bg-raised text-accent"}`}>
        <Icon className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-text">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
      </div>
    </div>
  );
  const initials = (me?.name || me?.email || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  const emailChanging = email.trim().toLowerCase() !== me?.email;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6 md:py-8">
      <h1 className="text-2xl font-semibold tracking-tight text-text md:text-[28px]">{t(T.title)}</h1>

      {/* Who is signed in */}
      <div className={`${CARD} mt-5 flex items-center gap-4 p-5`}>
        <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-accent text-lg font-semibold text-on-accent">
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-text">{me?.name ?? "…"}</p>
          <p className="truncate font-mono text-sm text-muted">{me?.email}</p>
        </div>
        {me?.role_label && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-raised px-3 py-1 text-[13px] font-medium text-text">
            <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-accent" />
            {me.role_label}
          </span>
        )}
      </div>

      {/* Profile */}
      <form
        className={`${CARD} mt-6 flex flex-col gap-5 p-5 md:p-6`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!admin) {
            const blank = [["name", name], ...Object.entries(location)].filter(([, v]) => !String(v).trim()).map(([k]) => t(T[k as keyof typeof T]));
            if (blank.length) return setNameMsg({ ok: false, text: t(T.fillIn) + blank.join(", ") });
          }
          if (emailChanging && !emailPassword) {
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
        {sectionHead(UserRound, t(T.profile))}

        <div className={`grid gap-4 ${admin ? "" : "sm:grid-cols-2"}`}>
          {!admin && (
            <label className={field}>
              <span>{t(T.name)}<Req /></span>
              <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete="name" />
            </label>
          )}
          <label className={field}>
            <span>{t(T.email)}<Req /></span>
            <input required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete="email" />
          </label>
        </div>
        {emailChanging && (
          <div className="rounded-lg border border-edge bg-raised/50 p-4">
            <PasswordField id="email-password" label={t(T.current)} value={emailPassword} onChange={setEmailPassword} autoComplete="current-password" />
            <p className="mt-1.5 text-[13px] text-muted">{t(T.emailHint)}</p>
          </div>
        )}

        {!admin && (
          <fieldset className="flex flex-col gap-3 border-t border-edge pt-5">
            <legend className="sr-only">{t(T.locationTitle)}</legend>
            <p aria-hidden className="inline-flex items-center gap-2 text-sm font-medium text-text">
              <MapPin className="h-4 w-4 text-accent" /> {t(T.locationTitle)}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {(["village", "commune", "district", "province"] as const).map((key) => (
                <label key={key} className={field}>
                  <span>{t(T[key])}<Req /></span>
                  <input required maxLength={100} value={location[key]} onChange={(e) => setLocation((old) => ({ ...old, [key]: e.target.value }))} className={input} autoComplete="off" />
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {!admin && (
          <fieldset className="flex flex-col gap-3 border-t border-edge pt-5">
            <legend className="sr-only">{t(T.language)}</legend>
            <p aria-hidden className="inline-flex items-center gap-2 text-sm font-medium text-text">
              <Languages className="h-4 w-4 text-accent" /> {t(T.language)}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(["km", "en"] as Lang[]).map((l) => (
                <label
                  key={l}
                  className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 transition-colors ${
                    lang === l ? "border-accent bg-accent/10 text-text" : "border-edge text-muted hover:border-accent"
                  }`}
                >
                  <input type="radio" name="lang" checked={lang === l} onChange={() => setLang(l)} className="accent-[var(--color-accent)]" />
                  <span lang={l}>{l === "km" ? "ខ្មែរ" : "English"}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-edge pt-5">
          <button type="submit" disabled={busy === "name"} className={`${btn} bg-accent text-on-accent hover:brightness-110`}>
            {busy === "name" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Save aria-hidden className="h-4 w-4" />} {t(T.save)}
          </button>
          {msg(nameMsg)}
        </div>
      </form>

      {/* Password */}
      <form
        className={`${CARD} mt-6 flex flex-col gap-5 p-5 md:p-6`}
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
        {sectionHead(KeyRound, t(T.pwTitle), t(T.pwHint))}
        <PasswordField id="cur" label={t(T.current)} value={cur} onChange={setCur} autoComplete="current-password" />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField id="new" label={t(T.newPw)} value={next} onChange={setNext} autoComplete="new-password" minLength={10}
            hint={t(T.pwHint)} error={next && cur && next === cur ? t(T.samePw) : null} />
          <PasswordField id="confirm-new" label={t(T.confirmPw)} value={confirmNext} onChange={setConfirmNext} autoComplete="new-password" minLength={10}
            error={confirmNext && confirmNext !== next ? t(T.mismatch) : null} />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-edge pt-5">
          <button type="submit" disabled={busy === "pw" || !cur || next.length < 10 || confirmNext !== next || next === cur} className={`${btn} border border-edge text-text hover:border-accent`}>
            {busy === "pw" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.pwTitle)}
          </button>
          {msg(pwMsg)}
          {!admin && (
            <Link href="/forgot-password" className="ml-auto text-sm text-accent underline-offset-2 hover:underline">
              {t(T.resetHint)}
            </Link>
          )}
        </div>
      </form>

      {/* Danger zone */}
      {!admin && (
        <form
          className="mt-6 flex flex-col gap-5 rounded-card border border-danger/40 bg-panel p-5 shadow-card md:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!window.confirm(t(T.confirm))) return;
            run("del", async () => {
              await deleteAccount(delPw);
              window.location.assign("/");
            }, setDelMsg);
          }}
        >
          {sectionHead(Trash2, t(T.deleteTitle), t(T.deleteText), true)}
          <PasswordField id="del" label={t(T.current)} value={delPw} onChange={setDelPw} autoComplete="current-password" />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy === "del" || !delPw} className={`${btn} border border-danger/60 text-danger hover:bg-danger-soft`}>
              {busy === "del" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden className="h-4 w-4" />} {t(T.deleteBtn)}
            </button>
            {msg(delMsg)}
          </div>
        </form>
      )}
    </div>
  );
}
