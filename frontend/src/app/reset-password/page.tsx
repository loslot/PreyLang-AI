"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Suspense, useState } from "react";
import { resetPassword } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { PasswordField } from "@/components/auth/PasswordField";

const T = {
  title: { km: "កំណត់ពាក្យសម្ងាត់ថ្មី", en: "Set a new password" },
  newPw: { km: "ពាក្យសម្ងាត់ថ្មី", en: "New password" },
  confirm: { km: "បញ្ជាក់ពាក្យសម្ងាត់ថ្មី", en: "Confirm new password" },
  mismatch: { km: "ពាក្យសម្ងាត់មិនដូចគ្នាទេ", en: "Passwords do not match" },
  hint: { km: "យ៉ាងហោចណាស់ ១០ តួអក្សរ", en: "At least 10 characters" },
  submit: { km: "រក្សាទុក", en: "Save password" },
  done: { km: "បានប្តូរពាក្យសម្ងាត់។ សូមចូលម្តងទៀត។", en: "Password changed. Please log in." },
  bad: {
    km: "តំណនេះមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ។ សូមស្នើសុំតំណថ្មី។",
    en: "This link is invalid or has expired. Request a new one.",
  },
  login: { km: "ចូល", en: "Log in" },
  again: { km: "ស្នើសុំតំណថ្មី", en: "Request a new link" },
};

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
      <p role="status" className="text-text">
        {t(T.done)} <Link href="/login" className="text-accent underline-offset-2 hover:underline">{t(T.login)}</Link>
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PasswordField id="new" label={t(T.newPw)} value={pw} onChange={setPw} autoComplete="new-password" minLength={10} hint={t(T.hint)} />
      <PasswordField id="confirm" label={t(T.confirm)} value={confirm} onChange={setConfirm} autoComplete="new-password" minLength={10}
        error={confirm && confirm !== pw ? t(T.mismatch) : null} />
      {error && <p role="alert" className="rounded-md border border-[#EF4444]/40 px-3 py-2 text-sm text-text">{error} <Link href="/forgot-password" className="text-accent underline-offset-2 hover:underline">{t(T.again)}</Link></p>}
      <button type="submit" disabled={busy || !token || pw.length < 10 || confirm !== pw} className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-accent font-medium text-on-accent disabled:opacity-60">
        {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} {t(T.submit)}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  const { t } = usePrefs();
  return (
    <AuthFrame>
      <h1 className="mb-6 text-2xl font-semibold text-text">{t(T.title)}</h1>
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthFrame>
  );
}
