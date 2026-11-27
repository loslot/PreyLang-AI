"use client";

import { useState } from "react";
import { Loader2, Play, ShieldCheck, Sliders, Sparkles } from "lucide-react";
import { runRiskPrediction, type PredictResponse, type RiskLevel } from "@/lib/api";

interface RiskSimulatorProps {
  onSimulatedSaved: () => void;
}

const PRESET_LOCATIONS = [
  { label: "Prey Lang Wildlife Sanctuary", lat: 13.18, lon: 105.45 },
  { label: "Kulen Promtep Wildlife Sanctuary", lat: 14.08, lon: 104.58 },
  { label: "Keo Seima Wildlife Sanctuary", lat: 12.29, lon: 106.95 },
  { label: "Cardamom Mountains National Park", lat: 11.79, lon: 103.48 },
  { label: "Virachey National Park", lat: 14.29, lon: 107.01 },
];

const LEVEL_STYLES: Record<RiskLevel, string> = {
  LOW: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  MEDIUM: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  HIGH: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  CRITICAL: "border-red-500/40 bg-red-500/15 text-red-300",
};

export default function RiskSimulator({ onSimulatedSaved }: RiskSimulatorProps) {
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [tempMaxC, setTempMaxC] = useState(38.0);
  const [windSpeedKmh, setWindSpeedKmh] = useState(24.0);
  const [soilMoisture, setSoilMoisture] = useState(0.11);
  const [precipMm, setPrecipMm] = useState(0.0);
  const [maxFrp, setMaxFrp] = useState(65.0);
  const [brightTi4, setBrightTi4] = useState(358.0);
  const [fireCount, setFireCount] = useState(3);
  const [saveToDb, setSaveToDb] = useState(true);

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
        protected_area_name: preset.label,
        generate_advisory: true,
        save_to_db: saveToDb,
      });
      setResult(response);
      if (saveToDb) {
        onSimulatedSaved();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prediction request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <Sliders className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">What-If Risk Simulator</h2>
            <p className="text-xs text-slate-400">
              Adjust weather, soil &amp; fire telemetry to run live ML scoring + Gemini Khmer warning
            </p>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={saveToDb}
            onChange={(e) => setSaveToDb(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-amber-500"
          />
          Pin simulated hotspot to map &amp; PostgreSQL
        </label>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-4 lg:col-span-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Target Cambodia Protected Area
            </label>
            <select
              value={selectedPresetIdx}
              onChange={(e) => setSelectedPresetIdx(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
            >
              {PRESET_LOCATIONS.map((loc, idx) => (
                <option key={loc.label} value={idx}>
                  {loc.label} ({loc.lat}°N, {loc.lon}°E)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Max Temperature</span>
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
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Wind Speed</span>
                <span className="font-semibold text-sky-300">{windSpeedKmh.toFixed(1)} km/h</span>
              </div>
              <input
                type="range"
                min={2}
                max={55}
                step={1}
                value={windSpeedKmh}
                onChange={(e) => setWindSpeedKmh(Number(e.target.value))}
                className="mt-1.5 w-full accent-sky-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Soil Moisture (0–7 cm)</span>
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
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Fire Radiative Power (FRP)</span>
                <span className="font-semibold text-amber-300">{maxFrp.toFixed(0)} MW</span>
              </div>
              <input
                type="range"
                min={5}
                max={150}
                step={5}
                value={maxFrp}
                onChange={(e) => setMaxFrp(Number(e.target.value))}
                className="mt-1.5 w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Precipitation</span>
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
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Cluster Fire Count</span>
                <span className="font-semibold text-orange-300">{fireCount} hotspots</span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={1}
                value={fireCount}
                onChange={(e) => setFireCount(Number(e.target.value))}
                className="mt-1.5 w-full accent-orange-500"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Brightness Temperature (TI4)</span>
              <span className="font-semibold text-slate-200">{brightTi4.toFixed(0)} K</span>
            </div>
            <input
              type="range"
              min={305}
              max={410}
              step={1}
              value={brightTi4}
              onChange={(e) => setBrightTi4(Number(e.target.value))}
              className="mt-1.5 w-full accent-amber-400"
            />
          </div>

          <button
            onClick={handleSimulate}
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Run Live ML Prediction &amp; Khmer Advisory
          </button>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
        </div>

        {/* Output */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-6">
          {result ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-400">Predicted Wildfire Risk</div>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-white">
                      {Math.round(result.risk_score * 100)}%
                    </span>
                    <span className="text-xs text-slate-400">
                      Dry Heat Index: {Math.round(result.dry_heat_index * 100)}/100
                    </span>
                  </div>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    LEVEL_STYLES[result.risk_level]
                  }`}
                >
                  {result.risk_level}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {Object.entries(result.feature_importance_summary).map(([key, val]) => (
                  <div key={key} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
                    <div className="truncate text-[11px] capitalize text-slate-400">
                      {key.replaceAll("_", " ")}
                    </div>
                    <div className="mt-0.5 font-semibold text-slate-100">
                      {Math.round(val * 100)}%
                    </div>
                  </div>
                ))}
              </div>

              {result.advisory && (
                <div className="space-y-2.5 border-t border-slate-800 pt-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Generated Khmer Advisory ({result.advisory.model_used})
                  </div>
                  <p className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-xs leading-relaxed text-slate-100">
                    {result.advisory.alert_khmer}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-400">
                    {result.advisory.alert_english}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Backend: {result.model_backend}</span>
                {result.hotspot_id && (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Saved as Hotspot #{result.hotspot_id}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-slate-400">
              <Sliders className="mb-2 h-8 w-8 text-slate-600" />
              <p className="text-sm font-medium text-slate-300">Ready to Simulate</p>
              <p className="mt-1 max-w-xs text-xs">
                Move the sliders to test extreme heat, dry soil, or high FRP conditions and run{" "}
                <code className="text-amber-300">POST /api/v1/predict</code>.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
