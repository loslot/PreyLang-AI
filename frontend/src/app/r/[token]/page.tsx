"use client";

// Ranger page: light theme for sunlight, no map, no animation library, small bundle for cheap phones.
import { num } from "@/lib/format";
import { use, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { VoiceNote } from "@/components/ranger/VoiceNote";
import { Logo } from "@/components/ui/TopBar";
import { ArrowUp, Camera, CircleCheck, CircleSlash, Clock3, Droplets, Flame, Loader2, MapPin, Navigation, Send, Sprout, TreePine, Wind, type LucideIcon } from "lucide-react";
import { fetchRanger, sendRangerReport, type Detection, type RangerIncident } from "@/lib/api";

const MAP_PADDING = { top: 40, bottom: 40, left: 40, right: 40 };

/** When the fire was seen, as UTC (local_time is Cambodia time, "YYYY-MM-DD HH:MM"); sets the dot's age colour. */
function seenUtc(inc: RangerIncident): string {
  const t = Date.parse(`${(inc.local_time ?? `${inc.incident_date} 12:00`).replace(" ", "T")}:00+07:00`);
  return new Date(Number.isNaN(t) ? Date.now() : t).toISOString();
}

// Same map as the dashboard, centred on this fire.
const FireMap = dynamic(() => import("@/components/map/FireMap"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-raised" />,
});
import { usePrefs, type Lang } from "@/lib/prefs";

const T = {
  title: { km: "ការប្រកាសភ្លើង", en: "Fire alert" },
  loading: { km: "កំពុងផ្ទុក…", en: "Loading…" },
  notFound: { km: "រកមិនឃើញតំណនេះទេ។", en: "This link was not found." },
  offline: { km: "មិនអាចភ្ជាប់បានទេ។ សូមព្យាយាមម្តងទៀត។", en: "Cannot connect. Please try again." },
  area: { km: "តំបន់", en: "Area" },
  outside: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  seen: { km: "ពេលរកឃើញ (ម៉ោងកម្ពុជា)", en: "Seen at (Cambodia time)" },
  detections: { km: "ចំណុចរកឃើញ", en: "Detections" },
  chance: { km: "ឱកាសភ្លើងថ្ងៃស្អែក", en: "Chance of fire tomorrow" },
  noScore: { km: "គ្មានពិន្ទុ", en: "No score" },
  wind: { km: "ខ្យល់បក់ទៅ", en: "Wind blows toward" },
  windNote: { km: "ខ្យល់ មិនមែនការរីករាលដាលភ្លើងទេ", en: "Wind, not fire spread" },
  noWind: { km: "គ្មានទិន្នន័យខ្យល់", en: "No wind data" },
  location: { km: "ទីតាំង", en: "Location" },
  openMaps: { km: "បើកក្នុងកម្មវិធីផែនទី", en: "Open in maps app" },
  report: { km: "រាយការណ៍ពីកន្លែងកើតហេតុ", en: "Report from the field" },
  what: { km: "តើអ្នកឃើញអ្វី?", en: "What did you find?" },
  note: { km: "កំណត់ចំណាំ (ស្រេចចិត្ត)", en: "Note (optional)" },
  name: { km: "ឈ្មោះរបស់អ្នក", en: "Your name" },
  pickKind: { km: "សូមជ្រើសរើសអ្វីដែលអ្នកឃើញ", en: "Please choose what you found" },
  needName: { km: "សូមបញ្ចូលឈ្មោះរបស់អ្នក", en: "Please enter your name" },
  badPhoto: { km: "សូមជ្រើសរូបថត ឬវីដេអូ MP4 មិនលើស 8 MB", en: "Choose a photo or MP4 video, 8 MB max" },
  required: { km: "ត្រូវតែបំពេញ", en: "Required" },
  photo: { km: "រូបថត ឬវីដេអូ (ស្រេចចិត្ត)", en: "Photo or video (optional)" },
  photoNote: { km: "រូបថតនឹងលុបព័ត៌មាន GPS។ Gemini ជួយពិនិត្យបឋម ប៉ុន្តែអ្នកគ្រប់គ្រងត្រូវពិនិត្យ។", en: "Photo GPS metadata is removed. Gemini provides preliminary review; an admin must verify." },
  send: { km: "ផ្ញើរបាយការណ៍", en: "Send report" },
  sending: { km: "កំពុងផ្ញើ…", en: "Sending…" },
  sent: { km: "បានផ្ញើរបាយការណ៍។ អរគុណ!", en: "Report sent. Thank you!" },
  another: { km: "ផ្ញើរបាយការណ៍មួយទៀត", en: "Send another report" },
  reports: { km: "របាយការណ៍បានផ្ញើ", en: "Reports sent" },
};
const KINDS: { v: string; label: { km: string; en: string }; Icon: LucideIcon }[] = [
  { v: "fire", label: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" }, Icon: Flame },
  { v: "farm_burning", label: { km: "ដុតចម្ការ", en: "Farm burning" }, Icon: Sprout },
  { v: "false_alarm", label: { km: "គ្មានភ្លើង", en: "No fire (false alarm)" }, Icon: CircleSlash },
  { v: "put_out", label: { km: "បានពន្លត់", en: "Fire put out" }, Icon: Droplets },
];
const RISK = { CRITICAL: "var(--color-fire-critical)", HIGH: "var(--color-fire-high)", MEDIUM: "var(--color-fire-medium)", LOW: "var(--color-fire-low)" } as const;
const RISK_LABEL = {
  CRITICAL: { km: "ធ្ងន់ធ្ងរ", en: "Critical" },
  HIGH: { km: "ខ្ពស់", en: "High" },
  MEDIUM: { km: "មធ្យម", en: "Medium" },
  LOW: { km: "ទាប", en: "Low" },
} as const;
const choosePhoto = { km: "ថតរូប ឬជ្រើសរូបថត", en: "Take or choose a photo" };
const COMPASS = { km: ["ជើង", "ឦសាន", "កើត", "អាគ្នេយ៍", "ត្បូង", "នីរតី", "លិច", "ពាយព្យ"], en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] };

export default function RangerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const { t, lang, setLang } = usePrefs();
  const [inc, setInc] = useState<RangerIncident | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [kind, setKind] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState("");

  useEffect(() => {
    fetchRanger(token)
      .then(setInc)
      .catch((e) => setErr((e as { status?: number }).status === 404 ? "nf" : "off"));
  }, [token]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormErr(null);
    if (!kind) return setFormErr(t(T.pickKind));
    const el = e.currentTarget; // React clears currentTarget after the await
    const form = new FormData(el);
    form.set("kind", kind);
    const reporter = String(form.get("reporter") ?? "").trim();
    if (reporter.length < 2) return setFormErr(t(T.needName));
    form.set("reporter", reporter);
    const photo = form.get("photo");
    const video = form.get("video");
    if (photo instanceof File && !photo.name) form.delete("photo");
    if (video instanceof File && !video.name) form.delete("video");
    if (photo instanceof File && photo.name && (!photo.type.startsWith("image/") || photo.size > 8 * 1024 * 1024)) return setFormErr(t(T.badPhoto));
    if (video instanceof File && video.name && (video.type !== "video/mp4" || video.size > 8 * 1024 * 1024)) return setFormErr(t(T.badPhoto));
    if (photo instanceof File && photo.name && video instanceof File && video.name) return setFormErr(t(T.badPhoto));
    setBusy(true);
    setFormErr(null);
    try {
      await sendRangerReport(token, form);
      setSent(true);
      setInc((i) => (i ? { ...i, reports_count: i.reports_count + 1 } : i));
      el.reset();
      setKind("");
      setPhotoName("");
    } catch (x) {
      setFormErr(x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  }

  // Like the dashboard: the map sits beside the page on desktop and under the facts on phones.
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const fire = useMemo<Detection[]>(() => (inc ? [{
    id: 1, lat: inc.latitude, lon: inc.longitude, time_utc: seenUtc(inc),
    satellite: "N20" as Detection["satellite"], satellite_label: "", frp: inc.max_frp ?? 10, confidence: "", daynight: "",
    protected_area: inc.protected_area_name, province: null, district: null, commune: null,
    score: inc.max_score, risk_level: inc.risk_level,
  }] : []), [inc]);
  const focus = useMemo(() => (inc ? { lat: inc.latitude, lon: inc.longitude, zoom: 12, key: 1 } : null), [inc]);
  const map = inc ? <FireMap className="absolute inset-0" detections={fire} focus={focus} padding={MAP_PADDING} /> : null;

  const boxBase = "rounded-xl border p-4 shadow-card";
  const box = `${boxBase} border-edge bg-panel`;
  const sub = "text-sm text-muted";
  const req = <span aria-hidden className="ml-0.5 text-danger">*</span>;
  const riskColor = inc?.risk_level ? RISK[inc.risk_level] : "var(--color-muted)";
  const pct = inc?.max_score == null ? null : Math.round(inc.max_score * 100);

  return (
    <div className="theme-light flex min-h-dvh flex-col bg-bg text-text">
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-edge bg-bg px-4 md:px-8">
        <span className="flex items-center gap-2 font-semibold" lang="en">
          <Logo className="h-7 w-7" />
          <span>PreyLang-AI</span>
        </span>
        <div className="flex overflow-hidden rounded-full border border-edge p-0.5" role="group" aria-label="Language">
          {(["km", "en"] as Lang[]).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={`min-h-10 rounded-full px-4 text-sm ${lang === l ? "bg-text text-panel" : "text-text"}`} lang={l}>
              {l === "km" ? "ខ្មែរ" : "EN"}
            </button>
          ))}
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-[1500px] flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-4 p-4 pb-10 md:p-6 lg:max-w-none">
        <h1 className="inline-flex items-center gap-2 text-2xl font-semibold md:text-3xl">
          <Flame aria-hidden className="h-6 w-6 text-fire-medium" /> {t(T.title)}
        </h1>
        {err && <p role="alert" className={`${boxBase} border-danger/30 bg-danger-soft`}>{err === "nf" ? t(T.notFound) : t(T.offline)}</p>}
        {!inc && !err && (
          <p className={`${box} inline-flex items-center gap-2`}>
            <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> {t(T.loading)}
          </p>
        )}
        {inc && (
          <>
            {/* Chance of fire tomorrow */}
            <section className={`${box} overflow-hidden p-0`}>
              <div aria-hidden className="h-1.5" style={{ background: riskColor }} />
              <div className="flex items-end justify-between gap-3 p-4">
                <div>
                  <p className={sub}>{t(T.chance)}</p>
                  <p className="mt-1 num text-4xl font-semibold leading-none" style={{ color: riskColor }}>
                    {pct === null ? <span className="text-xl text-muted">{t(T.noScore)}</span> : `${pct}%`}
                  </p>
                </div>
                {inc.risk_level && (
                  <span className="rounded-full px-3 py-1 text-sm font-semibold" style={{ color: riskColor, background: `color-mix(in srgb, ${riskColor} 10%, transparent)` }}>
                    {t(RISK_LABEL[inc.risk_level])}
                  </span>
                )}
              </div>
              {pct !== null && (
                <div className="px-4 pb-4">
                  <div className="h-2 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: riskColor }} />
                  </div>
                </div>
              )}
            </section>

            {/* Facts */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className={`${box} col-span-2`}>
                <p className={`${sub} inline-flex items-center gap-1.5`}><TreePine aria-hidden className="h-4 w-4" /> {t(T.area)}</p>
                <p className="mt-1 font-medium">{inc.protected_area_name ?? t(T.outside)}</p>
              </div>
              <div className={box}>
                <p className={`${sub} inline-flex items-center gap-1.5`}><Clock3 aria-hidden className="h-4 w-4" /> {t(T.seen)}</p>
                <p className="mt-1 num">{inc.local_time ?? inc.incident_date}</p>
              </div>
              <div className={box}>
                <p className={`${sub} inline-flex items-center gap-1.5`}><Flame aria-hidden className="h-4 w-4" /> {t(T.detections)}</p>
                <p className="mt-1 num text-lg font-semibold">{num(inc.detection_count)}</p>
              </div>
              <div className={`${box} col-span-2 sm:col-span-4`}>
                <p className={`${sub} inline-flex items-center gap-1.5`}><Wind aria-hidden className="h-4 w-4" /> {t(T.wind)}</p>
                {inc.wind_toward_deg === null ? (
                  <p className="mt-1">{t(T.noWind)}</p>
                ) : (
                  <div className="mt-1.5 flex items-center gap-3">
                    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised">
                      <ArrowUp className="h-5 w-5" strokeWidth={2.4} style={{ transform: `rotate(${inc.wind_toward_deg}deg)` }} />
                    </span>
                    <span className="flex flex-col">
                      <span className="font-medium">
                        {COMPASS[lang][Math.round(inc.wind_toward_deg / 45) % 8]}
                        {inc.wind_speed_kmh !== null && <span className="num"> · {Math.round(inc.wind_speed_kmh)} km/h</span>}
                      </span>
                      <span className="text-[14px] text-muted">{t(T.windNote)}</span>
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Location */}
            <section className={box}>
              <p className={`${sub} inline-flex items-center gap-1.5`}><MapPin aria-hidden className="h-4 w-4" /> {t(T.location)}</p>
              <div className="sm:flex sm:items-end sm:justify-between sm:gap-4">
              <p className="mt-1 select-all break-all font-mono text-lg">{inc.latitude.toFixed(5)}, {inc.longitude.toFixed(5)}</p>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${inc.latitude},${inc.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-5 font-medium text-on-accent active:opacity-90 sm:mt-0"
              >
                <Navigation aria-hidden className="h-4 w-4" /> {t(T.openMaps)}
              </a>
              </div>
            </section>

            {/* Map on phones and tablets sits under the location */}
            {wide === false && (
              <section className={`${boxBase} relative h-[50vh] min-h-[320px] overflow-hidden border-edge p-0`}>{map}</section>
            )}

            {/* Field report */}
            <form onSubmit={submit} className={`${box} flex flex-col gap-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{t(T.report)}</h2>
                <span className="rounded-full bg-raised px-2.5 py-0.5 text-[14px] text-muted">
                  {t(T.reports)}: <span className="num font-semibold text-text">{num(inc.reports_count)}</span>
                </span>
              </div>
              {sent ? (
                <>
                  <p role="status" className="flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-3 font-medium text-accent">
                    <CircleCheck aria-hidden className="h-5 w-5 shrink-0" /> {t(T.sent)}
                  </p>
                  <button type="button" onClick={() => setSent(false)} className="min-h-12 rounded-lg border border-text font-medium">{t(T.another)}</button>
                </>
              ) : (
                <>
                  <fieldset>
                    <legend className={`mb-2 ${sub}`}>{t(T.what)}{req}</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {KINDS.map(({ v, label, Icon }) => (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={kind === v}
                          onClick={() => setKind(v)}
                          className={`flex min-h-16 items-center gap-2.5 rounded-lg border-2 px-3 text-left text-[16px] ${
                            kind === v ? "border-text bg-text text-panel" : "border-edge bg-panel"
                          }`}
                        >
                          <Icon aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2} />
                          <span>{t(label)}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <label className={`flex flex-col gap-1.5 ${sub}`}>
                    {t(T.note)}
                    <textarea ref={noteRef} name="note" maxLength={1000} rows={3} className="rounded-lg border border-edge p-3 text-base text-text focus:border-accent" />
                  </label>
                  <VoiceNote
                    token={token}
                    onText={(text) => {
                      const box = noteRef.current;
                      if (box) box.value = `${box.value.trim() ? `${box.value.trim()}\n` : ""}${text}`.slice(0, 1000);
                    }}
                  />
                  <label className={`flex flex-col gap-1.5 ${sub}`}>
                    <span>{t(T.name)}{req}</span>
                    <input name="reporter" required minLength={2} maxLength={100} autoComplete="name" className="min-h-12 rounded-lg border border-edge px-3 text-base text-text focus:border-accent" />
                  </label>
                  <div className={`flex flex-col gap-1.5 ${sub}`}>
                    <span>{t(T.photo)}</span>
                    <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-faint/50 bg-bg px-3 text-text focus-within:border-accent">
                      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-panel">
                        <Camera className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 truncate text-[16px]">{photoName || t(choosePhoto)}</span>
                      <input
                        name="photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={(e) => setPhotoName(e.target.files?.[0]?.name ?? "")}
                        className="sr-only"
                      />
                    </label>
                    <label className="flex min-h-12 cursor-pointer items-center rounded-lg border border-edge bg-panel px-3 text-text">
                      <span className="mr-2">🎥</span><span className="min-w-0 truncate">{t({ km: "ជ្រើសវីដេអូ MP4", en: "Choose MP4 video" })}</span>
                      <input name="video" type="file" accept="video/mp4,.mp4" onChange={(e) => setPhotoName(e.target.files?.[0]?.name ?? "")} className="sr-only" />
                    </label>
                    <span className="text-[14px]">{t(T.photoNote)}</span>
                  </div>
                  <p className="text-[14px] text-muted"><span aria-hidden className="text-danger">*</span> {t(T.required)}</p>
                  {formErr && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2">{formErr}</p>}
                  <button type="submit" disabled={busy} className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-text text-base font-semibold text-panel disabled:opacity-40">
                    {busy ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Send aria-hidden className="h-5 w-5" />}
                    {busy ? t(T.sending) : t(T.send)}
                  </button>
                </>
              )}
            </form>
          </>
        )}
      </div>

      {/* Desktop: map stays in view (header is h-16) */}
      <aside className="hidden p-6 pl-0 lg:block">
        <div className={`${boxBase} sticky top-[88px] h-[calc(100dvh-112px)] overflow-hidden border-edge p-0`}>{wide && map}</div>
      </aside>
      </main>
    </div>
  );
}
