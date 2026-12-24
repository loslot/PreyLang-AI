/**
 * The robot's voice: one audio player for the whole Mini App, so a new line always stops the last one.
 *
 * Phones only allow sound after the person has touched the page once. The very first line (the
 * language screen) may therefore wait; it plays at the first touch anywhere. After that the player
 * is "unlocked" and every new screen speaks by itself.
 */
import { call } from "./api";

export type Line = { text: string; lang: "km" | "en" };

const KEY = "preylang_mini_voice";
// Six silent MP3 frames (0.15 s, made in code), played at the first touch to unlock the player on iPhone.
const SILENCE = "data:audio/mpeg;base64,//sUwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//sUwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//sUwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//sUwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//sUwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//sUwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

let el: HTMLAudioElement | null = null;
let unlocked = false;
let waiting: (() => void) | null = null; // the line that could not start before the first touch
let turn = 0; // every new line or stop() starts a new turn; older ones give up
let owner: (() => void) | null = null; // a 🔊 button that is playing, told when it is stopped
const urls = new Map<string, Promise<string>>();
// The phone refused to play before the first touch: screens can show a "tap to hear me" hint.
let blocked = false;
const watchers = new Set<(b: boolean) => void>();
function setBlocked(b: boolean): void {
  if (b === blocked) return;
  blocked = b;
  watchers.forEach((w) => w(b));
}
/** Calls `fn` with true while sound waits for the first touch. Returns a function that stops watching. */
export function watchBlocked(fn: (b: boolean) => void): () => void {
  watchers.add(fn);
  fn(blocked);
  return () => void watchers.delete(fn);
}

function player(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.preload = "auto";
  }
  return el;
}

export function voiceOn(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setVoiceOn(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* private mode: the choice lasts until the app closes */
  }
  if (!on) stop();
}

/** Call once when the app opens: the first touch anywhere unlocks sound. */
export function listenForFirstTouch(): () => void {
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    setBlocked(false);
    const go = waiting;
    waiting = null;
    if (go) go();
    else {
      const p = player();
      p.src = SILENCE;
      p.play().catch(() => undefined);
    }
  };
  const opts = { capture: true, passive: true } as const;
  window.addEventListener("pointerdown", unlock, opts);
  window.addEventListener("touchend", unlock, opts);
  window.addEventListener("keydown", unlock, opts);
  return () => {
    window.removeEventListener("pointerdown", unlock, opts);
    window.removeEventListener("touchend", unlock, opts);
    window.removeEventListener("keydown", unlock, opts);
  };
}

function lineUrl({ text, lang }: Line): Promise<string> {
  const k = `${lang}\n${text}`;
  let u = urls.get(k);
  if (!u) {
    u = call("POST", "/speech", { text, lang }).then(async (r) => URL.createObjectURL(await r.blob()));
    u.catch(() => urls.delete(k)); // try again next time
    urls.set(k, u);
  }
  return u;
}

export function stop(): void {
  turn += 1;
  waiting = null;
  owner?.();
  owner = null;
  el?.pause();
}

/** Play one MP3 address now. Resolves when it ends (or is stopped); rejects if it cannot play. */
function play(src: string, mine: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (mine !== turn) return resolve();
    const p = player();
    const start = () => {
      // Not onpause: a pause from the previous line can arrive late and would end this one early.
      // A stopped line simply never resolves; its turn is over, so nothing waits on it.
      p.onended = () => resolve();
      p.onerror = () => reject(new Error("audio"));
      p.src = src;
      p.play().catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "NotAllowedError" && !unlocked) {
          waiting = () => (mine === turn ? start() : resolve());
          setBlocked(true);
        }
        else if (e instanceof DOMException && e.name === "AbortError") resolve();
        else reject(e);
      });
    };
    start();
  });
}

/** The robot says these one after another (if the voice is on): lines of text, or MP3 addresses. */
export async function say(lines: (Line | string)[] | string): Promise<void> {
  stop();
  if (!voiceOn()) return;
  const mine = turn;
  const list = typeof lines === "string" ? [lines] : lines;
  const ready = list.map((l) => (typeof l === "string" ? Promise.resolve(l) : l.text.trim() ? lineUrl(l) : Promise.resolve("")));
  ready.forEach((r) => r.catch(() => undefined));
  for (const r of ready) {
    let src: string;
    try {
      src = await r;
    } catch {
      return; // no sound right now: the screen still shows the text
    }
    if (mine !== turn) return;
    if (!src) continue;
    try {
      await play(src, mine);
    } catch {
      return;
    }
    if (mine !== turn) return;
  }
}

/** For a 🔊 button: play one address, calling back as it starts, ends or fails. */
export function playButton(src: string, on: { playing: () => void; done: () => void; error: () => void }): void {
  stop();
  const mine = turn;
  unlocked = true; // a button press is a touch
  owner = on.done;
  const p = player();
  p.onplaying = () => mine === turn && on.playing();
  play(src, mine)
    .then(() => mine === turn && on.done())
    .catch(() => mine === turn && on.error())
    .finally(() => {
      p.onplaying = null;
      if (mine === turn) owner = null;
    });
}
