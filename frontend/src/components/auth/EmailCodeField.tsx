"use client";

import { useEffect, useState } from "react";
import { usePrefs } from "@/lib/prefs";
import { Req } from "@/components/ui/Required";

const T = {
  label: { km: "លេខកូដ ៦ ខ្ទង់", en: "6-digit code" },
  sent: { km: "យើងបានផ្ញើលេខកូដទៅ", en: "We sent a code to" },
  check: { km: "សូមមើលប្រអប់សំបុត្រ និងសំបុត្រឥតបានការ (Spam)។ លេខកូដមានសុពលភាព ១០ នាទី។", en: "Check your inbox and spam folder. The code is valid for 10 minutes." },
  resend: { km: "ផ្ញើលេខកូដម្តងទៀត", en: "Send a new code" },
};

const ERR = {
  code: { km: "លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ។", en: "The code is wrong or has expired." },
  wait: { km: "លេខកូដទើបតែបានផ្ញើ។ សូមពិនិត្យអ៊ីមែល ឬព្យាយាមម្តងទៀតពេលក្រោយ។", en: "A code was just sent. Check your email, or try again later." },
  unsent: { km: "មិនអាចផ្ញើអ៊ីមែលបានទេ។ សូមពិនិត្យអាសយដ្ឋាន ហើយព្យាយាមម្តងទៀត។", en: "The email could not be sent. Check the address and try again." },
  taken: { km: "មិនអាចប្រើអ៊ីមែលនេះបានទេ។", en: "This email cannot be used." },
  invalid: { km: "សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែលត្រឹមត្រូវ។", en: "Enter a valid email address." },
};

/** Message for a failed "send me a code" request; null = not one of the known cases. */
export function sendCodeError(err: unknown) {
  const status = (err as { status?: number }).status;
  return status === 429 ? ERR.wait : status === 502 || status === 503 ? ERR.unsent : status === 409 ? ERR.taken : status === 422 ? ERR.invalid : null;
}
export const WRONG_CODE = ERR.code;

/** The code emailed to a new address, with a "send again" button that opens after a minute. */
export function EmailCodeField({ email, value, onChange, onResend, inputClassName }: {
  email: string; value: string; onChange: (v: string) => void; onResend: () => Promise<void>; inputClassName: string;
}) {
  const { t } = usePrefs();
  const [wait, setWait] = useState(60);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function resend() {
    setBusy(true);
    try {
      await onResend();
      setWait(60);
    } catch {
      // the parent shows the reason
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm text-text" role="status">{t(T.sent)} <span className="break-all font-medium">{email}</span></p>
      <label htmlFor="email-code" className="mt-1 text-sm font-medium text-text">{t(T.label)}<Req /></label>
      <input
        id="email-code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" autoFocus value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className={`${inputClassName} text-center font-mono text-xl tracking-[0.4em]`}
      />
      <p className="text-[14px] text-muted">{t(T.check)}</p>
      <button type="button" onClick={resend} disabled={busy || wait > 0}
        className="min-h-10 self-start text-sm font-medium text-accent underline-offset-4 hover:underline disabled:text-muted disabled:no-underline">
        {t(T.resend)}{wait > 0 ? ` (${wait})` : ""}
      </button>
    </div>
  );
}
