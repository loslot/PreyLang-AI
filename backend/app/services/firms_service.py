import io
import json
from datetime import date, datetime
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from app.config import get_settings


def snap_to_grid(value: float, step: float = 0.25) -> float:
    """Snap latitude or longitude to a 0.25-degree grid cell for weather caching."""
    return round(round(value / step) * step, 4)


def is_within_cambodia(lat: float, lon: float) -> bool:
    """Return True if coordinates fall inside the Cambodia bounding box."""
    settings = get_settings()
    return (
        settings.cambodia_min_lat <= lat <= settings.cambodia_max_lat
        and settings.cambodia_min_lon <= lon <= settings.cambodia_max_lon
    )


@lru_cache(maxsize=1)
def load_protected_areas() -> Dict[str, Any]:
    """Load Cambodia protected areas GeoJSON FeatureCollection from disk."""
    settings = get_settings()
    path = Path(settings.protected_areas_path)
    if not path.is_absolute():
        path = Path(__file__).resolve().parent.parent.parent / path
    if not path.exists():
        return {"type": "FeatureCollection", "features": []}
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _point_in_ring(lon: float, lat: float, ring: List[List[float]]) -> bool:
    """Ray-casting point-in-polygon check for a single linear ring."""
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        intersects = ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def _point_in_polygon(lon: float, lat: float, coordinates: List[List[List[float]]]) -> bool:
    """Check outer ring and subtract holes for a GeoJSON Polygon."""
    if not coordinates or not _point_in_ring(lon, lat, coordinates[0]):
        return False
    for hole in coordinates[1:]:
        if _point_in_ring(lon, lat, hole):
            return False
    return True


def find_protected_area(lat: float, lon: float) -> Optional[str]:
    """Return the name of the Cambodia protected area containing (lat, lon), if any."""
    geojson = load_protected_areas()
    for feature in geojson.get("features", []):
        geom = feature.get("geometry") or {}
        geom_type = geom.get("type")
        coords = geom.get("coordinates") or []
        name = (feature.get("properties") or {}).get("name")
        if not name:
            continue
        if geom_type == "Polygon" and _point_in_polygon(lon, lat, coords):
            return str(name)
        if geom_type == "MultiPolygon":
            for poly_coords in coords:
                if _point_in_polygon(lon, lat, poly_coords):
                    return str(name)
    return None


def _parse_date(raw: Any) -> date:
    if isinstance(raw, date):
        return raw
    text = str(raw).strip()
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return date.today()


def _normalize_confidence(raw: Any) -> str:
    val = str(raw).strip().lower()
    if val in {"h", "high"}:
        return "high"
    if val in {"l", "low"}:
        return "low"
    if val in {"n", "nominal", "medium"}:
        return "nominal"
    try:
        numeric = float(val)
        if numeric >= 80:
            return "high"
        if numeric >= 40:
            return "nominal"
        return "low"
    except ValueError:
        return val or "nominal"


def parse_firms_csv(csv_bytes: bytes) -> Tuple[List[Dict[str, Any]], int]:
    """Parse NASA FIRMS CSV bytes and filter rows to Cambodia's bounding box."""
    df = pd.read_csv(io.BytesIO(csv_bytes))
    df.columns = [str(c).strip().lower() for c in df.columns]
    total_rows = len(df)

    if "latitude" not in df.columns or "longitude" not in df.columns:
        raise ValueError("CSV must contain 'latitude' and 'longitude' columns.")

    records: List[Dict[str, Any]] = []
    for _, row in df.iterrows():
        try:
            lat = float(row["latitude"])
            lon = float(row["longitude"])
        except (TypeError, ValueError):
            continue

        if not is_within_cambodia(lat, lon):
            continue

        bright_ti4 = float(row.get("bright_ti4", row.get("brightness", 330.0)) or 330.0)
        bright_ti5 = float(row.get("bright_ti5", row.get("bright_t31", 298.0)) or 298.0)
        frp = float(row.get("frp", 15.0) or 15.0)
        acq_date = _parse_date(row.get("acq_date", date.today().isoformat()))
        acq_time_raw = str(row.get("acq_time", "1200")).split(".")[0].strip()
        acq_time = acq_time_raw.zfill(4)[:16]
        confidence = _normalize_confidence(row.get("confidence", "nominal"))
        daynight = str(row.get("daynight", "D")).strip().upper()[:1] or "D"
        if daynight not in {"D", "N"}:
            daynight = "D"

        records.append(
            {
                "acq_date": acq_date,
                "acq_time": acq_time,
                "latitude": round(lat, 6),
                "longitude": round(lon, 6),
                "lat_grid": snap_to_grid(lat),
                "lon_grid": snap_to_grid(lon),
                "bright_ti4": round(bright_ti4, 2),
                "bright_ti5": round(bright_ti5, 2),
                "frp": round(max(0.0, frp), 2),
                "confidence": confidence,
                "daynight": daynight,
                "protected_area_name": find_protected_area(lat, lon),
            }
        )

    return records, total_rows
