"""Build Cambodia admin-area files from geoBoundaries (run once; outputs are committed).

Inputs (simplified GeoJSON from https://www.geoboundaries.org, gbOpen KHM):
  ADM1 provinces  - OpenStreetMap / Wambacher 2017, ODbL 1.0
  ADM2 districts  - Open Development Mekong / ODC 2014, CC BY 4.0
  ADM3 communes   - Open Development Mekong / ODC 2014, CC BY 4.0

geoBoundaries does not store the parent of a district or commune, so each one is assigned
to the province / district that holds the largest part of it (area overlap, not a guess).

Outputs:
  backend/data/admin_communes.geojson     communes with province, district, commune (point lookup)
  frontend/public/geo/provinces.geojson   province outlines (map layer)
  frontend/public/geo/districts.geojson   district outlines with province (map layer)
  frontend/public/geo/admin_index.json    names + bbox for the map search box

Usage: python -m scripts.build_admin_areas ADM1.geojson ADM2.geojson ADM3.geojson
Then:  python -m scripts.add_khmer_admin_names   (Khmer names + label points)
"""

import json
import sys
from pathlib import Path

from shapely import STRtree
from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parents[2]


# Spelling fixes for province names as stored in the source data
PROVINCE_FIXES = {"Ratanakiri Province": "Ratanakiri", "Bantey Meanchey": "Banteay Meanchey"}


def _load(path: str):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    out = []
    for f in data["features"]:
        geom = shape(f["geometry"])
        if not geom.is_valid:
            geom = geom.buffer(0)
        out.append((f["properties"]["shapeName"].strip(), geom))
    return out


def _parent(geom, parents, tree):
    best, best_area = None, 0.0
    for i in tree.query(geom):
        name, pgeom = parents[int(i)]
        a = geom.intersection(pgeom).area
        if a > best_area:
            best, best_area = name, a
    return best


def _round(obj, nd=4):
    if isinstance(obj, float):
        return round(obj, nd)
    if isinstance(obj, (list, tuple)):
        return [_round(x, nd) for x in obj]
    if isinstance(obj, dict):
        return {k: _round(v, nd) for k, v in obj.items()}
    return obj


def _feature(geom, props, tolerance):
    g = geom.simplify(tolerance, preserve_topology=True) if tolerance else geom
    return {"type": "Feature", "properties": props, "geometry": _round(mapping(g))}


def _bbox(geom):
    return [round(v, 4) for v in geom.bounds]


def main(adm1: str, adm2: str, adm3: str) -> None:
    provinces = [(PROVINCE_FIXES.get(n, n), g) for n, g in _load(adm1)]
    districts = _load(adm2)
    communes = _load(adm3)
    ptree = STRtree([g for _, g in provinces])
    dtree = STRtree([g for _, g in districts])

    district_rows = [(name, geom, _parent(geom, provinces, ptree)) for name, geom in districts]
    district_province = {i: row[2] for i, row in enumerate(district_rows)}

    commune_feats, index = [], []
    for name, geom in communes:
        best, best_area = None, 0.0
        for i in dtree.query(geom):
            a = geom.intersection(districts[int(i)][1]).area
            if a > best_area:
                best, best_area = int(i), a
        district = districts[best][0] if best is not None else None
        province = district_province.get(best) if best is not None else None
        commune_feats.append(_feature(geom, {"province": province, "district": district, "commune": name}, 0))
        index.append({"type": "commune", "name": name, "district": district, "province": province, "bbox": _bbox(geom)})

    for name, geom in provinces:
        index.append({"type": "province", "name": name, "bbox": _bbox(geom)})
    for name, geom, prov in district_rows:
        index.append({"type": "district", "name": name, "province": prov, "bbox": _bbox(geom)})

    data_dir = ROOT / "backend" / "data"
    geo_dir = ROOT / "frontend" / "public" / "geo"
    fc = lambda feats: {"type": "FeatureCollection", "features": feats}  # noqa: E731
    (data_dir / "admin_communes.geojson").write_text(json.dumps(fc(commune_feats), ensure_ascii=False, separators=(",", ":")))
    (geo_dir / "provinces.geojson").write_text(json.dumps(
        fc([_feature(g, {"name": n}, 0.002) for n, g in provinces]), separators=(",", ":")))
    (geo_dir / "districts.geojson").write_text(json.dumps(
        fc([_feature(g, {"name": n, "province": p}, 0.002) for n, g, p in district_rows]), separators=(",", ":")))
    (geo_dir / "admin_index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(provinces)} provinces, {len(districts)} districts, {len(communes)} communes")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
