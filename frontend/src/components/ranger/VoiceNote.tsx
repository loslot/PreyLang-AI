"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/prefs";

const T = {
  speak: { km: "និយាយជំនួសការសរសេរ", en: "Speak instead of typing" },
  stop: { km: "ឈប់ ហើយសរសេរជាអក្សរ", en: "Stop and turn into text" },
  working: { km: "កំពុងសរសេរ…", en: "Writing it down…" },
  hint: { km: "និយាយជាភាសាខ្មែរ ឬអង់គ្លេស។ AI សរសេរវាជាអក្សរ ហើយអ្នកអាចកែបាន។", en: "Speak Khmer or English. AI writes it down and you can correct it." },
  noMic: { km: "មិនអាចប្រើមីក្រូហ្វូនបានទេ។ សូមអនុញ្ញាតមីក្រូហ្វូន ឬសរសេរដោយដៃ។", en: "The microphone is not available. Allow it, or type the note." },
};
const MAX_SECONDS = 120;

/** Record a voice note; Gemini types it (Khmer or English) and the text is added to the note box. */
export function VoiceNote({ token, onText }: { token: string; onText: (text: string) => void }) {
  const { t } = usePrefs();
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [secs, setSecs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((tr) => tr.stop());
  }, []);

  const stop = () => rec.current?.state === "recording" && rec.current.stop();

  const start = async () => {
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t(T.noMic));
      return;
    }
    const type = ["audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = async () => {
      if (timer.current) window.clearInterval(timer.current);
      stream.getTracks().forEach((tr) => tr.stop());
      setState("busy");
      const mime = (r.mimeType || type || "audio/webm").split(";")[0];
      const form = new FormData();
      form.set("audio", new Blob(chunks, { type: mime }), `note.${mime.split("/")[1]}`);
      try {
        const res = await fetch(`/api/v1/ranger/${encodeURIComponent(token)}/transcribe`, { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : `Error ${res.status}`);
        if (data.text) onText(data.text);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setState("idle");
      }
    };
    rec.current = r;
    r.start();
    setSecs(0);
    setState("rec");
    timer.current = window.setInterval(() => setSecs((s) => {
      if (s + 1 >= MAX_SECONDS) stop();
      return s + 1;
    }), 1000);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={state === "rec" ? stop : start}
        disabled={state === "busy"}
        className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border px-4 text-base font-medium transition-colors ${state === "rec" ? "border-danger bg-danger-soft text-danger" : "border-edge text-accent hover:border-accent"}`}
      >
        {state === "busy" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : state === "rec" ? <Square aria-hidden className="h-5 w-5" /> : <Mic aria-hidden className="h-5 w-5" />}
        {state === "busy" ? t(T.working) : state === "rec" ? `${t(T.stop)} · ${secs}s` : t(T.speak)}
      </button>
      <p className="text-[14px] text-muted">{t(T.hint)}</p>
      {error && <p role="alert" className="text-[14px] text-danger">{error}</p>}
    </div>
  );
}
