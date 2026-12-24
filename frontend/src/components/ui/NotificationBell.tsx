"use client";

import Link from "next/link";
import { Bell, BellOff, BellRing, Camera, CheckCheck, ShieldCheck, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAdminNotifications, fetchPublicAlerts, type AdminNotification, type PublicAlert } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { cambodiaTime, localTimeZone } from "@/lib/time";

const T = {
  title: { km: "ការជូនដំណឹង", en: "Notifications" },
  empty: { km: "គ្មានការជូនដំណឹងថ្មីទេ", en: "No new notifications" },
  userReport: { km: "របាយការណ៍ពីអ្នកប្រើ", en: "Report from a user" },
  rangerReport: { km: "របាយការណ៍ពីក្រុមឧទ្យានុរក្ស", en: "Report from a ranger team" },
  notChecked: { km: "មិនទាន់វិភាគ", en: "not analyzed yet" },
  earlyWarning: { km: "ការព្រមានជាមុនសម្រាប់ថ្ងៃស្អែក", en: "Early warning for tomorrow" },
  urgent: { km: "ព័ត៌មានបន្ទាន់", en: "Urgent bulletin" },
  daily: { km: "ព្រឹត្តិបត្រប្រចាំថ្ងៃ", en: "Daily bulletin" },
  channel: { km: "ដូចគ្នានឹងប៉ុស្តិ៍ Telegram របស់យើង", en: "The same alerts as our Telegram channel" },
  clearAll: { km: "សម្អាតទាំងអស់", en: "Clear all" },
  clear: { km: "សម្អាត", en: "Clear" },
  mute: { km: "បិទសំឡេង", en: "Mute" },
  unmute: { km: "បើកសំឡេង", en: "Unmute" },
  muted: { km: "បានបិទសំឡេង · មិនបង្ហាញលេខ ឬផ្ទាំងលោតទេ", en: "Muted · no badge or pop-ups" },
  device: { km: "បើកការជូនដំណឹងលើឧបករណ៍នេះ", en: "Turn on pop-ups on this device" },
  deviceOn: { km: "ការជូនដំណឹងលើឧបករណ៍នេះបានបើក", en: "Pop-ups are on for this device" },
  live: { km: "ផ្ទាល់", en: "Live" },
};
const LEVEL_DOT: Record<string, string> = { CRITICAL: "🔴", HIGH: "🟠", MEDIUM: "🟡", LOW: "🟢" };

/** Real-time JSON feed: Server-Sent Events first, polling as the fallback (e.g. a proxy that blocks streams). */
function useLiveFeed<D>(streamUrl: string, poll: () => Promise<D>, pollMs: number): { data: D | null; live: boolean } {
  const [data, setData] = useState<D | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let es: EventSource | null = null;
    let timer: number | null = null;
    let stopped = false;
    const startPolling = () => {
      if (timer !== null || stopped) return;
      const tick = () => { if (!document.hidden) poll().then(setData).catch(() => undefined); };
      tick();
      timer = window.setInterval(tick, pollMs);
    };
    if (typeof EventSource !== "undefined") {
      es = new EventSource(streamUrl, { withCredentials: true });
      es.addEventListener("update", (e) => {
        try { setData(JSON.parse((e as MessageEvent).data)); setLive(true); } catch { /* ignore a bad frame */ }
        if (timer !== null) { window.clearInterval(timer); timer = null; }
      });
      es.onerror = () => { setLive(false); startPolling(); }; // the browser keeps retrying the stream meanwhile
    } else {
      startPolling();
    }
    // Refresh at once when the tab comes back.
    const onShow = () => { if (!document.hidden) poll().then(setData).catch(() => undefined); };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stopped = true;
      es?.close();
      if (timer !== null) window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [streamUrl, poll, pollMs]);
  return { data, live };
}

/** A set of keys kept in localStorage (cleared items), plus a muted flag. Per browser, per bell. */
function useLocalPrefs(name: string) {
  const [cleared, setCleared] = useState<Set<string>>(new Set());
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    try { setCleared(new Set(JSON.parse(localStorage.getItem(`${name}_cleared`) || "[]"))); } catch { /* start empty */ }
    setMuted(localStorage.getItem(`${name}_muted`) === "1");
  }, [name]);
  const clear = (keys: string[]) => setCleared((old) => {
    const next = new Set([...old, ...keys]);
    localStorage.setItem(`${name}_cleared`, JSON.stringify([...next].slice(-300)));
    return next;
  });
  const toggleMute = () => setMuted((m) => { localStorage.setItem(`${name}_muted`, m ? "0" : "1"); return !m; });
  return { cleared, clear, muted, toggleMute };
}

/** Device pop-up + short beep for items not seen before (skipped when muted or on first load). */
function useAlertOnNew(keys: string[], muted: boolean, body: (key: string) => string) {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (seen.current === null) { seen.current = new Set(keys); return; } // first load: no pop-up storm
    const fresh = keys.filter((k) => !seen.current!.has(k));
    fresh.forEach((k) => seen.current!.add(k));
    if (!fresh.length || muted) return;
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification("PreyLang AI", { body: body(fresh[0]).slice(0, 180), icon: "/icon.png", tag: fresh[0] });
    }
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch { /* sound is optional */ }
  }, [keys, muted, body]);
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, close]);
  return ref;
}

function BellButton({ count, muted, open, onClick, label }: { count: number; muted: boolean; open: boolean; onClick: () => void; label: string }) {
  const Icon = muted ? BellOff : count ? BellRing : Bell;
  return (
    <button type="button" onClick={onClick} aria-label={count && !muted ? `${label} (${count})` : label} aria-expanded={open} title={label}
      className="relative grid min-h-10 min-w-10 shrink-0 place-items-center rounded-[10px] border border-edge bg-panel text-text transition-colors hover:bg-raised">
      <Icon aria-hidden className={`h-[18px] w-[18px] ${muted ? "text-muted" : ""}`} />
      {count > 0 && !muted && (
        <span className="num absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[12px] font-semibold text-white">
          {count > 20 ? "20+" : count}
        </span>
      )}
    </button>
  );
}

/** Panel header: title, live dot, mute and clear-all. Footer: device pop-up switch. */
function Panel({ title, sub, live, muted, onMute, onClearAll, canClear, children }: {
  title: string; sub?: string; live: boolean; muted: boolean; onMute: () => void; onClearAll: () => void; canClear: boolean; children: React.ReactNode;
}) {
  const { t } = usePrefs();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission), []);
  const small = "inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-muted transition-colors hover:bg-raised hover:text-text";
  return (
    <div className="absolute right-0 top-12 z-50 w-[min(92vw,390px)] overflow-hidden rounded-xl border border-edge bg-panel shadow-lg" role="dialog" aria-label={title}>
      <div className="flex items-start gap-2 border-b border-edge px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold">
            {title}
            {live && <span className="inline-flex items-center gap-1 text-[12px] font-medium text-accent"><span className="h-2 w-2 animate-pulse rounded-full bg-accent" />{t(T.live)}</span>}
          </p>
          {sub && <p className="text-[13px] text-muted">{sub}</p>}
          {muted && <p className="text-[13px] text-warn">{t(T.muted)}</p>}
        </div>
        <button type="button" className={small} onClick={onMute} aria-pressed={muted}>
          {muted ? <Volume2 aria-hidden className="h-4 w-4" /> : <BellOff aria-hidden className="h-4 w-4" />} {t(muted ? T.unmute : T.mute)}
        </button>
        {canClear && (
          <button type="button" className={small} onClick={onClearAll}>
            <CheckCheck aria-hidden className="h-4 w-4" /> {t(T.clearAll)}
          </button>
        )}
      </div>
      {children}
      {perm !== "unsupported" && perm !== "denied" && (
        <div className="border-t border-edge px-4 py-2.5">
          {perm === "granted" ? (
            <p className="text-[13px] text-accent">✓ {t(T.deviceOn)}</p>
          ) : (
            <button type="button" onClick={() => Notification.requestPermission().then(setPerm)}
              className="w-full rounded-lg border border-edge px-3 py-2 text-sm font-medium transition-colors hover:border-accent">🔔 {t(T.device)}</button>
          )}
        </div>
      )}
    </div>
  );
}

function ClearOne({ onClick }: { onClick: () => void }) {
  const { t } = usePrefs();
  return (
    <button type="button" onClick={onClick} aria-label={t(T.clear)} title={t(T.clear)}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-text">
      <X aria-hidden className="h-4 w-4" />
    </button>
  );
}

type AdminFeed = { user_reports: number; ranger_reports: number; items: AdminNotification[] };
const pollAdmin = () => fetchAdminNotifications();
const pollPublic = () => fetchPublicAlerts();

/** Admin: new reports from subscribers (to analyze) and ranger teams (to read), live. */
export function AdminNotificationBell() {
  const { t, lang } = usePrefs();
  const { data, live } = useLiveFeed<AdminFeed>("/api/v1/admin/notifications/stream?scope=admin", pollAdmin, 15_000);
  const { cleared, clear, muted, toggleMute } = useLocalPrefs("preylang_admin_bell");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(open, close);
  const key = (n: AdminNotification) => `${n.type}-${n.id}`;
  const items = (data?.items ?? []).filter((n) => !cleared.has(key(n)));
  const keys = items.map(key);
  const describe = useCallback((k: string) => {
    const n = data?.items.find((x) => key(x) === k);
    return n ? `${t(n.type === "user_report" ? T.userReport : T.rangerReport)} #${n.id} · ${n.title}` : t(T.title);
  }, [data, t]);
  useAlertOnNew(keys, muted, describe);
  return (
    <div ref={ref} className="relative">
      <BellButton count={items.length} muted={muted} open={open} onClick={() => setOpen((o) => !o)} label={t(T.title)} />
      {open && (
        <Panel title={t(T.title)} live={live} muted={muted} onMute={toggleMute} onClearAll={() => clear(keys)} canClear={items.length > 0}>
          {!items.length ? (
            <p className="px-4 py-6 text-center text-sm text-muted">{t(T.empty)}</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-edge overflow-y-auto">
              {items.map((n) => (
                <li key={key(n)} className="flex items-start gap-1 pr-2 transition-colors hover:bg-raised">
                  <Link href={n.href} onClick={close} className="flex min-w-0 flex-1 gap-3 px-4 py-3">
                    {n.type === "user_report" ? <Camera aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-warn" /> : <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />}
                    <span className="min-w-0 text-sm">
                      <span className="block font-medium text-text">{t(n.type === "user_report" ? T.userReport : T.rangerReport)} #{n.id}</span>
                      <span className="block truncate text-muted">{[n.title, n.who].filter(Boolean).join(" · ")}</span>
                      <span className="num block text-[13px] text-faint">
                        {cambodiaTime(n.at, lang)}{n.type === "user_report" && !n.checked ? ` · ${t(T.notChecked)}` : ""}
                      </span>
                    </span>
                  </Link>
                  <span className="pt-2"><ClearOne onClick={() => clear([key(n)])} /></span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}

/** Public: alerts our Telegram channel posted (tomorrow's high/critical early warnings, bulletins), live. */
export function PublicNotificationBell() {
  const { t, lang } = usePrefs();
  const { data, live } = useLiveFeed<PublicAlert[]>("/api/v1/public/alerts-feed/stream", pollPublic, 60_000);
  const { cleared, clear, muted, toggleMute } = useLocalPrefs("preylang_alerts_bell");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(open, close);
  const items = (data ?? []).filter((a) => !cleared.has(String(a.id)));
  const keys = items.map((a) => String(a.id));
  const describe = useCallback((k: string) => {
    const a = data?.find((x) => String(x.id) === k);
    return a ? (lang === "km" ? a.summary_km : a.summary_en) : t(T.title);
  }, [data, lang, t]);
  useAlertOnNew(keys, muted, describe);
  const label = (a: PublicAlert) => t(a.kind === "early_warning" ? T.earlyWarning : a.kind === "urgent" ? T.urgent : T.daily);
  return (
    <div ref={ref} className="relative">
      <BellButton count={items.length} muted={muted} open={open} onClick={() => setOpen((o) => !o)} label={t(T.title)} />
      {open && (
        <Panel title={t(T.title)} sub={t(T.channel)} live={live} muted={muted} onMute={toggleMute} onClearAll={() => clear(keys)} canClear={items.length > 0}>
          {!items.length ? (
            <p className="px-4 py-6 text-center text-sm text-muted">{t(T.empty)}</p>
          ) : (
            <ul className="max-h-[55vh] divide-y divide-edge overflow-y-auto">
              {items.map((a) => (
                <li key={a.id} className="flex items-start gap-1 py-3 pl-4 pr-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-text">
                      {a.top_level ? `${LEVEL_DOT[a.top_level] ?? ""} ` : ""}{label(a)}{a.forecast_date ? ` · ${a.forecast_date}` : ""}
                    </p>
                    <p lang={lang} className="mt-1 line-clamp-4 whitespace-pre-line text-muted">{lang === "km" ? a.summary_km : a.summary_en}</p>
                    <p className="num mt-1 text-[13px] text-faint">{localTimeZone(a.sent_at, lang)}</p>
                  </div>
                  <ClearOne onClick={() => clear([String(a.id)])} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}
