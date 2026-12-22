"use client";

import { Camera, RefreshCw, Trash2, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/prefs";

const T = {
  takePhoto: { km: "ថតរូប ឬជ្រើសរូបថត", en: "Take or choose a photo" },
  chooseVideo: { km: "ជ្រើសវីដេអូ MP4", en: "Choose MP4 video" },
  review: { km: "ពិនិត្យមុនពេលផ្ញើ", en: "Check it before sending" },
  change: { km: "ប្តូរ", en: "Change" },
  remove: { km: "លុបចេញ", en: "Remove" },
  onlyOne: { km: "អាចភ្ជាប់រូបថត ឬវីដេអូតែមួយប៉ុណ្ណោះ", en: "One photo or one video per report" },
};

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";

/**
 * Photo or video for the field report, held in state (not in the form) so the ranger can
 * look at it, swap it for another or remove it before sending. Only one file at a time.
 */
export function ReportMedia({ file, onChange }: { file: File | null; onChange: (f: File | null) => void }) {
  const { t } = usePrefs();
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const isVideo = !!file && (file.type.startsWith("video/") || /\.mp4$/i.test(file.name));
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = ""; // picking the same file again still fires change
    if (f) onChange(f);
  };
  const action = "inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg border px-3 text-base font-medium";
  const sizeMb = file ? (file.size / (1024 * 1024)).toFixed(1) : "0";

  return (
    <>
      {file && url ? (
        <div className="flex flex-col gap-2 rounded-lg border border-edge bg-bg p-3">
          <p className="text-[14px] text-muted">{t(T.review)}</p>
          {isVideo ? (
            <video src={url} controls playsInline preload="metadata" className="max-h-80 w-full rounded-lg bg-black" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not an optimisable image
            <img src={url} alt="" className="max-h-80 w-full rounded-lg bg-raised object-contain" />
          )}
          <p className="truncate text-[14px] text-text">
            {file.name} · <span className="num">{sizeMb} MB</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => (isVideo ? videoInput : photoInput).current?.click()}
              className={`${action} border-edge text-text hover:border-accent`}
            >
              <RefreshCw aria-hidden className="h-5 w-5" /> {t(T.change)}
            </button>
            <button type="button" onClick={() => onChange(null)} className={`${action} border-edge text-danger hover:border-danger`}>
              <Trash2 aria-hidden className="h-5 w-5" /> {t(T.remove)}
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => photoInput.current?.click()}
            className="flex min-h-16 items-center gap-3 rounded-lg border-2 border-dashed border-faint/50 bg-bg px-3 text-left text-text focus-visible:border-accent"
          >
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-panel">
              <Camera className="h-5 w-5" />
            </span>
            <span className="min-w-0 truncate text-[16px]">{t(T.takePhoto)}</span>
          </button>
          <button
            type="button"
            onClick={() => videoInput.current?.click()}
            className="flex min-h-12 items-center gap-2 rounded-lg border border-edge bg-panel px-3 text-left text-text"
          >
            <Video aria-hidden className="h-5 w-5 shrink-0" />
            <span className="min-w-0 truncate">{t(T.chooseVideo)}</span>
          </button>
          <span className="text-[14px]">{t(T.onlyOne)}</span>
        </>
      )}
      {/* No name: the page adds the chosen file to the form itself. */}
      <input ref={photoInput} type="file" accept={PHOTO_TYPES} capture="environment" onChange={pick} className="hidden" />
      <input ref={videoInput} type="file" accept="video/mp4,.mp4" onChange={pick} className="hidden" />
    </>
  );
}
