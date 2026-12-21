"use client";

import { BookOpen, Camera, ClipboardCheck, GraduationCap, Plus, Smartphone, Trash2, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { miniAdmin, type MiniLessonForm, type MiniQuestionForm, type MiniQuestionRow, type MiniStats } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import type { Lesson, Observation, ObservationStatus } from "@/lib/mini/api";
import { KINDS, STATUSES } from "@/lib/mini/strings";
import { usePrefs } from "@/lib/prefs";
import type { BiLabel } from "@/lib/scoreLabels";
import { cambodiaTime } from "@/lib/time";
import { btn, BTN_DANGER, BTN_PRIMARY, INPUT, PageHeader } from "@/components/admin/PageHeader";
import { PhotoViewer } from "@/components/admin/PhotoViewer";
import { ReportAiCheck } from "@/components/admin/ReportAiCheck";
import { Card, Chip, EmptyState, Kpi, Segmented, useToast, type ChipVariant } from "@/components/admin/ui";

const T = {
  sub: { km: "ពិនិត្យការសង្កេត និងកែមេរៀន និងសំណួរសម្រាប់ Telegram Mini App", en: "Review observations and edit lessons and quiz questions for the Telegram Mini App" },
  observations: { km: "ការសង្កេត", en: "Observations" },
  lessons: { km: "មេរៀន", en: "Lessons" },
  quiz: { km: "សំណួរ", en: "Quiz" },
  users: { km: "អ្នកប្រើ", en: "Users" },
  active: { km: "សកម្មក្នុង ៧ ថ្ងៃ", en: "active in 7 days" },
  finished: { km: "មេរៀនបានបញ្ចប់", en: "Lessons finished" },
  average: { km: "ពិន្ទុមធ្យម", en: "Average quiz score" },
  taken: { km: "ដង", en: "quizzes taken" },
  toReview: { km: "រង់ចាំពិនិត្យ", en: "Waiting for review" },
  total: { km: "សរុប", en: "in total" },
  none: { km: "មិនទាន់មានការសង្កេតទេ", en: "No observations yet" },
  noneText: { km: "ការសង្កេតពី Mini App នឹងបង្ហាញនៅទីនេះ។", en: "Observations sent from the Mini App appear here." },
  private: { km: "ឯកជន៖ ការសង្កេតមិនក្លាយជាការប្រកាស ឬភ្លើងដែលបានបញ្ជាក់ទេ។ «បានពិនិត្យ» មិនមែនជាការបញ្ជាក់ផ្លូវការទេ។", en: "Private: an observation never becomes an alert or a confirmed fire. \"Reviewed\" is not an official confirmation." },
  note: { km: "សារទៅអ្នកផ្ញើ (មិនចាំបាច់)", en: "Note to the sender (optional)" },
  status: { km: "ស្ថានភាព", en: "Status" },
  save: { km: "រក្សាទុក", en: "Save" },
  saved: { km: "បានរក្សាទុក", en: "Saved" },
  remove: { km: "លុប", en: "Delete" },
  sure: { km: "លុបជាអចិន្ត្រៃយ៍?", en: "Delete permanently?" },
  cancel: { km: "បោះបង់", en: "Cancel" },
  photo: { km: "មើលរូបថត", en: "View photo" },
  seen: { km: "បានឃើញ", en: "Seen" },
  addLesson: { km: "បន្ថែមមេរៀន", en: "Add lesson" },
  addQuestion: { km: "បន្ថែមសំណួរ", en: "Add question" },
  edit: { km: "កែ", en: "Edit" },
  hidden: { km: "លាក់", en: "Hidden" },
  published: { km: "បង្ហាញដល់អ្នកប្រើ", en: "Visible to users" },
  order: { km: "លំដាប់", en: "Order" },
  short: { km: "ឈ្មោះខ្លី (a-z, 0-9, -)", en: "Short name (a-z, 0-9, -)" },
  icon: { km: "រូបតំណាង", en: "Icon (emoji)" },
  category: { km: "ប្រភេទ", en: "Category" },
  titleEn: { km: "ចំណងជើង (អង់គ្លេស)", en: "Title (English)" },
  titleKm: { km: "ចំណងជើង (ខ្មែរ)", en: "Title (Khmer)" },
  textEn: { km: "ខ្លឹមសារ (អង់គ្លេស)", en: "Text (English)" },
  textKm: { km: "ខ្លឹមសារ (ខ្មែរ)", en: "Text (Khmer)" },
  format: { km: "«## » ចាប់ផ្តើមទំព័រថ្មី «- » បញ្ជី «! » ប្រអប់ព្រមាន", en: "\"## \" starts a new page, \"- \" makes a list, \"! \" makes a warning box." },
  qEn: { km: "សំណួរ (អង់គ្លេស)", en: "Question (English)" },
  qKm: { km: "សំណួរ (ខ្មែរ)", en: "Question (Khmer)" },
  whyEn: { km: "ការពន្យល់ (អង់គ្លេស)", en: "Explanation (English)" },
  whyKm: { km: "ការពន្យល់ (ខ្មែរ)", en: "Explanation (Khmer)" },
  answer: { km: "ចម្លើយ", en: "Answer" },
  right: { km: "ចម្លើយត្រឹមត្រូវ", en: "Correct answer" },
  optional: { km: "មិនចាំបាច់", en: "optional" },
} satisfies Record<string, BiLabel>;

const CATEGORY: Record<Lesson["category"], BiLabel> = {
  detection: { km: "ការរកឃើញ", en: "Detection" }, education: { km: "ការអប់រំ", en: "Education" }, reporting: { km: "ការរាយការណ៍", en: "Reporting" },
};
const CHIP: Record<ObservationStatus, ChipVariant> = { unverified: "reviewing", in_review: "sent", reviewed: "team", rejected: "bad" };
type Tab = "observations" | "lessons" | "quiz";

export default function MiniAppAdmin() {
  const { t } = usePrefs();
  const [tab, setTab] = useState<Tab>("observations");
  const [stats, setStats] = useState<MiniStats | null>(null);
  const loadStats = useCallback(() => { miniAdmin.stats().then(setStats).catch(() => undefined); }, []);
  useEffect(loadStats, [loadStats]);
  return (
    <>
      <PageHeader icon={Smartphone} title={t(A.miniApp)} sub={t(T.sub)}>
        <Segmented<Tab> label={t(A.miniApp)} value={tab} onChange={setTab} options={[
          { value: "observations", label: t(T.observations), count: stats?.to_review },
          { value: "lessons", label: t(T.lessons) },
          { value: "quiz", label: t(T.quiz) },
        ]} />
      </PageHeader>
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={Users} loading={!stats} label={t(T.users)} value={stats?.users ?? 0} sub={`${stats?.active_7d ?? 0} ${t(T.active)}`} />
        <Kpi icon={BookOpen} loading={!stats} label={t(T.finished)} value={stats?.lessons_completed ?? 0} />
        <Kpi icon={GraduationCap} loading={!stats} label={t(T.average)} value={stats?.quiz_average == null ? "—" : `${stats.quiz_average}%`} sub={`${stats?.quizzes_taken ?? 0} ${t(T.taken)}`} />
        <Kpi icon={ClipboardCheck} loading={!stats} label={t(T.toReview)} value={stats?.to_review ?? 0} sub={`${stats?.observations ?? 0} ${t(T.total)}`} />
      </div>
      {tab === "observations" ? <Observations onChange={loadStats} /> : tab === "lessons" ? <Lessons /> : <Questions />}
    </>
  );
}

function useRows<R>(fetcher: () => Promise<R[]>) {
  const [rows, setRows] = useState<R[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetcher().then((r) => { setRows(r); setError(null); }).catch((e) => setError(String(e.message)));
  }, [fetcher]);
  useEffect(load, [load]);
  return { rows, error, setError, load };
}

const Alert = ({ text }: { text: string | null }) => text && <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{text}</p>;
const Skeleton = () => <div className="h-40 animate-pulse rounded-card border border-edge bg-panel" />;

/** Two-step delete, without a browser pop-up. */
function Remove({ onYes }: { onYes: () => void }) {
  const { t } = usePrefs();
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className={btn("danger", "sm")} onClick={() => setAsk(true)}><Trash2 aria-hidden className="h-4 w-4" /> {t(T.remove)}</button>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      {t(T.sure)}
      <button type="button" className={`${BTN_DANGER} min-h-8!`} onClick={onYes}>{t(T.remove)}</button>
      <button type="button" className={btn("default", "sm")} onClick={() => setAsk(false)}>{t(T.cancel)}</button>
    </span>
  );
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={`block ${wide ? "md:col-span-2" : ""}`}><span className="mb-1.5 block text-sm font-medium text-text">{label}</span>{children}</label>;
}

// ---------------------------------------------------------------- observations

function Observations({ onChange }: { onChange: () => void }) {
  const { t } = usePrefs();
  const { rows, error, setError, load } = useRows<Observation>(miniAdmin.observations);
  const [photo, setPhoto] = useState<string | null>(null);
  const refresh = () => { load(); onChange(); };
  return (
    <>
      <Alert text={error} />
      <p className="mb-4 text-sm text-muted">{t(T.private)}</p>
      {!rows ? (!error && <Skeleton />) : !rows.length ? (
        <Card><EmptyState icon={ClipboardCheck} title={t(T.none)} className="py-[72px]">{t(T.noneText)}</EmptyState></Card>
      ) : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {rows.map((o) => <li key={o.id}><ObservationCard o={o} onDone={refresh} onError={setError} onPhoto={setPhoto} /></li>)}
        </ul>
      )}
      {photo && <PhotoViewer src={photo} onClose={() => setPhoto(null)} />}
    </>
  );
}

function ObservationCard({ o, onDone, onError, onPhoto }: { o: Observation; onDone: () => void; onError: (e: string) => void; onPhoto: (src: string) => void }) {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const [status, setStatus] = useState<ObservationStatus>(o.status);
  const [note, setNote] = useState(o.admin_note ?? "");
  const save = () => miniAdmin.review(o.id, status, note).then(() => { toast(t(T.saved)); onDone(); }).catch((e) => onError(String(e.message)));
  return (
    <Card as="article" className="flex h-full flex-col gap-3 p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden className="text-2xl">{KINDS[o.kind].icon}</span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-text">{t(KINDS[o.kind].label)} <span className="num font-normal text-muted">#{o.id}</span></p>
          <p className="text-sm text-muted">{o.place}, {o.district}, {o.province}</p>
        </div>
        <Chip variant={CHIP[o.status]}>{t(STATUSES[o.status])}</Chip>
      </div>
      <p className="break-words rounded-lg bg-raised/50 px-3 py-2 text-sm text-text">{o.description}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
        <span>{o.user_name || "Telegram"}</span>
        <span>{t(T.seen)}: {cambodiaTime(o.observed_at, lang)}</span>
        {o.latitude !== null && o.longitude !== null && <span className="num">GPS {o.latitude.toFixed(5)}, {o.longitude.toFixed(5)}</span>}
        {o.has_photo && <button type="button" className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 font-medium text-accent" onClick={() => onPhoto(miniAdmin.photoUrl(o.id))}><Camera aria-hidden className="h-4 w-4" /> {t(T.photo)}</button>}
        {o.source === "bot" && <span className="rounded-full bg-raised px-2 py-0.5">Telegram bot</span>}
      </div>
      {o.has_video && (
        <video src={miniAdmin.videoUrl(o.id)} controls preload="metadata" className="max-h-64 w-full rounded-lg border border-edge bg-bg" />
      )}
      <ReportAiCheck o={o} onDone={onDone} onError={onError} />
      <div className="mt-auto grid gap-3 border-t border-edge pt-4 sm:grid-cols-2">
        <Field label={t(T.status)}><select className={INPUT} value={status} onChange={(e) => setStatus(e.target.value as ObservationStatus)}>{(Object.keys(STATUSES) as ObservationStatus[]).map((s) => <option key={s} value={s}>{t(STATUSES[s])}</option>)}</select></Field>
        <Field label={t(T.note)}><input className={INPUT} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={BTN_PRIMARY} onClick={save}>{t(T.save)}</button>
        <Remove onYes={() => miniAdmin.removeObservation(o.id).then(onDone).catch((e) => onError(String(e.message)))} />
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- lessons

const NEW_LESSON: MiniLessonForm = { slug: "", category: "education", icon: "📘", title_en: "", title_km: "", content_en: "", content_km: "", sort: 100, published: true };

function Lessons() {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const { rows, error, setError, load } = useRows<Lesson>(miniAdmin.lessons);
  const [edit, setEdit] = useState<{ id: number | null; f: MiniLessonForm } | null>(null);
  const set = (x: Partial<MiniLessonForm>) => setEdit((e) => e && { ...e, f: { ...e.f, ...x } });
  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (edit) miniAdmin.saveLesson(edit.id, edit.f).then(() => { toast(t(T.saved)); setEdit(null); load(); }).catch((e) => setError(String(e.message)));
  };
  if (edit) {
    const f = edit.f;
    return (
      <Card className="p-5 md:p-6">
        <Alert text={error} />
        <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
          <Field label={t(T.titleKm)}><input required lang="km" className={INPUT} value={f.title_km} onChange={(e) => set({ title_km: e.target.value })} /></Field>
          <Field label={t(T.titleEn)}><input required lang="en" className={INPUT} value={f.title_en} onChange={(e) => set({ title_en: e.target.value })} /></Field>
          <Field label={t(T.short)}><input required pattern="[a-z0-9][a-z0-9\-]+" className={INPUT} value={f.slug} onChange={(e) => set({ slug: e.target.value })} /></Field>
          <Field label={t(T.category)}><select className={INPUT} value={f.category} onChange={(e) => set({ category: e.target.value as Lesson["category"] })}>{(Object.keys(CATEGORY) as Lesson["category"][]).map((c) => <option key={c} value={c}>{t(CATEGORY[c])}</option>)}</select></Field>
          <Field label={t(T.icon)}><input required maxLength={16} className={INPUT} value={f.icon} onChange={(e) => set({ icon: e.target.value })} /></Field>
          <Field label={t(T.order)}><input type="number" min={0} max={10000} className={INPUT} value={f.sort} onChange={(e) => set({ sort: Number(e.target.value) })} /></Field>
          <p className="text-sm text-muted md:col-span-2">{t(T.format)}</p>
          <Field label={t(T.textKm)}><textarea required lang="km" rows={18} className={`${INPUT} py-2.5 leading-relaxed`} value={f.content_km} onChange={(e) => set({ content_km: e.target.value })} /></Field>
          <Field label={t(T.textEn)}><textarea required lang="en" rows={18} className={`${INPUT} py-2.5 leading-relaxed`} value={f.content_en} onChange={(e) => set({ content_en: e.target.value })} /></Field>
          <FormEnd published={f.published} onPublished={(published) => set({ published })} onCancel={() => { setEdit(null); setError(null); }} />
        </form>
      </Card>
    );
  }
  return (
    <>
      <Alert text={error} />
      <button type="button" className={`${BTN_PRIMARY} mb-4`} onClick={() => setEdit({ id: null, f: NEW_LESSON })}><Plus aria-hidden className="h-4 w-4" /> {t(T.addLesson)}</button>
      {!rows ? (!error && <Skeleton />) : (
        <Card><ul className="divide-y divide-edge">
          {rows.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <span aria-hidden className="text-2xl">{l.icon}</span>
              <span className="min-w-40 flex-1"><b className="block font-semibold text-text">{l.title[lang]}</b><span className="text-sm text-muted">{t(CATEGORY[l.category])}</span></span>
              {!l.published && <Chip>{t(T.hidden)}</Chip>}
              <button type="button" className={btn("outline", "sm")} onClick={() => setEdit({ id: l.id, f: { slug: l.slug, category: l.category, icon: l.icon, title_en: l.title.en, title_km: l.title.km, content_en: l.content.en, content_km: l.content.km, sort: l.sort, published: l.published } })}>{t(T.edit)}</button>
              <Remove onYes={() => miniAdmin.removeLesson(l.id).then(load).catch((e) => setError(String(e.message)))} />
            </li>
          ))}
        </ul></Card>
      )}
    </>
  );
}

function FormEnd({ published, onPublished, onCancel }: { published: boolean; onPublished: (v: boolean) => void; onCancel: () => void }) {
  const { t } = usePrefs();
  return (
    <div className="flex flex-wrap items-center gap-3 md:col-span-2">
      <label className="mr-auto flex min-h-10 items-center gap-2.5 text-sm font-medium text-text"><input type="checkbox" className="h-5 w-5 accent-accent" checked={published} onChange={(e) => onPublished(e.target.checked)} /> {t(T.published)}</label>
      <button type="button" className={btn()} onClick={onCancel}>{t(T.cancel)}</button>
      <button type="submit" className={BTN_PRIMARY}>{t(T.save)}</button>
    </div>
  );
}

// ---------------------------------------------------------------- quiz

const NEW_QUESTION: MiniQuestionForm = { question_en: "", question_km: "", options_en: ["", "", "", ""], options_km: ["", "", "", ""], correct_index: 0, explanation_en: "", explanation_km: "", sort: 100, published: true };
const four = (o: string[]) => [...o, "", "", "", ""].slice(0, 4);

function Questions() {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const { rows, error, setError, load } = useRows<MiniQuestionRow>(miniAdmin.questions);
  const [edit, setEdit] = useState<{ id: number | null; f: MiniQuestionForm } | null>(null);
  const set = (x: Partial<MiniQuestionForm>) => setEdit((e) => e && { ...e, f: { ...e.f, ...x } });
  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!edit) return;
    const n = edit.f.options_en[3].trim() || edit.f.options_km[3].trim() ? 4 : 3; // the fourth answer is optional
    const f = { ...edit.f, options_en: edit.f.options_en.slice(0, n), options_km: edit.f.options_km.slice(0, n) };
    miniAdmin.saveQuestion(edit.id, f).then(() => { toast(t(T.saved)); setEdit(null); load(); }).catch((e) => setError(String(e.message)));
  };
  if (edit) {
    const f = edit.f;
    const option = (key: "options_en" | "options_km", i: number, v: string) => set({ [key]: f[key].map((o, k) => (k === i ? v : o)) });
    return (
      <Card className="p-5 md:p-6">
        <Alert text={error} />
        <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
          <Field label={t(T.qKm)}><textarea required lang="km" maxLength={400} rows={2} className={`${INPUT} py-2.5`} value={f.question_km} onChange={(e) => set({ question_km: e.target.value })} /></Field>
          <Field label={t(T.qEn)}><textarea required lang="en" maxLength={400} rows={2} className={`${INPUT} py-2.5`} value={f.question_en} onChange={(e) => set({ question_en: e.target.value })} /></Field>
          {[0, 1, 2, 3].map((i) => (
            <fieldset key={i} className="grid gap-3 rounded-xl border border-edge p-3 md:col-span-2 md:grid-cols-[auto_1fr_1fr] md:items-center">
              <legend className="px-1 text-sm font-medium text-muted">{t(T.answer)} {i + 1}{i === 3 && ` (${t(T.optional)})`}</legend>
              <label className="flex items-center gap-2 text-sm"><input type="radio" name="correct" className="h-5 w-5 accent-accent" checked={f.correct_index === i} onChange={() => set({ correct_index: i })} /> {t(T.right)}</label>
              <input aria-label={`${t(T.answer)} ${i + 1} km`} placeholder="ខ្មែរ" lang="km" required={i < 3} maxLength={200} className={INPUT} value={f.options_km[i]} onChange={(e) => option("options_km", i, e.target.value)} />
              <input aria-label={`${t(T.answer)} ${i + 1} en`} placeholder="English" lang="en" required={i < 3} maxLength={200} className={INPUT} value={f.options_en[i]} onChange={(e) => option("options_en", i, e.target.value)} />
            </fieldset>
          ))}
          <Field label={t(T.whyKm)}><textarea required lang="km" maxLength={600} rows={3} className={`${INPUT} py-2.5`} value={f.explanation_km} onChange={(e) => set({ explanation_km: e.target.value })} /></Field>
          <Field label={t(T.whyEn)}><textarea required lang="en" maxLength={600} rows={3} className={`${INPUT} py-2.5`} value={f.explanation_en} onChange={(e) => set({ explanation_en: e.target.value })} /></Field>
          <Field label={t(T.order)}><input type="number" min={0} max={10000} className={INPUT} value={f.sort} onChange={(e) => set({ sort: Number(e.target.value) })} /></Field>
          <FormEnd published={f.published} onPublished={(published) => set({ published })} onCancel={() => { setEdit(null); setError(null); }} />
        </form>
      </Card>
    );
  }
  return (
    <>
      <Alert text={error} />
      <button type="button" className={`${BTN_PRIMARY} mb-4`} onClick={() => setEdit({ id: null, f: NEW_QUESTION })}><Plus aria-hidden className="h-4 w-4" /> {t(T.addQuestion)}</button>
      {!rows ? (!error && <Skeleton />) : (
        <Card><ol className="divide-y divide-edge">
          {rows.map((q, i) => {
            const { id, ...f } = q;
            return (
              <li key={id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <span className="num w-6 text-muted">{i + 1}</span>
                <span className="min-w-48 flex-1"><b className="block font-semibold text-text">{lang === "km" ? q.question_km : q.question_en}</b>
                  <span className="text-sm text-muted">✓ {(lang === "km" ? q.options_km : q.options_en)[q.correct_index]}</span></span>
                {!q.published && <Chip>{t(T.hidden)}</Chip>}
                <button type="button" className={btn("outline", "sm")} onClick={() => setEdit({ id, f: { ...f, options_en: four(f.options_en), options_km: four(f.options_km) } })}>{t(T.edit)}</button>
                <Remove onYes={() => miniAdmin.removeQuestion(id).then(load).catch((e) => setError(String(e.message)))} />
              </li>
            );
          })}
        </ol></Card>
      )}
    </>
  );
}
