import json
import logging
import csv
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict

from fastapi import APIRouter, Query

from app.services import geography_service
from app.services.firms_service import load_protected_areas
from app.config import BASE_DIR, get_settings

router = APIRouter(prefix="/api/v1/layers", tags=["spatial layers"])
logger = logging.getLogger(__name__)


def _optional_geojson(path_value: str, label: str) -> Dict[str, Any]:
    path = Path(path_value)
    if not path.is_absolute():
        path = BASE_DIR / path
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
            raise ValueError("expected a GeoJSON FeatureCollection")
        return data
    except FileNotFoundError:
        return {"type": "FeatureCollection", "features": [], "available": False}
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        logger.warning("Optional %s layer unavailable at %s: %s", label, path, exc)
        return {"type": "FeatureCollection", "features": [], "available": False}


@lru_cache(maxsize=8)
def _read_village_lookup(path: str, mtime: float):
    del mtime  # Cache key invalidates automatically when the local data file changes.
    with Path(path).open(encoding="utf-8-sig", newline="") as source:
        return list(csv.DictReader(source))
@router.get("/protected-areas")
def get_protected_areas() -> Dict[str, Any]:
    """Return GeoJSON FeatureCollection of Cambodia protected areas."""
    return load_protected_areas()


@router.get("/management-zones")
def get_management_zones() -> Dict[str, Any]:
    """Optional ODC management zones; an absent local download returns an empty layer."""
    return _optional_geojson(get_settings().management_zones_path, "management zones")


@router.get("/community-protected-areas")
def get_community_protected_areas() -> Dict[str, Any]:
    """Optional ODC CPA polygons; an absent conversion returns an empty layer."""
    return _optional_geojson(get_settings().cpa_path, "community protected areas")


@router.get("/communes")
def get_communes() -> Dict[str, Any]:
    """Cambodia ADM3 commune polygons from the bundled geoBoundaries/ODC layer."""
    return _optional_geojson(get_settings().admin_communes_path, "commune boundaries")


@router.get("/villages/search")
def search_villages(q: str = Query(min_length=2, max_length=100), limit: int = Query(default=20, ge=1, le=50)):
    """Search the cached MEF code/name lookup; any coordinates are tagged ADM3 centroid fallbacks."""
    path = Path(get_settings().villages_lookup_path)
    if not path.is_absolute():
        path = BASE_DIR / path
    try:
        rows = _read_village_lookup(str(path), path.stat().st_mtime)
    except (FileNotFoundError, OSError, csv.Error) as exc:
        logger.info("Optional MEF village lookup unavailable at %s: %s", path, exc)
        return {"available": False, "query": q, "items": []}
    term = q.casefold().strip()
    matches = [row for row in rows if any(term in str(row.get(k, "")).casefold()
               for k in ("village_code", "village_kh", "village_en", "commune_en", "district_en", "province_en"))]
    matches.sort(key=lambda row: (row.get("village_en", "").casefold() != term,
                                  row.get("village_code", "")))
    return {"available": True, "query": q, "items": matches[:limit]}


@router.get("/admin-units")
def get_admin_units(parent: str = Query(default="", max_length=8, pattern=r"^[0-9]*$")):
    """Children of one administrative unit for the linked location dropdowns: no parent = provinces,
    a province code = its districts, then communes, then villages. Names in Khmer and English."""
    geo = geography_service.geography()
    level = geography_service.level_of(parent)
    items = geography_service.children(parent) if geo.available and level else []
    return {"available": geo.available, "parent": parent, "level": level, "items": items}


@router.get("/villages")
def get_village_layer():
    """Return grouped approximate village-name labels at matched ADM3 commune centroids only."""
    path = Path(get_settings().villages_lookup_path)
    if not path.is_absolute():
        path = BASE_DIR / path
    try:
        rows = _read_village_lookup(str(path), path.stat().st_mtime)
    except (FileNotFoundError, OSError, csv.Error) as exc:
        logger.info("Optional MEF village layer unavailable at %s: %s", path, exc)
        return {"type": "FeatureCollection", "features": [], "available": False}
    grouped = {}
    for row in rows:
        if row.get("coordinate_source") != "adm3_commune_centroid_fallback" or not row.get("lat") or not row.get("lon"):
            continue
        key = (row["lon"], row["lat"])
        grouped.setdefault(key, []).append(row)
    features = []
    for (lon, lat), names in grouped.items():
        english = [r.get("village_en", "").strip() for r in names if r.get("village_en", "").strip()]
        khmer = [r.get("village_kh", "").strip() for r in names if r.get("village_kh", "").strip()]
        shown = english or khmer
        display = " · ".join(shown[:2])
        if len(shown) > 2:
            display += f" · +{len(shown) - 2}"
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [float(lon), float(lat)]},
            "properties": {
                "display_name": display,
                "village_names_en": english,
                "village_names_kh": khmer,
                "village_count": len(names),
                "province_en": names[0].get("province_en"),
                "district_en": names[0].get("district_en"),
                "commune_en": names[0].get("commune_en"),
                "coordinate_source": "adm3_commune_centroid_fallback",
            },
        })
    return {"type": "FeatureCollection", "features": features, "available": True}
