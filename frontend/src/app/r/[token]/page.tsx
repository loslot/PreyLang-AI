"use client";

// Ranger page: light theme for sunlight, no map, no animation library, small bundle for cheap phones.
import { use, useEffect, useState } from "react";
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
  badPhoto: { km: "សូមជ្រើសរូបថត (JPG, PNG, HEIC…) មិនលើស 8 MB", en: "Please choose a photo (JPG, PNG, HEIC…) of 8 MB or less" },
  required: { km: "ត្រូវតែបំពេញ", en: "Required" },
  photo: { km: "រូបថត (ស្រេចចិត្ត)", en: "Photo (optional)" },
  photoNote: { km: "ទីតាំង GPS ក្នុងរូបថតត្រូវបានលុបចេញ។", en: "GPS data in the photo is removed." },
  send: { km: "ផ្ញើរបាយការណ៍", en: "Send report" },
  sending: { km: "កំពុងផ្ញើ…", en: "Sending…" },
  sent: { km: "បានផ្ញើរបាយការណ៍។ អរគុណ!", en: "Report sent. Thank you!" },
  another: { km: "ផ្ញើរបាយការណ៍មួយទៀត", en: "Send another report" },
  reports: { km: "របាយការណ៍បានផ្ញើ", en: "Reports sent" },
};
const KINDS = [
  { v: "fire", label: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" } },
  { v: "farm_burning", label: { km: "ដុតចម្ការ", en: "Farm burning" } },
  { v: "false_alarm", label: { km: "គ្មានភ្លើង", en: "No fire (false alarm)" } },
  { v: "put_out", label: { km: "បានពន្លត់", en: "Fire put out" } },
];
const RISK = { CRITICAL: "#B42318", HIGH: "#C2410C", MEDIUM: "#A16207", LOW: "#3F7A66" } as const;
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
    if (photo instanceof File && !photo.name) form.delete("photo");
    else if (photo instanceof File && (!photo.type.startsWith("image/") || photo.size > 8 * 1024 * 1024)) return setFormErr(t(T.badPhoto));
    setBusy(true);
    setFormErr(null);
    try {
      await sendRangerReport(token, form);
      setSent(true);
      setInc((i) => (i ? { ...i, reports_count: i.reports_count + 1 } : i));
      el.reset();
      setKind("");
    } catch (x) {
      setFormErr(x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  }

  const box = "rounded-lg border border-[#D5DED9] bg-white p-4";
  return (
    <div className="min-h-dvh bg-[#F4F7F5] text-[#10201B]" style={{ colorScheme: "light" }}>
      <header className="flex items-center justify-between border-b border-[#D5DED9] bg-white px-4 py-3">
        <span className="font-semibold" lang="en">PreyLang-AI</span>
        <div className="flex overflow-hidden rounded-md border border-[#D5DED9]" role="group" aria-label="Language">
          {(["km", "en"] as Lang[]).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={`min-h-11 px-4 text-sm ${lang === l ? "bg-[#10201B] text-white" : "text-[#10201B]"}`} lang={l}>
              {l === "km" ? "ខ្មែរ" : "EN"}
            </button>
          ))}
        </div>
      </header>
      <main className="mx-auto flex max-w-lg flex-col gap-3 p-4">
        <h1 className="text-2xl font-semibold">{t(T.title)}</h1>
        {err && <p role="alert" className={box}>{err === "nf" ? t(T.notFound) : t(T.offline)}</p>}
        {!inc && !err && <p className={box}>{t(T.loading)}</p>}
        {inc && (
          <>
            <section className={box}>
              <dl className="grid grid-cols-1 gap-y-1 sm:grid-cols-[auto_1fr] sm:gap-x-4 sm:gap-y-2 [&_dd]:mb-2 sm:[&_dd]:mb-0">
                <dt className="text-sm text-[#4A5F57]">{t(T.area)}</dt>
                <dd className="font-medium">{inc.protected_area_name ?? t(T.outside)}</dd>
                <dt className="text-sm text-[#4A5F57]">{t(T.seen)}</dt>
                <dd className="font-mono">{inc.local_time ?? inc.incident_date}</dd>
                <dt className="text-sm text-[#4A5F57]">{t(T.detections)}</dt>
                <dd className="font-mono">{inc.detection_count}</dd>
                <dt className="text-sm text-[#4A5F57]">{t(T.chance)}</dt>
                <dd>
                  {inc.max_score === null ? (
                    t(T.noScore)
                  ) : (
                    <span className="font-mono font-semibold" style={{ color: inc.risk_level ? RISK[inc.risk_level] : undefined }}>
                      {Math.round(inc.max_score * 100)}%
                    </span>
                  )}
                </dd>
                <dt className="text-sm text-[#4A5F57]">{t(T.wind)}</dt>
                <dd>
                  {inc.wind_toward_deg === null ? (
                    t(T.noWind)
                  ) : (
                    <span className="inline-flex flex-wrap items-center gap-x-2">
                      <span aria-hidden className="inline-block font-mono" style={{ transform: `rotate(${inc.wind_toward_deg}deg)` }}>↑</span>
                      {COMPASS[lang][Math.round(inc.wind_toward_deg / 45) % 8]}
                      {inc.wind_speed_kmh !== null && <span className="font-mono">· {Math.round(inc.wind_speed_kmh)} km/h</span>}
                      <span className="text-[13px] text-[#4A5F57]">({t(T.windNote)})</span>
                    </span>
                  )}
                </dd>
              </dl>
            </section>
            <section className={box}>
              <p className="text-sm text-[#4A5F57]">{t(T.location)}</p>
              <p className="font-mono text-lg">{inc.latitude.toFixed(5)}, {inc.longitude.toFixed(5)}</p>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${inc.latitude},${inc.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 flex min-h-12 items-center justify-center rounded-md bg-[#10201B] font-medium text-white"
              >
                {t(T.openMaps)}
              </a>
            </section>
            <form onSubmit={submit} className={`${box} flex flex-col gap-3`}>
              <h2 className="text-lg font-semibold">{t(T.report)}</h2>
              {sent ? (
                <>
                  <p role="status" className="rounded-md bg-[#E3F2EC] px-3 py-2">{t(T.sent)}</p>
                  <button type="button" onClick={() => setSent(false)} className="min-h-12 rounded-md border border-[#10201B]">{t(T.another)}</button>
                </>
              ) : (
                <>
                  <fieldset>
                    <legend className="mb-2 text-sm text-[#4A5F57]">{t(T.what)}<span aria-hidden className="ml-0.5 text-[#B42318]">*</span></legend>
                    <div className="grid grid-cols-2 gap-2">
                      {KINDS.map((k) => (
                        <button
                          key={k.v}
                          type="button"
                          aria-pressed={kind === k.v}
                          onClick={() => setKind(k.v)}
                          className={`min-h-14 rounded-md border px-2 text-left ${kind === k.v ? "border-[#10201B] bg-[#10201B] text-white" : "border-[#D5DED9]"}`}
                        >
                          {t(k.label)}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <label className="flex flex-col gap-1 text-sm text-[#4A5F57]">
                    {t(T.note)}
                    <textarea name="note" maxLength={1000} rows={3} className="rounded-md border border-[#D5DED9] p-2 text-base text-[#10201B]" />
                  </label>
                  <label className="flex flex-col gap-1 text-sm text-[#4A5F57]">
                    <span>{t(T.name)}<span aria-hidden className="ml-0.5 text-[#B42318]">*</span></span>
                    <input name="reporter" required minLength={2} maxLength={100} autoComplete="name" className="min-h-12 rounded-md border border-[#D5DED9] px-2 text-base text-[#10201B]" />
                  </label>
                  <label className="flex flex-col gap-1 text-sm text-[#4A5F57]">
                    {t(T.photo)}
                    <input name="photo" type="file" accept="image/*" capture="environment" className="text-base text-[#10201B]" />
                    <span className="text-[13px]">{t(T.photoNote)}</span>
                  </label>
                  <p className="text-[13px] text-[#4A5F57]"><span aria-hidden className="text-[#B42318]">*</span> {t(T.required)}</p>
                  {formErr && <p role="alert" className="rounded-md bg-[#FDECEA] px-3 py-2">{formErr}</p>}
                  <button type="submit" disabled={busy} className="min-h-12 rounded-md bg-[#10201B] font-medium text-white disabled:opacity-40">
                    {busy ? t(T.sending) : t(T.send)}
                  </button>
                </>
              )}
              <p className="text-[13px] text-[#4A5F57]">{t(T.reports)}: <span className="font-mono">{inc.reports_count}</span></p>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
