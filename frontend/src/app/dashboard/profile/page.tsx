"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { changePassword, deleteAccount, updateProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePrefs, type Lang } from "@/lib/prefs";
import { PasswordField } from "@/components/auth/PasswordField";

const T = {
  title: { km: "គណនី", en: "Profile" },
  name: { km: "ឈ្មោះ", en: "Name" },
  email: { km: "អ៊ីមែល", en: "Email" },
  language: { km: "ភាសា", en: "Language" },
  save: { km: "រក្សាទុក", en: "Save" },
  saved: { km: "បានរក្សាទុក", en: "Saved" },
  pwTitle: { km: "ប្តូរពាក្យសម្ងាត់", en: "Change password" },
  current: { km: "ពាក្យសម្ងាត់បច្ចុប្បន្ន", en: "Current password" },
  newPw: { km: "ពាក្យសម្ងាត់ថ្មី", en: "New password" },
  pwHint: { km: "យ៉ាងហោចណាស់ ១០ តួអក្សរ", en: "At least 10 characters" },
  pwChanged: { km: "បានប្តូរពាក្យសម្ងាត់។ ឧបករណ៍ផ្សេងទៀតត្រូវបានចាកចេញ។", en: "Password changed. Other devices were logged out." },
  deleteTitle: { km: "លុបគណនីរបស់ខ្ញុំ", en: "Delete my account" },
  deleteText: {
    km: "គណនី និងតំបន់ដែលអ្នកតាមដាននឹងត្រូវលុបជាអចិន្ត្រៃយ៍។ សូមវាយពាក្យសម្ងាត់ដើម្បីបញ្ជាក់។",
    en: "Your account and followed areas are deleted for good. Type your password to confirm.",
  },
  deleteBtn: { km: "លុបគណនីជាអចិន្ត្រៃយ៍", en: "Delete account for good" },
  confirm: { km: "តើអ្នកប្រាកដទេ? មិនអាចដកវិញបានទេ។", en: "Are you sure? This cannot be undone." },
};

type Msg = { ok: boolean; text: string } | null;

export default function ProfilePage() {
  const { t, lang, setLang } = usePrefs();
  const { me, refresh } = useAuth();
  const [name, setName] = useState("");
  const [nameMsg, setNameMsg] = useState<Msg>(null);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [pwMsg, setPwMsg] = useState<Msg>(null);
  const [delPw, setDelPw] = useState("");
  const [delMsg, setDelMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (me) setName(me.name);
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

  const input = "min-h-12 w-full rounded-md border border-line bg-night px-3 text-mist";
  const btn = "surface inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-medium disabled:opacity-60";
  const msg = (m: Msg) => m && <p role={m.ok ? "status" : "alert"} className={`text-sm ${m.ok ? "text-signal" : "text-mist"}`}>{m.text}</p>;

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 md:px-6">
      <h1 className="text-2xl font-semibold text-mist">{t(T.title)}</h1>
      <p className="mt-1 font-mono text-sm text-moss">{me?.email}</p>

      <form
        className="mt-6 flex flex-col gap-4 border-t border-line pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          run("name", async () => {
            await updateProfile({ name, language: lang });
            await refresh();
            setNameMsg({ ok: true, text: t(T.saved) });
          }, setNameMsg);
        }}
      >
        <label className="flex flex-col gap-1.5 text-sm text-moss">
          {t(T.name)}
          <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete="name" />
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm text-moss">{t(T.language)}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["km", "en"] as Lang[]).map((l) => (
              <label key={l} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 ${lang === l ? "border-signal text-mist" : "border-line text-moss"}`}>
                <input type="radio" name="lang" checked={lang === l} onChange={() => setLang(l)} className="accent-[#5EEAD4]" />
                <span lang={l}>{l === "km" ? "ខ្មែរ" : "English"}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy === "name"} className={`${btn} bg-signal text-night`}>
            {busy === "name" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.save)}
          </button>
          {msg(nameMsg)}
        </div>
      </form>

      <form
        className="mt-8 flex flex-col gap-4 border-t border-line pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          run("pw", async () => {
            await changePassword(cur, next);
            setCur("");
            setNext("");
            setPwMsg({ ok: true, text: t(T.pwChanged) });
          }, setPwMsg);
        }}
      >
        <h2 className="text-lg font-semibold text-mist">{t(T.pwTitle)}</h2>
        <PasswordField id="cur" label={t(T.current)} value={cur} onChange={setCur} autoComplete="current-password" />
        <PasswordField id="new" label={t(T.newPw)} value={next} onChange={setNext} autoComplete="new-password" minLength={10} hint={t(T.pwHint)} />
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy === "pw" || next.length < 10} className={`${btn} border border-line text-mist`}>
            {busy === "pw" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.pwTitle)}
          </button>
          {msg(pwMsg)}
        </div>
      </form>

      <form
        className="mt-8 flex flex-col gap-4 border-t border-line pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!window.confirm(t(T.confirm))) return;
          run("del", async () => {
            await deleteAccount(delPw);
            window.location.assign("/");
          }, setDelMsg);
        }}
      >
        <h2 className="text-lg font-semibold text-mist">{t(T.deleteTitle)}</h2>
        <p className="text-sm text-moss">{t(T.deleteText)}</p>
        <PasswordField id="del" label={t(T.current)} value={delPw} onChange={setDelPw} autoComplete="current-password" />
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy === "del" || !delPw} className={`${btn} border border-[#FF5147]/60 text-mist`}>
            {busy === "del" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.deleteBtn)}
          </button>
          {msg(delMsg)}
        </div>
      </form>
    </div>
  );
}
