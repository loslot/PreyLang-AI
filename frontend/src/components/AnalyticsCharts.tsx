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

  const weatherTrendData = hotspots
    .slice(0, 12)
    .reverse()
    .map((h) => ({
      label: `#${h.id}`,
      riskPct: Math.round(h.risk_score * 100),
      tempC: h.weather ? Number(h.weather.temp_max_c.toFixed(1)) : 0,
      windKmh: h.weather ? Number(h.weather.wind_speed_kmh.toFixed(1)) : 0,
    }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-white">Risk Level Distribution</h3>
        <p className="mb-3 text-xs text-slate-400">
          ML classification breakdown across filtered Cambodia hotspots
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
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                {distributionData.map((entry) => (
                  <Cell key={entry.level} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-white">Weather Telemetry vs. ML Risk (%)</h3>
        <p className="mb-3 text-xs text-slate-400">
          Max temperature (°C), wind speed (km/h), and predicted risk probability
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
              <Bar dataKey="riskPct" name="Risk (%)" fill="#f97316" radius={[4, 4, 0, 0]} />
              <Line
                type="monotone"
                dataKey="tempC"
                name="Temp (°C)"
                stroke="#f43f5e"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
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
