"use client";

// Ranger page: light theme for sunlight, no map, no animation library, small bundle for cheap phones.
import { num } from "@/lib/format";
import { use, useEffect, useState } from "react";
import { ArrowUp, Camera, CircleCheck, CircleSlash, Clock3, Droplets, Flame, Loader2, MapPin, Navigation, Send, Sprout, TreePine, Wind, type LucideIcon } from "lucide-react";
import { fetchRanger, sendRangerReport, type RangerIncident } from "@/lib/api";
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
const RISK = { CRITICAL: "#B42318", HIGH: "#C2410C", MEDIUM: "#A16207", LOW: "#3F7A66" } as const;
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

  const box = "rounded-xl border border-[#D5DED9] bg-white p-4 shadow-[0_1px_2px_rgba(16,32,27,0.06)]";
  const sub = "text-sm text-[#4A5F57]";
  const req = <span aria-hidden className="ml-0.5 text-[#B42318]">*</span>;
  const riskColor = inc?.risk_level ? RISK[inc.risk_level] : "#4A5F57";
  const pct = inc?.max_score == null ? null : Math.round(inc.max_score * 100);

  return (
    <div className="min-h-dvh bg-[#F4F7F5] text-[#10201B]" style={{ colorScheme: "light" }}>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[#D5DED9] bg-white/95 px-4 py-2.5 backdrop-blur">
        <span className="inline-flex items-center gap-2 font-semibold" lang="en">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-[#17603C] text-white">
            <TreePine className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          PreyLang-AI
        </span>
        <div className="flex overflow-hidden rounded-full border border-[#D5DED9] p-0.5" role="group" aria-label="Language">
          {(["km", "en"] as Lang[]).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={`min-h-10 rounded-full px-4 text-sm ${lang === l ? "bg-[#10201B] text-white" : "text-[#10201B]"}`} lang={l}>
              {l === "km" ? "ខ្មែរ" : "EN"}
            </button>
          ))}
        </div>
      </header>
      <main className="mx-auto flex max-w-lg flex-col gap-3 p-4 pb-10">
        <h1 className="inline-flex items-center gap-2 text-2xl font-semibold">
          <Flame aria-hidden className="h-6 w-6 text-[#C2410C]" /> {t(T.title)}
        </h1>
        {err && <p role="alert" className={`${box} border-[#F1C4BE] bg-[#FDECEA]`}>{err === "nf" ? t(T.notFound) : t(T.offline)}</p>}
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
                    {pct === null ? <span className="text-xl text-[#4A5F57]">{t(T.noScore)}</span> : `${pct}%`}
                  </p>
                </div>
                {inc.risk_level && (
                  <span className="rounded-full px-3 py-1 text-sm font-semibold" style={{ color: riskColor, background: `${riskColor}1A` }}>
                    {t(RISK_LABEL[inc.risk_level])}
                  </span>
                )}
              </div>
              {pct !== null && (
                <div className="px-4 pb-4">
                  <div className="h-2 overflow-hidden rounded-full bg-[#E4EBE7]">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: riskColor }} />
                  </div>
                </div>
              )}
            </section>

            {/* Facts */}
            <section className="grid grid-cols-2 gap-3">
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
              <div className={`${box} col-span-2`}>
                <p className={`${sub} inline-flex items-center gap-1.5`}><Wind aria-hidden className="h-4 w-4" /> {t(T.wind)}</p>
                {inc.wind_toward_deg === null ? (
                  <p className="mt-1">{t(T.noWind)}</p>
                ) : (
                  <div className="mt-1.5 flex items-center gap-3">
                    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E4EBE7]">
                      <ArrowUp className="h-5 w-5" strokeWidth={2.4} style={{ transform: `rotate(${inc.wind_toward_deg}deg)` }} />
                    </span>
                    <span className="flex flex-col">
                      <span className="font-medium">
                        {COMPASS[lang][Math.round(inc.wind_toward_deg / 45) % 8]}
                        {inc.wind_speed_kmh !== null && <span className="num"> · {Math.round(inc.wind_speed_kmh)} km/h</span>}
                      </span>
                      <span className="text-[13px] text-[#4A5F57]">{t(T.windNote)}</span>
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Location */}
            <section className={box}>
              <p className={`${sub} inline-flex items-center gap-1.5`}><MapPin aria-hidden className="h-4 w-4" /> {t(T.location)}</p>
              <p className="mt-1 select-all font-mono text-lg">{inc.latitude.toFixed(5)}, {inc.longitude.toFixed(5)}</p>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${inc.latitude},${inc.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#17603C] font-medium text-white active:opacity-90"
              >
                <Navigation aria-hidden className="h-4 w-4" /> {t(T.openMaps)}
              </a>
            </section>

            {/* Field report */}
            <form onSubmit={submit} className={`${box} flex flex-col gap-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{t(T.report)}</h2>
                <span className="rounded-full bg-[#E4EBE7] px-2.5 py-0.5 text-[13px] text-[#4A5F57]">
                  {t(T.reports)}: <span className="num font-semibold text-[#10201B]">{num(inc.reports_count)}</span>
                </span>
              </div>
              {sent ? (
                <>
                  <p role="status" className="flex items-center gap-2 rounded-lg bg-[#E3F2EC] px-3 py-3 font-medium text-[#17603C]">
                    <CircleCheck aria-hidden className="h-5 w-5 shrink-0" /> {t(T.sent)}
                  </p>
                  <button type="button" onClick={() => setSent(false)} className="min-h-12 rounded-lg border border-[#10201B] font-medium">{t(T.another)}</button>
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
                          className={`flex min-h-16 items-center gap-2.5 rounded-lg border-2 px-3 text-left text-[15px] ${
                            kind === v ? "border-[#10201B] bg-[#10201B] text-white" : "border-[#D5DED9] bg-white"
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
                    <textarea name="note" maxLength={1000} rows={3} className="rounded-lg border border-[#D5DED9] p-3 text-base text-[#10201B] focus:border-[#17603C]" />
                  </label>
                  <label className={`flex flex-col gap-1.5 ${sub}`}>
                    <span>{t(T.name)}{req}</span>
                    <input name="reporter" required minLength={2} maxLength={100} autoComplete="name" className="min-h-12 rounded-lg border border-[#D5DED9] px-3 text-base text-[#10201B] focus:border-[#17603C]" />
                  </label>
                  <div className={`flex flex-col gap-1.5 ${sub}`}>
                    <span>{t(T.photo)}</span>
                    <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-[#B9C7C0] bg-[#F4F7F5] px-3 text-[#10201B] focus-within:border-[#17603C]">
                      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white">
                        <Camera className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 truncate text-[15px]">{photoName || t(choosePhoto)}</span>
                      <input
                        name="photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={(e) => setPhotoName(e.target.files?.[0]?.name ?? "")}
                        className="sr-only"
                      />
                    </label>
                    <label className="flex min-h-12 cursor-pointer items-center rounded-lg border border-[#D5DED9] bg-white px-3 text-[#10201B]">
                      <span className="mr-2">🎥</span><span className="min-w-0 truncate">{t({ km: "ជ្រើសវីដេអូ MP4", en: "Choose MP4 video" })}</span>
                      <input name="video" type="file" accept="video/mp4,.mp4" onChange={(e) => setPhotoName(e.target.files?.[0]?.name ?? "")} className="sr-only" />
                    </label>
                    <span className="text-[13px]">{t(T.photoNote)}</span>
                  </div>
                  <p className="text-[13px] text-[#4A5F57]"><span aria-hidden className="text-[#B42318]">*</span> {t(T.required)}</p>
                  {formErr && <p role="alert" className="rounded-lg border border-[#F1C4BE] bg-[#FDECEA] px-3 py-2">{formErr}</p>}
                  <button type="submit" disabled={busy} className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-[#10201B] text-base font-semibold text-white disabled:opacity-40">
                    {busy ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Send aria-hidden className="h-5 w-5" />}
                    {busy ? t(T.sending) : t(T.send)}
                  </button>
                </>
              )}
            </form>
          </>
        )}
      </main>
    </div>
  );
}
