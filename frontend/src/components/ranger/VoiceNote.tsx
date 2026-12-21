"use client";

import { Loader2, Mic, Square, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/prefs";

const T = {
  speak: { km: "និយាយជំនួសការសរសេរ", en: "Speak instead of typing" },
  stop: { km: "ឈប់ ហើយសរសេរជាអក្សរ", en: "Stop and turn into text" },
  working: { km: "កំពុងសរសេរ…", en: "Writing it down…" },
  hint: { km: "និយាយជាភាសាខ្មែរ ឬអង់គ្លេស។ AI សរសេរវាជាអក្សរ ហើយអ្នកអាចកែបាន។", en: "Speak Khmer or English. AI writes it down and you can correct it." },
  noMic: { km: "មិនអាចប្រើមីក្រូហ្វូនបានទេ។ សូមអនុញ្ញាតមីក្រូហ្វូន ឬសរសេរដោយដៃ។", en: "The microphone is not available. Allow it, or type the note." },
  useRecorder: { km: "ថតសំឡេងដោយកម្មវិធីថតរបស់ទូរស័ព្ទ", en: "Record with your phone's recorder" },
  noSound: { km: "មិនបានថតសំឡេងទេ។ សូមព្យាយាមម្តងទៀត។", en: "Nothing was recorded. Please try again." },
  tooBig: { km: "សំឡេងវែងពេក (អតិបរមាប្រហែល ២ នាទី)។", en: "The recording is too long (max about 2 minutes)." },
};
const MAX_SECONDS = 120;
const MAX_BYTES = 5 * 1024 * 1024;
// Chrome/Firefox record webm (as before); older iPhones only mp4.
const RECORD_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];

/** Can this browser record from the microphone in the page? (Not on old iPhones or some in-app browsers.) */
function canRecordLive(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof window.MediaRecorder !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

/**
 * Record a voice note; Gemini types it (Khmer or English) and the text is added to the note box.
 * Where live recording is not possible (or the microphone is refused), the phone's own recorder app
 * is offered instead through a file input, which works on every phone.
 */
export function VoiceNote({ token, onText }: { token: string; onText: (text: string) => void }) {
  const { t } = usePrefs();
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [secs, setSecs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  // Decided after mount so the server render and the first client render match.
  useEffect(() => setLive(canRecordLive()), []);

  useEffect(() => () => {
    if (timer.current) window.clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((tr) => tr.stop());
  }, []);

  const upload = async (blob: Blob, name: string) => {
    if (!blob.size) return setError(t(T.noSound));
    if (blob.size > MAX_BYTES) return setError(t(T.tooBig));
    setState("busy");
    const form = new FormData();
    form.set("audio", blob, name);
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

  const stop = () => rec.current?.state === "recording" && rec.current.stop();

  const start = async () => {
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      // Refused or blocked (common in Telegram's in-app browser): fall back to the phone's recorder.
      setError(t(T.noMic));
      setLive(false);
      return;
    }
    let r: MediaRecorder;
    try {
      const type = RECORD_TYPES.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "";
      r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    } catch {
      stream.getTracks().forEach((tr) => tr.stop());
      setError(t(T.noMic));
      setLive(false);
      return;
    }
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      if (timer.current) window.clearInterval(timer.current);
      stream.getTracks().forEach((tr) => tr.stop());
      const mime = (r.mimeType || chunks[0]?.type || "audio/mp4").split(";")[0];
      const ext = mime.includes("webm") ? "webm" : mime.includes("ogg") ? "ogg" : "m4a";
      void upload(new Blob(chunks, { type: mime }), `note.${ext}`);
    };
    rec.current = r;
    // A timeslice makes Safari and older Android hand over data while recording, not only at the end.
    r.start(1000);
    setSecs(0);
    setState("rec");
    timer.current = window.setInterval(() => setSecs((s) => {
      if (s + 1 >= MAX_SECONDS) stop();
      return s + 1;
    }), 1000);
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError(null);
    void upload(f, f.name || "note.m4a");
  };

  const busy = state === "busy";
  const btn = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border px-4 text-base font-medium transition-colors disabled:opacity-60";

  return (
    <div className="flex flex-col gap-1.5">
      {live ? (
        <button
          type="button"
          onClick={state === "rec" ? stop : start}
          disabled={busy}
          className={`${btn} ${state === "rec" ? "border-danger bg-danger-soft text-danger" : "border-edge text-accent hover:border-accent"}`}
        >
          {busy ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : state === "rec" ? <Square aria-hidden className="h-5 w-5" /> : <Mic aria-hidden className="h-5 w-5" />}
          {busy ? t(T.working) : state === "rec" ? `${t(T.stop)} · ${secs}s` : t(T.speak)}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          className={`${btn} border-edge text-accent hover:border-accent`}
        >
          {busy ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Upload aria-hidden className="h-5 w-5" />}
          {busy ? t(T.working) : t(T.useRecorder)}
        </button>
      )}
      {/* capture opens the phone's voice recorder on Android; iPhone offers recording or a saved file. */}
      <input ref={fileInput} type="file" accept="audio/*" capture className="hidden" onChange={onFile} />
      <p className="text-[14px] text-muted">{t(T.hint)}</p>
      {error && <p role="alert" className="text-[14px] text-danger">{error}</p>}
    </div>
  );
}
