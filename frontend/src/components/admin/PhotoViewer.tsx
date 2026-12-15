"use client";

import { ChevronLeft, ChevronRight, Download, ExternalLink, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePrefs } from "@/lib/prefs";

/** Admin-only report photo URL (plain image requests cannot send X-Auth-Scope). */
export const reportPhotoUrl = (reportId: number) => `/api/v1/reports/${reportId}/photo?scope=admin`;

export interface GalleryPhoto {
  src: string;
  /** Short caption, e.g. "Real fire · #12". */
  label?: string;
}

const ZOOMS = [1, 1.5, 2, 3] as const;

const T = {
  photo: { km: "រូបថតរបាយការណ៍", en: "Report photo" },
  failed: { km: "មិនអាចបើករូបថតបានទេ។ សូមចូលជា Admin ម្តងទៀត។", en: "Could not load the photo. Please sign in as admin again." },
  close: { km: "បិទ", en: "Close" },
  full: { km: "បើកទំហំពេញ", en: "Open full size" },
  download: { km: "ទាញយក", en: "Download" },
  zoomIn: { km: "ពង្រីក", en: "Zoom in" },
  zoomOut: { km: "បង្រួម", en: "Zoom out" },
  prev: { km: "រូបមុន", en: "Previous photo" },
  next: { km: "រូបបន្ទាប់", en: "Next photo" },
  hintZoom: { km: "ចុចលើរូបដើម្បីពង្រីក", en: "Click the photo to zoom" },
  hintSwitch: { km: "← → ប្តូររូប", en: "← → to switch" },
};

/**
 * Full-screen report photo. Zoom (click, + / − keys or buttons) and, with a gallery, previous / next
 * (arrows or ← →). Closes on Close, Escape or a click outside the photo.
 * Escape is caught first so a drawer underneath stays open.
 */
export function PhotoViewer({
  src,
  onClose,
  gallery,
}: {
  src: string;
  onClose: () => void;
  /** Optional: all photos to step through; `src` is the one shown first. */
  gallery?: GalleryPhoto[];
}) {
  const { t } = usePrefs();
  const items: GalleryPhoto[] = gallery?.length ? gallery : [{ src }];
  const [index, setIndex] = useState(() => Math.max(0, items.findIndex((p) => p.src === src)));
  const [zoom, setZoom] = useState(0); // index into ZOOMS
  const [failed, setFailed] = useState(false);
  const [baseW, setBaseW] = useState(0);
  const many = items.length > 1;
  const cur = items[Math.min(index, items.length - 1)];
  const z = ZOOMS[zoom];

  const go = useCallback(
    (d: number) => {
      if (!many) return;
      setIndex((i) => (i + d + items.length) % items.length);
      setZoom(0);
      setFailed(false);
      setBaseW(0);
    },
    [many, items.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") setZoom((v) => Math.min(ZOOMS.length - 1, v + 1));
      else if (e.key === "-") setZoom((v) => Math.max(0, v - 1));
    };
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose, go]);

  const ctl = "grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-40";
  const fileName = `report-photo-${index + 1}.jpg`;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-3 p-4" data-keep-drawer="">
      <div aria-hidden className="absolute inset-0 bg-black/85" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={t(T.photo)} className="relative flex max-h-full w-full max-w-[94vw] flex-col items-center gap-3">
        {failed ? (
          <p className="rounded-xl bg-panel px-5 py-4 text-sm text-text">{t(T.failed)}</p>
        ) : (
          <div className={`scroll-quiet max-h-[78vh] max-w-full ${z > 1 ? "overflow-auto" : "overflow-hidden"} rounded-lg`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- private, session-protected photo */}
            <img
              key={cur.src}
              src={cur.src}
              alt={cur.label ?? t(T.photo)}
              onError={() => setFailed(true)}
              onLoad={(e) => setBaseW(e.currentTarget.clientWidth)}
              onClick={() => setZoom((v) => (v + 1) % ZOOMS.length)}
              style={z > 1 && baseW ? { width: baseW * z, maxWidth: "none", maxHeight: "none" } : undefined}
              className={`block max-h-[78vh] max-w-[94vw] object-contain shadow-2xl ${z < ZOOMS[ZOOMS.length - 1] ? "cursor-zoom-in" : "cursor-zoom-out"}`}
            />
          </div>
        )}

        {many && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t(T.prev)} className={`${ctl} absolute left-1 top-1/2 -translate-y-1/2`}>
              <ChevronLeft aria-hidden className="h-6 w-6" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t(T.next)} className={`${ctl} absolute right-1 top-1/2 -translate-y-1/2`}>
              <ChevronRight aria-hidden className="h-6 w-6" />
            </button>
          </>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" autoFocus onClick={onClose}
            className="inline-flex min-h-11 items-center gap-2 rounded-[12px] bg-white px-5 text-sm font-semibold text-black hover:bg-white/90">
            <X aria-hidden className="h-4 w-4" /> {t(T.close)}
          </button>
          {!failed && (
            <>
              <button type="button" className={ctl} aria-label={t(T.zoomOut)} disabled={zoom === 0} onClick={() => setZoom((v) => Math.max(0, v - 1))}>
                <ZoomOut aria-hidden className="h-5 w-5" />
              </button>
              <span className="num min-w-12 text-center text-sm text-white/80">{Math.round(z * 100)}%</span>
              <button type="button" className={ctl} aria-label={t(T.zoomIn)} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom((v) => Math.min(ZOOMS.length - 1, v + 1))}>
                <ZoomIn aria-hidden className="h-5 w-5" />
              </button>
              <a href={cur.src} download={fileName}
                className="inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-white/40 px-4 text-sm text-white hover:bg-white/10">
                <Download aria-hidden className="h-4 w-4" /> {t(T.download)}
              </a>
              <a href={cur.src} target="_blank" rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-white/40 px-4 text-sm text-white hover:bg-white/10">
                <ExternalLink aria-hidden className="h-4 w-4" /> {t(T.full)}
              </a>
            </>
          )}
        </div>
        <p className="text-center text-[13px] text-white/60">
          {cur.label && <span className="text-white/85">{cur.label}</span>}
          {many && <span className="num"> · {index + 1} / {items.length}</span>}
          <span className="hidden sm:inline"> · {t(T.hintZoom)}{many && ` · ${t(T.hintSwitch)}`}</span>
        </p>
      </div>
    </div>,
    document.body,
  );
}
