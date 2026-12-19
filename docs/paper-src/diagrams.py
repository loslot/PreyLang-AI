"""SVG figures for the PreyLang-AI research paper and technical report.

Every figure is plain SVG text so it prints sharp in the PDF. Coordinates are hand-placed.
"""

from html import escape

GREEN = "#1F6F4A"
GREEN_L = "#E8F3EC"
DARK = "#13302A"
ORANGE = "#D9622B"
ORANGE_L = "#FCEDE4"
BLUE = "#2D5F8B"
BLUE_L = "#E7EFF7"
GREY = "#5B6670"
GREY_L = "#F2F4F5"
PURPLE = "#6B4C9A"
PURPLE_L = "#F0EBF7"
FONT = "'Noto Sans','Liberation Sans',sans-serif"
MONO = "'JetBrains Mono','DejaVu Sans Mono',monospace"


def _defs() -> str:
    return f"""<defs>
<marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="{GREY}"/></marker>
<marker id="arrg" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="{GREEN}"/></marker>
<marker id="arro" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="{ORANGE}"/></marker>
</defs>"""


def svg(w: int, h: int, body: str) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
            f'font-family="{FONT}" class="fig-svg">{_defs()}{body}</svg>')


def text(x, y, s, size=12, weight=400, fill=DARK, anchor="start", family=None, italic=False) -> str:
    fam = f' font-family="{family}"' if family else ""
    it = ' font-style="italic"' if italic else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" '
            f'text-anchor="{anchor}"{fam}{it}>{escape(s)}</text>')


def rect(x, y, w, h, fill="#fff", stroke=GREY, rx=8, sw=1.2, dash=None) -> str:
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>'


def box(x, y, w, h, title, lines=(), fill=GREEN_L, stroke=GREEN, tsize=13, lsize=10.5, center=True) -> str:
    """Rounded box with a bold title and smaller lines under it."""
    out = [rect(x, y, w, h, fill, stroke)]
    n = len(lines)
    total = tsize + n * (lsize + 4)
    ty = y + (h - total) / 2 + tsize if center else y + tsize + 8
    cx = x + w / 2
    out.append(text(cx, ty, title, tsize, 700, DARK, "middle"))
    for i, ln in enumerate(lines):
        out.append(text(cx, ty + (i + 1) * (lsize + 4) + 1, ln, lsize, 400, GREY, "middle"))
    return "".join(out)


def line(points, color=GREY, marker="arr", dash=None, sw=1.4, start=False) -> str:
    pts = " ".join(f"{x},{y}" for x, y in points)
    d = f' stroke-dasharray="{dash}"' if dash else ""
    m = f' marker-end="url(#{marker})"' if marker else ""
    s = f' marker-start="url(#{marker})"' if start and marker else ""
    return f'<polyline points="{pts}" fill="none" stroke="{color}" stroke-width="{sw}"{d}{m}{s}/>'


def label(x, y, s, size=10, fill=GREY, anchor="middle", bg=True) -> str:
    w = len(s) * size * 0.56 + 8
    bx = x - w / 2 if anchor == "middle" else (x - 4 if anchor == "start" else x - w + 4)
    back = rect(bx, y - size, w, size + 6, "#fff", "none", 3, 0) if bg else ""
    return back + text(x, y, s, size, 500, fill, anchor)


# --------------------------------------------------------------------------- 1. architecture

def architecture() -> str:
    W, H = 1000, 700
    b = []
    # actors
    b.append(rect(10, 60, 150, 470, GREY_L, GREY, 10))
    b.append(text(85, 86, "People", 14, 700, DARK, "middle"))
    actors = [("Public visitors", "no login"), ("Registered users", "follow areas"), ("Admins", "run operations"),
              ("Ranger teams", "private link"), ("Telegram users", "channel + bot")]
    for i, (a, s) in enumerate(actors):
        y = 104 + i * 84
        b.append(box(24, y, 122, 62, a, [s], "#fff", GREY, 12, 10))
    # docker boundary
    b.append(rect(190, 40, 560, 560, "none", BLUE, 14, 1.5, "7 5"))
    b.append(text(206, 62, "Docker Compose (one command starts the web app, API and database)", 11.5, 600, BLUE))
    # frontend
    b.append(rect(210, 78, 520, 150, BLUE_L, BLUE, 10))
    b.append(text(470, 102, "Next.js 15 web app  ·  React 19 · TypeScript · MapLibre  ·  port 3000", 13, 700, DARK, "middle"))
    pages = [("Landing + live map", "public"), ("User dashboard", "followed areas"), ("Admin console", "incidents, teams"),
             ("Ranger page", "/r/<secret>")]
    for i, (p, s) in enumerate(pages):
        b.append(box(222 + i * 126, 116, 116, 56, p, [s], "#fff", BLUE, 11.5, 9.5))
    b.append(text(470, 198, "middleware.ts checks the role before a private page is shown", 10.5, 400, GREY, "middle"))
    b.append(text(470, 214, "/api/* is forwarded to FastAPI, so the session cookie stays on one origin", 10.5, 400, GREY, "middle"))
    # backend
    b.append(rect(210, 268, 520, 214, GREEN_L, GREEN, 10))
    b.append(text(470, 292, "FastAPI backend  ·  Python 3.12  ·  port 8002", 13, 700, DARK, "middle"))
    b.append(text(226, 316, "Routers (check login, role, CSRF)", 11, 700, GREEN))
    routers = ["public", "auth / oauth", "me (user)", "admin", "incidents", "ranger", "telegram", "predict"]
    for i, r in enumerate(routers):
        x = 226 + (i % 4) * 124
        y = 326 + (i // 4) * 30
        b.append(rect(x, y, 116, 24, "#fff", GREEN, 5, 1))
        b.append(text(x + 58, y + 16, r, 10.5, 500, DARK, "middle"))
    b.append(text(226, 404, "Services (business logic)", 11, 700, GREEN))
    services = ["import + scoring", "incidents + priority", "alerts + Gemini", "dispatch + bot"]
    for i, s in enumerate(services):
        x = 226 + i * 124
        b.append(rect(x, 414, 116, 24, "#fff", GREEN, 5, 1))
        b.append(text(x + 58, 430, s, 10, 500, DARK, "middle"))
    b.append(text(470, 466, "Scheduler: downloads NASA data every 3 hours inside the API process", 10.5, 400, GREY, "middle"))
    # data
    b.append(box(210, 520, 160, 62, "PostgreSQL 16", ["16 tables · Alembic"], ORANGE_L, ORANGE, 12.5, 10))
    b.append(box(390, 520, 160, 62, "Model files", ["XGBoost .pkl + metrics"], ORANGE_L, ORANGE, 12.5, 10))
    b.append(box(570, 520, 160, 62, "Map files", ["border · areas · communes"], ORANGE_L, ORANGE, 12.5, 10))
    # external
    b.append(rect(780, 60, 210, 540, PURPLE_L, PURPLE, 10))
    b.append(text(885, 86, "Outside services", 14, 700, DARK, "middle"))
    ext = [("NASA FIRMS", "NOAA-20 / NOAA-21 VIIRS"), ("Open-Meteo", "weather + soil moisture"),
           ("Google Gemini", "short alert text"), ("Telegram Bot API", "channel, groups, bot"),
           ("Google / Facebook", "social sign-in"), ("SMTP email", "password reset")]
    for i, (e, s) in enumerate(ext):
        b.append(box(796, 104 + i * 80, 178, 62, e, [s], "#fff", PURPLE, 12, 10))
    # arrows
    b.append(line([(160, 300), (208, 160)], BLUE, "arr"))
    b.append(label(178, 238, "HTTPS", 9.5))
    b.append(line([(470, 228), (470, 266)], BLUE, "arr", start=True))
    b.append(label(470, 252, "REST / JSON", 9.5))
    for x in (290, 470, 650):
        b.append(line([(x, 482), (x, 518)], ORANGE, "arro", start=(x == 290)))
    b.append(line([(730, 375), (778, 375)], PURPLE, "arr", start=True))
    b.append(line([(146, 474), (180, 474), (180, 640), (885, 640), (885, 602)], PURPLE, "arr", dash="4 3"))
    b.append(label(520, 644, "Telegram messages reach rangers and subscribers", 10))
    return svg(W, H, "".join(b))


# --------------------------------------------------------------------------- 2. data pipeline

def pipeline() -> str:
    W, H = 1000, 330
    steps = [
        ("1  Download", ["NASA FIRMS 7-day files", "NOAA-20 + NOAA-21"]),
        ("2  Filter", ["inside Cambodia border", "skip bad rows"]),
        ("3  Tag place", ["protected area, province,", "district, commune"]),
        ("4  Save", ["no duplicates", "(same date, time, point)"]),
        ("5  Weather", ["Open-Meteo, 0.25° cell", "50 cells per request"]),
        ("6  Score", ["XGBoost: chance of", "detection tomorrow"]),
        ("7  Group", ["points < 1.5 km apart", "same day = 1 incident"]),
        ("8  Rank", ["priority 0-100", "rank 1 = go first"]),
    ]
    b = []
    for i, (t, ls) in enumerate(steps):
        row, col = divmod(i, 4)
        x = 20 + col * 245
        y = 30 + row * 150
        fill, stroke = (GREEN_L, GREEN) if i < 4 else (ORANGE_L, ORANGE)
        b.append(box(x, y, 205, 92, t, ls, fill, stroke, 14, 11))
        if col < 3:
            b.append(line([(x + 205, y + 46), (x + 243, y + 46)], GREY))
    b.append(line([(942, 122), (942, 141), (122, 141), (122, 178)], GREY))
    b.append(text(500, 300, "Every 3 hours, or when an admin clicks “Download latest NASA data”. Each run is logged in import_runs.",
                  12, 400, GREY, "middle"))
    return svg(W, H, "".join(b))


# --------------------------------------------------------------------------- 3. layered pattern

def pattern() -> str:
    W, H = 1000, 470
    b = []
    b.append(box(30, 190, 100, 80, "User", ["browser"], GREY_L, GREY, 13, 10))
    b.append(box(190, 150, 210, 160, "VIEW", ["Next.js pages", "React components", "MapLibre map", "Khmer / English text"],
                 BLUE_L, BLUE, 15, 11))
    b.append(box(470, 30, 260, 150, "CONTROLLER", ["FastAPI routers", "check session + role", "check CSRF token",
                                                   "validate input (Pydantic)"], GREEN_L, GREEN, 15, 11))
    b.append(box(470, 280, 260, 150, "SERVICE", ["import, scoring, incidents", "alerts, dispatch, bot",
                                                 "calls NASA, Open-Meteo,", "Gemini, Telegram"], GREEN_L, GREEN, 15, 11))
    b.append(box(790, 280, 190, 150, "MODEL", ["SQLAlchemy 2.0 classes", "Alembic migrations", "PostgreSQL 16"],
                 ORANGE_L, ORANGE, 15, 11))
    b.append(line([(130, 220), (188, 220)], GREY))
    b.append(label(159, 212, "1 click", 9.5))
    b.append(line([(295, 150), (295, 105), (468, 105)], BLUE))
    b.append(label(380, 98, "2 HTTP request via /api", 10))
    b.append(line([(600, 180), (600, 278)], GREEN))
    b.append(label(600, 232, "3 call service", 10))
    b.append(line([(730, 355), (788, 355)], ORANGE, "arro", start=True))
    b.append(label(759, 346, "4 read / write", 9.5))
    b.append(line([(470, 400), (295, 400), (295, 312)], GREY, dash="5 4"))
    b.append(label(380, 393, "5 JSON response", 10))
    b.append(line([(190, 260), (130, 260)], GREY, dash="5 4"))
    b.append(label(160, 280, "6 show", 9.5))
    return svg(W, H, "".join(b))


# --------------------------------------------------------------------------- ER diagrams

def entity(x, y, w, name, fields, color=GREEN, fill=GREEN_L) -> tuple:
    """Table box. fields: list of (name, key). Returns (svg, height)."""
    rh = 17
    h = 28 + rh * len(fields) + 6
    out = [rect(x, y, w, h, "#fff", color, 6, 1.4),
           f'<path d="M{x},{y + 6} a6,6 0 0 1 6,-6 h{w - 12} a6,6 0 0 1 6,6 v22 h-{w} z" fill="{fill}" stroke="{color}" stroke-width="1.4"/>',
           text(x + w / 2, y + 19, name, 12.5, 700, DARK, "middle")]
    for i, (f, k) in enumerate(fields):
        yy = y + 28 + rh * (i + 1) - 3
        if k:
            col = ORANGE if k == "PK" else (BLUE if k == "FK" else GREY)
            out.append(text(x + 8, yy, k, 9, 700, col, "start", MONO))
        out.append(text(x + 34, yy, f, 10.5, 600 if k == "PK" else 400, DARK, "start", MONO))
    return "".join(out), h


def crow(x1, y1, x2, y2, a="one", b="many", note=None, dash=None) -> str:
    """Straight relationship line with crow's-foot ends (a at start, b at end)."""
    out = [line([(x1, y1), (x2, y2)], DARK, None, dash, 1.3)]

    def end(px, py, qx, qy, kind):
        import math
        ang = math.atan2(qy - py, qx - px)
        ux, uy = math.cos(ang), math.sin(ang)
        nx, ny = -uy, ux
        s = []
        if kind == "many":
            bx, by = px + ux * 12, py + uy * 12
            for k in (-1, 0, 1):
                s.append(f'<line x1="{bx}" y1="{by}" x2="{px + nx * 7 * k}" y2="{py + ny * 7 * k}" stroke="{DARK}" stroke-width="1.3"/>')
            cx, cy = px + ux * 16, py + uy * 16
            s.append(f'<line x1="{cx - nx * 7}" y1="{cy - ny * 7}" x2="{cx + nx * 7}" y2="{cy + ny * 7}" stroke="{DARK}" stroke-width="1.3"/>')
        elif kind == "zmany":
            bx, by = px + ux * 12, py + uy * 12
            for k in (-1, 0, 1):
                s.append(f'<line x1="{bx}" y1="{by}" x2="{px + nx * 7 * k}" y2="{py + ny * 7 * k}" stroke="{DARK}" stroke-width="1.3"/>')
            cx, cy = px + ux * 20, py + uy * 20
            s.append(f'<circle cx="{cx}" cy="{cy}" r="4" fill="#fff" stroke="{DARK}" stroke-width="1.3"/>')
        else:  # one / zone
            for d in ((8, 12) if kind == "one" else (14,)):
                cx, cy = px + ux * d, py + uy * d
                s.append(f'<line x1="{cx - nx * 7}" y1="{cy - ny * 7}" x2="{cx + nx * 7}" y2="{cy + ny * 7}" stroke="{DARK}" stroke-width="1.3"/>')
            if kind == "zone":
                cx, cy = px + ux * 8, py + uy * 8
                s.append(f'<circle cx="{cx}" cy="{cy}" r="4" fill="#fff" stroke="{DARK}" stroke-width="1.3"/>')
        return "".join(s)

    out.append(end(x1, y1, x2, y2, a))
    out.append(end(x2, y2, x1, y1, b))
    if note:
        if y1 == y2:
            out.append(text((x1 + x2) / 2, y1 - 8, note, 9.5, 500, GREY, "middle"))
        else:
            out.append(text((x1 + x2) / 2 + 8, (y1 + y2) / 2 + 3, note, 9.5, 500, GREY, "start"))
    return "".join(out)


def erd_fire() -> str:
    W, H = 1000, 640
    b = []
    s, _ = entity(20, 20, 250, "import_runs", [("id", "PK"), ("trigger", ""), ("source", ""), ("status", ""),
                                                ("rows_read", ""), ("cambodia_rows", ""), ("inserted / updated", ""),
                                                ("scored / unscored", ""), ("started_at / finished_at", "")], GREY, GREY_L)
    b.append(s)
    s, _ = entity(375, 20, 260, "incidents", [("id", "PK"), ("incident_date", ""), ("latitude / longitude", ""),
                                              ("radius_km", ""), ("detection_count", ""), ("max_frp / total_frp", ""),
                                              ("max_score / risk_level", ""), ("protected_area_name", ""),
                                              ("priority_score / rank", ""), ("status", ""), ("team_id", "FK"),
                                              ("ranger_token", "UQ")])
    b.append(s)
    s, _ = entity(375, 330, 260, "wildfire_hotspots", [("id", "PK"), ("acq_date / acq_time", ""), ("latitude / longitude", ""),
                                                       ("satellite (N20 / N21)", ""), ("lat_grid / lon_grid", ""),
                                                       ("bright_ti4 / bright_ti5", ""), ("frp / confidence", ""),
                                                       ("protected_area_name", ""), ("province/district/commune", ""),
                                                       ("risk_score / risk_level", ""), ("score_explanation", ""),
                                                       ("incident_id", "FK")])
    b.append(s)
    s, _ = entity(735, 330, 245, "weather_observations", [("id", "PK"), ("obs_date", ""), ("lat_grid / lon_grid", ""),
                                                          ("temp_max_c", ""), ("wind_speed_kmh", ""), ("wind_direction_deg", ""),
                                                          ("precip_mm", ""), ("soil_moisture", ""), ("dry_heat_index", ""),
                                                          ("source", "")], BLUE, BLUE_L)
    b.append(s)
    s, _ = entity(20, 400, 250, "ai_advisories", [("id", "PK"), ("hotspot_id", "FK"), ("risk_level", ""), ("alert_khmer", ""),
                                                  ("alert_english", ""), ("model_used", "")], PURPLE, PURPLE_L)
    b.append(s)
    b.append(crow(505, 262, 505, 328, "zone", "zmany", "groups"))
    b.append(crow(373, 470, 272, 470, "one", "zmany", "has drafts"))
    b.append(crow(637, 420, 733, 420, "zmany", "one", "same cell + day", "5 3"))
    b.append(text(20, 300, "import_runs is a log only:", 11, 600, GREY))
    b.append(text(20, 316, "one row per import, linked by time.", 11, 400, GREY))
    return svg(W, H, "".join(b))


def erd_ops() -> str:
    W, H = 1000, 630
    b = []
    s, _ = entity(380, 20, 250, "incidents", [("id", "PK"), ("status", ""), ("team_id", "FK"), ("assigned_at", ""),
                                              ("closed_at / close_note", ""), ("ranger_token", "UQ")])
    b.append(s)
    s, _ = entity(20, 20, 250, "teams", [("id", "PK"), ("name", "UQ"), ("leader / phone", ""), ("base_area", ""),
                                         ("base_lat / base_lon", ""), ("telegram_chat_id", ""), ("active", "")], BLUE, BLUE_L)
    b.append(s)
    s, _ = entity(730, 20, 250, "alerts", [("id", "PK"), ("incident_id", "FK"), ("kind", ""), ("status", ""),
                                           ("summary_km / summary_en", ""), ("message_text", ""), ("writer", ""),
                                           ("validation / facts", ""), ("approved_at / sent_at", "")], ORANGE, ORANGE_L)
    b.append(s)
    s, _ = entity(380, 290, 250, "field_reports", [("id", "PK"), ("incident_id", "FK"), ("kind", ""), ("note", ""),
                                                   ("reporter", ""), ("photo_filename", ""), ("reviewed_at", ""),
                                                   ("reviewed_by", "FK")], PURPLE, PURPLE_L)
    b.append(s)
    s, _ = entity(20, 330, 250, "users", [("id", "PK"), ("email", "UQ"), ("name", ""), ("role", "")], GREY, GREY_L)
    b.append(s)
    s, _ = entity(20, 480, 250, "audit_events", [("id", "PK"), ("at", ""), ("actor_id", "FK"), ("kind", ""),
                                                  ("incident_id", ""), ("detail", "")], GREY, GREY_L)
    b.append(s)
    b.append(crow(272, 70, 378, 70, "zone", "zmany", "assigned"))
    b.append(crow(632, 70, 728, 70, "zone", "zmany", "alerts"))
    b.append(crow(505, 160, 505, 288, "zone", "zmany", "reports"))
    b.append(crow(272, 380, 378, 380, "zone", "zmany", "reviews"))
    b.append(crow(146, 432, 146, 478, "zone", "zmany", "writes (admin actions)"))
    return svg(W, H, "".join(b))


def erd_accounts() -> str:
    W, H = 1000, 470
    b = []
    s, _ = entity(375, 20, 250, "users", [("id", "PK"), ("email", "UQ"), ("name", ""), ("password_hash", ""), ("role", ""),
                                          ("language", ""), ("village / commune", ""), ("district / province", ""),
                                          ("is_blocked / onboarded", ""), ("failed_logins", ""), ("locked_until", ""),
                                          ("last_login_at / last_seen_at", "")])
    b.append(s)
    s, _ = entity(20, 20, 250, "user_sessions", [("id", "PK"), ("token_hash", "UQ"), ("user_id", "FK"), ("created_at", ""),
                                                 ("expires_at", "")], BLUE, BLUE_L)
    b.append(s)
    s, _ = entity(20, 260, 250, "password_resets", [("id", "PK"), ("token_hash", "UQ"), ("user_id", "FK"), ("expires_at", ""),
                                                    ("used_at", "")], BLUE, BLUE_L)
    b.append(s)
    s, _ = entity(730, 20, 250, "oauth_identities", [("id", "PK"), ("provider", ""), ("subject", ""), ("user_id", "FK")],
                  PURPLE, PURPLE_L)
    b.append(s)
    s, _ = entity(730, 260, 250, "followed_areas", [("id", "PK"), ("user_id", "FK"), ("area_name", "")], ORANGE, ORANGE_L)
    b.append(s)
    b.append(crow(373, 80, 272, 80, "one", "zmany", "logs in"))
    b.append(crow(373, 300, 272, 300, "one", "zmany", "resets"))
    b.append(crow(627, 80, 728, 80, "one", "zmany", "links"))
    b.append(crow(627, 300, 728, 300, "one", "zmany", "follows"))
    b.append(text(500, 410, "Telegram tables stand alone on purpose: telegram_subscribers stores only the Telegram ID,",
                  11, 400, GREY, "middle"))
    b.append(text(500, 428, "language and followed places; telegram_question_logs stores anonymous questions (no IDs).",
                  11, 400, GREY, "middle"))
    return svg(W, H, "".join(b))


# --------------------------------------------------------------------------- class diagram

def uml(x, y, w, name, attrs, methods=(), color=GREEN, fill=GREEN_L, stereo=None) -> str:
    rh = 15
    head = 26 + (12 if stereo else 0)
    h = head + rh * len(attrs) + 8 + (rh * len(methods) + 8 if methods else 0)
    o = [rect(x, y, w, h, "#fff", color, 3, 1.3), rect(x, y, w, head, fill, color, 3, 1.3)]
    if stereo:
        o.append(text(x + w / 2, y + 14, f"«{stereo}»", 9.5, 400, GREY, "middle", italic=True))
    o.append(text(x + w / 2, y + head - 9, name, 12, 700, DARK, "middle"))
    yy = y + head
    for i, a in enumerate(attrs):
        o.append(text(x + 8, yy + rh * (i + 1), a, 9.8, 400, DARK, "start", MONO))
    yy += rh * len(attrs) + 8
    if methods:
        o.append(f'<line x1="{x}" y1="{yy}" x2="{x + w}" y2="{yy}" stroke="{color}" stroke-width="1"/>')
        for i, m in enumerate(methods):
            o.append(text(x + 8, yy + rh * (i + 1), m, 9.8, 400, DARK, "start", MONO))
    return "".join(o)


def class_domain() -> str:
    W, H = 1000, 720
    b = []
    b.append(uml(20, 20, 300, "WildfireHotspot", ["+id: int", "+acq_date: date", "+acq_time: str", "+latitude: float",
                                                  "+longitude: float", "+satellite: str", "+frp: float",
                                                  "+risk_score: float?", "+risk_level: str?", "+score_status: str",
                                                  "+score_explanation: dict?", "+incident_id: int?"], stereo="entity"))
    b.append(uml(350, 20, 300, "Incident", ["+id: int", "+incident_date: date", "+latitude: float", "+longitude: float",
                                           "+detection_count: int", "+max_score: float?", "+risk_level: str?",
                                           "+priority_score: float", "+priority_rank: int", "+status: str",
                                           "+team_id: int?", "+ranger_token: str?"],
                 ["+alerts: List[Alert]", "+reports: List[FieldReport]"], stereo="entity"))
    b.append(uml(680, 20, 300, "Team", ["+id: int", "+name: str", "+leader: str", "+phone: str", "+base_area: str",
                                       "+base_lat: float?", "+base_lon: float?", "+telegram_chat_id: str", "+active: bool"],
                 stereo="entity", color=BLUE, fill=BLUE_L))
    b.append(uml(20, 360, 300, "WeatherObservation", ["+obs_date: date", "+lat_grid: float", "+lon_grid: float",
                                                     "+temp_max_c: float?", "+wind_speed_kmh: float?",
                                                     "+precip_mm: float?", "+soil_moisture: float?",
                                                     "+dry_heat_index: float?"], stereo="entity", color=BLUE, fill=BLUE_L))
    b.append(uml(350, 420, 300, "Alert", ["+id: int", "+incident_id: int?", "+kind: str", "+status: str",
                                         "+summary_km: str", "+summary_en: str", "+message_text: str", "+writer: str"],
                 ["draft → approved → sent"], stereo="entity", color=ORANGE, fill=ORANGE_L))
    b.append(uml(680, 360, 300, "FieldReport", ["+id: int", "+incident_id: int?", "+kind: str", "+note: str?",
                                               "+reporter: str", "+photo_filename: str?", "+reviewed_at: datetime?"],
                 stereo="entity", color=PURPLE, fill=PURPLE_L))
    b.append(uml(680, 560, 300, "User", ["+id: int", "+email: str", "+name: str", "+role: MANAGER | USER",
                                        "+password_hash: str", "+is_blocked: bool"], stereo="entity", color=GREY, fill=GREY_L))
    # associations
    b.append(line([(320, 120), (348, 120)], DARK, None))
    b.append(text(326, 112, "*", 12, 700) + text(338, 112, "0..1", 9, 400, GREY))
    b.append(line([(650, 120), (678, 120)], DARK, None))
    b.append(text(654, 112, "*", 12, 700) + text(664, 135, "0..1", 9, 400, GREY))
    b.append(line([(500, 286), (500, 418)], DARK, None))
    b.append(text(506, 410, "*", 12, 700))
    b.append(line([(650, 250), (830, 250), (830, 358)], DARK, None))
    b.append(text(836, 352, "*", 12, 700))
    b.append(line([(830, 513), (830, 558)], DARK, None))
    b.append(text(838, 540, "reviewed by", 9.5, 400, GREY))
    b.append(line([(170, 248), (170, 358)], DARK, None, "5 3"))
    b.append(text(178, 308, "joined by cell + day", 9.5, 400, GREY))
    return svg(W, H, "".join(b))


def class_services() -> str:
    W, H = 1000, 560
    b = []
    b.append(uml(20, 20, 310, "WildfireMLService", ["-_model: Pipeline", "+status: ModelStatus", "+metrics: dict"],
                 ["+load_model(): bool", "+build_features(...): dict", "+predict_features(f): Prediction",
                  "+explain(frame): dict?"], stereo="service"))
    b.append(uml(345, 20, 310, "import_service", ["+import_lock: asyncio.Lock"],
                 ["+run_live_import(db, trigger)", "+run_import(db, csv, source)", "+upsert_detections(db, rows)",
                  "+run_replay_import(db)"], stereo="module"))
    b.append(uml(670, 20, 310, "scoring_service", [], ["+score_cells(db, keys): Counter", "+real_detections(db): Query"],
                 stereo="module"))
    b.append(uml(20, 250, 310, "incident_service", ["+WEIGHTS = 50 / 20 / 15 / 15"],
                 ["+cluster_points(points, km)", "+priority_parts(score, pa, frp, n)", "+rebuild_incidents(db, dates)",
                  "+haversine_km(...)"], stereo="module", color=ORANGE, fill=ORANGE_L))
    b.append(uml(345, 250, 310, "alert_service", ["+SAFE_ACTIONS_KM / _EN", "+FORBIDDEN_EN / _KM"],
                 ["+create_draft(incident, weather)", "+write_summary(facts)", "+validate_summary(km, en, f)",
                  "+send_telegram(text, chat_id)", "+run_early_warning(db)"], stereo="module", color=ORANGE, fill=ORANGE_L))
    b.append(uml(670, 250, 310, "dispatch_service", [], ["+nearest_team(db, lat, lon)", "+team_distance_km(team, ...)",
                                                         "+send_team_task(db, inc, team)", "+run_auto_assign(db)"],
                 stereo="module", color=BLUE, fill=BLUE_L))
    b.append(uml(20, 450, 310, "weather_service", [], ["+prefetch_weather(db, keys)", "+compute_dry_heat_index(...)"],
                 stereo="module", color=BLUE, fill=BLUE_L))
    b.append(uml(345, 450, 310, "firms_service", [], ["+parse_firms_csv(bytes)", "+find_protected_area(lat, lon)",
                                                      "+find_admin_area(lat, lon)"], stereo="module", color=BLUE, fill=BLUE_L))
    b.append(uml(670, 450, 310, "telegram_bot_service", [], ["+handle_update(db, update)", "+validate_bot_reply(...)"],
                 stereo="module", color=PURPLE, fill=PURPLE_L))

    return svg(W, H, "".join(b))


# --------------------------------------------------------------------------- flow charts

def _node(x, y, w, h, s, kind="step", fill=GREEN_L, stroke=GREEN, size=11.5) -> str:
    cx, cy = x + w / 2, y + h / 2
    if kind == "start":
        shape = rect(x, y, w, h, DARK, DARK, h / 2, 1)
        return shape + text(cx, cy + 4, s, size, 700, "#fff", "middle")
    if kind == "decision":
        pts = f"{cx},{y} {x + w},{cy} {cx},{y + h} {x},{cy}"
        shape = f'<polygon points="{pts}" fill="{ORANGE_L}" stroke="{ORANGE}" stroke-width="1.3"/>'
        return shape + text(cx, cy + 4, s, size - 0.5, 600, DARK, "middle")
    lines = s.split("\n")
    o = [rect(x, y, w, h, fill, stroke, 6, 1.3)]
    for i, ln in enumerate(lines):
        o.append(text(cx, cy + 4 + (i - (len(lines) - 1) / 2) * (size + 3), ln, size, 500, DARK, "middle"))
    return "".join(o)


def flow_public() -> str:
    W, H = 1000, 760
    b = []
    n = lambda *a, **k: b.append(_node(*a, **k))  # noqa: E731
    n(400, 10, 200, 40, "Open PreyLang-AI", "start")
    n(400, 80, 200, 50, "Landing page\nlive numbers + globe")
    n(385, 160, 230, 80, "Has an account?", "decision")
    n(80, 280, 220, 54, "Browse without login", fill=BLUE_L, stroke=BLUE)
    n(700, 280, 220, 54, "Log in / register\n(email, Google, Facebook)", fill=BLUE_L, stroke=BLUE)
    n(30, 380, 150, 54, "Live map\n24 h · 3 d · 7 d")
    n(195, 380, 150, 54, "Is anything\nnear me?")
    n(30, 470, 150, 54, "Filter province,\ndistrict, commune")
    n(195, 470, 150, 54, "Follow on\nTelegram")
    n(30, 560, 150, 54, "Download Excel")
    n(195, 560, 150, 54, "About: model\nand test results")
    n(700, 380, 220, 54, "User dashboard")
    n(700, 470, 220, 54, "Choose protected\nareas to follow")
    n(700, 560, 220, 54, "Status + 7-day trend\n+ new since last visit")
    n(700, 650, 220, 54, "Account settings\n(name, email, password)")
    n(400, 700, 200, 40, "Log out", "start")
    b.append(line([(500, 50), (500, 78)]))
    b.append(line([(500, 130), (500, 158)]))
    b.append(line([(385, 200), (190, 200), (190, 278)]))
    b.append(label(290, 195, "No", 10))
    b.append(line([(615, 200), (810, 200), (810, 278)]))
    b.append(label(710, 195, "Yes", 10))
    b.append(line([(190, 334), (190, 356), (105, 356), (105, 378)]))
    b.append(line([(190, 356), (270, 356), (270, 378)]))
    for x in (105, 270):
        b.append(line([(x, 434), (x, 468)]))
        b.append(line([(x, 524), (x, 558)]))
    for y in (334, 434, 524, 614):
        b.append(line([(810, y), (810, y + 34)]))
    b.append(line([(700, 677), (500, 677), (500, 698)]))
    return svg(W, H, "".join(b))


def flow_admin() -> str:
    W, H = 1000, 975
    b = []
    n = lambda *a, **k: b.append(_node(*a, **k))  # noqa: E731
    n(390, 10, 220, 40, "Admin signs in at /admin/login", "start", size=11)
    n(390, 80, 220, 50, "Overview: fires today,\n“Go here first” list")
    n(390, 160, 220, 50, "Open the top incident\n(drawer: score + why)")
    n(375, 240, 250, 80, "Real fire risk?", "decision")
    n(60, 255, 230, 50, "Close with a note\n(e.g. farm burning)", fill=GREY_L, stroke=GREY)
    n(390, 350, 220, 50, "Assign a team\n(nearest team suggested)")
    n(390, 430, 220, 50, "Send task to team's\nTelegram group")
    n(700, 430, 240, 50, "Or copy the private\nreport link by hand", fill=GREY_L, stroke=GREY)
    n(390, 510, 220, 50, "Draft public alert\n(Gemini or template)", fill=ORANGE_L, stroke=ORANGE)
    n(375, 590, 250, 80, "Text checked & OK?", "decision")
    n(60, 605, 230, 50, "Discard draft", fill=GREY_L, stroke=GREY)
    n(390, 700, 220, 50, "Approve → Send to\nTelegram channel", fill=ORANGE_L, stroke=ORANGE)
    n(390, 780, 220, 50, "Ranger report arrives\n(status: reviewing)", fill=PURPLE_L, stroke=PURPLE)
    n(390, 860, 220, 50, "Review report + photo")
    n(700, 860, 240, 50, "Close incident\nwith closing note", fill=GREY_L, stroke=GREY)
    n(700, 932, 240, 36, "Done", "start")
    for y1, y2 in ((50, 78), (130, 158), (210, 238), (400, 428), (480, 508), (560, 588), (750, 778), (830, 858)):
        b.append(line([(500, y1), (500, y2)]))
    b.append(line([(500, 320), (500, 348)]))
    b.append(label(520, 338, "Yes", 10, anchor="start"))
    b.append(line([(375, 280), (292, 280)]))
    b.append(label(335, 274, "No", 10))
    b.append(line([(610, 455), (698, 455)], GREY, "arr", "4 3"))
    b.append(line([(500, 670), (500, 698)]))
    b.append(label(520, 688, "Yes", 10, anchor="start"))
    b.append(line([(375, 630), (292, 630)]))
    b.append(label(335, 624, "No", 10))
    b.append(line([(610, 885), (698, 885)]))
    b.append(line([(820, 910), (820, 930)]))
    return svg(W, H, "".join(b))


def flow_ranger_auto() -> str:
    W, H = 1000, 640
    b = []
    n = lambda *a, **k: b.append(_node(*a, **k))  # noqa: E731
    b.append(text(250, 24, "Ranger (no account needed)", 14, 700, DARK, "middle"))
    n(140, 40, 220, 40, "Task arrives in Telegram group", "start", size=10.5)
    n(140, 110, 220, 50, "Open private link\n/r/<secret>", fill=PURPLE_L, stroke=PURPLE)
    n(140, 190, 220, 50, "See place, time, wind,\nscore + Google Maps", fill=PURPLE_L, stroke=PURPLE)
    n(140, 270, 220, 50, "Go to the location", fill=PURPLE_L, stroke=PURPLE)
    n(140, 350, 220, 70, "Choose: real fire / farm\nburning / false alarm /\nfire put out", fill=PURPLE_L, stroke=PURPLE)
    n(140, 450, 220, 50, "Add name, note, photo\n(GPS removed)", fill=PURPLE_L, stroke=PURPLE)
    n(140, 530, 220, 40, "Report sent", "start")
    for y1, y2 in ((80, 108), (160, 188), (240, 268), (320, 348), (420, 448), (500, 528)):
        b.append(line([(250, y1), (250, y2)], PURPLE, "arr"))
    b.append(f'<line x1="500" y1="20" x2="500" y2="620" stroke="#D5DADD" stroke-width="1.2" stroke-dasharray="6 5"/>')
    b.append(text(750, 24, "Automatic, every 3 hours", 14, 700, DARK, "middle"))
    n(640, 40, 220, 40, "Scheduler wakes up", "start")
    n(640, 110, 220, 50, "Import NASA data\n(8 steps, Figure 2)")
    n(640, 190, 220, 50, "07:00 or later: draft\ndaily bulletin (not sent)", fill=ORANGE_L, stroke=ORANGE)
    n(625, 270, 250, 70, "Early warning on?", "decision")
    n(640, 370, 220, 50, "Post high-chance areas\n(each area once a day)", fill=ORANGE_L, stroke=ORANGE)
    n(625, 450, 250, 70, "Auto-assign on?", "decision")
    n(640, 550, 220, 50, "Nearest team gets the\ntask in its group", fill=BLUE_L, stroke=BLUE)
    for y1, y2 in ((80, 108), (160, 188), (240, 268), (420, 448), (520, 548)):
        b.append(line([(750, y1), (750, y2)]))
    b.append(line([(750, 340), (750, 368)]))
    b.append(label(770, 358, "Yes", 10, anchor="start"))
    b.append(line([(875, 305), (930, 305), (930, 485), (877, 485)]))
    b.append(label(945, 400, "No", 10))
    return svg(W, H, "".join(b))


# --------------------------------------------------------------------------- cover art

def cambodia_path(geojson: dict, x0: float, y0: float, scale: float) -> str:
    """Equirectangular SVG path of the Cambodia border (lon 102.3-107.7, lat 10-14.8)."""
    parts = []
    geom = geojson["features"][0]["geometry"]
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    for poly in polys:
        ring = poly[0]
        if len(ring) < 40:
            continue
        step = max(1, len(ring) // 900)
        pts = ring[::step]
        d = "M" + " L".join(f"{x0 + (lon - 102.3) * scale:.1f},{y0 + (14.8 - lat) * scale:.1f}" for lon, lat in pts) + " Z"
        parts.append(d)
    return " ".join(parts)


def logo(size=64) -> str:
    """Simple mark: a leaf with a flame, in a ring."""
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="{size}" height="{size}">
<circle cx="32" cy="32" r="29" fill="#fff" stroke="{GREEN}" stroke-width="4"/>
<path d="M20 44 C18 30 28 18 44 16 C45 32 36 44 22 46 Z" fill="{GREEN}"/>
<path d="M22 45 C28 36 34 30 41 21" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
<path d="M40 50 C34 48 33 42 37 37 C37 41 40 41 40 38 C43 41 46 46 40 50 Z" fill="{ORANGE}"/>
</svg>"""
