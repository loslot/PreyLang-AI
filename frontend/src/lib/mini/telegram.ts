/**
 * Telegram Mini App SDK (https://core.telegram.org/bots/webapps), loaded from Telegram at runtime.
 * Everything here also works in a normal browser, where there is simply no Telegram user.
 */
export interface TelegramWebApp {
  initData: string;
  version: string;
  colorScheme: "light" | "dark";
  ready(): void;
  expand(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor(c: string): void;
  setBackgroundColor(c: string): void;
  disableVerticalSwipes?(): void;
  openTelegramLink(url: string): void;
  openLink(url: string): void;
  requestWriteAccess?(cb?: (ok: boolean) => void): void;
  onEvent(e: string, cb: () => void): void;
  offEvent(e: string, cb: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback?: { selectionChanged(): void; notificationOccurred(t: "success" | "error" | "warning"): void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const SDK = "https://telegram.org/js/telegram-web-app.js";
let loading: Promise<TelegramWebApp | null> | null = null;

/** The SDK when opened inside Telegram, otherwise null. Never waits more than 5 seconds. */
export function loadTelegram(): Promise<TelegramWebApp | null> {
  loading ??= new Promise((resolve) => {
    const inside = () => (window.Telegram?.WebApp?.initData ? window.Telegram.WebApp : null);
    // Telegram puts its launch data in the address; without it there is nothing to load.
    const launched = /tgWebApp/.test(window.location.hash) || Boolean(window.Telegram?.WebApp) || "TelegramWebviewProxy" in window;
    if (!launched) return resolve(null);
    const timer = window.setTimeout(() => resolve(inside()), 5000);
    const done = () => {
      window.clearTimeout(timer);
      resolve(inside());
    };
    const s = document.createElement("script");
    s.src = SDK;
    s.onload = done;
    s.onerror = done;
    document.head.appendChild(s);
  });
  return loading;
}

export const tg = (): TelegramWebApp | null => (typeof window !== "undefined" && window.Telegram?.WebApp?.initData ? window.Telegram.WebApp : null);

export function tap(): void {
  const app = tg();
  if (app?.isVersionAtLeast("6.1")) app.HapticFeedback?.selectionChanged();
}

export function buzz(kind: "success" | "error"): void {
  const app = tg();
  if (app?.isVersionAtLeast("6.1")) app.HapticFeedback?.notificationOccurred(kind);
}

/** Open a link the right way both inside Telegram and in a browser. */
export function openUrl(url: string): void {
  const app = tg();
  if (app && url.startsWith("https://t.me/")) app.openTelegramLink(url);
  else if (app) app.openLink(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}
