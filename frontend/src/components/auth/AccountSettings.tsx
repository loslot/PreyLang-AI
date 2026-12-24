"use client";

import { Camera, CheckCircle2, CircleAlert, Clock3, KeyRound, Languages, Loader2, LogOut, MapPin, Save, ShieldCheck, Trash2, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { changePassword, deleteAccount, deleteProfilePhoto, sendEmailChangeCode, updateProfile, uploadProfilePhoto } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { useAuth } from "@/lib/auth";
import { usePrefs, type Lang } from "@/lib/prefs";
import { localTime } from "@/lib/time";
import { DEFAULT_ZONE, zoneLabel, ZONES } from "@/lib/timezone";
import { PasswordField } from "@/components/auth/PasswordField";
import { EmailCodeField, sendCodeError, WRONG_CODE } from "@/components/auth/EmailCodeField";
import { Req } from "@/components/ui/Required";
import { EMPTY_LOCATION, LocationSelect, type Location } from "@/components/ui/LocationSelect";
import { CARD } from "@/components/public/LandingParts";

const T = {
  title: { km: "ការកំណត់គណនី", en: "Account settings" },
  addPhoto: { km: "បញ្ចូលរូបថត", en: "Add photo" },
  changePhoto: { km: "ប្តូររូបថត", en: "Change photo" },
  removePhoto: { km: "លុបរូបថត", en: "Remove photo" },
  photoHint: { km: "JPEG, PNG ឬ WebP មិនលើស ៨ MB", en: "JPEG, PNG or WebP, up to 8 MB" },
  photoSaved: { km: "បានរក្សាទុករូបថត", en: "Photo saved" },
  photoRemoved: { km: "បានលុបរូបថត", en: "Photo removed" },
  photoTooBig: { km: "រូបថតធំជាង ៨ MB", en: "The photo is larger than 8 MB" },
  photoConfirm: { km: "លុបរូបថតប្រវត្តិរូបរបស់អ្នក?", en: "Remove your profile photo?" },
  profile: { km: "ព័ត៌មានផ្ទាល់ខ្លួន", en: "Profile" },
  locationTitle: { km: "ទីតាំងរបស់អ្នក", en: "Your location" },
  confirmPw: { km: "បញ្ជាក់ពាក្យសម្ងាត់ថ្មី", en: "Confirm new password" },
  mismatch: { km: "ពាក្យសម្ងាត់មិនដូចគ្នាទេ", en: "Passwords do not match" },
  samePw: { km: "ពាក្យសម្ងាត់ថ្មីត្រូវតែខុសពីពាក្យសម្ងាត់បច្ចុប្បន្ន", en: "The new password must be different from the current one" },
  fillIn: { km: "សូមបំពេញ៖ ", en: "Please fill in: " },
  name: { km: "ឈ្មោះ", en: "Name" },
  email: { km: "អ៊ីមែល", en: "Email" },
  emailHint: { km: "បញ្ចូលពាក្យសម្ងាត់បច្ចុប្បន្នដើម្បីប្តូរអ៊ីមែល", en: "Enter your current password to change your email." },
  wrongPw: { km: "ពាក្យសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវ", en: "The current password is wrong" },
  sendCode: { km: "ផ្ញើលេខកូដទៅអ៊ីមែលថ្មី", en: "Send a code to the new email" },
  village: { km: "ភូមិ", en: "Village" },
  commune: { km: "ឃុំ/សង្កាត់", en: "Commune" },
  district: { km: "ស្រុក/ខណ្ឌ", en: "District" },
  province: { km: "ខេត្ត/រាជធានី", en: "Province" },
  language: { km: "ភាសា", en: "Language" },
  timezone: { km: "ល្វែងម៉ោង", en: "Time zone" },
  timezoneHint: { km: "ម៉ោងនៅលើគេហទំព័រនឹងបង្ហាញតាមល្វែងម៉ោងនេះ។ ចំនួនភ្លើងប្រចាំថ្ងៃ និងសារ Telegram នៅតែប្រើម៉ោងកម្ពុជា។", en: "Times on the website use this zone. Daily fire counts and Telegram messages stay in Cambodia time." },
  timezoneNow: { km: "ម៉ោងឥឡូវនេះ៖", en: "Time now:" },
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
  logout: { km: "ចាកចេញ", en: "Log out" },
};

type Msg = { ok: boolean; text: string } | null;

export function AccountSettings({ admin = false }: { admin?: boolean }) {
  const { t, lang, setLang } = usePrefs();
  const { me, refresh, logout } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [codeFor, setCodeFor] = useState(""); // new address the last code was sent to
  const [code, setCode] = useState("");
  const [location, setLocation] = useState<Location>(EMPTY_LOCATION);
  const [zone, setZone] = useState(DEFAULT_ZONE);
  const [nameMsg, setNameMsg] = useState<Msg>(null);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [confirmNext, setConfirmNext] = useState("");
  const [pwMsg, setPwMsg] = useState<Msg>(null);
  const [delPw, setDelPw] = useState("");
  const [delMsg, setDelMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [photoMsg, setPhotoMsg] = useState<Msg>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (me) {
      setName(me.name);
      setEmail(me.email);
      setZone(me.timezone);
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
  const newEmail = email.trim().toLowerCase();
  const emailChanging = newEmail !== me?.email;
  const codeSent = emailChanging && codeFor === newEmail;

  async function sendCode() {
    setNameMsg(null);
    try {
      await sendEmailChangeCode(newEmail, emailPassword);
      setCodeFor(newEmail);
      setCode("");
    } catch (err) {
      const known = (err as { status?: number }).status === 400 ? T.wrongPw : sendCodeError(err);
      setNameMsg({ ok: false, text: known ? t(known) : err instanceof Error ? err.message : String(err) });
      throw err;
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6 md:py-8">
      <h1 className="text-2xl font-semibold tracking-tight text-text md:text-[28px]">{t(T.title)}</h1>

      {/* Who is signed in */}
      <div className={`${CARD} mt-5 flex flex-col gap-4 p-5`}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => photoInput.current?.click()}
            disabled={busy === "photo"}
            title={t(me?.photo_url ? T.changePhoto : T.addPhoto)}
            className="group relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Avatar me={me} className="h-20 w-20 text-2xl" />
            <span aria-hidden className="absolute -bottom-0.5 -right-0.5 grid h-8 w-8 place-items-center rounded-full border-2 border-panel bg-text text-panel transition-transform group-hover:scale-105">
              {busy === "photo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            </span>
            <span className="sr-only">{t(me?.photo_url ? T.changePhoto : T.addPhoto)}</span>
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold text-text">{me?.name ?? "…"}</p>
            <p className="truncate font-mono text-sm text-muted">{me?.email}</p>
          </div>
          {me?.role_label && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-raised px-3 py-1 text-[14px] font-medium text-text">
              <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-accent" />
              {me.role_label}
            </span>
          )}
        </div>
        <input
          ref={photoInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // choosing the same file again still fires
            if (!file) return;
            if (file.size > 8 * 1024 * 1024) return setPhotoMsg({ ok: false, text: t(T.photoTooBig) });
            run("photo", async () => {
              await uploadProfilePhoto(file);
              await refresh();
              setPhotoMsg({ ok: true, text: t(T.photoSaved) });
            }, setPhotoMsg);
          }}
        />
        <div className="flex flex-wrap items-center gap-2 border-t border-edge pt-4">
          <button type="button" onClick={() => photoInput.current?.click()} disabled={busy === "photo"} className={`${btn} surface border border-edge text-text`}>
            <Camera aria-hidden className="h-4 w-4" /> {t(me?.photo_url ? T.changePhoto : T.addPhoto)}
          </button>
          {me?.photo_url && (
            <button
              type="button"
              disabled={busy === "photo"}
              onClick={() => {
                if (!window.confirm(t(T.photoConfirm))) return;
                run("photo", async () => {
                  await deleteProfilePhoto();
                  await refresh();
                  setPhotoMsg({ ok: true, text: t(T.photoRemoved) });
                }, setPhotoMsg);
              }}
              className={`${btn} text-danger hover:bg-danger-soft`}
            >
              <Trash2 aria-hidden className="h-4 w-4" /> {t(T.removePhoto)}
            </button>
          )}
          <span className="text-[14px] text-muted">{t(T.photoHint)}</span>
          <div className="basis-full empty:hidden">{msg(photoMsg)}</div>
        </div>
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
          if (emailChanging && !codeSent) {
            // The new address must receive a code first; nothing is saved yet.
            setBusy("name");
            sendCode().catch(() => undefined).finally(() => setBusy(null));
            return;
          }
          run("name", async () => {
            const emailUpdate = emailChanging ? { email: newEmail, current_password: emailPassword, email_code: code } : {};
            const locationUpdate = Object.fromEntries(Object.entries(location).filter(([, value]) => value.trim()).map(([key, value]) => [key, value.trim()])) as Partial<typeof location>;
            const profile = admin
              ? emailUpdate
              : { name, language: lang, timezone: zone, ...locationUpdate, ...emailUpdate };
            try {
              await updateProfile(profile);
            } catch (err) {
              throw emailChanging && (err as { status?: number }).status === 400 ? new Error(t(WRONG_CODE)) : err;
            }
            setEmailPassword("");
            setCodeFor("");
            setCode("");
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
            <p className="mt-1.5 text-[14px] text-muted">{t(T.emailHint)}</p>
            {codeSent && (
              <div className="mt-4 border-t border-edge pt-4">
                <EmailCodeField key={codeFor} email={codeFor} value={code} onChange={setCode} onResend={sendCode} inputClassName={input} />
              </div>
            )}
          </div>
        )}

        {!admin && (
          <fieldset className="flex flex-col gap-3 border-t border-edge pt-5">
            <legend className="sr-only">{t(T.locationTitle)}</legend>
            <p aria-hidden className="inline-flex items-center gap-2 text-sm font-medium text-text">
              <MapPin className="h-4 w-4 text-accent" /> {t(T.locationTitle)}
            </p>
            <LocationSelect value={location} onChange={setLocation} selectClassName={input} labelClassName={field} gridClassName="grid gap-4 sm:grid-cols-2" />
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

        {!admin && (
          <div className="flex flex-col gap-3 border-t border-edge pt-5">
            <label htmlFor="timezone" className="inline-flex items-center gap-2 text-sm font-medium text-text">
              <Clock3 aria-hidden className="h-4 w-4 text-accent" /> {t(T.timezone)}
            </label>
            <select id="timezone" value={zone} onChange={(e) => setZone(e.target.value)} className={input} aria-describedby="timezone-hint">
              {ZONES.map((z) => (
                <option key={z.id} value={z.id}>({zoneLabel(Date.now(), z.id)}) {t(z.label)}</option>
              ))}
            </select>
            <p id="timezone-hint" className="text-[14px] text-muted">
              {me && <>{t(T.timezoneNow)} <span className="num text-text">{localTime(Date.now(), lang, true, zone)}</span>. </>}
              {t(T.timezoneHint)}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-edge pt-5">
          <button type="submit" disabled={busy === "name" || (codeSent && code.length !== 6)} className={`${btn} bg-accent text-on-accent hover:brightness-110`}>
            {busy === "name" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Save aria-hidden className="h-4 w-4" />} {t(emailChanging && !codeSent ? T.sendCode : T.save)}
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

      {/* Log out: the header button is hidden on phones, so it lives here too */}
      <div className="mt-6 flex justify-center">
        <button
          type="button"
          disabled={busy === "logout"}
          onClick={() => {
            setBusy("logout");
            // logout() still signs you out and redirects if the server call fails; it only re-throws the error
            logout().catch(() => undefined).finally(() => setBusy(null));
          }}
          className={`${btn} surface w-full border border-edge text-text hover:border-accent sm:w-auto`}
        >
          {busy === "logout" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <LogOut aria-hidden className="h-4 w-4" />} {t(T.logout)}
        </button>
      </div>
    </div>
  );
}
