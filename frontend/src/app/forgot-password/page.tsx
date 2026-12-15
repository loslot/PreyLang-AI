"use client";

import Link from "next/link";
import { useState } from "react";
import { requestPasswordReset } from "@/lib/api";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { usePrefs } from "@/lib/prefs";
import { Req } from "@/components/ui/Required";

export default function ForgotPasswordPage() {
  const { t } = usePrefs();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sendLabel = t({ km: "ផ្ញើតំណកំណត់ពាក្យសម្ងាត់", en: "Send reset link" });
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(t({ km: "សូមបញ្ចូលអ៊ីមែលត្រឹមត្រូវ", en: "Enter a valid email address" }));
      return;
    }
    setBusy(true);
    try { await requestPasswordReset(email.trim()); setSent(true); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  }
  return <AuthFrame>
    <h1 className="mb-2 text-2xl font-semibold text-text">{t({ km: "ភ្លេចពាក្យសម្ងាត់", en: "Forgot password" })}</h1>
    {sent ? <p role="status" className="text-sm text-text">{t({ km: "ប្រសិនបើអ៊ីមែលនេះមានគណនីអ្នកប្រើ យើងនឹងផ្ញើតំណកំណត់ឡើងវិញ។", en: "If a user account matches that email, we will send a reset link." })}</p> : <>
      <p className="mb-5 text-sm text-muted">{t({ km: "បញ្ចូលអ៊ីមែលគណនីអ្នកប្រើរបស់អ្នក។", en: "Enter the email address for your user account." })}</p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm text-muted"><span>{t({ km: "អ៊ីមែល", en: "Email" })}<Req /></span><input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-h-12 rounded-md border border-edge bg-bg px-3 text-text" /></label>
        {error && <p role="alert" className="text-sm text-text">{error}</p>}
        <button disabled={busy} className="min-h-12 rounded-md bg-accent font-medium text-bg disabled:opacity-60">{busy ? t({ km: "កំពុងផ្ញើ…", en: "Sending…" }) : sendLabel}</button>
      </form>
    </>}
    <p className="mt-5 text-sm"><Link href="/login" className="text-accent underline-offset-2 hover:underline">{t({ km: "ត្រឡប់ទៅចូលគណនី", en: "Back to sign in" })}</Link></p>
  </AuthFrame>;
}
