"""Export cached real Open-Meteo values for the replay file, so replay works offline.

Run after the replay data has been imported once while online:
    python -m scripts.export_weather_snapshot
"""

import json
from datetime import datetime, timezone
from pathlib import Path

from app.config import BASE_DIR, get_settings
from app.database import SessionLocal
from app.models import WeatherObservation
from app.services.firms_service import parse_firms_csv


def main() -> None:
    settings = get_settings()
    csv_path = Path(settings.replay_csv_path)
    csv_path = csv_path if csv_path.is_absolute() else BASE_DIR / csv_path
    out_path = Path(settings.weather_snapshot_path)
    out_path = out_path if out_path.is_absolute() else BASE_DIR / out_path

    parsed = parse_firms_csv(csv_path.read_bytes())
    keys = {(r["acq_date"], r["lat_grid"], r["lon_grid"]) for r in parsed.records}
    rows = []
    with SessionLocal() as db:
        for w in db.query(WeatherObservation).filter(
            WeatherObservation.obs_date.in_({k[0] for k in keys})
        ):
            if (w.obs_date, w.lat_grid, w.lon_grid) in keys:
                rows.append({
                    "obs_date": w.obs_date.isoformat(), "lat_grid": w.lat_grid, "lon_grid": w.lon_grid,
                    "temp_max_c": w.temp_max_c, "wind_speed_kmh": w.wind_speed_kmh,
                    "wind_direction_deg": w.wind_direction_deg, "precip_mm": w.precip_mm,
                    "soil_moisture": w.soil_moisture, "source": w.source.replace(" (snapshot)", ""),
                })
    rows.sort(key=lambda r: (r["obs_date"], r["lat_grid"], r["lon_grid"]))
    out_path.write_text(json.dumps({
        "description": "Real Open-Meteo values cached for the replay detections (CC BY 4.0, Open-Meteo).",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "replay_file": csv_path.name,
        "rows": rows,
    }, indent=1), encoding="utf-8")
    print(f"Wrote {len(rows)} weather rows for {len(keys)} cell-days to {out_path}")


if __name__ == "__main__":
    main()
