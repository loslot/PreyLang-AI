"use client";

import { ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePrefs } from "@/lib/prefs";

/** Admin-only report photo URL (plain image requests cannot send X-Auth-Scope). */
export const reportPhotoUrl = (reportId: number) => `/api/v1/reports/${reportId}/photo?scope=admin`;

/**
 * Full-screen report photo with a Close (cancel) button. Closes on Close, Escape or a click outside the photo.
 * Escape is caught first so an incident drawer underneath stays open.
 */
export function PhotoViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const { t } = usePrefs();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-3 p-4" data-keep-drawer="">
      <div aria-hidden className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={t({ km: "រូបថតរបាយការណ៍", en: "Report photo" })} className="relative flex max-h-full max-w-full flex-col items-center gap-3">
        {failed ? (
          <p className="rounded-xl bg-panel px-5 py-4 text-sm text-text">
            {t({ km: "មិនអាចបើករូបថតបានទេ។ សូមចូលជា Admin ម្តងទៀត។", en: "Could not load the photo. Please sign in as admin again." })}
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- private, session-protected photo
          <img src={src} alt={t({ km: "រូបថតរបាយការណ៍", en: "Report photo" })} onError={() => setFailed(true)}
            className="max-h-[80vh] max-w-[92vw] rounded-lg object-contain shadow-2xl" />
        )}
        <div className="flex gap-2">
          <button type="button" autoFocus onClick={onClose}
            className="inline-flex min-h-11 items-center gap-2 rounded-[12px] bg-white px-5 text-sm font-semibold text-black hover:bg-white/90">
            <X aria-hidden className="h-4 w-4" /> {t({ km: "បិទ", en: "Close" })}
          </button>
          {!failed && (
            <a href={src} target="_blank" rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-white/40 px-4 text-sm text-white hover:bg-white/10">
              <ExternalLink aria-hidden className="h-4 w-4" /> {t({ km: "បើកទំហំពេញ", en: "Open full size" })}
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
