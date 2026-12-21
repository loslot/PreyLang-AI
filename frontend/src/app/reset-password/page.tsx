"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, CircleCheck, Loader2, LockKeyhole } from "lucide-react";
import { Suspense, useState } from "react";
import { resetPassword } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { AuthCard3D } from "@/components/auth/AuthCard3D";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { PasswordField } from "@/components/auth/PasswordField";

const T = {
  title: { km: "កំណត់ពាក្យសម្ងាត់ថ្មី", en: "Set a new password" },
  lead: { km: "ជ្រើសពាក្យសម្ងាត់ថ្មីសម្រាប់គណនីរបស់អ្នក។", en: "Choose a new password for your account." },
  newPw: { km: "ពាក្យសម្ងាត់ថ្មី", en: "New password" },
  confirm: { km: "បញ្ជាក់ពាក្យសម្ងាត់ថ្មី", en: "Confirm new password" },
  mismatch: { km: "ពាក្យសម្ងាត់មិនដូចគ្នាទេ", en: "Passwords do not match" },
  hint: { km: "យ៉ាងហោចណាស់ ១០ តួអក្សរ", en: "At least 10 characters" },
  submit: { km: "រក្សាទុក", en: "Save password" },
  saving: { km: "កំពុងរក្សាទុក…", en: "Saving…" },
  doneTitle: { km: "បានប្តូរពាក្យសម្ងាត់", en: "Password changed" },
  done: { km: "សូមចូលដោយប្រើពាក្យសម្ងាត់ថ្មីរបស់អ្នក។", en: "Log in with your new password." },
  bad: {
    km: "តំណនេះមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ។ សូមស្នើសុំតំណថ្មី។",
    en: "This link is invalid or has expired. Request a new one.",
  },
  login: { km: "ចូល", en: "Log in" },
  again: { km: "ស្នើសុំតំណថ្មី", en: "Request a new link" },
  back: { km: "ត្រឡប់ទៅចូលគណនី", en: "Back to sign in" },
};

const link = "font-medium text-accent underline-offset-4 hover:underline";
const keyBtn =
  "auth3d-key group mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-on-accent focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60";

function ResetForm() {
  const { t } = usePrefs();
  const token = useSearchParams().get("token") ?? "";
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : t(T.bad));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pw !== confirm) return setError(t(T.mismatch));
    setBusy(true);
    try {
      await resetPassword(token, pw);
      setDone(true);
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(status === 400 ? t(T.bad) : err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status" aria-live="polite">
        <AuthHeading icon={CircleCheck} title={t(T.doneTitle)} subtitle={t(T.done)} />
        <Link href="/login" className={`${keyBtn} w-full`}>
          <span>{t(T.login)}</span>
          <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    );
  }
  return (
    <>
      <AuthHeading icon={LockKeyhole} title={t(T.title)} subtitle={t(T.lead)} />
      <form onSubmit={submit} className="flex flex-col gap-5" aria-busy={busy}>
        <PasswordField id="new" label={t(T.newPw)} value={pw} onChange={setPw} autoComplete="new-password" minLength={10} hint={t(T.hint)} icon />
        <PasswordField id="confirm" label={t(T.confirm)} value={confirm} onChange={setConfirm} autoComplete="new-password" minLength={10} icon
          error={confirm && confirm !== pw ? t(T.mismatch) : null} />
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft px-3.5 py-3 text-sm text-text">
            <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <span>{error} <Link href="/forgot-password" className={link}>{t(T.again)}</Link></span>
          </p>
        )}
        <button type="submit" disabled={busy || !token || pw.length < 10 || confirm !== pw} className={keyBtn}>
          {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
          <span>{busy ? t(T.saving) : t(T.submit)}</span>
          {!busy && <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
        </button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  const { t } = usePrefs();
  return (
    <SpaceAuthLayout>
      <AuthCard3D>
        <Suspense>
          <ResetForm />
        </Suspense>
        <p className="mt-5 rounded-xl border border-edge bg-panel px-4 py-3 text-center text-sm">
          <Link href="/login" className={`inline-flex items-center gap-1.5 ${link}`}>
            <ArrowLeft aria-hidden className="h-4 w-4" /> {t(T.back)}
          </Link>
        </p>
      </AuthCard3D>
    </SpaceAuthLayout>
  );
}
