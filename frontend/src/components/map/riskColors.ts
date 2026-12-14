/** Risk level colours shared by every map (public map, admin dashboard map, risk grid). */
export const RISK_MAP_COLORS = { CRITICAL: "#DC2626", HIGH: "#F97316", MEDIUM: "#FBBF24", LOW: "#FEF08A", NONE: "#94A3B8" } as const;

/** Sentinel-2 cloudless imagery (EOX), the same satellite photo as the public map. */
export const EOX_TILES = ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg"];
