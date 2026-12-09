"use client";

import { useState } from "react";
import { Loader2, Play, Sliders, Sparkles } from "lucide-react";
import { runRiskPrediction, type PredictResponse } from "@/lib/api";
import WhyThisScore from "@/components/WhyThisScore";
import { RiskBadge } from "@/components/ui/Risk";
import { SCORE_MEANING } from "@/lib/scoreLabels";
import { usePrefs } from "@/lib/prefs";

// Khmer strings: NEEDS REVIEW BY A NATIVE SPEAKER before the final.
const T = {
  title: { km: "ម៉ាស៊ីនសាកល្បង «ចុះបើ»", en: "What-If Simulator" },
  intro: {
    km: "បង្ហាញពីរបៀបដែលគំរូឆ្លើយតបនឹងទិន្នន័យផ្សេងៗ។ លទ្ធផលមិនមែនជាការរកឃើញពិតទេ ហើយមិនត្រូវបានរក្សាទុកឡើយ។",
    en: "Shows how the model responds to different inputs. Results are not real detections and are never saved.",
  },
  location: { km: "ទីតាំងឧទាហរណ៍", en: "Example location" },
  temp: { km: "សីតុណ្ហភាពខ្ពស់បំផុត", en: "Max temperature" },
  wind: { km: "ល្បឿនខ្យល់", en: "Wind speed" },
  soil: { km: "សំណើមដី (0–7 សង់ទីម៉ែត្រ)", en: "Soil moisture (0–7 cm)" },
  frp: { km: "ថាមពលភ្លើង (FRP)", en: "Fire radiative power (FRP)" },
  rain: { km: "ទឹកភ្លៀង", en: "Rain" },
  count: { km: "ចំនួនចំណុចភ្លើងក្នុងតំបន់", en: "Fire detections in the area" },
  points: { km: "ចំណុច", en: "detections" },
  ti4: { km: "កម្តៅដែលផ្កាយរណបវាស់បាន (I4)", en: "Satellite heat reading (I4)" },
  run: { km: "ដំណើរការគំរូ", en: "Run the model" },
  failed: { km: "មិនអាចដំណើរការគំរូបានទេ", en: "Prediction request failed" },
  dryHeat: { km: "សន្ទស្សន៍ក្តៅស្ងួត", en: "Dry-heat index" },
  area: { km: "តំបន់", en: "Area" },
  outside: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  alertText: { km: "ឧទាហរណ៍អត្ថបទប្រកាសអាសន្ន", en: "Example alert text" },
  template: { km: "គំរូអត្ថបទ", en: "template" },
  model: { km: "គំរូ", en: "Model" },
  ready: { km: "រួចរាល់សម្រាប់សាកល្បង", en: "Ready to simulate" },
  readyHint: {
    km: "រំកិលរបារ ហើយដំណើរការគំរូ ដើម្បីមើលពីរបៀបដែលពិន្ទុប្រែប្រួល។",
    en: "Move the sliders and run the model to see how its score responds.",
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

export default function RiskSimulator() {
  const { t } = usePrefs();
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [tempMaxC, setTempMaxC] = useState(38.0);
  const [windSpeedKmh, setWindSpeedKmh] = useState(24.0);
  const [soilMoisture, setSoilMoisture] = useState(0.11);
  const [precipMm, setPrecipMm] = useState(0.0);
  const [maxFrp, setMaxFrp] = useState(65.0);
  const [brightTi4, setBrightTi4] = useState(358.0);
  const [fireCount, setFireCount] = useState(3);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictResponse | null>(null);

  const preset = PRESET_LOCATIONS[selectedPresetIdx];

  async function handleSimulate() {
    setLoading(true);
    setError(null);
    try {
      const response = await runRiskPrediction({
        fire_count: fireCount,
        max_frp: maxFrp,
        bright_ti4: brightTi4,
        bright_ti5: Math.max(280, brightTi4 - 45),
        temp_max_c: tempMaxC,
        wind_speed_kmh: windSpeedKmh,
        wind_direction_deg: 200,
        soil_moisture: soilMoisture,
        precip_mm: precipMm,
        lat: preset.lat,
        lon: preset.lon,
        generate_advisory: true,
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(T.failed));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-lg border border-line bg-canopy p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-raised text-signal">
            <Sliders className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-mist">{t(T.title)}</h2>
            <p className="text-sm text-moss">{t(T.intro)}</p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-4 lg:col-span-6">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-mist">
              {t(T.location)}
            </label>
            <select
              value={selectedPresetIdx}
              onChange={(e) => setSelectedPresetIdx(Number(e.target.value))}
              className="w-full rounded-lg border border-line bg-night px-3 py-2 text-sm text-mist "
            >
              {PRESET_LOCATIONS.map((loc, idx) => (
                <option key={loc.label.en} value={idx}>
                  {t(loc.label)} ({loc.lat}°N, {loc.lon}°E)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-sm">
                <span className="text-mist">{t(T.temp)}</span>
                <span className="font-semibold text-rose-300">{tempMaxC.toFixed(1)} °C</span>
              </div>
              <input
                type="range"
                min={24}
                max={44}
                step={0.5}
                value={tempMaxC}
                onChange={(e) => setTempMaxC(Number(e.target.value))}
                className="mt-1.5 w-full accent-rose-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span className="text-mist">{t(T.wind)}</span>
                <span className="font-semibold text-mist">{windSpeedKmh.toFixed(1)} km/h</span>
              </div>
              <input
                type="range"
                min={2}
                max={55}
                step={1}
                value={windSpeedKmh}
                onChange={(e) => setWindSpeedKmh(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#A8E6A1]"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span className="text-mist">{t(T.soil)}</span>
                <span className="font-semibold text-cyan-300">{soilMoisture.toFixed(2)} m³/m³</span>
              </div>
              <input
                type="range"
                min={0.03}
                max={0.45}
                step={0.01}
                value={soilMoisture}
                onChange={(e) => setSoilMoisture(Number(e.target.value))}
                className="mt-1.5 w-full accent-cyan-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span className="text-mist">{t(T.frp)}</span>
                <span className="font-semibold text-signal">{maxFrp.toFixed(0)} MW</span>
              </div>
              <input
                type="range"
                min={5}
                max={150}
                step={5}
                value={maxFrp}
                onChange={(e) => setMaxFrp(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#A8E6A1]"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span className="text-mist">{t(T.rain)}</span>
                <span className="font-semibold text-indigo-300">{precipMm.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={0.5}
                value={precipMm}
                onChange={(e) => setPrecipMm(Number(e.target.value))}
                className="mt-1.5 w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span className="text-mist">{t(T.count)}</span>
                <span className="font-semibold text-mist">{fireCount} {t(T.points)}</span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={1}
                value={fireCount}
                onChange={(e) => setFireCount(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#A8E6A1]"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-sm">
              <span className="text-mist">{t(T.ti4)}</span>
              <span className="font-semibold text-mist">{brightTi4.toFixed(0)} K</span>
            </div>
            <input
              type="range"
              min={305}
              max={410}
              step={1}
              value={brightTi4}
              onChange={(e) => setBrightTi4(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#A8E6A1]"
            />
          </div>

          <button
            onClick={handleSimulate}
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-signal px-4 py-3 text-base font-semibold text-night surface disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {t(T.run)}
          </button>

          {error && (
            <div className="rounded-lg border border-line bg-night px-3 py-2 text-sm text-mist">
              {error}
            </div>
          )}
        </div>

        {/* Output */}
        <div className="rounded-lg border border-line bg-night p-4 lg:col-span-6">
          {result ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm text-moss">
                    {t(SCORE_MEANING)}
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-medium text-mist">
                      {Math.round(result.risk_score * 100)}%
                    </span>
                    <span className="text-sm text-moss">
                      {t(T.dryHeat)}: {Math.round(result.dry_heat_index * 100)}/100
                    </span>
                  </div>
                </div>
                <RiskBadge level={result.risk_level} size="md" />
              </div>

              <div className="text-sm text-moss">
                {t(T.area)}: {result.protected_area_name ?? t(T.outside)}
              </div>

              <WhyThisScore explanation={result.explanation} />

              {result.advisory && (
                <div className="space-y-2.5 border-t border-line pt-3">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-signal">
                    <Sparkles className="h-3.5 w-3.5" />
                    {t(T.alertText)} ({result.advisory.model_used.startsWith("template") ? t(T.template) : "Gemini"})
                  </div>
                  <p className="rounded-lg border border-line bg-canopy p-3 text-sm leading-relaxed text-mist">
                    {result.advisory.alert_khmer}
                  </p>
                  <p className="text-sm leading-relaxed text-moss">
                    {result.advisory.alert_english}
                  </p>
                </div>
              )}

              <div className="text-sm text-moss">{t(T.model)}: {result.model_backend}</div>
            </div>
          ) : (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-moss">
              <Sliders className="mb-2 h-8 w-8 text-moss" />
              <p className="text-sm font-medium text-mist">{t(T.ready)}</p>
              <p className="mt-1 max-w-xs text-sm">{t(T.readyHint)}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
