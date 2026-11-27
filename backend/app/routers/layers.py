from typing import Any, Dict

from fastapi import APIRouter

from app.services.firms_service import load_protected_areas

router = APIRouter(prefix="/api/v1/layers", tags=["spatial layers"])


@router.get("/protected-areas")
def get_protected_areas() -> Dict[str, Any]:
    """Return GeoJSON FeatureCollection of Cambodia protected areas."""
    return load_protected_areas()
