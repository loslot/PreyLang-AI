"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  BellRing,
  Database,
  Flame,
  Layers,
  Loader2,
  RefreshCw,
  ThermometerSun,
  Upload,
} from "lucide-react";
import AnalyticsCharts from "@/components/AnalyticsCharts";
import HotspotDrawer from "@/components/HotspotDrawer";
import RiskSimulator from "@/components/RiskSimulator";
import { SCORE_MEANING, fmt, formatScore, scoreStatusLabel } from "@/lib/scoreLabels";
import {
  ApiError,
  fetchHealth,
  getAdminKey,
  setAdminKey,
  fetchHotspots,
  fetchProtectedAreas,
  ingestFirmsCsv,
  ingestSampleFirms,
  regenerateAdvisory,
  type HealthResponse,
  type IngestSummaryResponse,
  type Hotspot,
  type ProtectedAreasGeoJSON,
  type RiskLevel,
} from "@/lib/api";

const WildfireMap = dynamic(() => import("@/components/WildfireMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[500px] w-full items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading Cambodia satellite map...
    </div>
  ),
});

const RISK_PILL_STYLES: Record<RiskLevel, string> = {
  LOW: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  MEDIUM: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  HIGH: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  CRITICAL: "bg-red-500/15 text-red-300 border-red-500/30",
};

export default function DashboardPage() {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [riskCounts, setRiskCounts] = useState<Record<RiskLevel, number>>({
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
    CRITICAL: 0,
  });
  const [avgTemp, setAvgTemp] = useState<number | null>(null);
  const [avgWind, setAvgWind] = useState<number | null>(null);
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [unscoredCount, setUnscoredCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const [protectedAreas, setProtectedAreas] = useState<ProtectedAreasGeoJSON | null>(null);
  const [showProtectedAreas, setShowProtectedAreas] = useState(true);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  // Filters
  const [riskFilter, setRiskFilter] = useState<string>("ALL");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [protectedAreaFilter, setProtectedAreaFilter] = useState<string>("");

  // Selection & Loading states
  const [selectedHotspot, setSelectedHotspot] = useState<Hotspot | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [ingesting, setIngesting] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    setErrorMessage(null);
    try {
      const [hotspotRes, layersRes, healthRes] = await Promise.all([
        fetchHotspots({
          risk_level: riskFilter,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          protected_area: protectedAreaFilter || undefined,
        }),
        fetchProtectedAreas(),
        fetchHealth().catch(() => null),
      ]);

      setHotspots(hotspotRes.items);
      setRiskCounts(hotspotRes.risk_counts);
      setAvgTemp(hotspotRes.avg_temp_max_c);
      setAvgWind(hotspotRes.avg_wind_speed_kmh);
      setActiveAlerts(hotspotRes.active_alerts_count);
      setUnscoredCount(hotspotRes.unscored_count);
      setTotalCount(hotspotRes.total);
      setProtectedAreas(layersRes);
      if (healthRes) setHealth(healthRes);

      setSelectedHotspot((prev) => {
        if (!prev) return null;
        return hotspotRes.items.find((item) => item.id === prev.id) ?? prev;
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Backend unavailable: ${err.message}`
          : "Failed to load wildfire data."
      );
    } finally {
      setLoadingData(false);
    }
  }, [riskFilter, startDate, endDate, protectedAreaFilter]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  /** Ask for the admin key once per browser tab. Returns false if the user cancels. */
  function ensureAdminKey(): boolean {
    if (getAdminKey()) return true;
    const key = window.prompt("Admin key (X-Admin-Key) for import and alert actions:");
    if (!key) return false;
    setAdminKey(key.trim());
    return true;
  }

  function adminError(err: unknown, fallback: string): string {
    if (err instanceof ApiError && err.status === 401) {
      setAdminKey(null);
      return "Admin key missing or wrong. Try again to enter it.";
    }
    return err instanceof Error ? err.message : fallback;
  }

  function importSummary(summary: IngestSummaryResponse): string {
    const scored = summary.score_status_counts.ok ?? 0;
    return (
      `${summary.source}: ${summary.inserted} new and ${summary.duplicates_updated} already stored ` +
      `detections in Cambodia (${summary.outside_cambodia_rows} outside, ${summary.invalid_rows} invalid rows skipped). ` +
      `${scored} scored, ${summary.cambodia_rows_matched - scored} without a score` +
      (summary.weather_unavailable_cells ? `, weather unavailable for ${summary.weather_unavailable_cells} areas` : "") +
      `. ${summary.advisories_generated} alert drafts created.`
    );
  }

  async function handleLoadSample() {
    if (!ensureAdminKey()) return;
    setIngesting(true);
    setErrorMessage(null);
    setBannerMessage(null);
    try {
      const summary = await ingestSampleFirms();
      setBannerMessage(importSummary(summary));
      await loadDashboard();
    } catch (err) {
      setErrorMessage(adminError(err, "Sample import failed."));
    } finally {
      setIngesting(false);
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ensureAdminKey()) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setIngesting(true);
    setErrorMessage(null);
    setBannerMessage(null);
    try {
      const summary = await ingestFirmsCsv(file);
      setBannerMessage(importSummary(summary));
      await loadDashboard();
    } catch (err) {
      setErrorMessage(adminError(err, "CSV upload failed."));
    } finally {
      setIngesting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRegenerateAdvisory(hotspotId: number) {
    if (!ensureAdminKey()) return;
    setRegenerating(true);
    setErrorMessage(null);
    try {
      const updatedAdvisory = await regenerateAdvisory(hotspotId);
      setHotspots((prev) =>
        prev.map((h) => (h.id === hotspotId ? { ...h, latest_advisory: updatedAdvisory } : h))
      );
      setSelectedHotspot((prev) =>
        prev && prev.id === hotspotId ? { ...prev, latest_advisory: updatedAdvisory } : prev
      );
      await loadDashboard();
    } catch (err) {
      setErrorMessage(adminError(err, "Could not create the alert draft."));
    } finally {
      setRegenerating(false);
    }
  }

  const protectedAreaNames = useMemo(() => {
    const fromGeo = protectedAreas?.features.map((f) => f.properties.name) ?? [];
    return Array.from(new Set(fromGeo)).sort();
  }, [protectedAreas]);

  const highCriticalCount = (riskCounts.HIGH ?? 0) + (riskCounts.CRITICAL ?? 0);

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-red-600 shadow-lg shadow-orange-500/20">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                Cambodia Wildfire Risk &amp; Early Warning Hub
              </h1>
              <p className="text-xs text-slate-400">
                NASA FIRMS • Open-Meteo Telemetry • ODC Protected Areas • Gemini ភាសាខ្មែរ Alerts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {health && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  health.database === "connected"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-red-500/30 bg-red-500/10 text-red-300"
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                DB: {health.database}
              </span>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={ingesting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-amber-400" />
              Upload FIRMS CSV (admin)
            </button>

            <button
              onClick={handleLoadSample}
              disabled={ingesting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {ingesting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Import sample (admin)
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {health && !health.ml_model_loaded && (
          <div role="alert" className="rounded-xl border border-slate-500/50 bg-slate-800/60 px-4 py-3 text-xs text-slate-100">
            <strong>Model unavailable: no scores are shown.</strong> {health.model_detail}
          </div>
        )}
        {health && !health.border_filter.startsWith("polygon") && (
          <div role="alert" className="rounded-xl border border-slate-500/50 bg-slate-800/60 px-4 py-3 text-xs text-slate-100">
            <strong>Cambodia border file missing:</strong> detections are filtered with a rough box,
            so some points near the border may be in Thailand, Laos or Vietnam.
          </div>
        )}
        {bannerMessage && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            {bannerMessage}
          </div>
        )}
        {errorMessage && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {errorMessage}
          </div>
        )}

        {/* KPI Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>NASA detections in Cambodia</span>
              <Flame className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-white">{totalCount}</div>
            <div className="mt-1 text-xs text-slate-400">
              {unscoredCount > 0 ? `${unscoredCount} without a model score` : "All have a model score"}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span title={SCORE_MEANING.en}>High / Critical score</span>
              <AlertOctagon className="h-4 w-4 text-red-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-red-400">{highCriticalCount}</div>
            <div className="mt-1 text-xs text-slate-400">
              {riskCounts.CRITICAL} Critical • {riskCounts.HIGH} High
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Avg Max Temp &amp; Wind</span>
              <ThermometerSun className="h-4 w-4 text-orange-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-white">
              {avgTemp !== null ? `${avgTemp.toFixed(1)} °C` : "—"}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              Avg Wind: {avgWind !== null ? `${avgWind.toFixed(1)} km/h` : "—"}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Khmer alert drafts</span>
              <BellRing className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-emerald-400">{activeAlerts}</div>
            <div className="mt-1 text-xs text-slate-400">
              Alert drafts (not sent)
            </div>
          </div>
        </section>

        {/* Filter Bar */}
        <section className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Risk Level</label>
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              >
                <option value="ALL">All Levels</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Protected Area</label>
              <select
                value={protectedAreaFilter}
                onChange={(e) => setProtectedAreaFilter(e.target.value)}
                className="w-full max-w-[calc(100vw-5rem)] truncate sm:max-w-xs rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              >
                <option value="">All Cambodia Zones</option>
                {protectedAreaNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            {(riskFilter !== "ALL" || protectedAreaFilter || startDate || endDate) && (
              <button
                onClick={() => {
                  setRiskFilter("ALL");
                  setProtectedAreaFilter("");
                  setStartDate("");
                  setEndDate("");
                }}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Reset
              </button>
            )}
          </div>

          <button
            onClick={() => setShowProtectedAreas((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              showProtectedAreas
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-slate-700 bg-slate-950 text-slate-400"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Protected Areas Layer {showProtectedAreas ? "ON" : "OFF"}
          </button>
        </section>

        {/* Interactive Map + Empty State CTA */}
        <section className="space-y-3">
          {hotspots.length === 0 && !loadingData && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <span>
                No data for this filter. An admin can import the bundled NASA FIRMS sample file.
              </span>
              <button
                onClick={handleLoadSample}
                disabled={ingesting}
                className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-400"
              >
                Import sample (admin)
              </button>
            </div>
          )}

          <WildfireMap
            hotspots={hotspots}
            protectedAreas={protectedAreas}
            showProtectedAreas={showProtectedAreas}
            selectedHotspotId={selectedHotspot?.id ?? null}
            onSelectHotspot={(spot) => setSelectedHotspot(spot)}
          />
        </section>

        {/* Analytics Charts */}
        <AnalyticsCharts hotspots={hotspots} riskCounts={riskCounts} />

        {/* What-If Risk Simulator */}
        <RiskSimulator />

        {/* Recent Hotspots Table */}
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-white">Active Hotspot Feed</h2>
              <p className="text-xs text-slate-400">
                Click any row to open the Khmer early-warning advisory drawer
              </p>
            </div>
            <span className="text-xs text-slate-400">
              {totalCount > hotspots.length
                ? `Showing newest ${hotspots.length} of ${totalCount}`
                : `${totalCount} records`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Protected Area / Location</th>
                  <th className="px-4 py-2.5">FRP (MW)</th>
                  <th className="px-4 py-2.5">Weather</th>
                  <th className="px-4 py-2.5" title={SCORE_MEANING.en}>Score</th>
                  <th className="px-4 py-2.5">Khmer Alert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {hotspots.slice(0, 25).map((spot) => (
                  <tr
                    key={spot.id}
                    onClick={() => setSelectedHotspot(spot)}
                    className="cursor-pointer transition hover:bg-slate-800/50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-slate-300">
                      {spot.acq_date} <span className="text-slate-500">{spot.acq_time}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">
                        {spot.protected_area_name || "Outside protected areas"}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {spot.latitude.toFixed(3)}°N, {spot.longitude.toFixed(3)}°E
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-amber-300">
                      {spot.frp.toFixed(1)}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {spot.weather
                        ? `${fmt(spot.weather.temp_max_c, 1, "°C")} • ${fmt(spot.weather.wind_speed_kmh, 0, " km/h")}`
                        : "Unavailable"}
                    </td>
                    <td className="px-4 py-3">
                      {spot.risk_level ? (
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            RISK_PILL_STYLES[spot.risk_level]
                          }`}
                        >
                          {spot.risk_level} ({formatScore(spot)})
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-slate-600 bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
                          {scoreStatusLabel(spot.score_status).en}
                        </span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-slate-300">
                      {spot.latest_advisory?.alert_khmer || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <HotspotDrawer
        hotspot={selectedHotspot}
        isRegenerating={regenerating}
        onClose={() => setSelectedHotspot(null)}
        onRegenerateAdvisory={handleRegenerateAdvisory}
      />
    </div>
  );
}
