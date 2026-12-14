"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  CloudRain,
  Droplets,
  Flame,
  Loader2,
  RotateCcw,
  Satellite,
  Sliders,
  Sparkles,
  Thermometer,
  TriangleAlert,
  Wind,
  Zap,
} from "lucide-react";
import {
  fetchSimulatorConfig,
  runRiskPrediction,
  type PredictResponse,
  type SimInputKey,
  type SimulatorConfig,
  type SimulatorInput,
} from "@/lib/api";
import WhyThisScore from "@/components/WhyThisScore";
import { RISK, RiskBadge } from "@/components/ui/Risk";
import { SCORE_MEANING } from "@/lib/scoreLabels";
import { usePrefs } from "@/lib/prefs";
import { CARD } from "@/components/public/LandingParts";

// Khmer strings: NEEDS REVIEW BY A NATIVE SPEAKER before the final.
const T = {
  title: { km: "ម៉ាស៊ីនសាកល្បង «ចុះបើ»", en: "What-If Simulator" },
  intro: {
    km: "ផ្លាស់ប្តូរលក្ខខណ្ឌ ហើយមើលថាគំរូ AI ពិតប្រាកដឆ្លើយតបយ៉ាងដូចម្តេច។ ពិន្ទុគឺជាឱកាសដែល NASA រកឃើញភ្លើងក្នុងតំបន់ ~២៥ គ.ម ដដែលនៅថ្ងៃស្អែក។ លទ្ធផលមិនមែនជាការរកឃើញពិត ហើយមិនត្រូវបានរក្សាទុកឡើយ។",
    en: "Change the conditions and see how the real AI model responds. The score is the chance NASA detects fire in the same ~25 km area tomorrow. Results are not real detections and are never saved.",
  },
  location: { km: "ទីតាំងឧទាហរណ៍", en: "Example location" },
  inputs: { km: "លក្ខខណ្ឌថ្ងៃនេះ", en: "Today's conditions" },
  inputsHint: {
    km: "តម្លៃដើមគឺជាតំបន់ភ្លើងធម្មតា (មធ្យមនៃទិន្នន័យ NASA ពិត)។ ស្លាកបង្ហាញថាគំរូនេះប្រើលក្ខខណ្ឌនីមួយៗខ្លាំងប៉ុណ្ណា។",
    en: "Starting values are a typical fire area (the middle of real NASA data). The tags show how much this model actually uses each condition.",
  },
  reset: { km: "តម្លៃធម្មតា", en: "Typical values" },
  result: { km: "លទ្ធផលគំរូ", en: "Model result" },
  updating: { km: "កំពុងគណនា…", en: "Updating…" },
  vsTypical: { km: "ធៀបនឹងតំបន់ធម្មតា", en: "vs a typical fire area" },
  dryHeat: { km: "សន្ទស្សន៍ក្តៅស្ងួត", en: "Dry-heat index" },
  area: { km: "តំបន់", en: "Area" },
  outside: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  untrained: {
    km: "លក្ខខណ្ឌខ្លះនៅក្រៅអ្វីដែលគំរូបានរៀន ដូច្នេះពិន្ទុមិនសូវគួរឱ្យទុកចិត្ត៖ ",
    en: "Some conditions are outside what the model learned from, so this score is less reliable: ",
  },
  writeAlert: { km: "សរសេរឧទាហរណ៍អត្ថបទប្រកាស", en: "Write example alert text" },
  alertText: { km: "ឧទាហរណ៍អត្ថបទប្រកាសអាសន្ន", en: "Example alert text" },
  template: { km: "គំរូអត្ថបទ", en: "template" },
  model: { km: "គំរូ", en: "Model" },
  failed: { km: "មិនអាចដំណើរការគំរូបានទេ", en: "The model could not be run" },
  unavailable: { km: "គំរូមិនទាន់អាចប្រើបានទេ", en: "The model is not available right now" },
  busy: { km: "សំណើច្រើនពេក — សូមរង់ចាំបន្តិច", en: "Too many requests — wait a moment" },
};

const EFFECT: Record<string, { label: { km: string; en: string }; cls: string }> = {
  strong: { label: { km: "ឥទ្ធិពលខ្លាំង", en: "Strong effect" }, cls: "bg-accent text-on-accent" },
  some: { label: { km: "ឥទ្ធិពលខ្លះ", en: "Some effect" }, cls: "bg-accent/25 text-text" },
  little: { label: { km: "ឥទ្ធិពលតិច", en: "Little effect" }, cls: "bg-raised text-muted" },
  none: { label: { km: "ស្ទើរគ្មានឥទ្ធិពល", en: "Almost no effect" }, cls: "border border-edge text-muted" },
};

type Bi = { km: string; en: string };
type InputMeta = { icon: LucideIcon; label: Bi; fmt: (v: number) => string; help: Bi };
const META: Record<SimInputKey, InputMeta> = {
  fire_count: {
    icon: Flame,
    label: { km: "ចំណុចភ្លើងក្នុងតំបន់ថ្ងៃនេះ", en: "Fire detections in the area today" },
    fmt: (v) => `${v}`,
    help: { km: "ចំនួនចំណុចដែល NOAA-20 រកឃើញក្នុងក្រឡា ~២៥ គ.ម", en: "Points NOAA-20 detected in the ~25 km cell" },
  },
  precip_mm: {
    icon: CloudRain,
    label: { km: "ទឹកភ្លៀង", en: "Rain" },
    fmt: (v) => `${v.toFixed(1)} mm`,
    help: { km: "ទឹកភ្លៀងសរុបក្នុងថ្ងៃ", en: "Total rain that day" },
  },
  soil_moisture: {
    icon: Droplets,
    label: { km: "សំណើមដី (0–7 ស.ម)", en: "Soil moisture (0–7 cm)" },
    fmt: (v) => `${v.toFixed(2)} m³/m³`,
    help: { km: "ទាប = ដីស្ងួត", en: "Low = dry ground" },
  },
  temp_max_c: {
    icon: Thermometer,
    label: { km: "សីតុណ្ហភាពខ្ពស់បំផុត", en: "Max temperature" },
    fmt: (v) => `${v.toFixed(1)} °C`,
    help: { km: "សីតុណ្ហភាពខ្ពស់បំផុតក្នុងថ្ងៃ", en: "Hottest temperature of the day" },
  },
  wind_speed_kmh: {
    icon: Wind,
    label: { km: "ល្បឿនខ្យល់", en: "Wind speed" },
    fmt: (v) => `${v.toFixed(0)} km/h`,
    help: { km: "ល្បឿនខ្យល់ខ្លាំងបំផុត", en: "Strongest wind of the day" },
  },
  bright_ti4: {
    icon: Satellite,
    label: { km: "កម្តៅផ្កាយរណប I4", en: "Satellite heat I4" },
    fmt: (v) => `${v.toFixed(0)} K`,
    help: { km: "ឧបករណ៍ចាប់សញ្ញាឆ្អែតនៅ ~៣៦៧ K", en: "The sensor saturates at ~367 K" },
  },
  bright_ti5: {
    icon: Satellite,
    label: { km: "កម្តៅផ្កាយរណប I5", en: "Satellite heat I5" },
    fmt: (v) => `${v.toFixed(0)} K`,
    help: { km: "តែងតែត្រជាក់ជាង I4", en: "Always cooler than I4" },
  },
  max_frp: {
    icon: Zap,
    label: { km: "ថាមពលភ្លើងខ្លាំងបំផុត (FRP)", en: "Strongest fire power (FRP)" },
    fmt: (v) => `${v.toFixed(0)} MW`,
    help: { km: "ចំណុចភ្លើងខ្លាំងបំផុតក្នុងតំបន់", en: "The strongest fire point in the area" },
  },
};

// Example locations. The protected area is looked up by the server from the real ODC map.
const PRESET_LOCATIONS = [
  { label: { km: "តំបន់ព្រៃឡង់", en: "Prey Lang area" }, lat: 13.18, lon: 105.45 },
  { label: { km: "តំបន់គូលែនព្រហ្មទេព", en: "Kulen Promtep area" }, lat: 14.08, lon: 104.58 },
  { label: { km: "តំបន់កែវសីមា", en: "Keo Seima area" }, lat: 12.29, lon: 106.95 },
  { label: { km: "តំបន់ជួរភ្នំក្រវាញ", en: "Cardamom area" }, lat: 11.79, lon: 103.48 },
  { label: { km: "តំបន់វីរៈជ័យ", en: "Virachey area" }, lat: 14.29, lon: 107.01 },
];

// Same cut-offs as score_to_risk_level() in backend/app/services/ml_service.py.
const BANDS = [
  { level: "LOW", from: 0, to: 30 },
  { level: "MEDIUM", from: 30, to: 55 },
  { level: "HIGH", from: 55, to: 80 },
  { level: "CRITICAL", from: 80, to: 100 },
] as const;

/** Colour bar of the four risk bands, with a marker at the score and a tick at the typical area. */
function RiskScaleBar({ score, baseline }: { score: number; baseline: number | null }) {
  const { t } = usePrefs();
  const pos = Math.min(100, Math.max(0, score));
  return (
    <div className="pt-1">
      <div className="relative">
        <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full" aria-hidden>
          {BANDS.map((b) => (
            <span key={b.level} style={{ flex: b.to - b.from, background: RISK[b.level].color }} />
          ))}
        </div>
        {baseline != null && (
          <span
            aria-hidden
            title={t(T.vsTypical)}
            className="absolute -top-1 h-[18px] w-0.5 -translate-x-1/2 rounded-full bg-muted"
            style={{ left: `${Math.min(100, Math.max(0, baseline * 100))}%` }}
          />
        )}
        <span
          aria-hidden
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel shadow-card transition-[left] duration-300"
          style={{ left: `${pos}%`, background: "var(--color-text)" }}
        />
      </div>
      <div className="mt-2 flex text-[12px] text-muted">
        {BANDS.map((b) => (
          <span key={b.level} style={{ flex: b.to - b.from }} className="truncate">
            {t(RISK[b.level].label)}
          </span>
        ))}
      </div>
    </div>
  );
}

type Values = Record<SimInputKey, number>;
const defaultsOf = (cfg: SimulatorConfig) => Object.fromEntries(cfg.inputs.map((i) => [i.key, i.default])) as Values;

function SliderTile({ spec, value, onChange }: { spec: SimulatorInput; value: number; onChange: (v: number) => void }) {
  const { t } = usePrefs();
  const m = META[spec.key];
  const Icon = m.icon;
  const pct = ((value - spec.min) / (spec.max - spec.min)) * 100;
  const effect = EFFECT[spec.effect?.level ?? ""];
  return (
    <label className="flex flex-col gap-2.5 rounded-xl border border-edge bg-raised/50 p-4">
      <span className="flex items-start justify-between gap-3">
        <span className="inline-flex min-w-0 items-center gap-2 text-[14px] text-text">
          <Icon aria-hidden className="h-4 w-4 shrink-0 text-accent" />
          <span>{t(m.label)}</span>
        </span>
        <span className="num shrink-0 text-[15px] font-semibold text-text">{m.fmt(value)}</span>
      </span>
      <input
        type="range"
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={m.fmt(value)}
        className="h-2 w-full cursor-pointer appearance-none rounded-full accent-[var(--color-accent)]"
        style={{ background: `linear-gradient(to right, var(--color-accent) ${pct}%, var(--color-edge) ${pct}%)` }}
      />
      <span className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
        <span>{t(m.help)}</span>
        {effect && <span className={`rounded-full px-2 py-0.5 font-medium ${effect.cls}`}>{t(effect.label)}</span>}
      </span>
    </label>
  );
}

export default function RiskSimulator() {
  const { t, lang } = usePrefs();
  const [cfg, setCfg] = useState<SimulatorConfig | null>(null);
  const [values, setValues] = useState<Values | null>(null);
  const [presetIdx, setPresetIdx] = useState(0);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cfgFailed, setCfgFailed] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    fetchSimulatorConfig()
      .then((c) => {
        setCfg(c);
        setValues(defaultsOf(c));
        if (!c.model_loaded) setCfgFailed(true);
      })
      .catch(() => setCfgFailed(true));
  }, []); // load once; switching language must not reset the sliders

  const payload = useCallback(
    (v: Values, advisory: boolean) => ({
      fire_count: Math.round(v.fire_count),
      max_frp: v.max_frp,
      bright_ti4: v.bright_ti4,
      bright_ti5: v.bright_ti5,
      temp_max_c: v.temp_max_c,
      wind_speed_kmh: v.wind_speed_kmh,
      wind_direction_deg: 200, // not a model input; only used in the example alert text
      soil_moisture: v.soil_moisture,
      precip_mm: v.precip_mm,
      lat: PRESET_LOCATIONS[presetIdx].lat,
      lon: PRESET_LOCATIONS[presetIdx].lon,
      generate_advisory: advisory,
    }),
    [presetIdx],
  );

  const describe = useCallback(
    (err: unknown) => {
      const status = (err as { status?: number }).status;
      if (status === 429) return t(T.busy);
      if (status === 503) return t(T.unavailable);
      return err instanceof Error && err.message ? err.message : t(T.failed);
    },
    [t],
  );

  // Live score: re-run the model shortly after the inputs stop changing (no alert text, no AI call).
  useEffect(() => {
    if (!values || !cfg?.model_loaded) return;
    const id = ++reqId.current;
    setLoading(true);
    const timer = window.setTimeout(() => {
      runRiskPrediction(payload(values, false))
        .then((r) => {
          if (id !== reqId.current) return;
          setResult(r);
          setError(null);
        })
        .catch((e) => {
          if (id === reqId.current) setError(describe(e));
        })
        .finally(() => {
          if (id === reqId.current) setLoading(false);
        });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [values, cfg, payload, describe]);

  function set(key: SimInputKey, v: number) {
    setValues((old) => {
      if (!old) return old;
      const next = { ...old, [key]: v };
      // A fire pixel's I5 reading is always cooler than its I4 reading: keep them consistent.
      if (key === "bright_ti4" && next.bright_ti5 > v) next.bright_ti5 = v;
      if (key === "bright_ti5" && v > next.bright_ti4) next.bright_ti4 = v;
      return next;
    });
  }

  async function writeAlert() {
    if (!values) return;
    setWriting(true);
    try {
      setResult(await runRiskPrediction(payload(values, true)));
    } catch (e) {
      setError(describe(e));
    } finally {
      setWriting(false);
    }
  }

  const baseline = cfg?.baseline_score ?? null;
  const diff = result && baseline != null ? Math.round(result.risk_score * 100) - Math.round(baseline * 100) : null;
  const shownError = error ?? (cfgFailed ? t(T.unavailable) : null);
  const labelOf = (key: string) => (key in META ? t(META[key as SimInputKey].label) : key);

  return (
    <section id="simulator" className="mt-20 scroll-mt-24 md:mt-24" aria-labelledby="sim-title">
      <h2 id="sim-title" className="text-[26px] font-semibold tracking-tight text-text md:text-[30px]">
        {t(T.title)}
      </h2>
      <p className="mt-4 max-w-4xl border-l-2 border-accent pl-4 text-[15px] leading-relaxed text-muted">{t(T.intro)}</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        {/* Inputs */}
        <div className={`${CARD} p-6 md:p-7`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="inline-flex items-center gap-3 text-[18px] font-semibold text-text">
              <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-raised text-accent">
                <Sliders className="h-5 w-5" strokeWidth={1.9} />
              </span>
              {t(T.inputs)}
            </h3>
            <button
              type="button"
              disabled={!cfg}
              onClick={() => cfg && setValues(defaultsOf(cfg))}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-edge px-4 text-[14px] text-muted transition-colors hover:border-accent hover:text-text disabled:opacity-50"
            >
              <RotateCcw aria-hidden className="h-4 w-4" /> {t(T.reset)}
            </button>
          </div>
          <p className="mt-3 text-[14px] leading-relaxed text-muted">{t(T.inputsHint)}</p>

          <fieldset className="mt-6">
            <legend className="mb-3 text-[14px] text-muted">{t(T.location)}</legend>
            <div className="flex flex-wrap gap-2">
              {PRESET_LOCATIONS.map((loc, idx) => (
                <button
                  key={loc.label.en}
                  type="button"
                  aria-pressed={presetIdx === idx}
                  onClick={() => setPresetIdx(idx)}
                  title={`${loc.lat}°N, ${loc.lon}°E`}
                  className={`min-h-10 rounded-full border px-4 text-[14px] transition-colors ${
                    presetIdx === idx ? "border-accent bg-accent text-on-accent" : "border-edge bg-panel text-text hover:border-accent"
                  }`}
                >
                  {t(loc.label)}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {cfg && values
              ? cfg.inputs.map((spec) => (
                  <SliderTile key={spec.key} spec={spec} value={values[spec.key]} onChange={(v) => set(spec.key, v)} />
                ))
              : Array.from({ length: 8 }, (_, i) => <div key={i} className="h-[118px] animate-pulse rounded-xl bg-raised/60" />)}
          </div>

          {shownError && (
            <p role="alert" className="mt-5 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-[14px] text-text">
              {shownError}
            </p>
          )}
        </div>

        {/* Result */}
        <div className={`${CARD} p-6 md:p-7`} aria-live="polite" aria-busy={loading}>
          {result ? (
            <div className={`flex flex-col gap-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[18px] font-semibold text-text">{t(T.result)}</h3>
                {loading && (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                    <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> {t(T.updating)}
                  </span>
                )}
              </div>
              <div className="rounded-xl bg-raised/50 p-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[14px] text-muted">{t(SCORE_MEANING)}</p>
                    <p className="num mt-1 text-[44px] font-semibold leading-none tracking-tight text-text">
                      {Math.round(result.risk_score * 100)}%
                    </p>
                    {diff !== null && (
                      <p className="num mt-2 text-[13px] text-muted">
                        {diff === 0 ? "±0" : diff > 0 ? `+${diff}` : `${diff}`} {lang === "km" ? "ពិន្ទុ" : "points"} {t(T.vsTypical)}
                      </p>
                    )}
                  </div>
                  <RiskBadge level={result.risk_level} size="md" />
                </div>
                <div className="mt-4">
                  <RiskScaleBar score={result.risk_score * 100} baseline={baseline} />
                </div>
              </div>

              {result.outside_training.length > 0 && (
                <p className="flex gap-2 rounded-xl border border-edge bg-warn-soft px-4 py-3 text-[14px] text-text">
                  <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-fire" />
                  <span>
                    {t(T.untrained)}
                    {result.outside_training.map(labelOf).join(", ")}
                  </span>
                </p>
              )}

              <dl className="grid grid-cols-2 gap-3 text-[14px]">
                <div className="rounded-xl border border-edge p-3">
                  <dt className="text-muted">{t(T.dryHeat)}</dt>
                  <dd className="num mt-1 font-semibold text-text">{Math.round(result.dry_heat_index * 100)}/100</dd>
                </div>
                <div className="rounded-xl border border-edge p-3">
                  <dt className="text-muted">{t(T.area)}</dt>
                  <dd className="mt-1 font-semibold text-text">{result.protected_area_name ?? t(T.outside)}</dd>
                </div>
              </dl>

              <WhyThisScore explanation={result.explanation} />

              {result.advisory ? (
                <div className="flex flex-col gap-2.5 border-t border-edge pt-4">
                  <p className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent">
                    <Sparkles aria-hidden className="h-4 w-4" />
                    {t(T.alertText)} ({result.advisory.model_used.startsWith("template") ? t(T.template) : "Gemini"})
                  </p>
                  <p className="rounded-xl border border-edge bg-raised/50 p-4 text-[15px] leading-relaxed text-text">{result.advisory.alert_khmer}</p>
                  <p className="text-[14px] leading-relaxed text-muted">{result.advisory.alert_english}</p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={writeAlert}
                  disabled={writing || loading}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-6 text-[15px] font-medium text-on-accent transition-[filter] hover:brightness-110 disabled:opacity-60"
                >
                  {writing ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Sparkles aria-hidden className="h-4 w-4" />}
                  {t(T.writeAlert)}
                </button>
              )}

              <p className="text-[13px] text-muted">
                {t(T.model)}: {result.model_backend}
              </p>
            </div>
          ) : (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center">
              <span aria-hidden className="grid h-16 w-16 place-items-center rounded-2xl bg-raised text-accent shadow-card">
                {shownError ? <TriangleAlert className="h-8 w-8" strokeWidth={1.8} /> : <Loader2 className="h-8 w-8 animate-spin" strokeWidth={1.8} />}
              </span>
              <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-muted">{shownError ?? t(T.updating)}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
