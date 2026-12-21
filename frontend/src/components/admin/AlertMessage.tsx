"use client";

import { Loader2, Pencil, Save, X } from "lucide-react";
import { useState } from "react";
import { editAlertMessage, type Alert } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { editableTelegram, plainTelegram } from "@/lib/telegramText";
import { btn } from "@/components/admin/PageHeader";

const T = {
  edit: { km: "កែសម្រួលសារ", en: "Edit message" },
  save: { km: "រក្សាទុក", en: "Save" },
  cancel: { km: "បោះបង់", en: "Cancel" },
  help: {
    km: "**អក្សរដិត** · __អក្សរទ្រេត__ · `លេខកូដ` — ក្រោយរក្សាទុក សារនឹងត្រឡប់ទៅជាសេចក្តីព្រាង ហើយត្រូវអនុម័តម្តងទៀត។",
    en: "**bold** · __italic__ · `code` — after saving, the alert goes back to draft and must be approved again.",
  },
  chars: { km: "តួអក្សរ", en: "characters" },
};
const MAX = 3800;

/** The alert's Telegram text, with an editor for alerts that are not sent yet. */
export function AlertMessage({ alert, onSaved, className = "max-h-52" }: { alert: Alert; onSaved: (a: Alert) => void; className?: string }) {
  const { t } = usePrefs();
  const [text, setText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = alert.status === "draft" || alert.status === "approved" || alert.status === "failed";

  if (text === null) {
    return (
      <div className="mt-2.5">
        <pre className={`scroll-quiet overflow-auto whitespace-pre-wrap rounded-xl bg-raised px-3.5 py-3 font-sans text-[14px] leading-relaxed text-text ${className}`}>
          {plainTelegram(alert.message_text)}
        </pre>
        {canEdit && (
          <button type="button" className={`${btn("default", "sm")} mt-2`} onClick={() => { setText(editableTelegram(alert.message_text)); setError(null); }}>
            <Pencil aria-hidden className="h-4 w-4" /> {t(T.edit)}
          </button>
        )}
      </div>
    );
  }

  const save = () => {
    setSaving(true);
    editAlertMessage(alert.id, text)
      .then((a) => { onSaved(a); setText(null); })
      .catch((e) => setError(String((e as Error).message)))
      .finally(() => setSaving(false));
  };
  return (
    <div className="mt-2.5">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={14}
        maxLength={MAX}
        aria-label={t(T.edit)}
        className="w-full resize-y rounded-xl border border-edge bg-bg px-3.5 py-3 font-sans text-[14px] leading-relaxed text-text outline-none focus:border-accent"
      />
      <p className="mt-1 flex flex-wrap justify-between gap-2 text-[13px] text-muted">
        <span>{t(T.help)}</span>
        <span className="num">{text.length}/{MAX} {t(T.chars)}</span>
      </p>
      {error && <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" className={btn("default", "sm")} disabled={saving} onClick={() => setText(null)}>
          <X aria-hidden className="h-4 w-4" /> {t(T.cancel)}
        </button>
        <button type="button" className={btn("primary", "sm")} disabled={saving || !text.trim()} onClick={save}>
          {saving ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Save aria-hidden className="h-4 w-4" />} {t(T.save)}
        </button>
      </div>
    </div>
  );
}
