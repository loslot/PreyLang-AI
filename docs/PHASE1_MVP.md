# PreyLang-AI Phase 1 MVP — Demo Day, 26 Dec 2026

## Scope and current behavior

Phase 1 is a zero-hardware Cambodia wildfire early-warning hub: next-day wildfire chance by 0.25° cell, a Khmer-first Telegram bot/channel (`@preylangAI_alert`), and a Gemini Multimodal Vision report-verification loop that produces structured JSON for the admin review queue. The map shows satellite detections and risk layers. NOAA-20 is the only satellite used to build ML features and receive scores; NOAA-21 is live-map display only. The model target is the chance NASA detects fire in the same cell tomorrow. The 7-day dashboard/history views are trends and logged observations, not a 7-day predictive model. No live Phase 2 detection tabs are included.

## Cambodia datasets and local status

Counts below describe files present in this checkout as of 2026-12-18. Optional downloads are pending; sync scripts preserve a prior cache if a remote API fails. “8 sources” means NASA FIRMS, Open-Meteo, ODC, geoBoundaries, MEF DataEF, OpenFreeMap/OpenStreetMap, EOX, and Google Gemini (service provider, not a training dataset).

| # | Dataset / source | Direct URL | Local file / status | Rows / range | CRS / format | Auth |
|---|---|---|---|---|---|---|
| 1 | Cambodia border / geoBoundaries | https://www.geoboundaries.org/countryDownloads.html | `backend/data/cambodia_border.geojson`, present | 1 feature; current boundary | EPSG:4326 GeoJSON | none |
| 2 | Admin communes / geoBoundaries + ODC | https://www.geoboundaries.org/countryDownloads.html | `backend/data/admin_communes.geojson`, present | 1,633 features; ADM3 | EPSG:4326 GeoJSON | none |
| 3 | Provinces / geoBoundaries | https://www.geoboundaries.org/countryDownloads.html | `frontend/public/geo/provinces.geojson`, present | 25 features; ADM1 | EPSG:4326 GeoJSON | none |
| 4 | Districts / ODC | https://data.opendevelopmentmekong.net/ | `frontend/public/geo/districts.geojson`, present | 197 features; ADM2 | EPSG:4326 GeoJSON | none |
| 5 | Protected areas / ODC | https://data.opendevelopmentcambodia.net/ | `backend/data/protected_areas.geojson`, present | 89 features; current file | GeoJSON, CRS as encoded (typically EPSG:4326) | none |
| 6 | FIRMS NOAA-20 VIIRS replay | https://firms.modaps.eosdis.nasa.gov/ | `backend/data/replay/firms_noaa20_viirs_cambodia_2026-11-30_to_2026-12-07.csv`, present | 906 data rows; 2026-11-30–12-07 | CSV, geographic coordinates | NASA Earthdata Login / FIRMS_MAP_KEY for authenticated downloads; bundled replay needs no auth |
| 7 | Open-Meteo replay weather | https://open-meteo.com/ | `backend/data/replay/weather_snapshot.json`, present | 268 rows; archived/forecast cell-days | JSON, geographic grid | none |
| 8 | Cambodia Villages List 2025 / MEF DataEF (`pd_66a8603a00604c000123e147`) | https://data.mef.gov.kh/datasets/pd_66a8603a00604c000123e147; CSV `https://data.mef.gov.kh/api/v1/public-datasets/pd_66a8603a00604c000123e147/file`; paginated JSON fallback `https://data.mef.gov.kh/api/v1/public-datasets/pd_66a8603a00604c000123e147/json?page=1&page_size=100` | `backend/data/cambodia_villages_2025.csv` plus standardized `backend/data/cambodia_village_lookup_2025.csv` | 14,576 rows; 2025; 8,627 exact hierarchy matches to an ADM3 centroid | Source CSV has codes and Khmer/English names only, no coordinates. Standard lookup joins hierarchy names and only adds an explicitly tagged ADM3 commune-centroid fallback where names match. Search API: `/api/v1/layers/villages/search`. | none |
| 9 | Cambodia Geographical List 2025 / MEF DataEF (`pd_68e370856a965e00074a5e7b`) | https://data.mef.gov.kh/datasets/pd_68e370856a965e00074a5e7b; CSV `https://data.mef.gov.kh/api/v1/public-datasets/pd_68e370856a965e00074a5e7b/file` | `backend/data/cambodia_geography_2025.csv`, downloaded | 14,582 rows; 2025 | CSV, Khmer/English Province–District–Commune–Village hierarchy; no coordinates | none |
| 10 | Management Zones of Natural Protected Areas / ODC | https://data.opendevelopmentcambodia.net/en/dataset/zone-management-of-natural-protected-area-2017 | `backend/data/npa_zone_en.sqlite` → `backend/data/management_zones.geojson`, downloaded and converted | 63 features; `issued_date` 2017–2026; Core 10, Conservation 8, Sustainable Use 22, Community 23 | Source SQLite SpatiaLite EPSG:32648; converted GeoJSON EPSG:4326; retains `name`, `issued_date`, `zone_category`, `size_ha`, `npa_type`, `reference` | none |
| 11 | Community Protected Areas / ODC | https://data.opendevelopmentmekong.net/en/dataset/community-protected-areas-2006-2019 | `backend/data/cpa_en-2.sqlite` → `backend/data/cpa_en.geojson`, downloaded and converted | 99 features; source covers 2006–2019 | Source SQLite SpatiaLite EPSG:32648; converted GeoJSON EPSG:4326 | none |

MEF village source records contain codes and names, not coordinates; they never independently reverse-geocode raw latitude/longitude. The sync script writes a standardized code/name lookup joined to DataEF's hierarchy names and, only where the English province/district/commune name tuple matches, an ADM3 commune-centroid fallback tagged `adm3_commune_centroid_fallback`. This is an approximate commune location, not a village coordinate. `python -m scripts.sync_cambodia_open_data` downloads the official DataEF CSV exports and falls back to paginated JSON (`page_size=100`), logging actual row counts. `python -m scripts.convert_cpa_sqlite` converts the CPA SQLite download; pass `data/npa_zone_en.sqlite --output data/management_zones.geojson` to convert the management-zone source. The converter uses SQLite, Shapely and pyproj. Point lookups attach zone name/category to active hotspot, incident and forecast-cell API responses. Missing optional layers return empty FeatureCollections and do not affect app startup. Management-zone and CPA layer endpoints are `/api/v1/layers/management-zones` and `/api/v1/layers/community-protected-areas`.

## Dry-heat feature (verified code)

`backend/app/services/weather_service.py` computes clipped factors:

```text
temp_factor       = clip((temp_max_c - 22) / 20, 0, 1)
wind_factor       = clip(wind_speed_kmh / 45, 0, 1)
dry_soil_factor   = clip((0.40 - soil_moisture) / 0.35, 0, 1)
dry_precip_factor = 1 - clip(precip_mm / 15, 0, 1)
dry_heat_index    = round(clip(0.35*temp_factor + 0.25*dry_soil_factor
                               + 0.20*wind_factor + 0.20*dry_precip_factor, 0, 1), 4)
```

The output is normalized to [0,1]. All four inputs must be present to calculate it.

## Season 2024 benchmark

Rounded from `backend/models/model_comparison.csv` (XGBoost and Random Forest are close; XGBoost is not claimed to win every metric).

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC | Brier (lower better) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 0.726 | 0.726 | 1.000 | 0.841 | 0.500 | 0.726 | 0.200 |
| Random Forest | 0.723 | 0.763 | 0.898 | 0.825 | 0.726 | 0.880 | 0.176 |
| XGBoost | **0.720** | **0.761** | **0.895** | **0.823** | **0.726** | **0.881** | **0.176** |

The requested rounded XGBoost figures are Accuracy 0.720, Precision 0.761, Recall 0.895, F1 0.823, ROC-AUC 0.726 (+0.226 over baseline, tied with Random Forest), PR-AUC 0.881 (+0.155 over baseline and +0.001 over Random Forest), and Brier 0.176 (about 12% lower probability error than baseline 0.200). XGBoost was chosen for built-in regularization, native missing-value handling, lighter deployment, and clean SHAP / What-If explainability. This selection is an operational tradeoff, not a claim of universal metric dominance.

The checked-in runtime artifact metadata (`backend/models/metrics.json`) describes a different test split (seasons 2021–2024 train, 2025 test; its exact reported scores differ). The Season 2024 benchmark above is from `model_comparison.csv`; do not conflate it with the live artifact's metadata. Reconcile/retrain/version artifacts before presenting a single production model card as a validation claim.

## Attribution, licensing, and commercial plan

Visible map credits include NASA FIRMS, Open-Meteo (CC BY 4.0), Open Development Cambodia, geoBoundaries, and OpenFreeMap/OpenStreetMap (ODbL). EOX Sentinel-2 cloudless imagery is CC BY-NC-SA 4.0 and is non-commercial; before paid SaaS use, replace it with licensed commercial EOxCloudless imagery or raw Copernicus imagery under applicable terms. Open-Meteo's free tier is not the production SaaS entitlement: move to its paid terms or self-host before commercial scale.

## Customers and limits

Paying customers: REDD+ project developers and conservation NGOs. Free end users: Community Protected Area committees and rangers. The product complements ODC Forest Alerts Dashboard (FDA), PLCN Prey Lang App, Global Forest Watch, and EarthRanger/SMART; it is not a replacement for their field workflows.

VIIRS detections are about 375 m pixels with roughly two satellite passes/day. Cloud, smoke, canopy, and overpass timing can hide fire. The 0.25° forecast grid is for patrol prioritization, not tree-level pinpointing or emergency evacuation decisions. A satellite non-detection does not mean an area is safe.

## Phase 2 roadmap (documentation only)

- Q1 2027: Sentinel-1 / RADD alerts and AlphaEarth Foundations.
- Q2–Q3 2027: labeled Cambodia training data; evaluate SAM 3, Prithvi-EO-2.0, and YOLO26.
- Q4 2027–2028: offline edge AI.

No RADD, Sentinel-1 logging, burn-scar detection, SAM 3, Prithvi-EO-2.0, YOLO26, or edge-AI live tabs belong in the Phase 1 build.
