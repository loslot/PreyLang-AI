"""Cambodia's administrative units (MEF 2025 gazetteer): province > district > commune > village.

Feeds the linked location dropdowns (register, account settings) and checks that a submitted
location is a real chain from that list. Names are stored in English (the canonical form); the
dropdowns show Khmer or English to match the site language.
"""
from __future__ import annotations

import csv
import logging
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from app.config import BASE_DIR, get_settings

logger = logging.getLogger(__name__)

# Code length per level: province 2 digits, district 4, commune 6, village 8.
LEVELS = (("province", 2), ("district", 4), ("commune", 6), ("village", 8))


@dataclass
class Geography:
    available: bool
    # parent code ("" for the country) -> its children, sorted by code
    children: Dict[str, List[dict]] = field(default_factory=dict)
    # (province, district, commune, village) names, casefolded, in English or Khmer -> English names
    chains: Dict[Tuple[str, str, str, str], Tuple[str, str, str, str]] = field(default_factory=dict)


def _path() -> Path:
    path = Path(get_settings().villages_lookup_path)
    return path if path.is_absolute() else BASE_DIR / path


@lru_cache(maxsize=4)
def _load(path: str, mtime: float) -> Geography:
    del mtime  # part of the cache key only: a changed file is read again
    geo = Geography(available=True)
    seen = set()
    with Path(path).open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            parent = ""
            for level, _ in LEVELS:
                code = (row.get(f"{level}_code") or "").strip()
                en = (row.get(f"{level}_en") or "").strip()
                km = (row.get(f"{level}_kh") or "").strip()
                if not code or not en:
                    break
                if code not in seen:
                    seen.add(code)
                    geo.children.setdefault(parent, []).append({"code": code, "en": en, "km": km or en})
                parent = code
            else:
                names_en = tuple(row[f"{lv}_en"].strip() for lv, _ in LEVELS)
                names_km = tuple((row.get(f"{lv}_kh") or "").strip() or row[f"{lv}_en"].strip() for lv, _ in LEVELS)
                for names in (names_en, names_km):
                    geo.chains[tuple(n.casefold() for n in names)] = names_en  # type: ignore[assignment]
    for items in geo.children.values():
        items.sort(key=lambda item: item["code"])
    return geo


def geography() -> Geography:
    path = _path()
    try:
        return _load(str(path), path.stat().st_mtime)
    except (FileNotFoundError, OSError, csv.Error, KeyError) as exc:
        logger.info("Administrative units unavailable at %s: %s", path, exc)
        return Geography(available=False)


def children(parent: str = "") -> List[dict]:
    """Units directly under `parent` (a code; "" = provinces)."""
    return geography().children.get(parent.strip(), [])


def level_of(parent: str) -> Optional[str]:
    """Name of the level listed under `parent`, or None when `parent` is a village or malformed."""
    lengths = [n for _, n in LEVELS]
    if not parent:
        return LEVELS[0][0]
    if len(parent) in lengths[:-1]:
        return LEVELS[lengths.index(len(parent)) + 1][0]
    return None


def canonical(province: str, district: str, commune: str, village: str) -> Optional[Tuple[str, str, str, str]]:
    """The English names of a real province > district > commune > village chain (given in English or
    Khmer), or None when it is not one. When the list itself is missing, the input is accepted as is."""
    geo = geography()
    given = (province, district, commune, village)
    if not geo.available:
        return given
    key = tuple(" ".join(v.split()).casefold() for v in given)
    return geo.chains.get(key)  # type: ignore[arg-type]
