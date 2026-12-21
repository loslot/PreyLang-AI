"use client";

import { SendHorizontal } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { mini, type ChatReply } from "@/lib/mini/api";
import { S, SUGGESTIONS } from "@/lib/mini/strings";
import { tap } from "@/lib/mini/telegram";
import { errorLabel, useMini } from "../context";
import { EmergencyCard, Mascot, Note, Said } from "../ui";

type Message = { role: "user"; text: string } | { role: "bot"; text: string; reply?: ChatReply; failed?: boolean };
// Kept while the app is open, so opening the map and coming back does not lose the conversation.
let saved: Message[] = [];
export const clearChat = () => { saved = []; };

export function Chat({ ask }: { ask?: string }) {
  const { t, lang, config, go } = useMini();
  const [messages, setMessages] = useState<Message[]>(saved);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const push = useCallback((m: Message) => {
    saved = [...saved, m].slice(-40);
    setMessages(saved);
  }, []);

  const send = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q || busy) return;
    tap();
    setText("");
    const history = saved.filter((m) => !(m.role === "bot" && m.failed)).slice(-6).map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
    push({ role: "user", text: q });
    setBusy(true);
    try {
      const reply = await mini.chat(q, lang, history);
      push({ role: "bot", text: reply.reply, reply });
    } catch (e) {
      push({ role: "bot", text: t(errorLabel(e)), failed: true });
    } finally {
      setBusy(false);
    }
  }, [busy, lang, push, t]);

  useEffect(() => {
    if (ask && !started.current) {
      started.current = true;
      void send(ask);
    }
  }, [ask, send]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  const source = { ai: S.fromAi, data: S.fromData, lesson: S.fromLesson, unavailable: null };
  return (
    <>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2" role="log" aria-live="polite">
        <div className="flex flex-col items-center gap-2 pb-1 pt-2 text-center">
          <Mascot size={messages.length ? 72 : 124} mood="wave" glow={!messages.length} />
          <h1 className="max-w-[340px] text-[17px] font-semibold">{t(S.chatHello)}</h1>
          {config && !config.ai_enabled && <Note tone="warn">{t(S.chatOff)}</Note>}
        </div>
        {!messages.length && (
          <div className="space-y-2">
            {SUGGESTIONS.map((s) => (
              <button key={s.en} type="button" onClick={() => send(t(s))} className="mini-card min-h-12 w-full px-4 py-2.5 text-left text-[15.5px] hover:border-accent">{t(s)}</button>
            ))}
            <p className="px-2 pt-1 text-center text-[13px] text-muted">{t(S.chatPrivacy)}</p>
          </div>
        )}
        {messages.map((m, i) => m.role === "user" ? <Said key={i}>{m.text}</Said> : (
          <div key={i} className="mini-in max-w-[92%] space-y-2">
            {m.reply?.emergency && <EmergencyCard text={t(S.danger)} />}
            <div className={`mini-card rounded-bl-md! px-4 py-3 ${m.failed ? "border-danger!" : ""}`}>
              <p className="whitespace-pre-line break-words text-[16px]">{m.text}</p>
              {m.reply && source[m.reply.source] && <p className="mt-1.5 text-[12.5px] text-faint">{t(source[m.reply.source]!)}</p>}
            </div>
            {m.reply?.open_map && <Chip onClick={() => go({ name: "map" })}>🗺️ {t(S.seeMap)}</Chip>}
            {m.reply?.lesson && <Chip onClick={() => go({ name: "lesson", id: m.reply!.lesson! })}>📘 {t(S.readLesson)}</Chip>}
          </div>
        ))}
        {busy && (
          <div className="mini-card w-fit rounded-bl-md! px-4 py-3" role="status"><span className="mini-dots" aria-hidden><i /><i /><i /></span><span className="sr-only">{t(S.typing)}</span></div>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="mini-safe-bottom flex items-end gap-2 border-t border-edge bg-bg px-3 pt-3">
        <textarea
          aria-label={t(S.askBar)} placeholder={t(S.askBar)} value={text} maxLength={1000} rows={1}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }}
          className="mini-field max-h-32 flex-1 resize-none [field-sizing:content]"
        />
        <button type="submit" aria-label={t(S.sendMsg)} disabled={!text.trim() || busy} className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-accent text-on-accent disabled:opacity-45"><SendHorizontal aria-hidden className="h-5 w-5" /></button>
      </form>
    </>
  );
}

function Chip({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className="min-h-11 rounded-full border border-edge bg-panel px-4 text-[14.5px] font-semibold text-(--color-link)">{children}</button>;
}
