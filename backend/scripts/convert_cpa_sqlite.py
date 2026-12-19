"""Convert a downloaded ODC CPA SQLite spatial database to GeoJSON when possible."""
import argparse
import json
import logging
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
LOG = logging.getLogger(__name__)


def convert_spatialite(source: Path, output: Path) -> int:
    """Convert ODC SpatiaLite geometry blobs using sqlite3, Shapely and pyproj."""
    from pyproj import Transformer
    from shapely import wkb
    from shapely.geometry import mapping
    from shapely.ops import transform

    with sqlite3.connect(source) as connection:
        metadata = connection.execute(
            "SELECT f_table_name, f_geometry_column, srid FROM geometry_columns LIMIT 1"
        ).fetchone()
        if not metadata:
            raise ValueError("SQLite file has no SpatiaLite geometry_columns metadata")
        table, geometry_column, srid = metadata
        def quote(name: str) -> str:
            return '"' + name.replace('"', '""') + '"'
        rows = connection.execute(f"SELECT * FROM {quote(table)}").fetchall()
        columns = [item[1] for item in connection.execute(f"PRAGMA table_info({quote(table)})")]
    transformer = Transformer.from_crs(int(srid), 4326, always_xy=True)
    features = []
    for row in rows:
        values = dict(zip(columns, row))
        actual_geometry_column = next((key for key in values if key.lower() == geometry_column.lower()), None)
        if actual_geometry_column is None:
            raise ValueError(f"Geometry column {geometry_column!r} not found in table {table!r}")
        blob = values.pop(actual_geometry_column)
        if not blob:
            continue
        # These ODC SpatiaLite blobs contain a 0x7c separator at byte 38, then WKB,
        # and a trailing 0xfe terminator. Shapely accepts the separator as its WKB header.
        if blob[:1] == b"\x00" and len(blob) > 40 and blob[38:39] == b"|":
            blob = blob[38:-1] if blob[-1:] == b"\xfe" else blob[38:]
        geometry = transform(transformer.transform, wkb.loads(blob))
        properties = {key: value for key, value in values.items() if key.lower() not in ("ogc_fid", "fid")}
        features.append({"type": "Feature", "properties": properties, "geometry": mapping(geometry)})
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False), encoding="utf-8")
    return len(features)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("sqlite", nargs="?", default=str(DATA / "cpa_en-2.sqlite"))
    parser.add_argument("--output", default=str(DATA / "cpa_en.geojson"))
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    source, output = Path(args.sqlite), Path(args.output)
    if not source.exists():
        LOG.warning("CPA SQLite file missing at %s; conversion skipped", source)
        return 0
    try:
        count = convert_spatialite(source, output)
        LOG.info("Converted %d features from %s to %s (EPSG:4326)", count, source.name, output)
        return 0
    except Exception as exc:  # optional external data, never blocks app startup
        LOG.error("CPA conversion failed: %s", exc)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
