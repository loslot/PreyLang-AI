"use client";

import { useState } from "react";
import { profilePhotoSrc, type Me } from "@/lib/api";

/** Profile photo, or the name's initials when there is none (or it fails to load). */
export function Avatar({ me, className = "h-9 w-9 text-sm" }: { me: Pick<Me, "name" | "email" | "photo_url"> | null; className?: string }) {
  const src = profilePhotoSrc(me);
  const [failed, setFailed] = useState<string | null>(null);
  const initials = (me?.name || me?.email || "?").trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]?.toUpperCase()).join("");
  if (src && failed !== src) {
    // eslint-disable-next-line @next/next/no-img-element -- private, cookie-authenticated image; next/image would proxy it
    return <img src={src} alt="" onError={() => setFailed(src)} className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-accent font-semibold text-on-accent ${className}`}>
      {initials}
    </span>
  );
}
