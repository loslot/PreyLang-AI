"use client";

import { CheckCircle2 } from "lucide-react";
import type { Lesson } from "@/lib/mini/api";
import { CATEGORIES, COMMUNITY, S, SERVICES, type Card } from "@/lib/mini/strings";
import { openUrl, tg } from "@/lib/mini/telegram";
import { useMini, type Screen, type ScreenName } from "../context";
import { setVoiceOn, voiceOn, watchBlocked } from "@/lib/mini/voice";
import { useEffect, useState } from "react";
import { AskBar, Button, Choice, Failed, Loading, Mascot, Option, Said, Say, useSay } from "../ui";

export function Language() {
  const { setLang, replace } = useMini();
  const pick = (l: "km" | "en") => {
    setLang(l);
    replace({ name: "welcome" });
  };
  useSay([{ text: S.greetLang.km, lang: "km" }, { text: S.greetLang.en, lang: "en" }]);
  const [quiet, setQuiet] = useState(false);
  useEffect(() => watchBlocked(setQuiet), []);
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center gap-7 pb-10 text-center">
      <Mascot size={190} mood="wave" glow />
      {/* Floats over the page: when it goes at the first touch, nothing moves under the finger. */}
      {quiet && (
        <p role="status" className="mini-in absolute inset-x-0 top-2 z-10 mx-auto flex w-fit items-center gap-2 rounded-2xl bg-raised px-4 py-2 text-left text-[14px] leading-snug text-muted">
          <span aria-hidden className="text-[18px]">🔊</span>
          <span><span lang="km" className="block">{S.tapToHear.km}</span><span lang="en" className="block">{S.tapToHear.en}</span></span>
        </p>
      )}
      <h1 className="text-[21px] font-bold">
        <span lang="km" className="block">{S.choose.km}</span>
        <span lang="en" className="block text-[18px] font-medium text-muted">{S.choose.en}</span>
      </h1>
      <div className="w-full space-y-3">
        {([["km", "ភាសាខ្មែរ"], ["en", "English"]] as const).map(([l, name]) => (
          <button key={l} type="button" lang={l} onClick={() => pick(l)} className="mini-card flex min-h-[72px] w-full items-center justify-center gap-3 text-[20px] font-semibold transition-transform hover:border-accent active:scale-[0.98]">
            <Flag lang={l} /> {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Flag pictures (emoji flags show as "KH" / "GB" letters on Windows). */
function Flag({ lang }: { lang: "km" | "en" }) {
  const cls = "h-[22px] w-[33px] shrink-0 overflow-hidden rounded-[4px] shadow-[0_0_0_1px_rgb(0_0_0/0.08)]";
  if (lang === "km") {
    return (
      <svg aria-hidden viewBox="0 0 30 20" className={cls}>
        <rect width="30" height="20" fill="#032EA1" />
        <rect y="5" width="30" height="10" fill="#E00025" />
        {/* Angkor Wat, simplified */}
        <path fill="#fff" d="M8.6 14.2h12.8v.9H8.6zM9.6 12.9h10.8v1.3H9.6zM10.6 10.6h1.5v2.3h-1.5zM17.9 10.6h1.5v2.3h-1.5zM12.7 10.6h1.2v2.3h-1.2zM16.1 10.6h1.2v2.3h-1.2zM14.1 9.2h1.8v3.7h-1.8zM10.6 10.6l.75-1.6.75 1.6zM17.9 10.6l.75-1.6.75 1.6zM14.1 9.2l.9-2.1.9 2.1z" />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 60 40" className={cls}>
      <clipPath id="mini-uk-t"><path d="M30 20h30v20zv20H0zH0V0zV0h30z" /></clipPath>
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0l60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0l60 40M60 0L0 40" stroke="#C8102E" strokeWidth="4" clipPath="url(#mini-uk-t)" />
      <path d="M30 0v40M0 20h60" stroke="#fff" strokeWidth="12" />
      <path d="M30 0v40M0 20h60" stroke="#C8102E" strokeWidth="7" />
    </svg>
  );
}

export function Welcome() {
  const { t, lang, replace } = useMini();
  useSay([{ text: [S.hello, S.welcome1, S.welcome2].map(t).join(" "), lang }]);
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-5 pb-8 text-center">
      <Mascot size={200} mood="wave" glow />
      <div className="mini-card mini-in w-full px-5 py-5">
        <h1 className="text-[24px] font-bold">{t(S.hello)}</h1>
        <p className="mt-2 text-[17px]">{t(S.welcome1)}</p>
        <p className="mt-2 text-[16px] text-muted">{t(S.welcome2)}</p>
      </div>
      <Button className="min-h-[60px] text-[18px]" onClick={() => replace({ name: "menu" })}>{t(S.start)}</Button>
      <p className="text-[14px] text-muted">{t(S.slogan)}</p>
    </div>
  );
}

export function Menu() {
  const { t, go, me } = useMini();
  return (
    <div className="space-y-3">
      <Say mood="wave" voice={[...(me?.name ? [`${t({ km: "សួស្តី", en: "Hello" })} ${me.name.split(" ")[0]}!`] : []), t(S.askMain)]}>
        {me?.name && <span className="block text-[15px] font-medium text-(--color-link)">{t({ km: "សួស្តី", en: "Hello" })} {me.name.split(" ")[0]}!</span>}
        {t(S.askMain)}
      </Say>
      {(["a", "b", "c", "d"] as const).map((k, i) => (
        <Option key={k} big delay={60 + i * 50} icon={CATEGORIES[k].icon} title={t(CATEGORIES[k].title)} text={t(CATEGORIES[k].text)}
          onClick={() => go({ name: k, said: { ...CATEGORIES[k].title, icon: CATEGORIES[k].icon } })} />
      ))}
      <AskBar />
    </div>
  );
}

type Entry = Card & { to: Screen; done?: boolean };
const service = (name: keyof typeof SERVICES): Entry => ({ ...SERVICES[name], to: { name: name as ScreenName } });

function lessonEntry(l: Lesson, done: string[]): Entry {
  const first = (text: string) => text.split("\n").find((x) => x && !/^[#!-]/.test(x)) ?? "";
  return {
    icon: l.icon, title: l.title, text: { km: first(l.content.km), en: first(l.content.en) }, done: done.includes(l.slug),
    to: { name: "lesson", id: l.slug, said: { ...l.title, icon: l.icon } },
  };
}

function Entries({ list }: { list: Entry[] }) {
  const { t, go } = useMini();
  return list.map((e, i) => (
    <Option key={`${e.to.name}-${e.to.id ?? ""}`} delay={60 + i * 40} icon={e.icon} title={t(e.title)} onClick={() => go(e.to)}
      text={e.to.name === "lesson" ? undefined : t(e.text)}
      badge={e.done ? <CheckCircle2 aria-label={t(S.done)} className="h-6 w-6 shrink-0 text-success" /> : undefined} />
  ));
}

export function Category({ id, said }: { id: "a" | "b" | "c"; said?: Screen["said"] }) {
  const { t, lessons, lessonsFailed, reload, done } = useMini();
  if (lessonsFailed) return <Failed text={t(S.error)} onRetry={reload} />;
  if (!lessons) return <Loading />;
  const of = (c: Lesson["category"]) => lessons.filter((l) => l.category === c).map((l) => lessonEntry(l, done));
  let list: Entry[];
  if (id === "a") {
    const [first, ...rest] = of("detection");
    list = [...(first ? [first] : []), service("map"), service("notify"), service("stats"), ...rest];
  } else if (id === "b") list = [...of("education"), service("quiz"), service("progress")];
  else list = [service("report"), service("reports"), ...of("reporting")];
  return (
    <div className="space-y-3">
      {said && <Said icon={said.icon}>{t(said)}</Said>}
      <Say>{t({ a: S.askA, b: S.askB, c: S.askC }[id])}</Say>
      <Entries list={list} />
      <AskBar />
    </div>
  );
}

export function Services({ said }: { said?: Screen["said"] }) {
  const { t, go, lessons } = useMini();
  const groups = [CATEGORIES.a, CATEGORIES.b, CATEGORIES.c];
  const names = ["chat", "map", "notify", "stats", "quiz", "progress", "report", "reports", "profile", "community", "settings", "privacy"] as const;
  return (
    <div className="space-y-3">
      {said && <Said icon={said.icon}>{t(said)}</Said>}
      <Say>{t(S.askD)}</Say>
      <div className="grid grid-cols-2 gap-3">
        {groups.map((c, i) => <Tile key={i} card={c} onClick={() => go({ name: (["a", "b", "c"] as const)[i], said: { ...c.title, icon: c.icon } })} />)}
        {lessons?.map((l) => <Tile key={l.slug} card={{ icon: l.icon, title: l.title, text: l.title }} onClick={() => go({ name: "lesson", id: l.slug, said: { ...l.title, icon: l.icon } })} />)}
        {names.map((n) => <Tile key={n} card={SERVICES[n]} onClick={() => go({ name: n })} />)}
      </div>
    </div>
  );
}

function Tile({ card, onClick }: { card: Card; onClick: () => void }) {
  const { t } = useMini();
  return (
    <button type="button" onClick={onClick} className="mini-card mini-in flex min-h-[116px] flex-col items-start justify-between gap-2 p-3.5 text-left transition-transform last:odd:col-span-2 hover:border-accent active:scale-[0.98]">
      <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-raised text-[22px]">{card.icon}</span>
      <span className="text-[15px] font-semibold leading-snug" style={{ lineHeight: "inherit" }}>{t(card.title)}</span>
    </button>
  );
}

export function Settings() {
  const { t, lang, setLang, theme, setTheme, go } = useMini();
  const [voice, setVoice] = useState(voiceOn);
  return (
    <div className="space-y-4">
      <Say>{t(S.settingsSay)}</Say>
      <section className="space-y-2">
        <h2 className="px-1 font-semibold">{t(S.language)}</h2>
        <Choice label={t(S.language)} value={lang} onChange={setLang} options={[{ value: "km", label: "ភាសាខ្មែរ" }, { value: "en", label: "English" }]} />
      </section>
      <section className="space-y-2">
        <h2 className="px-1 font-semibold">{t(S.theme)}</h2>
        <Choice label={t(S.theme)} value={theme} onChange={setTheme} options={[{ value: "auto", label: t(S.auto) }, { value: "light", label: t(S.light) }, { value: "dark", label: t(S.dark) }]} />
      </section>
      <section className="space-y-2">
        <h2 className="px-1 font-semibold">🔊 {t(S.voice)}</h2>
        <Choice label={t(S.voice)} value={voice ? "on" : "off"} onChange={(v) => { setVoiceOn(v === "on"); setVoice(v === "on"); }}
          options={[{ value: "on", label: t(S.on) }, { value: "off", label: t(S.off) }]} />
      </section>
      <Option icon="🔔" title={t(SERVICES.notify.title)} text={t(SERVICES.notify.text)} onClick={() => go({ name: "notify" })} />
      <Option icon="🔒" title={t(SERVICES.privacy.title)} text={t(SERVICES.privacy.text)} onClick={() => go({ name: "privacy" })} />
    </div>
  );
}

export function Community() {
  const { t, config } = useMini();
  const share = () => {
    const url = config?.bot_url ?? `${window.location.origin}/mini`;
    const link = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(t(S.shareText))}`;
    if (!tg() && navigator.share) navigator.share({ url, text: t(S.shareText) }).catch(() => undefined);
    else openUrl(link);
  };
  return (
    <div className="space-y-3">
      <Say mood="wave">{t(S.communitySay)}</Say>
      <section className="mini-card px-5 py-4">
        <h2 className="mb-2 text-[17px] font-semibold">{t(S.actions)}</h2>
        <ul className="space-y-2.5">
          {COMMUNITY.map((c) => <li key={c.en} className="flex gap-3"><span aria-hidden>🌱</span><span>{t(c)}</span></li>)}
        </ul>
      </section>
      <Button onClick={share}>{t(S.share)}</Button>
      {config?.channel_url && <Button kind="soft" onClick={() => openUrl(config.channel_url!)}>{t(S.channel)}</Button>}
      <Button kind="soft" onClick={() => openUrl(window.location.origin)}>{t(S.website)}</Button>
    </div>
  );
}
