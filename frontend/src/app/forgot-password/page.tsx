"use client";

import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, KeyRound, Loader2, Mail, MailCheck } from "lucide-react";
import { useState } from "react";
import { requestPasswordReset } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { AuthCard3D } from "@/components/auth/AuthCard3D";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { Req } from "@/components/ui/Required";

const T = {
  title: { km: "ភ្លេចពាក្យសម្ងាត់", en: "Forgot password" },
  lead: { km: "បញ្ចូលអ៊ីមែលគណនីអ្នកប្រើរបស់អ្នក យើងនឹងផ្ញើតំណដើម្បីកំណត់ពាក្យសម្ងាត់ថ្មី។", en: "Enter the email for your user account and we will send you a link to set a new password." },
  email: { km: "អ៊ីមែល", en: "Email" },
  needEmail: { km: "សូមបញ្ចូលអ៊ីមែល", en: "Please enter your email" },
  badEmail: { km: "អ៊ីមែលនេះមិនត្រឹមត្រូវ", en: "That email doesn't look right" },
  send: { km: "ផ្ញើតំណកំណត់ពាក្យសម្ងាត់", en: "Send reset link" },
  sending: { km: "កំពុងផ្ញើ…", en: "Sending…" },
  sentTitle: { km: "សូមពិនិត្យអ៊ីមែលរបស់អ្នក", en: "Check your email" },
  sent: { km: "ប្រសិនបើអ៊ីមែលនេះមានគណនីអ្នកប្រើ យើងនឹងផ្ញើតំណកំណត់ឡើងវិញ។", en: "If a user account matches that email, we will send a reset link." },
  sentTo: { km: "បានផ្ញើទៅ", en: "Sent to" },
  spam: { km: "មិនឃើញអ៊ីមែលទេ? សូមពិនិត្យថត Spam ឬព្យាយាមម្តងទៀត។", en: "No email? Check your spam folder or try again." },
  again: { km: "ផ្ញើម្តងទៀត", en: "Send again" },
  back: { km: "ត្រឡប់ទៅចូលគណនី", en: "Back to sign in" },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const { t } = usePrefs();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fieldErr, setFieldErr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const em = email.trim();
    const bad = !em ? t(T.needEmail) : !EMAIL_RE.test(em) ? t(T.badEmail) : null;
    setFieldErr(bad);
    if (bad) return;
    setBusy(true);
    try {
      await requestPasswordReset(em);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const link = "font-medium text-accent underline-offset-4 hover:underline";
  return (
    <SpaceAuthLayout>
      <AuthCard3D>
        {sent ? (
          <div role="status" aria-live="polite">
            <AuthHeading icon={MailCheck} title={t(T.sentTitle)} subtitle={t(T.sent)} />
            <p className="flex items-center gap-2 rounded-xl border border-edge bg-bg px-3.5 py-3 text-sm text-text">
              <Mail aria-hidden className="h-[18px] w-[18px] shrink-0 text-faint" />
              <span className="text-muted">{t(T.sentTo)}</span>
              <span className="min-w-0 truncate font-medium">{email.trim()}</span>
            </p>
            <p className="mt-4 text-sm text-muted">
              {t(T.spam)}{" "}
              <button type="button" onClick={() => setSent(false)} className={link}>{t(T.again)}</button>
            </p>
          </div>
        ) : (
          <>
            <AuthHeading icon={KeyRound} title={t(T.title)} subtitle={t(T.lead)} />
            <form onSubmit={submit} noValidate className="flex flex-col gap-5" aria-busy={busy}>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="email" className="text-sm font-medium text-text">{t(T.email)}<Req /></label>
                <div className="relative">
                  <Mail aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
                  <input
                    id="email" type="email" inputMode="email" required maxLength={254} autoComplete="email" value={email}
                    placeholder="you@example.com"
                    aria-invalid={fieldErr ? true : undefined}
                    aria-describedby={fieldErr ? "email-error" : undefined}
                    onChange={(e) => { setEmail(e.target.value); if (fieldErr) setFieldErr(null); }}
                    className={`min-h-12 w-full rounded-xl border bg-bg pl-11 pr-3 text-text placeholder:text-faint transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 ${fieldErr ? "border-danger" : "border-edge"}`}
                  />
                </div>
                {fieldErr && <p id="email-error" className="text-[14px] text-danger">{fieldErr}</p>}
              </div>
              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft px-3.5 py-3 text-sm text-text">
                  <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                  <span>{error}</span>
                </p>
              )}
              <button
                type="submit" disabled={busy}
                className="auth3d-key group mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-on-accent focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60"
              >
                {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
                <span>{busy ? t(T.sending) : t(T.send)}</span>
                {!busy && <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>
          </>
        )}
        <p className="mt-5 rounded-xl border border-edge bg-panel px-4 py-3 text-center text-sm">
          <Link href="/login" className={`inline-flex items-center gap-1.5 ${link}`}>
            <ArrowLeft aria-hidden className="h-4 w-4" /> {t(T.back)}
          </Link>
        </p>
      </AuthCard3D>
    </SpaceAuthLayout>
  );
}
