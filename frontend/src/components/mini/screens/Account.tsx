"use client";

import { ImagePlus, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { mini, type NotifyPref, type Observation, type ObservationKind } from "@/lib/mini/api";
import { KINDS, PRIVACY, S, SERVICES, STATUSES } from "@/lib/mini/strings";
import { buzz, tap, tg } from "@/lib/mini/telegram";
import { cambodiaTime } from "@/lib/time";
import { errorLabel, useMini } from "../context";
import { Bar, Button, Choice, EmergencyCard, Failed, Loading, Mascot, NeedTelegram, Note, Option, Say, useLoad } from "../ui";
import { clearChat } from "./Chat";
import { districtName, PROVINCES, provinceName } from "./data";
import { Badges, QuizHistory } from "./Learn";

function ProvinceSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t, lang } = useMini();
  return (
    <label className="block space-y-1.5">
      <span className="px-1 font-medium">{t(S.province)}</span>
      <select className="mini-field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t(S.chooseProvince)}</option>
        {PROVINCES.map((p) => <option key={p.en} value={p.en}>{p[lang]}</option>)}
      </select>
    </label>
  );
}

// ---------------------------------------------------------------- notifications

export function Notify() {
  const { me, t, lang, config } = useMini();
  const { data, error, retry } = useLoad(() => (me ? mini.notifications() : Promise.resolve(null)), me ? "notify" : "guest");
  const [draft, setDraft] = useState<NotifyPref | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const [failed, setFailed] = useState<unknown>(null);
  if (!me) return <NeedTelegram />;
  if (error) return <Failed text={t(errorLabel(error))} onRetry={retry} />;
  if (!data) return <Loading />;
  const p = draft ?? (data.enabled ? data : { ...data, language: lang });
  const edit = (x: Partial<NotifyPref>) => { setDraft({ ...p, ...x }); setState("idle"); };
  const save = async () => {
    setState("busy");
    setFailed(null);
    try {
      const app = tg();
      // Telegram only lets a bot write to people who allowed it.
      if (p.enabled && app?.isVersionAtLeast("6.9") && app.requestWriteAccess) {
        const allowed = await new Promise<boolean>((ok) => app.requestWriteAccess!(ok));
        if (!allowed) { setState("idle"); return; }
      }
      setDraft(await mini.saveNotifications(p));
      buzz("success");
      setState("saved");
    } catch (e) {
      setFailed(e);
      setState("idle");
    }
  };
  return (
    <div className="space-y-4">
      <Say>{t(S.notifySay)}</Say>
      <label className="mini-card flex min-h-[60px] cursor-pointer items-center justify-between gap-3 px-4 py-3">
        <span className="font-semibold">🔔 {t(S.notifyOn)}</span>
        <input type="checkbox" role="switch" checked={p.enabled} onChange={(e) => { tap(); edit({ enabled: e.target.checked }); }} className="peer sr-only" />
        <span aria-hidden className="relative h-8 w-14 shrink-0 rounded-full bg-edge transition-colors after:absolute after:left-1 after:top-1 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-6 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--color-link)" />
      </label>
      {p.enabled && (
        <>
          <ProvinceSelect value={p.province ?? ""} onChange={(v) => edit({ province: v || null })} />
          <div className="space-y-1.5"><p className="px-1 font-medium">{t(S.notifyLang)}</p>
            <Choice label={t(S.notifyLang)} value={p.language} onChange={(v) => edit({ language: v })} options={[{ value: "km", label: "ភាសាខ្មែរ" }, { value: "en", label: "English" }]} /></div>
        </>
      )}
      <Note>{t(S.notifyInfo)}</Note>
      {config && !config.notifications_ready && <Note tone="warn">{t(S.notifyOff)}</Note>}
      {failed !== null && <Note tone="danger"><span role="alert">{t(errorLabel(failed))}</span></Note>}
      <Button onClick={save} disabled={state === "busy" || (p.enabled && !p.province)}>{state === "saved" ? `✓ ${t(S.saved)}` : t(S.save)}</Button>
    </div>
  );
}

// ---------------------------------------------------------------- observation, one question at a time

const MAX_PHOTO = 8 * 1024 * 1024;
/** Value for <input type="datetime-local"> in the phone's own time zone. */
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function Report() {
  const { me, setMe, t, lang, replace } = useMini();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<ObservationKind | null>(null);
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [place, setPlace] = useState("");
  const [when, setWhen] = useState(localNow);
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [gps, setGps] = useState<{ lat: number; lon: number } | null>(null);
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  if (!me) return <NeedTelegram />;
  if (sent) {
    return (
      <div className="space-y-4 text-center">
        <div className="flex justify-center pt-4"><Mascot size={160} mood="wave" glow /></div>
        <h1 className="text-[21px] font-bold">{t(S.sentTitle)}</h1>
        <p>{t(S.sentText)}</p>
        <Button onClick={() => replace({ name: "reports" })}>{t(SERVICES.reports.title)}</Button>
      </div>
    );
  }

  const next = (check: () => string | null) => {
    const p = check();
    setProblem(p);
    if (!p) setStep(step + 1);
  };
  const timeOk = () => {
    const ms = Date.parse(when);
    return !Number.isNaN(ms) && ms <= Date.now() + 60_000 && ms > Date.now() - 30 * 86_400_000;
  };
  const askGps = (on: boolean) => {
    setConsent(on);
    setGps(null);
    setProblem(null);
    if (!on) return;
    const fail = () => { setConsent(false); setProblem(t(S.gpsFail)); };
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      if (c.latitude < 9.5 || c.latitude > 15 || c.longitude < 102 || c.longitude > 108) fail();
      else setGps({ lat: c.latitude, lon: c.longitude });
    }, fail, { enableHighAccuracy: true, timeout: 15000 });
  };
  const send = async () => {
    setBusy(true);
    setProblem(null);
    const f = new FormData();
    const fields = { province, district, place, kind: kind!, description, observed_at: new Date(when).toISOString() };
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    if (consent && gps) {
      f.set("gps_consent", "true");
      f.set("latitude", String(gps.lat));
      f.set("longitude", String(gps.lon));
    }
    if (photo) f.set(photo.file.type.startsWith("video/") ? "video" : "photo", photo.file);
    try {
      await mini.sendObservation(f);
      buzz("success");
      setMe({ ...me, observations: me.observations + 1 });
      setSent(true);
    } catch (e) {
      buzz("error");
      setProblem(t(errorLabel(e)));
    } finally {
      setBusy(false);
    }
  };

  const districts = PROVINCES.find((p) => p.en === province)?.districts ?? [];
  const questions = [S.safeTitle, S.askKind, S.askWhere, S.askWhen, S.askExtra, S.askReview];
  return (
    <div className="space-y-4">
      <Bar value={step + 1} max={6} />
      <Say key={step}>{t(questions[step])}</Say>

      {step === 0 && <><Note tone="warn">{t(S.safeText)}</Note><EmergencyCard text={t(S.notEmergency)} /></>}
      {step === 1 && (Object.keys(KINDS) as ObservationKind[]).map((k) => (
        <Option key={k} icon={KINDS[k].icon} title={t(KINDS[k].label)} onClick={() => { setKind(k); setStep(2); }} />
      ))}
      {step === 2 && (
        <>
          <ProvinceSelect value={province} onChange={(v) => { setProvince(v); setDistrict(""); }} />
          <label className="block space-y-1.5"><span className="px-1 font-medium">{t(S.district)}</span>
            <select className="mini-field disabled:opacity-50" value={district} disabled={!province} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">{t(S.chooseDistrict)}</option>
              {districts.map((d) => <option key={d.en} value={d.en}>{d[lang]}</option>)}
            </select></label>
          <label className="block space-y-1.5"><span className="px-1 font-medium">{t(S.place)}</span>
            <input className="mini-field" value={place} maxLength={200} placeholder={t(S.placeHint)} onChange={(e) => setPlace(e.target.value)} /></label>
        </>
      )}
      {step === 3 && (
        <>
          <label className="block space-y-1.5"><span className="px-1 font-medium">{t(S.when)}</span>
            <input type="datetime-local" className="mini-field" value={when} max={localNow()} onChange={(e) => setWhen(e.target.value)} /></label>
          <label className="block space-y-1.5"><span className="px-1 font-medium">{t(S.describe)}</span>
            <textarea className="mini-field min-h-32" value={description} maxLength={1500} placeholder={t(S.describeHint)} onChange={(e) => setDescription(e.target.value)} /></label>
        </>
      )}
      {step === 4 && (
        <>
          {photo ? (
            <div className="mini-card space-y-3 p-3">
              {photo.file.type.startsWith("video/") ? (
                <video src={photo.url} controls className="max-h-60 w-full rounded-xl" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- local preview of the user's own file
                <img src={photo.url} alt="" className="max-h-60 w-full rounded-xl object-contain" />
              )}
              <Button kind="soft" onClick={() => setPhoto(null)}>{t(S.removePhoto)}</Button>
            </div>
          ) : (
            <label className="mini-card flex min-h-[72px] cursor-pointer items-center justify-center gap-3 border-dashed! px-4 font-semibold focus-within:outline-3 focus-within:outline-(--color-link)">
              <ImagePlus aria-hidden className="h-6 w-6 text-(--color-link)" /> {t(S.addPhoto)}
              <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" className="sr-only" onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const ok = /^(image\/(jpeg|png|webp)|video\/(mp4|quicktime))$/.test(file.type) && file.size <= MAX_PHOTO;
                setProblem(ok ? null : t(S.photoBad));
                if (ok) setPhoto({ file, url: URL.createObjectURL(file) });
              }} />
            </label>
          )}
          <p className="px-1 text-[14px] text-muted">{t(S.photoTip)}</p>
          <label className="mini-card flex cursor-pointer items-start gap-3 px-4 py-3.5">
            <input type="checkbox" checked={consent} onChange={(e) => askGps(e.target.checked)} className="mt-1 h-6 w-6 shrink-0 accent-(--color-link)" />
            <span><span className="font-medium">{t(S.gps)}</span>
              <span className="block text-[14px] text-muted">{t(S.gpsTip)}</span>
              {consent && <span className="mt-1 flex items-center gap-1.5 text-[14.5px] font-semibold text-(--color-link)"><MapPin aria-hidden className="h-4 w-4" />{t(gps ? S.gpsGot : S.loading)}</span>}</span>
          </label>
        </>
      )}
      {step === 5 && (
        <>
          <dl className="mini-card space-y-2.5 px-5 py-4">
            <p className="text-[17px] font-semibold">{kind && `${KINDS[kind].icon} ${t(KINDS[kind].label)}`}</p>
            <Row label={t(S.province)}>{provinceName(province, lang)}</Row>
            <Row label={t(S.district)}>{districtName(province, district, lang)}</Row>
            <Row label={t(S.place)}>{place}</Row>
            <Row label={t(S.when)}>{cambodiaTime(new Date(when).toISOString(), lang)}</Row>
            <Row label={t(S.describe)}>{description}</Row>
            {photo && <Row label={t(S.photo)}>✓</Row>}
            {consent && gps && <Row label="GPS">✓</Row>}
          </dl>
          <Note tone="warn">{t(S.notEmergency)} <b>118</b></Note>
        </>
      )}

      {problem && <Note tone="danger"><span role="alert">{problem}</span></Note>}
      {step !== 1 && (
        <div className="flex gap-3">
          {step > 0 && <Button kind="soft" className="flex-[0.6]" disabled={busy} onClick={() => { setProblem(null); setStep(step - 1); }}>{t(S.back)}</Button>}
          {step === 0 && <Button onClick={() => setStep(1)}>{t(S.iAmSafe)}</Button>}
          {step === 2 && <Button onClick={() => next(() => (province && district && place.trim().length >= 2 ? null : t(S.fillAll)))}>{t(S.next)}</Button>}
          {step === 3 && <Button onClick={() => next(() => (!timeOk() ? t(S.timeBad) : description.trim().length < 10 ? t(S.descShort) : null))}>{t(S.next)}</Button>}
          {step === 4 && <Button disabled={consent && !gps} onClick={() => next(() => null)}>{t(S.next)}</Button>}
          {step === 5 && <Button disabled={busy} onClick={send}>{t(busy ? S.sending : S.send)}</Button>}
        </div>
      )}
      {step === 1 && <Button kind="soft" onClick={() => setStep(0)}>{t(S.back)}</Button>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="text-[14px] text-muted">{label}</dt><dd className="break-words">{children}</dd></div>;
}

export function Reports() {
  const { me, t, go } = useMini();
  const { data, error, retry } = useLoad(() => (me ? mini.observations() : Promise.resolve([])), me ? "mine" : "guest");
  if (!me) return <NeedTelegram />;
  if (error) return <Failed text={t(errorLabel(error))} onRetry={retry} />;
  if (!data) return <Loading />;
  return (
    <div className="space-y-3">
      <Say>{t(data.length ? S.myReportsSay : S.noReports)}</Say>
      {data.map((o) => <ReportCard key={o.id} o={o} />)}
      <Button kind={data.length ? "soft" : "primary"} onClick={() => go({ name: "report" })}>📍 {t(SERVICES.report.title)}</Button>
    </div>
  );
}

const STATUS_LOOK = {
  unverified: "bg-warn-soft text-(--color-warn-text)", in_review: "bg-raised text-(--color-link)",
  reviewed: "bg-(--color-success-soft) text-(--color-success-text)", rejected: "bg-danger-soft text-(--color-danger-text)",
};

function ReportCard({ o }: { o: Observation }) {
  const { t, lang } = useMini();
  const [photo, setPhoto] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  const toggle = () => {
    setOpen(!open);
    if (!open && o.has_photo && !photo) mini.photo(o.id).then(setPhoto).catch(() => undefined);
  };
  return (
    <article className="mini-card overflow-hidden">
      <button type="button" aria-expanded={open} onClick={toggle} className="flex w-full items-start gap-3 px-4 py-3.5 text-left">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-raised text-[22px]">{KINDS[o.kind].icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t(KINDS[o.kind].label)} · {provinceName(o.province, lang)}</span>
          <span className="block text-[14px] text-muted">{cambodiaTime(o.created_at, lang)}</span>
          <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[13.5px] font-semibold ${STATUS_LOOK[o.status]}`}>{t(STATUSES[o.status])}</span>
        </span>
      </button>
      {open && (
        <dl className="space-y-2.5 border-t border-edge px-4 py-3.5">
          <Row label={t(S.district)}>{districtName(o.province, o.district, lang)}</Row>
          <Row label={t(S.place)}>{o.place}</Row>
          <Row label={t(S.when)}>{cambodiaTime(o.observed_at, lang)}</Row>
          <Row label={t(S.describe)}>{o.description}</Row>
          {o.latitude !== null && o.longitude !== null && <Row label={t(S.coords)}>{o.latitude.toFixed(5)}, {o.longitude.toFixed(5)}</Row>}
          {/* eslint-disable-next-line @next/next/no-img-element -- private photo, loaded with the user's identity */}
          {photo && <img src={photo} alt="" className="max-h-72 w-full rounded-xl object-contain" />}
          {o.admin_note && <Note><b>{t(S.teamNote)}:</b> {o.admin_note}</Note>}
        </dl>
      )}
    </article>
  );
}

// ---------------------------------------------------------------- profile + privacy

export function Profile() {
  const { me, t, lang, setLang, done, lessons, go } = useMini();
  if (!me) return <NeedTelegram />;
  return (
    <div className="space-y-3">
      <Say mood="wave">{t(S.profileSay)}</Say>
      <section className="mini-card flex items-center gap-4 px-5 py-4">
        {me.photo_url
          // eslint-disable-next-line @next/next/no-img-element -- Telegram's own profile photo address
          ? <img src={me.photo_url} alt="" referrerPolicy="no-referrer" className="h-16 w-16 rounded-full object-cover" />
          : <span aria-hidden className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-accent text-[26px] font-bold text-on-accent">{[...(me.name || "P")][0]}</span>}
        <div className="min-w-0"><p className="break-words text-[19px] font-bold">{me.name || t(S.guest)}</p><p className="text-[14px] text-muted">Telegram</p></div>
      </section>
      <section className="space-y-1.5"><h2 className="px-1 font-semibold">{t(S.language)}</h2>
        <Choice label={t(S.language)} value={lang} onChange={setLang} options={[{ value: "km", label: "ភាសាខ្មែរ" }, { value: "en", label: "English" }]} /></section>
      <Option icon="📚" title={t(SERVICES.progress.title)} text={`${done.length} / ${lessons?.length ?? "…"} ${t(S.lessonsDone)}`} onClick={() => go({ name: "progress" })} />
      <Option icon="📋" title={t(SERVICES.reports.title)} badge={<b className="text-[18px]">{me.observations}</b>} onClick={() => go({ name: "reports" })} />
      <Badges />
      <QuizHistory />
      <Option icon="🔒" title={t(SERVICES.privacy.title)} text={t(SERVICES.privacy.text)} onClick={() => go({ name: "privacy" })} />
    </div>
  );
}

export function Privacy() {
  const { me, setMe, t } = useMini();
  const [ask, setAsk] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "gone">("idle");
  const [failed, setFailed] = useState<unknown>(null);
  const remove = async () => {
    setState("busy");
    setFailed(null);
    try {
      await mini.deleteMe();
      clearChat();
      setMe({ ...me!, completed_lessons: [], quiz_results: [], observations: 0 });
      setState("gone");
      setAsk(false);
    } catch (e) {
      setFailed(e);
      setState("idle");
    }
  };
  return (
    <div className="space-y-3">
      <Say>{t(S.privacySay)}</Say>
      {PRIVACY.map((p) => (
        <section key={p.title.en} className="mini-card px-5 py-4">
          <h2 className="mb-2 text-[17px] font-semibold">{t(p.title)}</h2>
          <ul className="space-y-2">{p.items.map((i) => <li key={i.en} className="flex gap-3"><span aria-hidden className="mt-[0.62em] h-2 w-2 shrink-0 rounded-full bg-accent" />{t(i)}</li>)}</ul>
        </section>
      ))}
      {state === "gone" && <Note tone="good"><span role="status">{t(S.deleted)}</span></Note>}
      {failed !== null && <Note tone="danger"><span role="alert">{t(errorLabel(failed))}</span></Note>}
      {me && state !== "gone" && (ask ? (
        <section className="mini-card space-y-3 px-5 py-4">
          <p>{t(S.deleteWarn)}</p>
          <Button kind="danger" disabled={state === "busy"} onClick={remove}>{t(S.deleteYes)}</Button>
          <Button kind="soft" disabled={state === "busy"} onClick={() => setAsk(false)}>{t(S.cancel)}</Button>
        </section>
      ) : <Button kind="danger" onClick={() => setAsk(true)}>{t(S.deleteAsk)}</Button>)}
    </div>
  );
}
