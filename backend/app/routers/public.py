"""Public, no-login data.

- Raw NASA FIRMS detections (NOAA-20 / NOAA-21) are shown at their real location, because NASA
  publishes them openly (/detections, /summary).
- Incidents and model cells stay on the 0.25° grid. Team, ranger, report and incident locations
  are never returned here.
- A day without any stored NASA detections is "no data" (null), never zero fires.
"""

import io
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import Alert, ImportRun, Incident, WeatherObservation, WildfireHotspot
from app.services.area_service import latest_data_date
from app.services.firms_service import find_management_zone
from app.services.ml_service import SCORE_MEANING, ml_service, score_to_risk_level
from app.services.stats_service import Filters, detection_public, query_detections, summarize

router = APIRouter(prefix="/api/v1/public", tags=["public"])

RISK_ORDER = {"LOW": 1, "MEDIUM": 2, "HIGH": 3, "CRITICAL": 4}


def _freshness(db: Session) -> Dict[str, Any]:
    settings = get_settings()
    latest = latest_data_date(db)
    last_ok = db.query(ImportRun).filter(ImportRun.status == "ok").order_by(ImportRun.id.desc()).first()
    finished = last_ok.finished_at if last_ok else None
    if finished is not None and finished.tzinfo is None:
        finished = finished.replace(tzinfo=timezone.utc)
    stale = finished is None or datetime.now(timezone.utc) - finished > timedelta(hours=settings.live_import_interval_hours * 2)
    latest_time = None
    if latest:
        t = (db.query(func.max(WildfireHotspot.acq_time))
             .filter(WildfireHotspot.acq_date == latest, WildfireHotspot.confidence != "simulated").scalar())
        latest_time = f"{latest.isoformat()} {t[:2]}:{t[2:]} UTC" if t else None
    return {"latest_date": latest, "latest_detection_utc": latest_time, "last_import_finished_at": finished,
            "stale": stale, "model_loaded": ml_service.is_model_loaded, "score_meaning": SCORE_MEANING,
            "telegram_channel_url": _public_link(settings.telegram_public_url),
            "telegram_bot_url": settings.telegram_bot_url or None}


def _public_link(url: str) -> Optional[str]:
    url = url.strip()
    return url if url.startswith("https://t.me/") else None


def cells_for(db: Session, day: date) -> List[Dict[str, Any]]:
    """Detections of one day grouped by 0.25° cell, in detection order (earliest first)."""
    rows = (db.query(WildfireHotspot.lat_grid, WildfireHotspot.lon_grid, WildfireHotspot.acq_time,
                     WildfireHotspot.risk_score, WildfireHotspot.protected_area_name)
            .filter(WildfireHotspot.acq_date == day, WildfireHotspot.confidence != "simulated").all())
    cells: Dict[tuple, Dict[str, Any]] = {}
    for la, lo, t, score, area in rows:
        c = cells.setdefault((la, lo), {"lat": la, "lon": lo, "detections": 0, "first_time_utc": t,
                                        "last_time_utc": t, "score": None, "areas": set()})
        c["detections"] += 1
        c["first_time_utc"] = min(c["first_time_utc"], t)
        c["last_time_utc"] = max(c["last_time_utc"], t)
        if score is not None:
            c["score"] = score if c["score"] is None else max(c["score"], score)
        if area:
            c["areas"].add(area)
    out = []
    for c in cells.values():
        score = c["score"] if ml_service.is_model_loaded else None
        zone = find_management_zone(c["lat"], c["lon"])
        out.append({
            "lat": c["lat"], "lon": c["lon"], "detections": c["detections"],
            "first_time_utc": c["first_time_utc"], "last_time_utc": c["last_time_utc"],
            "score": round(score, 4) if score is not None else None,
            "risk_level": score_to_risk_level(score) if score is not None else None,
            "areas": sorted(c["areas"]),
            "management_zone_name": zone.get("name") if zone else None,
            "management_zone_category": zone.get("category") if zone else None,
        })
    out.sort(key=lambda c: (c["first_time_utc"], c["lat"], c["lon"]))
    return out


@router.get("/overview")
def public_overview(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Live counter + freshness for the landing page and public map."""
    info = _freshness(db)
    latest = info["latest_date"]
    info.update({"cells_today": None, "detections_today": None, "fires_today": None,
                 "risk_cells": None, "detections_7d": None})
    if latest is None:
        return info
    cells = cells_for(db, latest)
    info["cells_today"] = len(cells)
    info["detections_today"] = sum(c["detections"] for c in cells)
    info["fires_today"] = db.query(func.count(Incident.id)).filter(Incident.incident_date == latest).scalar() or 0
    risk: Dict[str, int] = defaultdict(int)
    for c in cells:
        risk[c["risk_level"] or "NONE"] += 1
    info["risk_cells"] = dict(risk)
    info["detections_7d"] = int(
        db.query(func.count(WildfireHotspot.id))
        .filter(WildfireHotspot.acq_date > latest - timedelta(days=7), WildfireHotspot.confidence != "simulated")
        .scalar() or 0
    )
    return info


@router.get("/cells")
def public_cells(day: Optional[date] = Query(default=None, alias="date"), db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Fire cells for a day (default: latest day with data)."""
    target = day or latest_data_date(db)
    if target is None:
        return {"date": None, "cells": [], **_freshness(db)}
    return {"date": target, "cells": cells_for(db, target), **_freshness(db)}


@router.get("/days")
def public_days(days: int = Query(default=7, ge=1, le=30), db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """Per day: number of fire cells and detections; null when NASA data for that day is missing."""
    latest = latest_data_date(db)
    if latest is None:
        return []
    start = latest - timedelta(days=days - 1)
    rows = (db.query(WildfireHotspot.acq_date, WildfireHotspot.lat_grid, WildfireHotspot.lon_grid,
                     func.count(WildfireHotspot.id))
            .filter(WildfireHotspot.acq_date >= start, WildfireHotspot.confidence != "simulated")
            .group_by(WildfireHotspot.acq_date, WildfireHotspot.lat_grid, WildfireHotspot.lon_grid).all())
    by_day: Dict[date, tuple] = {}
    for d, _la, _lo, n in rows:
        det, cells = by_day.get(d, (0, 0))
        by_day[d] = (det + int(n), cells + 1)
    out = []
    for i in range(days):
        d = start + timedelta(days=i)
        n = by_day.get(d)
        out.append({"date": d, "detections": n[0] if n else None, "cells": n[1] if n else None})
    return out


@router.get("/ticker")
def public_ticker(limit: int = Query(default=20, ge=1, le=60), db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """Most recent fire cells (newest first) for the landing page ticker."""
    latest = latest_data_date(db)
    if latest is None:
        return []
    items: List[Dict[str, Any]] = []
    for d in (latest, latest - timedelta(days=1)):
        for c in sorted(cells_for(db, d), key=lambda c: c["last_time_utc"], reverse=True):
            items.append({"date": d, "time_utc": c["last_time_utc"], "lat": c["lat"], "lon": c["lon"],
                          "area": c["areas"][0] if c["areas"] else None, "detections": c["detections"],
                          "risk_level": c["risk_level"]})
        if len(items) >= limit:
            break
    return items[:limit]


def _filters(date_from: Optional[date], date_to: Optional[date], province: Optional[str], district: Optional[str],
             commune: Optional[str], satellite: Optional[str], protected_only: bool, hours: Optional[int]) -> Filters:
    sat = (satellite or "").upper() or None
    return Filters(date_from=date_from, date_to=date_to, province=province or None, district=district or None,
                   commune=commune or None, satellite=sat if sat in ("N20", "N21") else None,
                   protected_only=protected_only, hours=hours)


@router.get("/summary")
def public_summary(
    date_from: Optional[date] = Query(default=None, alias="from"),
    date_to: Optional[date] = Query(default=None, alias="to"),
    province: Optional[str] = Query(default=None, max_length=64),
    district: Optional[str] = Query(default=None, max_length=64),
    commune: Optional[str] = Query(default=None, max_length=64),
    satellite: Optional[str] = Query(default=None, max_length=8),
    protected_only: bool = False,
    hours: Optional[int] = Query(default=None, ge=1, le=24 * 31),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """NASA FIRMS NOAA-20 + NOAA-21 detection statistics (default: 7 Cambodia days ending on the latest data)."""
    return summarize(db, _filters(date_from, date_to, province, district, commune, satellite, protected_only, hours))


@router.get("/detections")
def public_detections(
    hours: Optional[int] = Query(default=None, ge=1, le=24 * 31),
    date_from: Optional[date] = Query(default=None, alias="from"),
    date_to: Optional[date] = Query(default=None, alias="to"),
    province: Optional[str] = Query(default=None, max_length=64),
    satellite: Optional[str] = Query(default=None, max_length=8),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Individual NASA detections as GeoJSON points at their real (NASA-published) location."""
    rows = query_detections(db, _filters(date_from, date_to, province, None, None, satellite, False, hours))
    feats = []
    for r in rows:
        props = detection_public(r)
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [props["lon"], props["lat"]]},
                      "properties": props})
    feats.sort(key=lambda f: f["properties"]["time_utc"])
    info = _freshness(db)
    return {"type": "FeatureCollection", "features": feats,
            "latest_detection_utc": info["latest_detection_utc"],
            "last_import_finished_at": info["last_import_finished_at"], "stale": info["stale"]}


@router.get("/wind")
def public_wind(day: Optional[date] = Query(default=None, alias="date"), db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Real Open-Meteo wind (daily max speed, dominant direction) for the 0.25° cells that had fires.

    Only cells we fetched weather for; no interpolation, nothing invented. direction_deg is where
    the wind comes FROM (meteorological); toward_deg = direction_deg + 180.
    """
    target = day or latest_data_date(db)
    if target is None:
        return {"date": None, "cells": [], "source": "Open-Meteo"}
    rows = (db.query(WeatherObservation)
            .filter(WeatherObservation.obs_date == target, WeatherObservation.wind_speed_kmh.isnot(None),
                    WeatherObservation.wind_direction_deg.isnot(None)).all())
    return {"date": target, "source": "Open-Meteo", "cells": [
        {"lat": w.lat_grid, "lon": w.lon_grid, "speed_kmh": round(w.wind_speed_kmh, 1),
         "direction_deg": round(w.wind_direction_deg), "toward_deg": round((w.wind_direction_deg + 180) % 360)}
        for w in rows]}


_FORMULA_START = ("=", "+", "-", "@", "\t", "\r", "\n", "|", "%")


def _safe_cell(v: Any) -> Any:
    if isinstance(v, str) and v.startswith(_FORMULA_START):
        return "'" + v
    return v


@router.get("/export.xlsx")
def public_export_xlsx(
    date_from: Optional[date] = Query(default=None, alias="from"),
    date_to: Optional[date] = Query(default=None, alias="to"),
    province: Optional[str] = Query(default=None, max_length=64),
    district: Optional[str] = Query(default=None, max_length=64),
    commune: Optional[str] = Query(default=None, max_length=64),
    satellite: Optional[str] = Query(default=None, max_length=8),
    protected_only: bool = False,
    hours: Optional[int] = Query(default=None, ge=1, le=24 * 31),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Filtered public NASA FIRMS detections + summary workbook (.xlsx)."""
    from openpyxl import Workbook
    from openpyxl.styles import Font

    flt = _filters(date_from, date_to, province, district, commune, satellite, protected_only, hours)
    summary = summarize(db, flt, top_n=25)
    rows = query_detections(db, flt)
    rows.sort(key=lambda r: (r.acq_date, r.acq_time), reverse=True)

    wb = Workbook()
    ws_sum = wb.active
    ws_sum.title = "Summary"
    ws_sum.append(["Metric", "Value"])
    for c in ws_sum[1]:
        c.font = Font(bold=True)
    for k, v in [
        ["Total detections", summary["total"]],
        ["Total fire power (MW)", summary["total_frp"]],
        ["Provinces affected", summary["provinces_affected"]],
        ["Districts affected", summary["districts_affected"]],
        ["Communes affected", summary["communes_affected"]],
        ["In protected areas", summary["in_protected_areas"]],
        ["NOAA-20 detections", next((s["detections"] for s in summary["by_satellite"] if s["satellite"] == "N20"), 0)],
        ["NOAA-21 detections", next((s["detections"] for s in summary["by_satellite"] if s["satellite"] == "N21"), 0)],
        ["Sources", summary["sources"]],
    ]:
        ws_sum.append([_safe_cell(k), _safe_cell(v)])

    ws_dist = wb.create_sheet("Top Districts")
    ws_dist.append(["District", "Province", "Detections", "Total FRP (MW)"])
    for c in ws_dist[1]:
        c.font = Font(bold=True)
    for d in summary["top_districts"]:
        ws_dist.append([_safe_cell(d["name"]), _safe_cell(d.get("province") or ""), d["detections"], d["frp"]])

    ws_comm = wb.create_sheet("Top Communes")
    ws_comm.append(["Commune", "District", "Province", "Detections", "Total FRP (MW)"])
    for c in ws_comm[1]:
        c.font = Font(bold=True)
    for cm in summary["top_communes"]:
        ws_comm.append([_safe_cell(cm["name"]), _safe_cell(cm.get("district") or ""),
                        _safe_cell(cm.get("province") or ""), cm["detections"], cm["frp"]])

    ws_det = wb.create_sheet("Detections")
    ws_det.append(["Date (UTC)", "Time (UTC)", "Satellite", "Province", "District", "Commune",
                   "Protected Area", "FRP (MW)", "Confidence", "Day/Night", "Latitude", "Longitude", "AI Score (%)"])
    for c in ws_det[1]:
        c.font = Font(bold=True)
    for r in rows[:25000]:
        p = detection_public(r)
        ws_det.append([_safe_cell(v) for v in [
            r.acq_date.isoformat(), r.acq_time, p["satellite_label"],
            p["province"] or "", p["district"] or "", p["commune"] or "",
            p["protected_area"] or "", round(p["frp"], 1), p["confidence"],
            p["daynight"], p["lat"], p["lon"],
            round(p["score"] * 100, 1) if p["score"] is not None else None,
        ]])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="preylang-detections-{stamp}.xlsx"'},
    )


@router.get("/alerts-feed/stream")
async def public_alerts_feed_stream(request: Request):
    """Real-time version of /alerts-feed: pushed the moment the channel alert is sent."""
    from app.services.sse import stream

    return stream(request, lambda db: public_alerts_feed(limit=10, db=db), every_s=15)


@router.get("/alerts-feed")
def public_alerts_feed(limit: int = Query(default=10, ge=1, le=30), db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """Alerts already posted to the public Telegram channel (early warnings for tomorrow, urgent and daily
    bulletins), newest first, for the website's notification bell. Nothing private: the channel got the same."""
    rows = (db.query(Alert).filter(Alert.status == "sent", Alert.kind.in_(("early_warning", "urgent", "daily")))
            .order_by(Alert.sent_at.desc()).limit(limit).all())
    out = []
    for a in rows:
        facts = a.facts or {}
        areas = facts.get("areas") or []
        out.append({"id": a.id, "kind": a.kind, "sent_at": a.sent_at,
                    "summary_km": a.summary_km, "summary_en": a.summary_en,
                    "forecast_date": facts.get("forecast_date"),
                    "top_level": max((x.get("risk_level") or "" for x in areas),
                                     key=lambda l: ["", "LOW", "MEDIUM", "HIGH", "CRITICAL"].index(l)
                                     if l in ("LOW", "MEDIUM", "HIGH", "CRITICAL") else 0, default=None)})
    return out
