"""NASA FIRMS CSV parsing and Cambodia geography (border + ODC protected areas).

Rules:
- Only real VIIRS columns are accepted. Missing or invalid values are never filled in;
  such rows are skipped and counted as invalid.
- A point is "in Cambodia" only if it falls inside the real border polygon. The bounding
  box is used only as a fast pre-filter. If the border file is missing, the bbox is used
  and /health reports it so the gap is visible.
"""

import io
import json
import logging
from dataclasses import dataclass, field
from datetime import date, datetime
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd
from shapely import STRtree
from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry
from shapely.ops import unary_union
from shapely.prepared import prep

from app.config import BASE_DIR, get_settings

logger = logging.getLogger(__name__)

REQUIRED_FIRMS_COLUMNS = (
    "latitude",
    "longitude",
    "bright_ti4",
    "bright_ti5",
    "frp",
    "acq_date",
    "acq_time",
)


def snap_to_grid(value: float, step: float = 0.25) -> float:
    """Snap latitude or longitude to the 0.25-degree grid used by the model."""
    return round(round(value / step) * step, 4)


def _resolve(path_str: str) -> Path:
    path = Path(path_str)
    return path if path.is_absolute() else BASE_DIR / path


def _read_geojson(path: Path) -> Dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if data.get("type") != "FeatureCollection":
        raise ValueError(f"{path.name} is not a GeoJSON FeatureCollection")
    return data


# ---------------------------------------------------------------------------
# Cambodia border
# ---------------------------------------------------------------------------


@dataclass
class _Border:
    mode: str  # "polygon" or "bbox"
    detail: str
    prepared: Any = None


@lru_cache(maxsize=1)
def _load_border() -> _Border:
    settings = get_settings()
    path = _resolve(settings.cambodia_border_path)
    if not path.exists():
        logger.warning("Cambodia border file %s missing: falling back to bounding box", path)
        return _Border(mode="bbox", detail=f"border file missing ({path.name}); using bounding box")
    try:
        data = _read_geojson(path)
        geom = unary_union([shape(f["geometry"]) for f in data["features"] if f.get("geometry")])
        if geom.is_empty:
            raise ValueError("border geometry is empty")
        return _Border(mode="polygon", detail=path.name, prepared=prep(geom))
    except Exception as exc:  # noqa: BLE001
        logger.error("Could not load Cambodia border %s: %s", path, exc)
        return _Border(mode="bbox", detail=f"border file invalid ({exc}); using bounding box")


def border_filter_status() -> Dict[str, str]:
    border = _load_border()
    return {"mode": border.mode, "detail": border.detail}


def _in_bbox(lat: float, lon: float) -> bool:
    s = get_settings()
    return s.cambodia_min_lat <= lat <= s.cambodia_max_lat and s.cambodia_min_lon <= lon <= s.cambodia_max_lon


def is_within_cambodia(lat: float, lon: float) -> bool:
    """True if the point is inside Cambodia's border (bbox pre-filter, then polygon)."""
    if not _in_bbox(lat, lon):
        return False
    border = _load_border()
    if border.mode != "polygon":
        return True
    return bool(border.prepared.covers(Point(lon, lat)))


# ---------------------------------------------------------------------------
# Protected areas (Open Development Cambodia)
# ---------------------------------------------------------------------------


@dataclass
class _ProtectedAreas:
    geojson: Dict[str, Any]
    geometries: List[BaseGeometry] = field(default_factory=list)
    names: List[str] = field(default_factory=list)
    tree: Optional[STRtree] = None


@lru_cache(maxsize=1)
def _load_protected_area_index() -> _ProtectedAreas:
    settings = get_settings()
    path = _resolve(settings.protected_areas_path)
    if not path.exists():
        logger.error("Protected areas file %s missing", path)
        return _ProtectedAreas(geojson={"type": "FeatureCollection", "features": []})

    data = _read_geojson(path)
    geometries: List[BaseGeometry] = []
    names: List[str] = []
    for feature in data["features"]:
        name = (feature.get("properties") or {}).get("name")
        geom_json = feature.get("geometry")
        if not name or not geom_json:
            continue
        geom = shape(geom_json)
        if not geom.is_valid:
            geom = geom.buffer(0)
        geometries.append(geom)
        names.append(str(name))
    tree = STRtree(geometries) if geometries else None
    return _ProtectedAreas(geojson=data, geometries=geometries, names=names, tree=tree)


def load_protected_areas() -> Dict[str, Any]:
    """Return the ODC protected areas GeoJSON FeatureCollection."""
    return _load_protected_area_index().geojson


def find_protected_area(lat: float, lon: float) -> Optional[str]:
    """Name of the protected area that contains (lat, lon), or None."""
    index = _load_protected_area_index()
    if index.tree is None:
        return None
    point = Point(lon, lat)
    candidates = sorted(int(i) for i in index.tree.query(point, predicate="covered_by"))
    if not candidates:
        return None
    # Overlapping areas: pick the smallest (most specific) polygon deterministically.
    best = min(candidates, key=lambda i: (index.geometries[i].area, i))
    return index.names[best]


def protected_area_geometry(name: Optional[str]):
    """Outline of a protected area by its name (case-insensitive), or None."""
    if not name:
        return None
    index = _load_protected_area_index()
    key = name.strip().lower()
    shapes = [g for n, g in zip(index.names, index.geometries) if n.strip().lower() == key]
    if not shapes:
        return None
    if len(shapes) == 1:
        return shapes[0]
    from shapely.ops import unary_union

    return unary_union(shapes)


@lru_cache(maxsize=1)
def _load_cpa_index():
    """Load optional ODC community-protected areas for point-in-polygon labels."""
    from app.config import get_settings
    path = _resolve(get_settings().cpa_path)
    try:
        data = _read_geojson(path)
        entries = []
        for feature in data.get("features", []):
            props, geom_json = feature.get("properties") or {}, feature.get("geometry")
            name = props.get("name") or props.get("name_en") or props.get("Name")
            if name and geom_json:
                geom = shape(geom_json)
                if not geom.is_valid:
                    geom = geom.buffer(0)
                entries.append((geom, str(name)))
        return entries
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        logger.info("Optional CPA lookup unavailable at %s: %s", path, exc)
        return []


def find_community_protected_area(lat: float, lon: float) -> Optional[str]:
    """Return the first local CPA polygon name containing the coordinate, if available."""
    point = Point(lon, lat)
    matches = [(geom.area, name) for geom, name in _load_cpa_index() if geom.covers(point)]
    return min(matches)[1] if matches else None


@lru_cache(maxsize=1)
def _load_management_zone_index():
    settings = get_settings()
    path = _resolve(settings.management_zones_path)
    try:
        data = _read_geojson(path)
        entries = []
        for feature in data.get("features", []):
            geometry = feature.get("geometry")
            properties = feature.get("properties") or {}
            if not geometry or not properties.get("zone_category"):
                continue
            geom = shape(geometry)
            if not geom.is_valid:
                geom = geom.buffer(0)
            entries.append((geom, properties))
        geometries = [entry[0] for entry in entries]
        return entries, STRtree(geometries) if geometries else None
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        logger.info("Optional management-zone lookup unavailable at %s: %s", path, exc)
        return [], None


def find_management_zone(lat: float, lon: float) -> Optional[Dict[str, Any]]:
    """Return the most specific ODC management zone at a coordinate, if available."""
    entries, tree = _load_management_zone_index()
    if tree is None:
        return None
    point = Point(lon, lat)
    indices = sorted(int(i) for i in tree.query(point, predicate="covered_by"))
    if not indices:
        return None
    _, props = min((entries[i] for i in indices), key=lambda item: (item[0].area, str(item[1].get("name", ""))))
    return {"name": props.get("name"), "category": props.get("zone_category")}


# ---------------------------------------------------------------------------
# FIRMS CSV parsing
# ---------------------------------------------------------------------------


def _parse_date(raw: Any) -> Optional[date]:
    text = str(raw).strip()
    for fmt in ("%Y-%m-%d", "%Y/%m/%d"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def _parse_time(raw: Any) -> Optional[str]:
    text = str(raw).strip().split(".")[0]
    if not text.isdigit() or len(text) > 4:
        return None
    text = text.zfill(4)
    hh, mm = int(text[:2]), int(text[2:])
    if hh > 23 or mm > 59:
        return None
    return text


def _normalize_confidence(raw: Any) -> Optional[str]:
    if raw is None or (isinstance(raw, float) and pd.isna(raw)):
        return None
    val = str(raw).strip().lower()
    mapping = {"h": "high", "high": "high", "n": "nominal", "nominal": "nominal", "l": "low", "low": "low"}
    return mapping.get(val)


def _float(raw: Any) -> Optional[float]:
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return None
    return None if pd.isna(val) else val


@dataclass
class ParsedFirms:
    records: List[Dict[str, Any]]
    total_rows: int
    invalid_rows: int
    outside_cambodia_rows: int
    other_satellite_rows: int = 0


# Imported: NOAA-20 and NOAA-21 VIIRS (stored as "N20" / "N21"). S-NPP and anything else is skipped.
# The model was trained on NOAA-20 only, so only N20 detections are scored (see scoring_service).
NOAA20_CODES = {"N20", "J1", "NOAA-20", "NOAA20", "NOAA_20"}
NOAA21_CODES = {"N21", "J2", "NOAA-21", "NOAA21", "NOAA_21"}
MODEL_SATELLITE = "N20"
SATELLITE_LABELS = {"N20": "NOAA-20", "N21": "NOAA-21"}


def normalize_satellite(raw: Any) -> Optional[str]:
    """'N20' / 'N21' for NOAA-20 / NOAA-21, None for any other satellite."""
    code = str(raw or "").strip().upper()
    if code in NOAA20_CODES:
        return "N20"
    if code in NOAA21_CODES:
        return "N21"
    return None


def parse_firms_csv(csv_bytes: bytes, max_rows: Optional[int] = None) -> ParsedFirms:
    """Parse a NASA FIRMS VIIRS CSV and keep valid detections inside Cambodia."""
    try:
        df = pd.read_csv(io.BytesIO(csv_bytes), dtype=str, keep_default_na=True)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"Could not read CSV: {exc}") from exc

    df.columns = [str(c).strip().lower() for c in df.columns]
    missing = [c for c in REQUIRED_FIRMS_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(
            "CSV is not a NASA FIRMS VIIRS file. Missing columns: " + ", ".join(missing)
        )
    if max_rows is not None and len(df) > max_rows:
        raise ValueError(f"CSV has {len(df)} rows; the limit is {max_rows}.")

    records: List[Dict[str, Any]] = []
    invalid = 0
    outside = 0
    other_sat = 0
    for row in df.to_dict(orient="records"):
        lat = _float(row.get("latitude"))
        lon = _float(row.get("longitude"))
        ti4 = _float(row.get("bright_ti4"))
        ti5 = _float(row.get("bright_ti5"))
        frp = _float(row.get("frp"))
        acq_date = _parse_date(row.get("acq_date"))
        acq_time = _parse_time(row.get("acq_time"))

        if (
            lat is None or lon is None or ti4 is None or ti5 is None or frp is None
            or acq_date is None or acq_time is None
            or not (-90 <= lat <= 90 and -180 <= lon <= 180)
            or not (150 <= ti4 <= 500 and 150 <= ti5 <= 500)
            or frp < 0
        ):
            invalid += 1
            continue

        if not is_within_cambodia(lat, lon):
            outside += 1
            continue

        daynight_raw = str(row.get("daynight") or "").strip().upper()[:1]
        satellite = normalize_satellite(row.get("satellite"))
        if satellite is None:
            other_sat += 1
            continue

        records.append(
            {
                "acq_date": acq_date,
                "acq_time": acq_time,
                "latitude": round(lat, 5),
                "longitude": round(lon, 5),
                "lat_grid": snap_to_grid(lat),
                "lon_grid": snap_to_grid(lon),
                "bright_ti4": round(ti4, 2),
                "bright_ti5": round(ti5, 2),
                "frp": round(frp, 2),
                "confidence": _normalize_confidence(row.get("confidence")) or "unknown",
                "daynight": daynight_raw if daynight_raw in {"D", "N"} else "U",
                "satellite": satellite,
                "protected_area_name": find_protected_area(lat, lon),
                **find_admin_area(lat, lon),
            }
        )

    return ParsedFirms(
        records=records,
        total_rows=len(df),
        invalid_rows=invalid,
        outside_cambodia_rows=outside,
        other_satellite_rows=other_sat,
    )


# ---------------------------------------------------------------------------
# Provinces / districts / communes (geoBoundaries KHM; see data/SOURCES.md)
# ---------------------------------------------------------------------------


@dataclass
class _AdminIndex:
    geometries: List[BaseGeometry] = field(default_factory=list)
    props: List[Dict[str, Optional[str]]] = field(default_factory=list)
    tree: Optional[STRtree] = None


@lru_cache(maxsize=1)
def _load_admin_index() -> _AdminIndex:
    path = _resolve(get_settings().admin_communes_path)
    if not path.exists():
        logger.warning("Admin areas file %s missing: province/district/commune will be empty", path)
        return _AdminIndex()
    data = _read_geojson(path)
    idx = _AdminIndex()
    for feat in data["features"]:
        geom = shape(feat["geometry"])
        if not geom.is_valid:
            geom = geom.buffer(0)
        idx.geometries.append(geom)
        idx.props.append(feat.get("properties") or {})
    idx.tree = STRtree(idx.geometries) if idx.geometries else None
    return idx


EMPTY_ADMIN = {"province": None, "district": None, "commune": None}


def find_admin_area(lat: float, lon: float) -> Dict[str, Optional[str]]:
    """Province, district and commune that contain the point (all None if outside every commune)."""
    idx = _load_admin_index()
    if idx.tree is None:
        return dict(EMPTY_ADMIN)
    pt = Point(lon, lat)
    for i in idx.tree.query(pt):
        if idx.geometries[int(i)].covers(pt):
            p = idx.props[int(i)]
            return {"province": p.get("province"), "district": p.get("district"), "commune": p.get("commune")}
    # Border points can fall in a gap of the simplified communes: use the nearest commune within ~2 km.
    j = idx.tree.nearest(pt)
    if j is not None and idx.geometries[int(j)].distance(pt) < 0.02:
        p = idx.props[int(j)]
        return {"province": p.get("province"), "district": p.get("district"), "commune": p.get("commune")}
    return dict(EMPTY_ADMIN)


def cache_clear() -> None:
    """Reset cached geography (used by tests)."""
    _load_border.cache_clear()
    _load_protected_area_index.cache_clear()
    _load_admin_index.cache_clear()
