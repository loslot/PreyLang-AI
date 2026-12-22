"use client";

import { useEffect } from "react";

/**
 * When any website page is opened as a Telegram Mini App (Telegram adds #tgWebAppData… to the address),
 * go straight to the PreyLang AI Mini App, so the website itself is never shown inside the bot.
 * Normal links opened in Telegram's in-app browser (no launch data, e.g. ranger links) are left alone.
 */
export function TelegramGate() {
  useEffect(() => {
    const { pathname, hash, search } = window.location;
    if (pathname.startsWith("/mini") || !/tgWebApp(Data|Version|Platform)/.test(hash)) return;
    window.location.replace(`/mini${search}${hash}`);
  }, []);
  return null;
}
