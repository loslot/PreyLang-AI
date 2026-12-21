"use client";

import { X } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/prefs";

const T = {
  open: { km: "សួរ PreyLang AI", en: "Ask PreyLang AI" },
  close: { km: "បិទ", en: "Close" },
};

/** The robot on the public website. Computers: opens the Mini App in a panel. Phones: opens it full screen. */
export function SiteAssistant() {
  const path = usePathname();
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const onMap = path === "/map";

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (path !== "/" && path !== "/about" && !onMap) return null;
  // The map keeps its own buttons bottom-right, so the robot stands beside them (phones: above them, under the search box).
  const place = onMap ? "right-3 top-[136px] md:bottom-10 md:right-[76px] md:top-auto" : "bottom-5 right-4 md:bottom-7 md:right-7";
  return (
    <>
      {open && (
        <div role="dialog" aria-label={t(T.open)} className={`fixed z-[56] h-[min(680px,calc(100dvh-190px))] w-[400px] overflow-hidden rounded-[24px] border border-edge bg-panel shadow-2xl ${onMap ? "bottom-[112px] right-[76px]" : "bottom-[104px] right-7"}`}>
          <iframe src="/mini" title={t(T.open)} className="h-full w-full border-0" allow="geolocation" />
        </div>
      )}
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label={t(open ? T.close : T.open)}
        title={t(open ? T.close : T.open)}
        onClick={() => {
          if (window.matchMedia("(min-width: 768px) and (min-height: 560px)").matches) setOpen(!open);
          else window.location.assign("/mini");
        }}
        className={`fixed z-[55] grid h-14 w-14 place-items-center overflow-hidden rounded-full border-2 border-[#08cbd8] bg-[#e8fcff] text-[#061638] shadow-lg transition-transform hover:scale-105 active:scale-95 md:h-16 md:w-16 ${place}`}
      >
        {open ? <X aria-hidden className="h-7 w-7" /> : <Image src="/mascot/full.webp" alt="" width={56} height={72} unoptimized className="mt-3 w-[74%] max-w-none" />}
      </button>
    </>
  );
}
