"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Hotspot, RiskLevel } from "@/lib/api";

interface AnalyticsChartsProps {
  hotspots: Hotspot[];
  riskCounts: Record<RiskLevel, number>;
}

const RISK_CHART_COLORS: Record<RiskLevel, string> = {
  LOW: "#10b981",
  MEDIUM: "#f59e0b",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

export default function AnalyticsCharts({ hotspots, riskCounts }: AnalyticsChartsProps) {
  const distributionData = (["LOW", "MEDIUM", "HIGH", "CRITICAL"] as RiskLevel[]).map((level) => ({
    level,
    count: riskCounts[level] ?? 0,
    fill: RISK_CHART_COLORS[level],
  }));

  // Only detections with a real score and real weather; nothing is filled with zeros.
  const weatherTrendData = hotspots
    .filter(
      (h) =>
        h.risk_score !== null &&
        h.weather?.temp_max_c != null &&
        h.weather?.wind_speed_kmh != null
    )
    .slice(0, 12)
    .reverse()
    .map((h) => ({
      label: `#${h.id}`,
      riskPct: Math.round((h.risk_score as number) * 100),
      tempC: Number((h.weather!.temp_max_c as number).toFixed(1)),
      windKmh: Number((h.weather!.wind_speed_kmh as number).toFixed(1)),
    }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-white">Risk Level Distribution</h3>
        <p className="mb-3 text-xs text-slate-400">
          Detections with a model score, by level
        </p>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={distributionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="level" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Bar isAnimationActive={false} dataKey="count" radius={[6, 6, 0, 0]}>
                {distributionData.map((entry) => (
                  <Cell key={entry.level} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-white">Model score and weather, recent scored detections</h3>
        <p className="mb-3 text-xs text-slate-400">
          Score = chance that NASA detects fire in the same 0.25° area tomorrow. Weather is shown for context only.
        </p>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={weatherTrendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Bar isAnimationActive={false} dataKey="riskPct" name="Score (%)" fill="#f97316" radius={[4, 4, 0, 0]} />
              <Line isAnimationActive={false}
                type="monotone"
                dataKey="tempC"
                name="Temp (°C)"
                stroke="#f43f5e"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line isAnimationActive={false}
                type="monotone"
                dataKey="windKmh"
                name="Wind (km/h)"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
