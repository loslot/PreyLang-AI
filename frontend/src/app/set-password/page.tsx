"use client";

import { AlertCircle, ArrowRight, Loader2, LockKeyhole, LogOut, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchMe, logout, setFirstPassword } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { AuthCard3D } from "@/components/auth/AuthCard3D";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { PasswordField } from "@/components/auth/PasswordField";
import { EMPTY_LOCATION, LocationSelect, type Location } from "@/components/ui/LocationSelect";

const T = {
  title: { km: "បង្កើតពាក្យសម្ងាត់", en: "Create your password" },
  lead: {
    km: "អ្នកបានចូលដោយប្រើ Google។ សូមបង្កើតពាក្យសម្ងាត់ម្តង។ អ្នកត្រូវការវាដើម្បីប្តូរអ៊ីមែល ប្តូរពាក្យសម្ងាត់ ឬលុបគណនី។",
    en: "You signed in with Google. Create a password once. You need it to change your email or password, or to delete your account.",
  },
  newPw: { km: "ពាក្យសម្ងាត់", en: "Password" },
  confirm: { km: "បញ្ជាក់ពាក្យសម្ងាត់", en: "Confirm password" },
  mismatch: { km: "ពាក្យសម្ងាត់មិនដូចគ្នាទេ", en: "Passwords do not match" },
  hint: { km: "យ៉ាងហោចណាស់ ១០ តួអក្សរ", en: "At least 10 characters" },
  where: { km: "ទីតាំងរបស់អ្នក", en: "Where you live" },
  submit: { km: "រក្សាទុក និងបន្ត", en: "Save and continue" },
  saving: { km: "កំពុងរក្សាទុក…", en: "Saving…" },
  failed: { km: "មិនអាចរក្សាទុកបានទេ។ សូមព្យាយាមម្តងទៀត។", en: "Could not save. Please try again." },
  logout: { km: "ចាកចេញ", en: "Log out" },
};

/** Shown once after the first Google sign-in. Guarded on the server by src/middleware.ts. */
export default function SetPasswordPage() {
  const { t } = usePrefs();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  // Email registration asks for the location; Google does not give one, so ask here when it is missing.
  const [askLocation, setAskLocation] = useState(true);
  const [location, setLocation] = useState<Location>(EMPTY_LOCATION);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchMe()
      .then((me) => setAskLocation(!(me.province && me.district && me.commune && me.village)))
      .catch(() => undefined); // keep asking; the server ignores a location the account already has
  }, []);

  const ready = pw.length >= 10 && confirm === pw && (!askLocation || Object.values(location).every(Boolean));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setFailed(false);
    setBusy(true);
    try {
      await setFirstPassword(pw, askLocation ? location : undefined);
      window.location.replace("/dashboard");
    } catch (err) {
      const status = (err as { status?: number }).status;
      // 409: already created in another tab. 401: the session ended. The server guard picks the right page.
      if (status === 409 || status === 401) return window.location.replace("/dashboard");
      setFailed(true);
      setBusy(false);
    }
  }

  async function leave() {
    try {
      await logout();
    } finally {
      window.location.replace("/login");
    }
  }

  return (
    <SpaceAuthLayout>
      <AuthCard3D>
        <AuthHeading icon={LockKeyhole} title={t(T.title)} subtitle={t(T.lead)} />
        <form onSubmit={submit} className="flex flex-col gap-5" aria-busy={busy}>
          <PasswordField id="new" label={t(T.newPw)} value={pw} onChange={setPw} autoComplete="new-password" minLength={10} hint={t(T.hint)} icon />
          <PasswordField id="confirm" label={t(T.confirm)} value={confirm} onChange={setConfirm} autoComplete="new-password" minLength={10} icon
            error={confirm && confirm !== pw ? t(T.mismatch) : null} />
          {askLocation && (
            <fieldset className="rounded-2xl border border-edge bg-raised/40 p-4">
              <legend className="flex items-center gap-1.5 px-1.5 text-sm font-medium text-text">
                <MapPin aria-hidden className="h-4 w-4 text-accent" /> {t(T.where)}
              </legend>
              <LocationSelect value={location} onChange={setLocation}
                selectClassName="min-h-11 w-full rounded-xl border border-edge bg-bg px-3 text-text transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                labelClassName="flex flex-col gap-1.5 text-[14px] text-muted" gridClassName="grid grid-cols-1 gap-3" />
            </fieldset>
          )}
          {failed && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft px-3.5 py-3 text-sm text-text">
              <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> {t(T.failed)}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !ready}
            className="auth3d-key group mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-on-accent focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60"
          >
            {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            <span>{busy ? t(T.saving) : t(T.submit)}</span>
            {!busy && <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
          </button>
        </form>
        <p className="mt-5 text-center text-sm">
          <button type="button" onClick={leave} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-accent underline-offset-4 hover:underline">
            <LogOut aria-hidden className="h-4 w-4" /> {t(T.logout)}
          </button>
        </p>
      </AuthCard3D>
    </SpaceAuthLayout>
  );
}
