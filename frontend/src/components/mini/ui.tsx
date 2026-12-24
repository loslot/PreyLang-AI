"use client";

import { ChevronRight, Loader2, MessageCircle, Phone, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { S } from "@/lib/mini/strings";
import { openUrl, tap } from "@/lib/mini/telegram";
import { playButton, say, stop } from "@/lib/mini/voice";
import { useMini } from "./context";

export type Mood = "idle" | "float" | "wave" | "cheer" | "think" | "sorry";

/** The uploaded PLAI robot. */
export function Mascot({ size, mood = "idle", glow = false }: { size: number; mood?: Mood; glow?: boolean }) {
  return (
    <div className={`mascot m-${mood} ${glow ? "mascot-glow" : ""}`} style={{ width: size, isolation: "isolate" }} role="img" aria-label="PreyLang AI">
      {/* eslint-disable @next/next/no-img-element -- three tiny stacked layers, already optimised WebP */}
      <img className="m-arm" src="/mascot/arm.webp" alt="" draggable={false} />
      <img src="/mascot/body.webp" alt="" draggable={false} />
      <img className="m-eyes" src="/mascot/eyes.webp" alt="" draggable={false} />
      {/* eslint-enable @next/next/no-img-element */}
    </div>
  );
}

/**
 * The robot asks or says something. The main heading of every screen, read aloud by itself:
 * its own text, or `voice` instead (lines said one after another; false = silent), or the recording at `audio`.
 */
export function Say({ children, mood = "idle", as: Tag = "h1", voice, audio }: {
  children: React.ReactNode; mood?: Mood; as?: "h1" | "p"; voice?: string | string[] | false; audio?: string;
}) {
  const { lang } = useMini();
  const box = useRef<HTMLDivElement>(null);
  const spoken = useRef("");
  useEffect(() => {
    if (voice === false) return;
    const lines = Array.isArray(voice) ? voice : [voice ?? box.current?.textContent ?? ""];
    const key = audio ?? `${lang}\n${lines.join("\n")}`;
    if (key === spoken.current) return; // the same line again after a re-render: already said
    spoken.current = key;
    void say(audio ?? lines.map((text) => ({ text, lang })));
  });
  return (
    <div className="mini-in flex items-end gap-2.5" aria-live="polite">
      <Mascot size={72} mood={mood} />
      <div ref={box} className="mini-card mb-3 min-w-0 flex-1 rounded-bl-md! px-4 py-3">
        <Tag className={Tag === "h1" ? "text-[18px] font-semibold leading-snug" : "text-[16px]"} style={{ lineHeight: "inherit" }}>{children}</Tag>
      </div>
    </div>
  );
}

/** The robot says these lines when a screen opens (for screens without a <Say> bubble). */
export function useSay(lines: { text: string; lang: "km" | "en" }[]): void {
  const key = lines.map((l) => `${l.lang}:${l.text}`).join("\n");
  useEffect(() => {
    void say(lines);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the lines
  }, [key]);
}

/** Says `lines` when it appears; shows nothing. For screens that return early, where a hook can't go. */
export function Voice({ lines }: { lines: { text: string; lang: "km" | "en" }[] }) {
  useSay(lines);
  return null;
}

/** The user's own choice, on the right like a chat message. */
export function Said({ icon, children }: { icon?: string; children: React.ReactNode }) {
  return (
    <p className="mini-in ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-accent px-4 py-2 text-[15px] font-medium text-on-accent">
      {icon && <span aria-hidden>{icon} </span>}
      {children}
    </p>
  );
}

export function Option({ icon, title, text, onClick, big, badge, delay = 0 }: {
  icon: string; title: string; text?: string; onClick: () => void; big?: boolean; badge?: React.ReactNode; delay?: number;
}) {
  return (
    <button
      type="button"
      onClick={() => { tap(); onClick(); }}
      style={{ animationDelay: `${delay}ms` }}
      className="mini-card mini-in flex min-h-[68px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-[border-color,transform] hover:border-accent active:scale-[0.98]"
    >
      <span aria-hidden className={`grid shrink-0 place-items-center rounded-2xl bg-raised ${big ? "h-14 w-14 text-[28px]" : "h-12 w-12 text-[23px]"}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">{title}</span>
        {text && <span className="block text-[14px] text-muted">{text}</span>}
      </span>
      {badge ?? <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-faint" />}
    </button>
  );
}

export function Button({ kind = "primary", className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "soft" | "danger" }) {
  const look = {
    primary: "bg-accent text-on-accent shadow-[0_10px_22px_-12px_rgb(8_203_216/0.9)]",
    soft: "border-[1.5px] border-edge bg-panel text-text",
    danger: "border-[1.5px] border-danger bg-danger-soft text-(--color-danger-text)",
  }[kind];
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-[54px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 py-3 text-[16px] font-semibold transition-transform active:scale-[0.98] disabled:opacity-50 ${look} ${className}`}
    />
  );
}

export function Note({ tone = "info", children }: { tone?: "info" | "warn" | "danger" | "good"; children: React.ReactNode }) {
  const look = {
    info: "bg-raised text-text",
    warn: "bg-warn-soft text-(--color-warn-text)",
    danger: "bg-danger-soft text-(--color-danger-text)",
    good: "bg-(--color-success-soft) text-(--color-success-text)",
  }[tone];
  return <div className={`rounded-2xl px-4 py-3 text-[14.5px] ${look}`}>{children}</div>;
}

/** Emergency numbers (Cambodia): fire 118, ambulance 119, police 117. */
export function EmergencyCard({ text }: { text: string }) {
  const { t } = useMini();
  return (
    <Note tone="danger">
      <p>{text}</p>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {[["118", S.fireNo], ["119", S.ambulance], ["117", S.police]].map(([n, label]) => (
          <a key={n as string} href={`tel:${n}`} className="flex flex-col items-center justify-center rounded-xl bg-panel px-1 py-2 text-center">
            <span className="flex items-center gap-1 text-[19px] font-bold"><Phone aria-hidden className="h-4 w-4" />{n as string}</span>
            <span className="text-[12.5px] leading-tight">{t(label as typeof S.fireNo)}</span>
          </a>
        ))}
      </div>
    </Note>
  );
}

export function Choice<V extends string>({ label, value, options, onChange }: {
  label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-edge bg-panel p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => { tap(); onChange(o.value); }}
          className={`min-h-11 rounded-xl px-2 text-[14.5px] font-semibold ${value === o.value ? "bg-accent text-on-accent" : "text-muted"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="mt-2 h-2 overflow-hidden rounded-full bg-edge">
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(value / max) * 100}%` }} />
    </div>
  );
}

export function Loading() {
  const { t } = useMini();
  return (
    <div className="flex flex-col items-center gap-4 py-16" role="status">
      <Mascot size={110} mood="think" />
      <p className="text-muted">{t(S.loading)}</p>
    </div>
  );
}

export function Failed({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useMini();
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center" role="alert">
      <Mascot size={110} mood="sorry" />
      <p>{text}</p>
      <Button className="max-w-64" onClick={onRetry}>{t(S.retry)}</Button>
    </div>
  );
}

/** Shown instead of a service that needs a Telegram account. */
export function NeedTelegram() {
  const { t, config } = useMini();
  return (
    <div className="mini-in space-y-4">
      <Say mood="wave">{t(S.needTg)}</Say>
      <p className="px-1">{t(S.needTgText)}</p>
      {config?.bot_url && <Button onClick={() => openUrl(config.bot_url!)}>{t(S.openTg)}</Button>}
    </div>
  );
}

export function Confetti() {
  const colors = ["#08CBD8", "#2BBD83", "#F59E0B", "#FFFFFF", "#4F8DFF"];
  return (
    <div aria-hidden className="mini-confetti">
      {Array.from({ length: 34 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % 5], animationDelay: `${(i % 11) * 0.13}s` }} />
      ))}
    </div>
  );
}

/** A right answer: confetti bursts over the screen around a bouncing badge, then clears by itself. */
export function Celebrate() {
  const { t } = useMini();
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setShow(false), 2300);
    return () => clearTimeout(id);
  }, []);
  if (!show) return null;
  const colors = ["#08CBD8", "#2BBD83", "#F59E0B", "#FF6B8B", "#4F8DFF", "#FFD54A"];
  return (
    <div aria-hidden className="mini-celebrate">
      {Array.from({ length: 44 }, (_, i) => {
        const angle = (i / 44) * Math.PI * 2;
        const reach = 110 + ((i * 53) % 120);
        const style = {
          background: colors[i % colors.length], borderRadius: i % 3 ? 2 : "50%", animationDelay: `${(i % 4) * 0.04}s`,
          "--x": `${Math.round(Math.cos(angle) * reach)}px`, "--y": `${Math.round(Math.sin(angle) * reach - 70)}px`, "--r": `${(i * 97) % 720}deg`,
        } as React.CSSProperties;
        return <i key={i} style={style} />;
      })}
      <p><span>🎉</span>{t(S.correct).replace("🎉", "").trim()}</p>
    </div>
  );
}

export function AskBar() {
  const { t, go } = useMini();
  return (
    <button
      type="button"
      onClick={() => { tap(); go({ name: "chat" }); }}
      className="mini-card flex min-h-[56px] w-full items-center gap-3 rounded-full! py-2 pl-2.5 pr-5 text-left text-muted hover:border-accent"
    >
      <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-accent text-on-accent"><MessageCircle className="h-5 w-5" /></span>
      {t(S.askBar)}
    </button>
  );
}

/** Load data once, with loading / error / retry. */
export function useLoad<T>(fn: () => Promise<T>, key: string): { data: T | null; error: unknown; retry: () => void } {
  const [state, setState] = useState<{ key: string; data: T | null; error: unknown }>({ key, data: null, error: null });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setState({ key, data: null, error: null });
    fn().then((data) => alive && setState({ key, data, error: null })).catch((error) => alive && setState({ key, data: null, error: error ?? true }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` describes everything fn depends on
  }, [key, n]);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : null, retry: () => setN((x) => x + 1) };
}

/** 🔊 button: plays an MP3 read-aloud (Khmer or English) again. Tap again to stop. */
export function Speak({ src, className = "" }: { src: string; className?: string }) {
  const { t } = useMini();
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");

  useEffect(() => setState("idle"), [src]);

  const toggle = () => {
    tap();
    if (state === "playing" || state === "loading") {
      stop();
      setState("idle");
      return;
    }
    setState("loading");
    playButton(src, { playing: () => setState("playing"), done: () => setState("idle"), error: () => setState("error") });
  };

  const label = state === "playing" ? t(S.stopSound) : state === "loading" ? t(S.soundLoading) : t(S.listen);
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-1.5 text-[14px] font-semibold transition-transform active:scale-[0.97] ${
          state === "playing" ? "border-accent bg-accent text-on-accent" : "border-edge bg-panel text-text"
        }`}
      >
        {state === "playing" ? <Square aria-hidden className="h-4 w-4" /> : state === "loading" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Volume2 aria-hidden className="h-4 w-4" />}
        {label}
      </button>
      {state === "error" && <span role="status" className="text-[13px] text-muted">{t(S.noSound)}</span>}
    </span>
  );
}
