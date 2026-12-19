/** Shared map constants and types (kept apart so pages can import them without loading MapLibre). */
export type LayerKey = "fires" | "protected" | "admin" | "wind" | "risk" | "zones" | "cpa" | "villages";
export const DEFAULT_LAYERS: Record<LayerKey, boolean> = { fires: true, protected: true, admin: true, wind: false, risk: false, zones: false, cpa: false, villages: true };
export const CAMBODIA_BOUNDS: [[number, number], [number, number]] = [[102.3, 10.4], [107.65, 14.7]];
export type Focus = { bbox: [number, number, number, number] } | { lat: number; lon: number; zoom?: number };
