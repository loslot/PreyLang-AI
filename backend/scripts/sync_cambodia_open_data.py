"""Download Cambodia village lookup tables from MEF DataEF with pagination.

Coordinates are intentionally not created: join these administrative codes to a real
local ADM3 polygon/coordinate layer when one is available.
"""
import csv
import io
import json
import logging
import time
import unicodedata
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
LOG = logging.getLogger(__name__)
DATASETS = {
    "villages": "pd_66a8603a00604c000123e147",
    "geography": "pd_68e370856a965e00074a5e7b",
}


def get_json(url):
    # MEF's Cloudflare edge rejects the generic Python urllib user agent with 429.
    # Use an identifiable browser-like UA and retry transient throttles without losing cache.
    req = Request(url, headers={
        "User-Agent": "Mozilla/5.0 (compatible; PreyLangAI-data-sync/1.1)",
        "Accept": "application/json",
    })
    for attempt in range(5):
        try:
            with urlopen(req, timeout=30) as response:
                return json.load(response)
        except HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or attempt == 4:
                raise
            retry_after = exc.headers.get("Retry-After")
            delay = min(float(retry_after), 60) if retry_after and retry_after.isdigit() else 3 * (2 ** attempt)
            LOG.warning("MEF API returned HTTP %d; retrying in %ds", exc.code, delay)
            time.sleep(delay)


def records(payload):
    if isinstance(payload, list):
        return payload
    for key in ("data", "results", "items", "records"):
        value = payload.get(key) if isinstance(payload, dict) else None
        if isinstance(value, list):
            return value
        if isinstance(value, dict):
            for inner in ("data", "items", "records"):
                if isinstance(value.get(inner), list):
                    return value[inner]
    return []


def fetch_dataset(dataset_id):
    out, page, page_size = [], 1, 100
    while True:
        url = f"https://data.mef.gov.kh/api/v1/public-datasets/{dataset_id}/json?page={page}&page_size={page_size}"
        payload = get_json(url)
        batch = records(payload)
        if not batch:
            break
        out.extend(batch)
        if len(batch) < page_size:
            break
        # Stay below the dataset API's per-client request limit while paging large CSV tables.
        time.sleep(1.25)
        page += 1
    return out


def download_dataset_csv(dataset_id):
    """Download DataEF's original CSV export in one request when available."""
    url = f"https://data.mef.gov.kh/api/v1/public-datasets/{dataset_id}/file"
    req = Request(url, headers={
        "User-Agent": "Mozilla/5.0 (compatible; PreyLangAI-data-sync/1.1)",
        "Accept": "text/csv,application/octet-stream,*/*",
    })
    with urlopen(req, timeout=60) as response:
        content = response.read()
    reader = csv.DictReader(io.StringIO(content.decode("utf-8-sig", errors="strict")))
    return list(reader)


def write_csv(path, rows):
    if not rows:
        return 0
    columns = list(dict.fromkeys(k for row in rows for k in row))
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    return len(rows)


def _key(value):
    folded = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode().casefold()
    return " ".join("".join(c if c.isalnum() else " " for c in folded).split())


def build_village_lookup():
    """Join MEF village names/codes to hierarchy names and optional ADM3 centroids."""
    villages_path = DATA / "cambodia_villages_2025.csv"
    geography_path = DATA / "cambodia_geography_2025.csv"
    polygons_path = DATA / "admin_communes.geojson"
    if not villages_path.exists() or not geography_path.exists():
        LOG.info("Standardized MEF lookup skipped until both source CSVs are present")
        return

    geography = {}
    with geography_path.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            geography[row.get("village_code", "")] = row

    centroids = {}
    if polygons_path.exists():
        try:
            from shapely.geometry import shape
            polygons = json.loads(polygons_path.read_text(encoding="utf-8"))
            for feature in polygons.get("features", []):
                props, geometry = feature.get("properties") or {}, feature.get("geometry")
                names = tuple(_key(props.get(k)) for k in ("province", "district", "commune"))
                if geometry and all(names):
                    centroid = shape(geometry).centroid
                    centroids[names] = (centroid.y, centroid.x)
        except (OSError, ValueError, ImportError) as exc:
            LOG.warning("ADM3 centroid fallback unavailable: %s", exc)

    columns = ["province_code", "province_kh", "province_en", "district_code", "district_kh", "district_en",
               "commune_code", "commune_kh", "commune_en", "village_code", "village_kh", "village_en",
               "lat", "lon", "coordinate_source"]
    output = DATA / "cambodia_village_lookup_2025.csv"
    count, matched = 0, 0
    with villages_path.open(encoding="utf-8-sig", newline="") as source, output.open("w", encoding="utf-8-sig", newline="") as dest:
        writer = csv.DictWriter(dest, fieldnames=columns)
        writer.writeheader()
        for village in csv.DictReader(source):
            names = geography.get(village.get("village_code", ""), {})
            key = tuple(_key(names.get(k)) for k in ("province_en", "district_en", "commune_en"))
            coords = centroids.get(key)
            if coords:
                matched += 1
            row = {column: names.get(column) or village.get(column) or "" for column in columns[:12]}
            row["lat"] = coords[0] if coords else ""
            row["lon"] = coords[1] if coords else ""
            row["coordinate_source"] = "adm3_commune_centroid_fallback" if coords else ""
            writer.writerow(row)
            count += 1
    LOG.info("standardized MEF lookup: %d village rows, %d linked to ADM3 centroid fallback, saved %s",
             count, matched, output.name)


def main():
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    DATA.mkdir(exist_ok=True)
    for key, dataset_id in DATASETS.items():
        path = DATA / ("cambodia_villages_2025.csv" if key == "villages" else "cambodia_geography_2025.csv")
        try:
            try:
                rows = download_dataset_csv(dataset_id)
            except (OSError, URLError, TimeoutError, ValueError) as exc:
                LOG.warning("%s CSV export unavailable (%s); trying paginated JSON API", key, exc)
                rows = fetch_dataset(dataset_id)
            count = write_csv(path, rows)
            if count:
                LOG.info("%s: saved %s rows to %s", key, count, path.name)
            else:
                LOG.warning("%s returned no records; existing cache left untouched", key)
        except (OSError, URLError, TimeoutError, ValueError) as exc:
            LOG.warning("%s unavailable (%s); using existing cache if present", key, exc)
    build_village_lookup()


if __name__ == "__main__":
    main()
