"use client";

import { useMemo } from "react";
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Popup,
  TileLayer,
  Tooltip,
} from "react-leaflet";
import type { PathOptions } from "leaflet";
import type { Hotspot, ProtectedAreasGeoJSON, RiskLevel } from "@/lib/api";
import { SCORE_MEANING, formatScore, scoreStatusLabel } from "@/lib/scoreLabels";

const UNSCORED_COLOR = "#94a3b8";

/** Build popup content with DOM text nodes only: GeoJSON text is never parsed as HTML. */
function protectedAreaPopup(props: Record<string, unknown>): HTMLElement {
  const asText = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
  const root = document.createElement("div");
  root.style.cssText = "font-size:12px;line-height:1.4;color:#0f172a;";
  const title = document.createElement("strong");
  title.textContent = asText(props.name) || "Protected area";
  root.appendChild(title);
  const lines = [
    asText(props.categor_en ?? props.category),
    asText(props.province),
    props.size_ha ? `${asText(props.size_ha)} ha` : "",
  ].filter(Boolean);
  for (const line of lines) {
    const div = document.createElement("div");
    div.textContent = line;
    root.appendChild(div);
  }
  const src = document.createElement("div");
  src.style.cssText = "color:#64748b;margin-top:2px;";
  src.textContent = "Source: Open Development Cambodia";
  root.appendChild(src);
  return root;
}

interface WildfireMapProps {
  hotspots: Hotspot[];
  protectedAreas: ProtectedAreasGeoJSON | null;
  showProtectedAreas: boolean;
  selectedHotspotId: number | null;
  onSelectHotspot: (hotspot: Hotspot) => void;
}

const RISK_COLORS: Record<RiskLevel, string> = {
  LOW: "#10b981",
  MEDIUM: "#f59e0b",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

const CAMBODIA_CENTER: [number, number] = [12.5657, 104.991];

export default function WildfireMap({
  hotspots,
  protectedAreas,
  showProtectedAreas,
  selectedHotspotId,
  onSelectHotspot,
}: WildfireMapProps) {
  const geoJsonKey = useMemo(
    () => `pa-${protectedAreas?.features.length ?? 0}-${showProtectedAreas}`,
    [protectedAreas, showProtectedAreas]
  );

  const areaStyle: PathOptions = {
    color: "#34d399",
    weight: 1.8,
    opacity: 0.8,
    fillColor: "#10b981",
    fillOpacity: 0.14,
  };

  return (
    <div className="relative h-[500px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <MapContainer
        center={CAMBODIA_CENTER}
        zoom={7}
        minZoom={6}
        maxZoom={14}
        className="h-full w-full z-0"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {showProtectedAreas && protectedAreas && (
          <GeoJSON
            key={geoJsonKey}
            data={protectedAreas as unknown as GeoJSON.GeoJsonObject}
            style={areaStyle}
            onEachFeature={(feature, layer) => {
              layer.bindPopup(() => protectedAreaPopup(feature.properties || {}));
            }}
          />
        )}

        {hotspots.map((spot) => {
          const color = spot.risk_level ? RISK_COLORS[spot.risk_level] : UNSCORED_COLOR;
          const score = formatScore(spot);
          const riskText = spot.risk_level
            ? `${spot.risk_level} (${score})`
            : scoreStatusLabel(spot.score_status).en;
          const isSelected = spot.id === selectedHotspotId;
          const baseRadius = Math.min(Math.max(6, Math.sqrt(spot.frp) * 1.45), 18);

          return (
            <CircleMarker
              key={spot.id}
              center={[spot.latitude, spot.longitude]}
              radius={isSelected ? baseRadius + 4 : baseRadius}
              pathOptions={{
                color: isSelected ? "#ffffff" : color,
                weight: isSelected ? 3 : 1.5,
                fillColor: color,
                fillOpacity: isSelected ? 0.95 : 0.78,
              }}
              eventHandlers={{
                click: () => onSelectHotspot(spot),
              }}
            >
              <Tooltip direction="top" offset={[0, -6]}>
                <div className="text-xs font-medium text-slate-900">
                  <div>
                    {riskText} • FRP {spot.frp.toFixed(1)} MW
                  </div>
                  <div className="text-slate-600">
                    {spot.protected_area_name || `${spot.latitude.toFixed(2)}°N, ${spot.longitude.toFixed(2)}°E`}
                  </div>
                </div>
              </Tooltip>
              <Popup>
                <div className="min-w-[190px] text-xs text-slate-900 space-y-1">
                  <div className="font-bold text-sm">
                    {riskText}
                  </div>
                  <div className="text-slate-600">{SCORE_MEANING.en}</div>
                  <div>
                    <strong>Area:</strong> {spot.protected_area_name || "Outside protected areas"}
                  </div>
                  <div>
                    <strong>FRP:</strong> {spot.frp.toFixed(1)} MW • <strong>TI4:</strong> {spot.bright_ti4.toFixed(1)} K
                  </div>
                  <div>
                    <strong>Date:</strong> {spot.acq_date} {spot.acq_time} UTC
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {/* Map Legend */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-[400] rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs backdrop-blur-md">
        <div className="mb-1.5 font-semibold text-slate-200">Chance of NASA fire detection tomorrow</div>
        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as RiskLevel[]).map((level) => (
            <span key={level} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: RISK_COLORS[level] }}
              />
              {level}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: UNSCORED_COLOR }} />
            No score
          </span>
          {showProtectedAreas && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-emerald-400 bg-emerald-500/30" />
              Protected Area
            </span>
          )}
        </div>
      </div>
    </div>
  );
}