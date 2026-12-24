"use client";

import { useEffect, useState } from "react";
import { fetchPublicOverview } from "@/lib/api";

/**
 * Public social links, shared by the navbar and the footer.
 * Telegram: the backend's TELEGRAM_PUBLIC_URL / TELEGRAM_BOT_USERNAME (via /public/overview) win; these
 * fallbacks are only used until it answers or when it cannot be reached.
 * Facebook: the team page below; NEXT_PUBLIC_FACEBOOK_URL (build time) overrides it.
 */
const FALLBACK_CHANNEL = "https://t.me/preylangAI_alert";
const FALLBACK_BOT = "https://t.me/PreyLangbot";

export const FACEBOOK_URL = process.env.NEXT_PUBLIC_FACEBOOK_URL || "https://www.facebook.com/share/1ENsZcs77c/";
/** Team contact address for the footer's email link; NEXT_PUBLIC_CONTACT_EMAIL (build time) overrides it. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "preylang.ai.me@gmail.com";

export interface TelegramLinks {
  channel: string;
  bot: string;
}

// One request per page load, however many components ask.
let pending: Promise<TelegramLinks> | null = null;

function loadTelegramLinks(): Promise<TelegramLinks> {
  pending ??= fetchPublicOverview()
    .then((ov) => ({
      channel: ov.telegram_channel_url || FALLBACK_CHANNEL,
      bot: ov.telegram_bot_url || FALLBACK_BOT,
    }))
    .catch(() => {
      pending = null; // try again on the next page
      return { channel: FALLBACK_CHANNEL, bot: FALLBACK_BOT };
    });
  return pending;
}

export function useTelegramLinks(): TelegramLinks {
  const [links, setLinks] = useState<TelegramLinks>({ channel: FALLBACK_CHANNEL, bot: FALLBACK_BOT });
  useEffect(() => {
    let active = true;
    loadTelegramLinks().then((l) => active && setLinks(l));
    return () => {
      active = false;
    };
  }, []);
  return links;
}
