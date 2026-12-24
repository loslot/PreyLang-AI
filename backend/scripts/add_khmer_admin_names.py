"""Add Khmer names (name_km) to the admin-area map files, so map labels can follow the language.

geoBoundaries only has English names, spelled differently from the government (MEF) gazetteer
in backend/data/cambodia_geography_2025.csv ("Mongkol Borei" vs "Mangkul Bourei"). Names are
matched inside their parent (district inside its province, commune inside its district): first
exactly after removing spaces and punctuation, then by closest spelling. Unmatched areas keep no
name_km and the map shows the English name.

Each area also gets label_lon / label_lat (its pole of inaccessibility, as MapLibre uses for
polygon labels), where the map draws the Khmer label.

Run after scripts.build_admin_areas (it rewrites these files):
  python -m scripts.add_khmer_admin_names
"""

import csv
import difflib
import json
import re
from pathlib import Path

from shapely.geometry import shape
from shapely.ops import polylabel

ROOT = Path(__file__).resolve().parents[2]
GAZETTEER = ROOT / "backend" / "data" / "cambodia_geography_2025.csv"
PROVINCES = ROOT / "frontend" / "public" / "geo" / "provinces.geojson"
DISTRICTS = ROOT / "frontend" / "public" / "geo" / "districts.geojson"
COMMUNES = ROOT / "backend" / "data" / "admin_communes.geojson"
FIRE_PLACES = ROOT / "frontend" / "public" / "geo" / "place_names_km.json"

# geoBoundaries spelling -> MEF spelling, where the two are too far apart to match by spelling.
ALIASES = {
    "oddarmeanchey": "otdarmeanchey",
    "ratanakiri": "ratanakkiri",
    "preahsihanouk": "sihanoukville",
    "tbongkhmum": "tboungkhmum",
    "rotonakmondol": "rotaknakmundul",
    "odongk": "odongmaechey",
}


def _key(name: str | None) -> str:
    k = re.sub(r"[^a-z]", "", (name or "").lower())
    return ALIASES.get(k, k)


def _match(name: str | None, choices: dict[str, str]) -> str | None:
    k = _key(name)
    if k in choices:
        return choices[k]
    close = difflib.get_close_matches(k, list(choices), n=1, cutoff=0.75)
    return choices[close[0]] if close else None


def main() -> None:
    rows = list(csv.DictReader(GAZETTEER.open(encoding="utf-8-sig")))
    provinces = {_key(r["province_en"]): r["province_kh"] for r in rows}
    districts: dict[str, dict[str, str]] = {}
    communes: dict[str, dict[str, str]] = {}
    for r in rows:
        districts.setdefault(r["province_kh"], {})[_key(r["district_en"])] = r["district_kh"]
        communes.setdefault(r["district_kh"], {})[_key(r["commune_en"])] = r["commune_kh"]

    def province_km(name):
        return _match(name, provinces)

    def district_km(name, province):
        return _match(name, districts.get(province_km(province) or "", {}))

    def update(path: Path, name_of) -> None:
        data = json.loads(path.read_text(encoding="utf-8"))
        missing = []
        for f in data["features"]:
            p = f["properties"]
            km = name_of(p)
            p["name_km"] = km
            geom = shape(f["geometry"])
            if geom.geom_type == "MultiPolygon":
                geom = max(geom.geoms, key=lambda g: g.area)
            pt = polylabel(geom, tolerance=0.002)
            p["label_lon"], p["label_lat"] = round(pt.x, 4), round(pt.y, 4)
            if not km:
                missing.append(p.get("name") or p.get("commune"))
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{path.name}: {len(data['features']) - len(missing)}/{len(data['features'])} named in Khmer", end="")
        print(f"; no match: {', '.join(map(str, missing[:10]))}{' ...' if len(missing) > 10 else ''}" if missing else "")

    update(PROVINCES, lambda p: province_km(p["name"]))
    update(DISTRICTS, lambda p: district_km(p["name"], p["province"]))
    if COMMUNES.exists():
        update(
            COMMUNES,
            lambda p: _match(p.get("commune"), communes.get(district_km(p.get("district"), p.get("province")) or "", {})),
        )
        write_fire_places()


def write_fire_places() -> None:
    """Small English -> Khmer lookup for the place names of fire points: "province", "province|district"
    and "province|district|commune", spelled as the detections spell them (both come from these files)."""
    names = {}
    for path, keys in ((PROVINCES, ("name",)), (DISTRICTS, ("province", "name")), (COMMUNES, ("province", "district", "commune"))):
        for f in json.loads(path.read_text(encoding="utf-8"))["features"]:
            p = f["properties"]
            if p.get("name_km"):
                names["|".join(str(p.get(k)) for k in keys)] = p["name_km"]
    FIRE_PLACES.write_text(json.dumps(names, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{FIRE_PLACES.name}: {len(names)} names")


if __name__ == "__main__":
    main()
