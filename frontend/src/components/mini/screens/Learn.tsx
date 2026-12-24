"use client";

import { Check, X } from "lucide-react";
import { useMemo, useState } from "react";
import { fetchDetections, fetchSummary } from "@/lib/api";
import { mini, type QuizCheck } from "@/lib/mini/api";
import { BADGES, S, SERVICES } from "@/lib/mini/strings";
import { buzz } from "@/lib/mini/telegram";
import { cambodiaTime } from "@/lib/time";
import { errorLabel, useMini, type Screen } from "../context";
import { chimeUrl } from "@/lib/mini/chime";
import { say } from "@/lib/mini/voice";
import { AskBar, Bar, Button, Celebrate, Confetti, Failed, Loading, Mascot, Note, Option, Said, Say, Speak, useLoad, Voice } from "../ui";
import { DataState, placeLabel } from "./data";

/** "## Heading" starts a new step; "- " bullets; "! " warning; other lines are paragraphs. */
function parse(text: string): { title: string | null; lines: string[] }[] {
  const steps: { title: string | null; lines: string[] }[] = [{ title: null, lines: [] }];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("## ")) steps.push({ title: line.slice(3), lines: [] });
    else steps[steps.length - 1].lines.push(line);
  }
  const full = steps.filter((s) => s.title || s.lines.length);
  // A short introduction is shown together with the first topic, not alone on a screen.
  if (full.length > 1 && !full[0].title && full[0].lines.length <= 2) {
    full.splice(0, 2, { title: null, lines: [...full[0].lines, `## ${full[1].title}`, ...full[1].lines] });
  }
  return full;
}

function Lines({ lines }: { lines: string[] }) {
  return (
    <div className="space-y-3 text-[16.5px]">
      {lines.map((l, i) =>
        l.startsWith("## ") ? (
          <h2 key={i} className="pt-1 text-[18px] font-semibold">{l.slice(3)}</h2>
        ) : l.startsWith("- ") ? (
          <p key={i} className="flex gap-3"><span aria-hidden className="mt-[0.62em] h-2 w-2 shrink-0 rounded-full bg-accent" /><span>{l.slice(2)}</span></p>
        ) : l.startsWith("! ") ? (
          <Note key={i} tone="warn">{l.slice(2)}</Note>
        ) : <p key={i}>{l}</p>,
      )}
    </div>
  );
}

export function LessonScreen({ slug, said }: { slug: string; said?: Screen["said"] }) {
  const { t, lang, lessons, lessonsFailed, reload, finishLesson, done, go, replace } = useMini();
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const lesson = lessons?.find((l) => l.slug === slug);
  const steps = useMemo(() => (lesson ? parse(lesson.content[lang]) : []), [lesson, lang]);

  if (lessonsFailed) return <Failed text={t(S.error)} onRetry={reload} />;
  if (!lessons) return <Loading />;
  if (!lesson || !steps.length) return <Failed text={t(S.error)} onRetry={reload} />;

  const at = Math.min(step, steps.length - 1);
  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      await finishLesson(slug);
      buzz("success");
      setFinished(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (finished) {
    const next = lessons.find((l) => l.slug !== slug && !done.includes(l.slug));
    return (
      <div className="space-y-3 text-center">
        <div className="flex justify-center pt-4"><Mascot size={160} mood="cheer" glow /></div>
        <Voice lines={[{ text: `${t(S.lessonDone)} ${t(S.whatNext)}`, lang }]} />
        <h1 className="text-[21px] font-bold">{t(S.lessonDone)}</h1>
        <p className="text-muted">{t(S.whatNext)}</p>
        <div className="space-y-3 pt-1">
          {next && <Option icon={next.icon} title={t(next.title)} text={t(S.nextLesson)} onClick={() => replace({ name: "lesson", id: next.slug, said: { ...next.title, icon: next.icon } })} />}
          <Option icon="🏆" title={t(SERVICES.quiz.title)} text={t(SERVICES.quiz.text)} onClick={() => replace({ name: "quiz" })} />
          <AskBar />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Bar value={at + 1} max={steps.length} />
      {said && at === 0 && <Said icon={said.icon}>{t(said)}</Said>}
      <Say voice={[at === 0 ? `${t(lesson.title)}. ${t(S.letsLearn)}` : steps[at].title, ...steps[at].lines.map((l) => l.replace(/^(## |- |! )/, ""))].join(" ")}>{at === 0 ? <>{lesson.icon} {t(lesson.title)}<span className="block text-[15px] font-normal text-muted">{t(S.letsLearn)}</span></> : steps[at].title}</Say>
      <article key={at} className="mini-card mini-in px-5 py-5">
        {at === 0 && steps[0].title && <h2 className="mb-2 text-[18px] font-semibold">{steps[0].title}</h2>}
        <Lines lines={steps[at].lines} />
      </article>
      {slug === "satellite-detection" && at === steps.length - 1 && <LatestHotspots onMap={() => go({ name: "map" })} />}
      {error !== null && <Note tone="danger"><span role="alert">{t(errorLabel(error))}</span></Note>}
      <div className="flex gap-3 pt-1">
        {at > 0 && <Button kind="soft" className="flex-[0.6]" onClick={() => setStep(at - 1)}>{t(S.back)}</Button>}
        {at < steps.length - 1
          ? <Button onClick={() => setStep(at + 1)}>{t(S.next)}</Button>
          : <Button onClick={finish} disabled={busy}>{t(S.finish)}</Button>}
      </div>
    </div>
  );
}

/** Five newest real detections, with time and source. */
function LatestHotspots({ onMap }: { onMap: () => void }) {
  const { t, lang } = useMini();
  const { data, error, retry } = useLoad(() => Promise.all([fetchDetections({ hours: 72 }), fetchSummary({ hours: 24 })]), "latest");
  if (error) return <Failed text={t(errorLabel(error))} onRetry={retry} />;
  if (!data) return null;
  const rows = data[0].features.map((f) => f.properties).sort((a, b) => b.time_utc.localeCompare(a.time_utc)).slice(0, 5);
  return (
    <section className="mini-card px-5 py-4">
      <h2 className="text-[17px] font-semibold">{t(S.latestHotspots)}</h2>
      <DataState lastImport={data[0].last_import_finished_at} stale={data[0].stale} />
      {data[0].last_import_finished_at && (rows.length ? (
        <ul className="my-2 divide-y divide-edge">
          {rows.map((r) => (
            <li key={r.id} className="py-2">
              <p className="font-medium">{placeLabel(r, lang)}</p>
              <p className="text-[14px] text-muted">{cambodiaTime(r.time_utc, lang)} · {r.satellite_label} · {r.frp.toFixed(1)} MW</p>
            </li>
          ))}
        </ul>
      ) : <p className="my-2 text-[15px]">{t(S.noHotspots)}</p>)}
      <p className="text-[13.5px] text-muted">{t(S.notConfirmed)}. {t(S.source)}</p>
      <Button kind="soft" className="mt-3" onClick={onMap}>🗺️ {t(S.seeMap)}</Button>
    </section>
  );
}

export function Quiz() {
  const { t, lang, me, setMe, go } = useMini();
  const { data: questions, error: loadError, retry } = useLoad(mini.quiz, "quiz");
  const [at, setAt] = useState(-1); // -1 = introduction
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<QuizCheck | null>(null);
  const [final, setFinal] = useState<{ score: number; total: number; saved: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (loadError) return <Failed text={t(errorLabel(loadError))} onRetry={retry} />;
  if (!questions) return <Loading />;
  if (!questions.length) return <Failed text={t(S.error)} onRetry={retry} />;

  const restart = () => {
    setAnswers({});
    setResult(null);
    setFinal(null);
    setError(null);
    setAt(0);
  };

  if (final) {
    const ratio = final.score / final.total;
    return (
      <div className="space-y-4 text-center">
        <Confetti />
        <div className="flex justify-center pt-4"><Mascot size={170} mood="cheer" glow /></div>
        <Voice lines={[{ text: `${t(S.quizDone)} ${t(S.score)} ${final.score} / ${final.total}. ${t(ratio === 1 ? S.perfect : ratio >= 0.6 ? S.good : S.learnMore)}`, lang }]} />
        <h1 className="text-[21px] font-bold">{t(S.quizDone)}</h1>
        <div className="mini-card mx-auto w-fit px-10 py-4">
          <p className="text-muted">{t(S.score)}</p>
          <p className="text-[44px] font-bold leading-tight">{final.score}<span className="text-[24px] text-muted"> / {final.total}</span></p>
        </div>
        <p className="text-[17px]">{t(ratio === 1 ? S.perfect : ratio >= 0.6 ? S.good : S.learnMore)}</p>
        {!final.saved && <Note>{t(S.guestScore)}</Note>}
        <Button onClick={restart}>{t(S.again)}</Button>
        <Button kind="soft" onClick={() => go({ name: "progress" })}>{t(SERVICES.progress.title)}</Button>
      </div>
    );
  }
  if (at < 0) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-5 pb-8 text-center">
        <Mascot size={180} mood="wave" glow />
        <h1 className="text-[22px] font-bold">🏆 {t(SERVICES.quiz.title)}</h1>
        <Voice lines={[{ text: `${t(SERVICES.quiz.title)}. ${t(S.quizIntro)}`, lang }]} />
        <p className="text-[17px]">{t(S.quizIntro)}</p>
        <Button onClick={() => setAt(0)}>{t(S.quizStart)}</Button>
      </div>
    );
  }

  const q = questions[at];
  const chosen = answers[q.id];
  const choose = async (i: number) => {
    if (busy || result) return;
    setBusy(true);
    setError(null);
    setAnswers({ ...answers, [q.id]: i });
    try {
      const r = await mini.check(q.id, i);
      buzz(r.correct ? "success" : "error");
      setResult(r);
      void say([...(r.correct ? [chimeUrl()] : []), { text: t(r.correct ? S.correct : S.wrong), lang }, mini.quizAudioUrl(q.id, lang, "answer")]);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const next = async () => {
    if (at < questions.length - 1) {
      setResult(null);
      setAt(at + 1);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setFinal(await mini.submitQuiz(answers));
      if (me) mini.me().then(setMe).catch(() => undefined);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {result?.correct && <Celebrate key={`win-${q.id}`} />}
      <div>
        <p className="text-[14px] font-medium text-muted">{t(S.question)} {at + 1} / {questions.length}</p>
        <Bar value={at + (result ? 1 : 0)} max={questions.length} />
      </div>
      <Say key={q.id} mood={result ? (result.correct ? "cheer" : "idle") : "idle"} audio={mini.quizAudioUrl(q.id, lang, "question")}>{t(q.question)}</Say>
      <div className="-mt-1 flex justify-end"><Speak src={mini.quizAudioUrl(q.id, lang, "question")} /></div>
      <div className="space-y-2.5">
        {q.options[lang].map((o, i) => {
          const right = result?.correct_index === i;
          const wrong = result && !result.correct && chosen === i;
          return (
            <button
              key={i}
              type="button"
              disabled={Boolean(result) || busy}
              onClick={() => choose(i)}
              className={`mini-card flex min-h-[60px] w-full items-center gap-3 border-[1.5px]! px-4 py-3 text-left text-[16px] font-medium transition-transform active:scale-[0.99] ${
                right ? "border-success! bg-(--color-success-soft)!" : wrong ? "border-danger! bg-danger-soft!" : result ? "opacity-60" : "hover:border-accent"
              }`}
            >
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-raised font-bold">
                {right ? <Check className="h-5 w-5 text-success" /> : wrong ? <X className="h-5 w-5 text-danger" /> : lang === "km" ? "កខគឃ"[i] : "ABCD"[i]}
              </span>
              {o}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="space-y-3">
        {result && (
          <Note tone={result.correct ? "good" : "warn"}>
            <p className="text-[16px] font-semibold">{t(result.correct ? S.correct : S.wrong)}</p>
            <p className="text-[15px]">{t(result.explanation)}</p>
            <Speak className="mt-2" src={mini.quizAudioUrl(q.id, lang, "answer")} />
          </Note>
        )}
        {error !== null && <Note tone="danger">{t(errorLabel(error))}</Note>}
        {result && <Button onClick={next} disabled={busy}>{t(at < questions.length - 1 ? S.nextQ : S.seeScore)}</Button>}
      </div>
    </div>
  );
}

export function useBadges() {
  const { lessons, done, me } = useMini();
  const results = me?.quiz_results ?? [];
  return {
    first: done.length > 0,
    all: Boolean(lessons?.length) && lessons!.every((l) => done.includes(l.slug)),
    quiz: results.length > 0,
    perfect: results.some((r) => r.score === r.total),
  };
}

export function Badges() {
  const { t } = useMini();
  const have = useBadges();
  return (
    <section className="mini-card px-4 py-4">
      <h2 className="mb-3 px-1 text-[17px] font-semibold">{t(S.achievements)}</h2>
      <ul className="grid grid-cols-4 gap-2 text-center">
        {(Object.keys(BADGES) as (keyof typeof BADGES)[]).map((k) => (
          <li key={k} className={have[k] ? "" : "opacity-45 grayscale"}>
            <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-raised text-[26px]">{BADGES[k].icon}</span>
            <span className="mt-1.5 block text-[13px] leading-snug" style={{ lineHeight: 1.5 }}>{t(BADGES[k].label)}</span>
            {have[k] && <span className="sr-only">{t(S.done)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function QuizHistory() {
  const { t, lang, me } = useMini();
  if (!me) return null;
  return (
    <section className="mini-card px-5 py-4">
      <h2 className="mb-1 text-[17px] font-semibold">{t(S.quizHistory)}</h2>
      {me.quiz_results.length ? (
        <ul className="divide-y divide-edge">
          {me.quiz_results.slice(0, 5).map((r) => (
            <li key={r.completed_at} className="flex justify-between py-2"><span className="text-muted">{cambodiaTime(r.completed_at, lang)}</span><b>{r.score} / {r.total}</b></li>
          ))}
        </ul>
      ) : <p className="text-muted">{t(S.noQuiz)}</p>}
    </section>
  );
}

export function Progress() {
  const { t, me, lessons, lessonsFailed, reload, done, go } = useMini();
  if (lessonsFailed) return <Failed text={t(S.error)} onRetry={reload} />;
  if (!lessons) return <Loading />;
  const n = lessons.filter((l) => done.includes(l.slug)).length;
  const pct = lessons.length ? Math.round((n / lessons.length) * 100) : 0;
  return (
    <div className="space-y-3">
      <Say mood={pct === 100 ? "cheer" : "idle"}>{t(S.progressSay)}</Say>
      <section className="mini-card px-5 py-4">
        <p className="text-[34px] font-bold leading-tight">{pct}%</p>
        <p className="text-muted">{n} / {lessons.length} {t(S.lessonsDone)}</p>
        <Bar value={n} max={Math.max(1, lessons.length)} />
      </section>
      {!me && <Note>{t(S.guestProgress)}</Note>}
      <Badges />
      <QuizHistory />
      {lessons.map((l) => (
        <Option key={l.slug} icon={l.icon} title={t(l.title)} onClick={() => go({ name: "lesson", id: l.slug })}
          badge={done.includes(l.slug) ? <Check aria-label={t(S.done)} className="h-6 w-6 shrink-0 text-success" /> : undefined} />
      ))}
    </div>
  );
}
