"""Build the PreyLang-AI research paper and technical report as PDF.

Run from this folder:   python3 build.py
Needs: Google Chrome (headless print), pdfunite and pdftotext (poppler).
Outputs: ../PreyLang-AI_Research_Paper.pdf and ../PreyLang-AI_Technical_Report.pdf

Edit the TEAM / MENTORS / INSTITUTE settings below, then run again.
Text in [square brackets] is a placeholder; it is highlighted in yellow while HIGHLIGHT_PLACEHOLDERS is True.
"""

import html
import json
import re
import subprocess
import tempfile
from pathlib import Path

import diagrams as D

# =========================================================================== settings to edit
TEAM = [  # (full name, role in team, responsibilities)
    ("[Member Name 1]", "Team Leader", "[Responsibilities, e.g. backend, data import, model integration]"),
    ("[Member Name 2]", "Sub-leader", "[Responsibilities]"),
    ("[Member Name 3]", "Member", "[Responsibilities]"),
    ("[Member Name 4]", "Member", "[Responsibilities]"),
    ("[Member Name 5]", "Member", "[Responsibilities]"),
    ("[Member Name 6]", "Member", "[Responsibilities]"),
]
TEAM_TITLE = "FULLSTACK"          # small line under each name on the team page
MENTORS = ["[Mentor Name 1]", "[Mentor Name 2]"]
GROUP = "[GROUP X]"               # e.g. "GROUP 6"
GENERATION = "[GENERATION]"       # e.g. "ITE THIRD GENERATION"
INSTITUTE = "[Institute Name]"    # e.g. "Institute of Science and Technology Advanced Development"
INSTITUTE_SHORT = "[INSTITUTE]"   # e.g. "ISTAD"
ADDRESS = "[Institute address, Phnom Penh, Cambodia]"
CONTACT_EMAIL = "[institute@email]"
AUTHOR_EMAILS = "[member emails]"
DIRECTOR = "[Director Name]"
YEAR = "2026"
HIGHLIGHT_PLACEHOLDERS = True
# ===========================================================================

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent  # repository root
OUT = HERE.parent
DATA = HERE / "data"
IMG = HERE / "img"
CHROME = "google-chrome-stable"


def esc(s: str) -> str:
    return html.escape(s, quote=False)


def ph(s: str) -> str:
    """Highlight [placeholders] inside already-escaped HTML."""
    if not HIGHLIGHT_PLACEHOLDERS:
        return s
    parts = re.split(r"(<svg.*?</svg>|<pre.*?</pre>|<style.*?</style>)", s, flags=re.S)
    return "".join(x if x.startswith(("<svg", "<pre", "<style")) else
                   re.sub(r"\[([^\[\]<>]{1,120})\]", r'<span class="ph">[\1]</span>', x) for x in parts)


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def code_lines(path: str, start: int, end: int) -> str:
    lines = (ROOT / path).read_text(encoding="utf-8").splitlines()[start - 1:end]
    return "\n".join(lines)


def img(name: str) -> str:
    return (IMG / name).resolve().as_uri()


# --------------------------------------------------------------------------- shared cover + team page

COVER_CSS = """
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Noto Sans', 'Liberation Sans', sans-serif; color: #13302A; }
.page { width: 210mm; height: 297mm; position: relative; overflow: hidden; break-after: page; background: #fff; }
.page:last-child { break-after: auto; }
.bg { position: absolute; inset: 0; }
.brand { position: absolute; top: 22mm; left: 0; right: 0; display: flex; justify-content: center; align-items: center; gap: 5mm; }
.brand .word { font-size: 34pt; font-weight: 800; letter-spacing: -0.5pt; }
.g { color: #1F6F4A; } .o { color: #D9622B; } .n { color: #13302A; }
.badge { position: absolute; top: 52mm; right: 0; background: #13302A; color: #fff; font-weight: 800; font-size: 15pt;
  letter-spacing: 1pt; padding: 4mm 12mm 4mm 9mm; border-radius: 12mm 0 0 12mm; border: 1.2mm solid #1F6F4A; border-right: 0; }
.badge small { display:block; font-size: 8pt; font-weight: 600; letter-spacing: 2pt; color: #9FD3B5; }
.title { position: absolute; top: 88mm; left: 0; right: 0; text-align: center; font-size: 60pt; font-weight: 800; letter-spacing: -1pt; }
.kh { position: absolute; top: 118mm; left: 0; right: 0; text-align: center; font-family: 'Noto Sans Khmer', 'Khmer OS Battambang', sans-serif;
  font-size: 17pt; color: #1F6F4A; font-weight: 600; }
.tag { position: absolute; top: 140mm; left: 33mm; right: 33mm; border: 0.6mm solid #13302A; border-left: 2.5mm solid #D9622B;
  padding: 6mm 8mm; font-weight: 800; font-size: 11.2pt; letter-spacing: 0.8pt; line-height: 1.55; text-transform: uppercase; background: rgba(255,255,255,.88); }
.toc { position: absolute; top: 192mm; left: 40mm; font-size: 17pt; font-weight: 800; line-height: 1.75; }
.toc div::before { content: ''; display: inline-block; width: 2.6mm; height: 2.6mm; border-radius: 50%; background: #13302A; margin-right: 5mm; vertical-align: middle; }
.by { position: absolute; bottom: 20mm; right: 16mm; background: #13302A; color: #fff; border-radius: 3mm; padding: 4mm 8mm; text-align: center;
  border: 1mm solid #D9622B; }
.by b { font-size: 17pt; font-style: italic; letter-spacing: .5pt; } .by b span { color: #F39A6B; }
.by div { margin-top: 1mm; font-size: 8.5pt; font-weight: 700; letter-spacing: 1.5pt; color: #CFE8DA; }
.ph { background: #FFF3A3; color: #13302A; padding: 0 1mm; }
.by .ph, .pill .ph { color: #13302A; }
/* team page */
.thead { position: absolute; top: 16mm; left: 0; right: 0; text-align: center; }
.thead .brandline { display:flex; justify-content:center; align-items:center; gap:4mm; font-size: 26pt; font-weight: 800; }
.thead h3 { margin: 7mm 0 1mm; color: #1F6F4A; font-size: 13pt; letter-spacing: 1pt; }
.thead h2 { margin: 0; font-size: 18pt; }
.grid { position: absolute; top: 72mm; left: 18mm; right: 18mm; display: flex; flex-wrap: wrap; justify-content: center; gap: 7mm 8mm; }
.card { width: 50mm; height: 58mm; border: 0.5mm solid #D9622B; border-radius: 3mm; display: flex; flex-direction: column; align-items: center;
  padding-top: 4mm; background: #fff; box-shadow: 0 1.5mm 2mm rgba(0,0,0,.08); }
.card.m { border-color: #13302A; }
.avatar { width: 30mm; height: 30mm; border-radius: 50%; border: 1mm solid #E7ECEA; background: #E8F3EC; overflow: hidden; }
.pill { margin-top: 4mm; background: #13302A; color: #fff; font-size: 8pt; font-weight: 700; padding: 1.8mm 4mm; border-radius: 4mm; max-width: 46mm; text-align: center; }
.role { margin-top: 2mm; font-size: 8pt; font-weight: 700; color: #1F6F4A; letter-spacing: .5pt; }
.card.m .role { color: #D9622B; }
.ribbon { width: 100%; text-align: center; margin: 2mm 0 0; }
.ribbon span { display: inline-block; border: 0.6mm solid #D9622B; color: #D9622B; font-weight: 800; font-size: 14pt; padding: 1.5mm 8mm; border-radius: 2mm; letter-spacing: 1pt; }
"""


def _cover_bg(geo: dict) -> str:
    path = D.cambodia_path(geo, 20, 60, 33)
    lines = []
    # thin circuit lines along the edges
    for i, (x, y) in enumerate([(0, 40), (0, 120), (0, 260), (0, 520), (0, 780)]):
        lines.append(f'<path d="M{x},{y} h{30 + i * 6} l18,18 v{60 + i * 10}" stroke="#1F6F4A" stroke-opacity=".28" fill="none" stroke-width="1.4"/>')
        lines.append(f'<circle cx="{48 + i * 6}" cy="{y + 78 + i * 10 + 18}" r="3.2" fill="none" stroke="#D9622B" stroke-opacity=".5" stroke-width="1.2"/>')
    for i, y in enumerate([60, 200, 380, 600, 760]):
        lines.append(f'<path d="M595,{y} h-{34 + i * 5} l-16,16 v{50 + i * 8}" stroke="#D9622B" stroke-opacity=".26" fill="none" stroke-width="1.4"/>')
        lines.append(f'<circle cx="{545 - i * 5}" cy="{y + 66 + i * 8}" r="3.2" fill="none" stroke="#1F6F4A" stroke-opacity=".5" stroke-width="1.2"/>')
    dots = "".join(f'<circle cx="{(i * 97) % 595}" cy="{(i * 53) % 842}" r="1.6" fill="#1F6F4A" fill-opacity=".14"/>' for i in range(90))
    return f"""<svg class="bg" viewBox="0 0 595 842" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
<rect width="595" height="842" fill="#fff"/>
<rect x="8" y="8" width="579" height="826" fill="none" stroke="#1F6F4A" stroke-opacity=".18" stroke-width="1"/>
{dots}{''.join(lines)}
<path d="{path}" transform="translate(105,140) scale(.82)" fill="#1F6F4A" fill-opacity=".05" stroke="#1F6F4A" stroke-opacity=".25" stroke-width="1.6"/>
</svg>"""


def _avatar() -> str:
    return """<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
<rect width="100" height="100" fill="#E8F3EC"/><circle cx="50" cy="40" r="18" fill="#9CC7AE"/>
<path d="M18 96 C20 70 36 62 50 62 C64 62 80 70 82 96 Z" fill="#9CC7AE"/></svg>"""


def cover_html(kind: str, sections: list) -> str:
    geo = json.loads((ROOT / "frontend/public/geo/cambodia_border.geojson").read_text())
    word = '<span class="n">PreyLang</span><span class="o">-AI</span>'
    toc = "".join(f"<div>{esc(s)}</div>" for s in sections)
    group = ph(esc(f"BY {GROUP}"))
    gen = ph(esc(GENERATION))
    cover = f"""<div class="page">{_cover_bg(geo)}
<div class="brand">{D.logo(78)}<div class="word">{word}</div></div>
<div class="badge"><small>PREYLANG-AI</small>{esc(kind)}</div>
<div class="title">{word}</div>
<div class="kh">ភ្លើងព្រៃនៅកម្ពុជា ឥឡូវនេះ · Cambodia's fires, right now</div>
<div class="tag">PreyLang-AI is a wildfire early-warning platform that turns open NASA satellite fire data
into a ranked list of where Cambodia's forest teams should go first, with alerts in Khmer and English.</div>
<div class="toc">{toc}</div>
<div class="by"><b>{group} <span>//</span></b><div>{gen}</div></div>
</div>"""
    members = "".join(
        f'<div class="card"><div class="avatar">{_avatar()}</div><div class="pill">{ph(esc(n.upper()))}</div>'
        f'<div class="role">{esc(TEAM_TITLE)}</div></div>' for n, _, _ in TEAM)
    mentors = "".join(
        f'<div class="card m"><div class="avatar">{_avatar()}</div><div class="pill">{ph(esc(n.upper()))}</div>'
        f'<div class="role">MENTOR</div></div>' for n in MENTORS)
    team = f"""<div class="page">{_cover_bg(geo)}
<div class="thead"><div class="brandline">{D.logo(52)}<span>{word}</span></div>
<h3>TEAM MEMBERS</h3><h2>BY {ph(esc(GROUP))}, {ph(esc(GENERATION))}</h2></div>
<div class="grid">{members}<div class="ribbon"><span>MENTORS</span></div>{mentors}</div>
</div>"""
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{COVER_CSS}</style></head>
<body>{cover}{team}</body></html>"""


# --------------------------------------------------------------------------- shared facts

METRICS = json.loads((ROOT / "backend/models/metrics.json").read_text())
T = METRICS["test"]
ROUTES = load("routes.json")
DD = load("dd.json")
N_TABLES = len(DD)
N_ENDPOINTS = len(ROUTES)

REFERENCES = [
    ("NASA", "Fire Information for Resource Management System (FIRMS)", "https://firms.modaps.eosdis.nasa.gov"),
    ("NASA", "VIIRS 375 m active fire product (NOAA-20 / NOAA-21)", "https://www.earthdata.nasa.gov/data/instruments/viirs"),
    ("Open-Meteo", "Free weather forecast and historical weather API", "https://open-meteo.com"),
    ("Open Development Cambodia", "Protected areas of Cambodia", "https://opendevelopmentcambodia.net"),
    ("geoBoundaries", "Cambodia administrative boundaries (ADM1-ADM3)", "https://www.geoboundaries.org"),
    ("Chen, T., Guestrin, C.", "XGBoost: A Scalable Tree Boosting System. KDD 2016", "https://xgboost.ai"),
    ("FastAPI", "FastAPI web framework", "https://fastapi.tiangolo.com"),
    ("Vercel", "Next.js React framework", "https://nextjs.org"),
    ("MapLibre", "MapLibre GL JS", "https://maplibre.org"),
    ("Telegram", "Telegram Bot API", "https://core.telegram.org/bots/api"),
    ("Google", "Gemini API", "https://ai.google.dev"),
    ("OWASP", "Cheat Sheet Series: Password Storage, CSRF Prevention", "https://cheatsheetseries.owasp.org"),
]


# =========================================================================== research paper

PAPER_CSS = """
@page { size: A4; margin: 30mm 37mm 30mm 37mm;
  @top-left { content: "PreyLang-AI"; font-family: 'Liberation Serif', serif; font-style: italic; font-size: 9pt; color: #222; }
  @top-right { content: counter(page); font-family: 'Liberation Serif', serif; font-size: 9pt; color: #222; }
}
@page first { @top-left { content: none; } @top-right { content: none; }
  @bottom-center { content: counter(page); font-family: 'Liberation Serif', serif; font-size: 9pt; } }
body { margin: 0; font-family: 'Liberation Serif', 'Times New Roman', serif; font-size: 10pt; line-height: 1.34; color: #111;
  text-align: justify; hyphens: auto; }
.first { page: first; }
h1.ptitle { text-align: center; font-size: 17pt; margin: 2mm 0 5mm; font-weight: 700; }
.authors { text-align: center; font-size: 10pt; margin-bottom: 3mm; line-height: 1.5; }
.inst { text-align: center; font-size: 8.6pt; line-height: 1.45; }
.inst .mono { font-family: 'Liberation Mono', monospace; font-size: 8pt; }
.abstract { margin: 8mm 7mm 5mm; font-size: 8.8pt; line-height: 1.35; }
.abstract b { font-weight: 700; }
.kw { margin: 0 7mm 6mm; font-size: 8.8pt; }
h2 { font-size: 12pt; margin: 6mm 0 2.5mm; font-weight: 700; break-after: avoid; }
h3 { font-size: 10pt; margin: 4mm 0 1.5mm; font-weight: 700; break-after: avoid; }
h2 .num, h3 .num { margin-right: 3mm; }
p { margin: 0; } p + p { text-indent: 4mm; }
ul { margin: 1.5mm 0 1.5mm 0; padding-left: 5mm; list-style: none; }
ul li { position: relative; margin: 0.6mm 0; }
ul li::before { content: ''; position: absolute; left: -4mm; top: 1.6mm; width: 1.5mm; height: 1.5mm; background: #111; }
ul ul { margin: 0.5mm 0; }
figure { margin: 5mm 0 4mm; break-inside: avoid; text-align: center; }
figure img { max-width: 100%; border: 0.3pt solid #bbb; }
figure svg { width: 100%; height: auto; }
figcaption { font-size: 8.6pt; margin-top: 2.5mm; text-align: center; }
figcaption b { font-weight: 700; }
table.t { border-collapse: collapse; margin: 3mm auto 4mm; font-size: 8.6pt; break-inside: avoid; }
table.t caption { caption-side: top; font-size: 8.6pt; margin-bottom: 2mm; }
table.t th, table.t td { padding: 1.1mm 2.4mm; text-align: left; vertical-align: top; }
table.t thead th { border-top: 0.8pt solid #000; border-bottom: 0.5pt solid #000; }
table.t tbody tr:last-child td { border-bottom: 0.8pt solid #000; }
.formula { text-align: center; margin: 3mm 0; font-style: italic; }
.refs { font-size: 8.8pt; }
.refs div { display: flex; gap: 2.5mm; margin: 1.2mm 0; text-align: left; }
.refs .u { font-family: 'Liberation Mono', monospace; font-size: 8pt; }
.ph { background: #FFF3A3; }
.pb { break-before: page; }
"""


def h2(num, title):
    return f'<h2><span class="num">{num}</span>{esc(title)}</h2>'


def h3(num, title):
    return f'<h3><span class="num">{num}</span>{esc(title)}</h3>'


def fig(content: str, n: int, caption: str, width: str = "100%") -> str:
    return f'<figure style="width:{width};margin-left:auto;margin-right:auto">{content}<figcaption><b>Figure {n}.</b> {esc(caption)}</figcaption></figure>'


def shot(name: str, n: int, caption: str, width="100%") -> str:
    return fig(f'<img src="{img(name)}">', n, caption, width)


def ul(items) -> str:
    return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"


def paper_body() -> str:
    authors = ", ".join(n for n, _, _ in TEAM) + ", " + ", ".join(MENTORS)
    metrics_rows = "".join(f"<tr><td>{esc(k)}</td><td>{v:.3f}</td></tr>" for k, v in T.items())
    s = []
    s.append(f"""<div class="first">
<h1 class="ptitle">PreyLang-AI: A Wildfire Early-Warning and Patrol Priority Platform for Cambodia</h1>
<div class="authors">{ph(esc(authors))}</div>
<div class="inst">{ph(esc(INSTITUTE))}<br>{ph(esc(ADDRESS))}<br><span class="mono">{ph(esc(CONTACT_EMAIL))}</span><br>
<span class="mono">{ph(esc(AUTHOR_EMAILS))}</span></div>
<div class="abstract"><b>Abstract.</b> Forest fires burn large parts of Cambodia's protected areas every dry season, but the
teams who protect these forests are few and must choose where to go first. NASA satellites see many of these fires
every day and publish them for free, yet the raw data is hard for rangers and villagers to use. PreyLang-AI is a web
platform that downloads NASA FIRMS fire detections from the NOAA-20 and NOAA-21 satellites every three hours, keeps
only the points inside Cambodia, adds weather from Open-Meteo, and scores each fire area with an XGBoost model. The
score has one clear meaning: the chance that NASA detects fire in the same 0.25° area tomorrow. Nearby detections are
grouped into incidents, and each incident gets a patrol priority from 0 to 100 that combines the model score, protected
areas, fire power and size. Admins assign the nearest ranger team, send a private task through Telegram, and receive
field reports with photos. Public alerts in Khmer and English are written with help from Google Gemini, checked by the
system, and sent only after an admin approves them. On a season the model never saw (2025), it reached an F1 score of
{T['F1']:.2f} and a recall of {T['Recall']:.2f}.</div>
<div class="kw"><b>Keywords:</b> wildfire, early warning, NASA FIRMS, machine learning, XGBoost, Cambodia, Telegram, Khmer.</div>
</div>""")

    s.append(h2("1", "Introduction"))
    s.append(f"""<p>PreyLang-AI is a wildfire monitoring and early-warning website built for Cambodia. The name comes from Prey Lang,
one of the largest lowland forests left in mainland South-East Asia. The system answers three simple questions every day:
where are fires burning now, which of them should a ranger team check first, and who needs to be told. It brings together
open satellite data, weather data, maps of protected areas, a trained machine-learning model and a Telegram workflow in one
place. The platform has four kinds of users. Public visitors can open the live map without an account. Registered users can
follow protected areas and see a simple status for them. Admins run the daily work: they review incidents, assign ranger teams,
approve alerts and close incidents with a note. Ranger teams need no account at all; they receive a private link in their
Telegram group, open the fire location on their phone, and send back a short report with a photo. The whole interface works
in Khmer and English and is designed for desktop, tablet and mobile screens.</p>""")

    s.append(h2("2", "Background"))
    s.append("""<p>Cambodia loses forest to fire every year, mostly between December and April. Some fires are farm burning, some
spread into wildlife sanctuaries and national parks. Protected-area staff have limited people, fuel and time, so the order in
which they visit fires matters. NASA's Fire Information for Resource Management System (FIRMS) already detects active fires
from space with the VIIRS sensor at 375 m resolution and publishes them within a few hours. The problem is not a lack of data
but a lack of a tool that turns this data into a clear daily plan in the local language.</p>
<p>Existing tools such as the FIRMS Fire Map show every hotspot on a world map, but they do not group nearby points into one
fire, do not know which Cambodian protected area or commune a point is in, and do not connect to the teams that must act.
Messages to villagers also need care: they must not invent facts, must not tell untrained people to fight a fire, and must be
written in Khmer. PreyLang-AI was built to fill this gap. Its main rule is to use real data only: when NASA has no data for a
day, the system shows "no data" instead of zero, and when weather or the model is missing, the score is left empty instead of
guessed.</p>""")

    s.append(h2("3", "System Architecture"))
    s.append("""<p>PreyLang-AI is a full-stack web application with three main parts: a Next.js web app that people use, a FastAPI
backend that holds the business logic, and a PostgreSQL database. The backend also talks to outside services: NASA FIRMS for fire
data, Open-Meteo for weather, Google Gemini for short alert text, and the Telegram Bot API for messages. Figure 1 shows how these
parts fit together. The browser never calls the backend directly; the web app forwards every <i>/api</i> call, so the login cookie
stays on one site and cannot be read by scripts.</p>""")
    s.append(fig(D.architecture(), 1, "Software architecture of PreyLang-AI"))
    s.append(h3("3.1", "Selected Technology"))
    s.append(ul([
        "<b>Software used:</b>" + ul([
            "<b>IDE:</b> Visual Studio Code.",
            "<b>Design:</b> draw.io (use case diagram and ERD).",
            "<b>Version control:</b> Git and GitHub, with one branch per developer.",
            "<b>Documentation:</b> Microsoft Word and Excel (API specification, data dictionary, data collection).",
            "<b>Deployment:</b> Docker and Docker Compose.",
        ]),
        "<b>Frontend:</b> TypeScript, Next.js 15, React 19, Tailwind CSS 4, MapLibre GL, Motion, Lucide icons." + ul([
            "<b>Next.js:</b> React framework for pages, routing, server-side page guards and the <i>/api</i> proxy.",
            "<b>MapLibre GL:</b> open-source map library that draws the satellite basemap, fire cells and protected areas.",
            "<b>Tailwind CSS:</b> utility classes for a responsive layout that works on phones.",
            "<b>Kantumruy Pro, Inter:</b> fonts chosen so Khmer and English text read well side by side.",
        ]),
        "<b>Backend:</b> Python 3.12, FastAPI, SQLAlchemy 2.0, Alembic, PostgreSQL 16." + ul([
            "<b>FastAPI:</b> fast Python web framework with automatic input checking and API documentation.",
            "<b>SQLAlchemy and Alembic:</b> database models and versioned database migrations.",
            "<b>PostgreSQL:</b> stores detections, weather, incidents, alerts, reports, teams and accounts.",
        ]),
        "<b>Data and AI:</b> pandas, Shapely, scikit-learn 1.6.1, XGBoost 3.4.1, Google Gemini." + ul([
            "<b>Shapely:</b> checks whether a point is inside Cambodia's border, a protected area or a commune.",
            "<b>XGBoost:</b> the trained model that gives each fire area its score.",
            "<b>Gemini:</b> writes the short alert summary; the system checks every number and place it uses.",
        ]),
        "<b>Security:</b> argon2-cffi for password hashing, SlowAPI for rate limits, Pillow to remove photo GPS data.",
    ]))
    s.append(h3("3.2", "Selected Pattern"))
    s.append("""<p>The project follows the Model-View-Controller (MVC) idea, with one extra service layer between the controller and the
model so the business rules live in one place.</p>""")
    s.append(ul([
        "The <b>Model</b> is the set of SQLAlchemy classes, such as <i>WildfireHotspot</i>, <i>Incident</i>, <i>Team</i> and "
        "<i>Alert</i>. They describe the data and are stored in PostgreSQL.",
        "The <b>View</b> is the Next.js web app. It shows the map, dashboards and forms, and turns JSON from the API into pages in Khmer or English.",
        "The <b>Controller</b> is the set of FastAPI routers. A router checks the login, the role and the CSRF token, validates "
        "the input, calls a service and returns JSON.",
        "The <b>Service</b> layer holds the real work: importing NASA data, scoring, grouping incidents, writing alerts and dispatching teams.",
    ]))
    s.append(fig(D.pattern(), 2, "MVC pattern with a service layer"))
    s.append(h3("3.3", "Data Pipeline and Model"))
    s.append("""<p>Every three hours, a scheduler inside the backend runs the eight steps in Figure 3. The same steps also run when an
admin presses the import button or uploads a NASA CSV file. Importing the same file twice never creates duplicates, because a
detection is identified by its date, time, position and satellite.</p>""")
    s.append(fig(D.pipeline(), 3, "The import pipeline that runs every three hours"))
    s.append(f"""<p>The model is an XGBoost classifier trained on NOAA-20 detections from the 2021-2024 seasons and tested on the 2025
season. It uses ten inputs: the number of fire points in the 0.25° cell that day, the strongest fire power (FRP), two satellite
heat readings, the highest temperature, wind speed, soil moisture, rain, a dry-heat index, and whether the point is inside a
protected area. Its answer is the chance that NASA detects fire in the same cell tomorrow. For each score the system also stores
the three inputs that pushed the score up or down the most, so an admin can see why a fire was ranked high. Table 1 shows the
model's results on the test season.</p>
<table class="t"><caption><b>Table 1.</b> Model results on the 2025 test season</caption>
<thead><tr><th>Measure</th><th>Value</th></tr></thead><tbody>{metrics_rows}</tbody></table>
<p>Detections from the same day that are less than 1.5 km apart are grouped into one incident. Each incident then gets a patrol
priority between 0 and 100:</p>
<div class="formula">priority = 50 × model score + 20 × in protected area + 15 × fire power + 15 × number of detections</div>
<p>Fire power and the number of detections are scaled to the range 0 to 1 with a log curve, so a very large fire does not hide
all others. This rule is simple on purpose, so admins can check it by hand. For example, on 13 December 2026 the top-ranked
incident was in Lomphat Wildlife Sanctuary: 15 detections, a model score of 92%, and a strongest fire power of 23.6 MW. It
received 46.25 + 20 + 10.41 + 13.66 = 90.32 points and became rank 1.</p>""")
    s.append(h3("3.4", "Entity Relationship Diagram"))
    s.append(f"""<p>An entity relationship diagram (ERD) shows the tables of a system and how they are linked. PreyLang-AI uses
{N_TABLES} tables, which we split into three groups. The fire data group (Figure 4) holds NASA detections, weather, and incidents.
The operations group (Figure 5) holds teams, alerts, field reports and the audit log. The accounts group (Figure 6) holds users,
login sessions, password reset links, social sign-in links and followed areas.</p>""")
    s.append(fig(D.erd_fire(), 4, "Fire data entity relationship diagram"))
    s.append(fig(D.erd_ops(), 5, "Operations entity relationship diagram"))
    s.append(fig(D.erd_accounts(), 6, "Accounts entity relationship diagram"))

    s.append(h2("4", "Evaluation"))
    s.append(f"""<p>PreyLang-AI was tested with real NASA data. On 13 December 2026 it imported 340 detections in Cambodia, grouped them into
165 incidents across 62 grid cells, and ranked 83 of them as high or critical. The backend has 142 automated tests that cover data
import, scoring, incident grouping, alerts, accounts and privacy rules; 139 pass, and the other three are older tests that still
expect a message format the team later changed on purpose. The frontend passes TypeScript and ESLint checks with no errors.</p>""")
    s.append(h3("4.1", "Project Strengths"))
    s.append(ul([
        "Uses only real, open data (NASA, Open-Meteo, ODC), and shows \"no data\" instead of a fake zero.",
        "One clear score meaning, shown everywhere, with the reasons behind each score.",
        "Turns hundreds of satellite points into a short ranked list that a team can act on.",
        "Connects the office and the field: Telegram tasks, a private ranger page and photo reports.",
        "Safe alerts: AI text is checked, never tells villagers to fight fire, and is sent only after approval.",
        "Strong security: hashed passwords, locked accounts after five wrong tries, CSRF protection and private ranger links.",
        "Works in Khmer and English, and on cheap phones in bright sunlight.",
    ]))
    s.append(h3("4.2", "Project Weaknesses"))
    s.append(ul([
        "Satellites pass about twice a day and cannot see through thick cloud, so some fires are missed.",
        f"The model predicts satellite detection, not fire damage, and with a precision of {T['Precision']:.2f} it gives some false alarms.",
        "Only NOAA-20 points get a model score; NOAA-21 points are shown on the map without a score.",
        "The Khmer alert text still needs review by a native speaker, and the system depends on outside services that can go offline.",
    ]))

    s.append(h2("5", "Conclusion"))
    s.append("""<p>PreyLang-AI shows that free satellite data, a small and honest machine-learning model, and a simple ranking rule can
give Cambodian forest teams a clear daily plan. Instead of a map full of red dots, admins see a short list of incidents with a
reason for each rank, and they can send a task to the nearest team in one click. Rangers report back from the field, and the
public receives checked alerts in their own language. In the future, the team plans to score NOAA-21 data, retrain the model
with field reports, add offline support for the ranger page, and work with protected-area authorities to test the system during
a full dry season.</p>""")

    refs = "".join(f'<div><span>[{i}]</span><span>{esc(a)}: {esc(t)}. <span class="u">{esc(u)}</span> ({YEAR})</span></div>'
                   for i, (a, t, u) in enumerate(REFERENCES, 1))
    s.append(f'<h2>References</h2><div class="refs">{refs}</div>')
    return ph("".join(s))


def paper_html() -> str:
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>{PAPER_CSS}</style></head>
<body>{paper_body()}</body></html>"""


# =========================================================================== technical report

REPORT_CSS = """
@page { size: A4; margin: 17mm 15mm 17mm 15mm;
  @top-left { content: "%HL%"; font-family: 'Liberation Serif', serif; font-size: 8.5pt; border-bottom: 0.5pt solid #444; vertical-align: bottom; padding-bottom: 1mm; }
  @top-center { content: ""; border-bottom: 0.5pt solid #444; vertical-align: bottom; }
  @top-right { content: "%HR%"; font-family: 'Liberation Serif', serif; font-size: 8.5pt; border-bottom: 0.5pt solid #444; vertical-align: bottom; padding-bottom: 1mm; }
  @bottom-left { content: "PreyLang-AI"; font-family: 'Liberation Serif', serif; font-size: 8.5pt; border-top: 0.5pt solid #444; vertical-align: top; padding-top: 1mm; }
  @bottom-center { content: ""; border-top: 0.5pt solid #444; vertical-align: top; }
  @bottom-right { content: "Page | " counter(page); font-family: 'Liberation Serif', serif; font-size: 8.5pt; border-top: 0.5pt solid #444; vertical-align: top; padding-top: 1mm; }
}
body { margin: 0; font-family: 'Liberation Serif', 'Times New Roman', serif; font-size: 10.2pt; line-height: 1.3; color: #111; }
.cols { column-count: 2; column-gap: 7mm; text-align: justify; hyphens: auto; }
.pb { break-before: page; }
h1 { font-size: 11.5pt; text-transform: uppercase; margin: 3mm 0 1.5mm; break-after: avoid; }
h2 { font-size: 11pt; margin: 3mm 0 1.2mm; break-after: avoid; }
h4 { font-size: 10.2pt; margin: 2.5mm 0 1mm; text-transform: uppercase; break-after: avoid; }
p { margin: 0 0 1mm; }
p.i { text-indent: 4mm; }
ul { margin: 1mm 0 1.5mm; padding-left: 5mm; list-style: none; }
ul li { position: relative; margin: 0.6mm 0; }
ul li::before { content: ''; position: absolute; left: -4mm; top: 1.5mm; width: 1.6mm; height: 1.6mm; background: #111; }
ul ul li::before { content: '–'; background: none; top: 0; left: -3.5mm; width: auto; height: auto; }
.toc { font-size: 11pt; width: 50%; }
.toc .r { display: flex; align-items: baseline; margin: 1.2mm 0; }
.toc .r.s { margin-left: 6mm; font-size: 10pt; }
.toc .r.m { font-weight: 700; margin-top: 3.5mm; }
.toc .r .n { width: 9mm; flex: none; } .toc .r.s .n { width: 9mm; }
.toc .r .d { flex: 1; border-bottom: 1.2pt dotted #555; margin: 0 2mm 1mm; }
.toc .r .p { width: 6mm; text-align: right; }
.ctitle { font-weight: 700; font-size: 12pt; margin-bottom: 4mm; }
table.t { width: 100%; border-collapse: collapse; font-size: 9.2pt; margin: 2mm 0 4mm; }
table.t caption { caption-side: top; font-size: 9.2pt; margin-bottom: 2.5mm; text-align: center; }
table.t th, table.t td { padding: 1.4mm 2mm; text-align: left; vertical-align: top; }
table.t thead th { border-top: 0.9pt solid #000; border-bottom: 0.6pt solid #000; }
table.t tbody tr:last-child td { border-bottom: 0.9pt solid #000; }
table.t td.g { font-weight: 700; padding-top: 2.4mm; }
table.small { font-size: 8.2pt; } table.small th, table.small td { padding: 0.8mm 1.6mm; }
table.dd { font-size: 8.2pt; margin: 1.2mm 0 3.5mm; break-inside: avoid; }
table.dd th, table.dd td { padding: 0.55mm 1.4mm; }
table.dd caption { font-size: 8.6pt; }
table.api td pre { margin: 0; font-family: 'Liberation Mono', monospace; font-size: 7pt; line-height: 1.22; white-space: pre-wrap; word-break: break-word; }
table.api td { font-size: 8.3pt; }
td.mono, span.mono { font-family: 'Liberation Mono', monospace; font-size: 7.8pt; }
.m-GET { color: #1F6F4A; font-weight: 700; } .m-POST { color: #2D5F8B; font-weight: 700; }
.m-PUT, .m-PATCH { color: #8A5A00; font-weight: 700; } .m-DELETE { color: #B42318; font-weight: 700; }
figure { margin: 3mm 0 4mm; text-align: center; break-inside: avoid; }
figure img { max-width: 100%; border: 0.4pt solid #999; }
figure svg { width: 100%; height: auto; }
figcaption { font-size: 9pt; margin-top: 2mm; }
.full figure { margin: 5mm auto; }
.listing { break-inside: auto; margin: 2mm 0 3mm; }
.listing .cap { font-size: 8.6pt; text-align: center; margin: 1mm 0 1.5mm; break-after: avoid; }
.listing pre { margin: 0; font-family: 'Liberation Mono', monospace; font-size: 6.9pt; line-height: 1.24; white-space: pre-wrap;
  word-break: break-word; border-top: 0.5pt solid #777; border-bottom: 0.5pt solid #777; padding: 1.2mm 0; text-align: left; }
.kw { color: #1F4E8C; font-weight: 700; } .cm { color: #6A737D; font-style: italic; } .st { color: #9A3412; }
.formula { text-align: center; font-style: italic; margin: 2mm 0; }
.refs div { display: flex; gap: 2.5mm; margin: 1mm 0; font-size: 9pt; text-align: left; }
.refs .u { font-family: 'Liberation Mono', monospace; font-size: 7.8pt; word-break: break-all; }
.ph { background: #FFF3A3; }
.keep { break-inside: avoid; margin-top: 3mm; }
.span { column-span: all; margin: 2mm 0 3mm; }
.shots { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 6mm; }
.shots figure { margin: 0; }
"""


def rh1(num, title, toc):
    toc.append(("m", num, title))
    return f'<h1 data-toc="{esc(num)} {esc(title.upper())}">{esc(num)} {esc(title.upper())}</h1>'


def rh2(num, title, toc):
    toc.append(("s", num, title))
    return f'<h2 data-toc="{esc(num)} {esc(title)}">{esc(num)} {esc(title)}</h2>'


def table(caption, head, rows, cls="t", widths=None, group_rows=False) -> str:
    cg = "".join(f'<col style="width:{w}">' for w in widths) if widths else ""
    th = "".join(f"<th>{h}</th>" for h in head)
    body = []
    for r in rows:
        if isinstance(r, str):  # group heading row
            body.append(f'<tr><td class="g" colspan="{len(head)}">{r}</td></tr>')
        else:
            body.append("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>")
    return (f'<table class="{cls}"><caption>{caption}</caption><colgroup>{cg}</colgroup>'
            f'<thead><tr>{th}</tr></thead><tbody>{"".join(body)}</tbody></table>')


PY_KW = r"def|return|if|else|elif|for|in|not|and|or|class|async|await|import|from|with|try|except|raise|None|True|False|while|is|lambda"
TS_KW = r"async|function|const|let|return|if|await|typeof|new|export|else"


def _hl(src: str, kw: str, comment: str) -> str:
    tok = re.compile(rf"(?P<c>{comment}.*$)|(?P<s>\"[^\"\n]*\"|'[^'\n]*'|`[^`\n]*`)|(?P<k>\b(?:{kw})\b)", re.M)
    out, last = [], 0
    for m in tok.finditer(src):
        out.append(esc(src[last:m.start()]))
        cls = "cm" if m.group("c") else "st" if m.group("s") else "kw"
        out.append(f'<span class="{cls}">{esc(m.group(0))}</span>')
        last = m.end()
    out.append(esc(src[last:]))
    return "".join(out)


def highlight_py(src: str) -> str:
    return _hl(src, PY_KW, "#")


def highlight_ts(src: str) -> str:
    return _hl(src, TS_KW, "//")


def listing(n, caption, path, a, b, lang="py") -> str:
    src = code_lines(path, a, b)
    body = highlight_py(src) if lang == "py" else highlight_ts(src)
    return (f'<div class="listing"><div class="cap"><b>Listing {n}.</b> {esc(caption)} '
            f'(<span class="mono">{esc(path)}</span>, lines {a}-{b})</div><pre>{body}</pre></div>')


def _short(o, depth=0):
    if isinstance(o, list):
        return [_short(x, depth + 1) for x in o[:1]] + (["…"] if len(o) > 1 else [])
    if isinstance(o, dict):
        keep = 7 if depth == 0 else 5
        items = list(o.items())
        d = {k: (_short(v, depth + 1) if depth < 2 else ("…" if isinstance(v, (list, dict)) else v)) for k, v in items[:keep]}
        if len(items) > keep:
            d["…"] = f"+{len(items) - keep} more"
        return d
    if isinstance(o, str) and len(o) > 60:
        return o[:57] + "…"
    return o


def jpre(obj) -> str:
    return "<pre>" + esc(json.dumps(_short(obj), indent=1, ensure_ascii=False, default=str)) + "</pre>"


TABLE_PURPOSE = {
    "wildfire_hotspots": "One NASA FIRMS detection (a fire point seen by NOAA-20 or NOAA-21), with its place and model score.",
    "weather_observations": "Open-Meteo weather for one 0.25° cell and one day. Missing values stay empty.",
    "incidents": "Nearby detections of one day grouped into one fire event, with priority, status and team.",
    "import_runs": "A log row for every NASA import: when, from where, how many rows, and the result.",
    "alerts": "A Telegram message (incident alert, daily or urgent bulletin, early warning) and its approval status.",
    "field_reports": "A report sent by a ranger from the private link: what they found, a note and an optional photo.",
    "teams": "A ranger or patrol team: leader, phone, base area, base location and Telegram group.",
    "users": "An account. Role MANAGER is shown as Admin; role USER is a normal registered user.",
    "user_sessions": "A login session. Only the SHA-256 hash of the cookie token is stored.",
    "oauth_identities": "Links a Google or Facebook identity to one user account.",
    "password_resets": "A one-time password reset link (stored as a hash) with an expiry time.",
    "followed_areas": "Protected areas that a user follows on their dashboard.",
    "audit_events": "Admin actions and workflow steps, shown as live activity.",
    "telegram_subscribers": "A Telegram bot subscriber: only the Telegram ID, language and followed places.",
    "telegram_question_logs": "Anonymous log of bot questions and whether the reply was AI, template or failed.",
    "ai_advisories": "Older per-detection alert drafts (kept for history; new alerts use the alerts table).",
}

ENDPOINT_TEXT = {  # plain descriptions for endpoints whose code name is short
    "/api/v1/incidents/{incident_id}": "Full incident detail: detections, weather, score reasons, alerts and reports.",
    "/api/v1/reports/{report_id}/photo": "Show the photo of a field report (admin only).",
    "/api/v1/status": "Data freshness, last import, model and Telegram status.",
    "/api/v1/admin/import/runs": "List recent import runs.",
    "/api/v1/admin/alerts": "List alerts by status.",
    "/api/v1/admin/alerts/{alert_id}/approve": "Approve a draft alert.",
    "/api/v1/admin/alerts/{alert_id}/discard": "Discard an alert that was not sent.",
    "/api/v1/admin/reports": "List field reports (optionally only unreviewed).",
    "/api/v1/admin/reports/{report_id}": "Delete a field report and its photo.",
    "/api/v1/admin/teams": "List teams / create a team.",
    "/api/v1/admin/teams/{team_id}": "Update or delete a team.",
    "/api/v1/admin/incidents/{incident_id}/assign": "Assign an active team to an incident.",
    "/api/v1/admin/incidents/{incident_id}/status": "Change incident status (closing needs a note).",
    "/api/v1/admin/users/{user_id}/block": "Block a user and end their sessions.",
    "/api/v1/admin/users/{user_id}/unblock": "Unblock a user.",
    "/api/v1/auth/register": "Create a user account (role is always USER).",
    "/api/v1/auth/logout": "End the current session.",
    "/api/v1/auth/me": "Get or update my profile and language.",
    "/api/v1/auth/change-password": "Change password and sign out other devices.",
    "/api/v1/auth/delete-account": "Delete my own account (needs password).",
    "/api/v1/auth/oauth/{provider}/start": "Start Google or Facebook sign-in.",
    "/api/v1/auth/oauth/{provider}/callback": "Finish Google or Facebook sign-in.",
    "/api/v1/me/areas": "Get or save the protected areas I follow.",
    "/api/v1/ranger/{token}": "Incident detail for the private ranger page.",
}


def report_body(toc: list) -> str:
    s = []
    # ---------------- contents (filled on the second pass)
    s.append('<div class="ctitle">CONTENTS</div><div class="toc">%TOC%</div>')

    # ---------------- I introduction
    s.append('<div class="cols pb">')
    s.append(f"""<h4>About Author</h4><p>Copyright © {YEAR} by {esc(INSTITUTE_SHORT)}. {esc(GENERATION.title())} — PreyLang-AI Group.
Address all inquiries to: {esc(INSTITUTE)}, {esc(ADDRESS)}. Email: {esc(CONTACT_EMAIL)}.</p>
<h4>Acknowledgement</h4><p>We would like to express our deepest appreciation to {esc(DIRECTOR)}, the director of {esc(INSTITUTE)},
who gave our group the chance to build PreyLang-AI as our final project. We are also sincerely grateful to our mentors
{esc(' and '.join(MENTORS))} for their guidance, technical advice and honest feedback, which helped us finish the project.
We also thank NASA, Open-Meteo, Open Development Cambodia and geoBoundaries for publishing the open data this project is built on.</p>
<h4>Preface</h4><p>This document is the technical report of the PreyLang-AI project, developed by {esc(GENERATION.title())} students of
{esc(INSTITUTE_SHORT)}. PreyLang-AI is a wildfire early-warning and patrol-priority platform for Cambodia. It is built with FastAPI
(Python) for the backend, Next.js for the frontend and PostgreSQL for the database, and it uses a trained XGBoost model. This
report explains the purpose, requirements, plan, design and implementation of the system in plain language, so that a new
reader can understand the whole project.</p>""")
    s.append(rh1("I", "Introduction", toc))
    s.append("""<p class="i">Every dry season, fires burn across Cambodia's forests and farmland. Some are small farm fires; others spread into
wildlife sanctuaries and national parks such as Prey Lang. Protected-area teams are small and cover very large areas, so they
need to know which fires to check first. NASA satellites detect these fires every day and share the data for free, but the raw
data is a long list of coordinates in English. It does not say which protected area a fire is in, which fires belong together,
or which ones are likely to keep burning.</p>
<p class="i">PreyLang-AI fills this gap. It is a full-stack web platform that downloads NASA fire data automatically, adds weather
and place names, scores each fire area with a machine-learning model, groups nearby fire points into incidents, and ranks them.
Admins use the ranked list to send the nearest ranger team, and the team reports back from the field. Approved alerts reach the
public through Telegram in Khmer and English, and anyone can open the live map without an account.</p>""")
    s.append(rh2("1.1", "Goal", toc))
    s.append("""<p class="i">The goal of PreyLang-AI is to give Cambodia's forest teams and communities a clear, trusted daily picture of
fires: where they are, which to check first, and who needs to be told, using only real data and simple language.</p>""")
    s.append(rh2("1.2", "Motivation", toc))
    s.append("""<p class="i">The project is inspired by global tools such as the NASA FIRMS Fire Map and Global Forest Watch. These tools
are powerful, but they are made for experts, they are in English, and they stop at showing points on a map. In Cambodia, the
people who act on fires are rangers with phones in the field and villagers who use Telegram every day. We wanted a tool that speaks
their language, works on cheap phones, connects the office to the field, and is honest about what the data can and cannot say.</p>""")
    s.append(rh2("1.3", "Contribution", toc))
    s.append(ul([
        "<b>From data to decisions:</b> one pipeline that turns raw NASA detections into a ranked list of incidents with clear reasons.",
        "<b>An honest model:</b> a trained XGBoost model with one fixed meaning, tested on an unseen season, and shown with its results.",
        "<b>Office-to-field workflow:</b> team assignment, private Telegram tasks, a no-login ranger page and photo reports.",
        "<b>Safe public alerts:</b> AI-written text that is checked for wrong numbers, places and unsafe advice, and needs admin approval.",
        "<b>Local language:</b> the whole interface, alerts and Telegram bot work in Khmer and English.",
    ]))

    # ---------------- II requirement
    s.append(rh1("II", "Requirement", toc))
    s.append("<p>This section lists the tools, technologies and libraries needed to build and run PreyLang-AI.</p>")
    s.append(rh2("2.1", "Technology", toc))
    s.append(ul([
        "<b>IDE:</b> Visual Studio Code.",
        "<b>Design:</b> draw.io (use case diagram, ERD).",
        "<b>Version control:</b> Git, GitHub (one branch per developer, merged by pull).",
        "<b>Documentation:</b> Microsoft Word, Microsoft Excel.",
        "<b>Frontend:</b> TypeScript, Next.js 15, React 19, Tailwind CSS 4, MapLibre GL 5, Motion, Lucide React." + ul([
            "TypeScript: JavaScript with types, so many mistakes are caught before the app runs.",
            "Next.js: React framework for pages, routing, page guards (middleware) and the API proxy.",
            "React: library for building the interface from small reusable components.",
            "Tailwind CSS: utility classes for fast, responsive styling.",
            "MapLibre GL: open-source map engine for the satellite map, fire cells and borders.",
            "Motion: small animations for page entrances and live numbers.",
        ]),
        "<b>Backend:</b> Python 3.12, FastAPI, PostgreSQL 16, Docker." + ul([
            "FastAPI: Python web framework; checks input automatically and creates API docs at /docs.",
            "PostgreSQL: relational database for all stored data.",
            "Docker and Docker Compose: start the database, API and web app with one command.",
        ]),
        "<b>Outside services:</b> NASA FIRMS, Open-Meteo, Google Gemini, Telegram Bot API, Google and Facebook sign-in, SMTP email.",
    ]))
    s.append(rh2("2.2", "Library", toc))
    s.append(ul([
        "<b>SQLAlchemy 2.0:</b> maps Python classes to database tables.",
        "<b>Alembic:</b> versioned database migrations; they run automatically when the API starts.",
        "<b>Pydantic v2 / pydantic-settings:</b> checks request data and reads settings from the .env file.",
        "<b>psycopg 3:</b> PostgreSQL driver.",
        "<b>httpx:</b> calls NASA, Open-Meteo and Telegram without blocking the server.",
        "<b>pandas:</b> reads NASA CSV files.",
        "<b>Shapely:</b> point-in-polygon checks for the border, protected areas and communes.",
        "<b>scikit-learn, XGBoost, joblib, NumPy:</b> load and run the trained model (exact pinned versions).",
        "<b>google-genai:</b> calls Google Gemini to write short alert summaries.",
        "<b>argon2-cffi:</b> hashes passwords with Argon2id.",
        "<b>SlowAPI:</b> limits how often a person can call login, import and prediction endpoints.",
        "<b>Pillow:</b> cleans uploaded photos and removes GPS data.",
        "<b>openpyxl:</b> creates Excel exports.",
        "<b>pytest:</b> automated backend tests.",
    ]))

    # ---------------- III analysis
    s.append(rh1("III", "Analysis", toc))
    s.append("""<p class="i">Analysis means studying how fire monitoring works today, finding the problems, and deciding what the system must do.
We looked at the full path of a fire: from a satellite seeing it, to a ranger standing at the location, to a villager reading a
warning. We then split the system into parts that each solve one step of this path.</p>""")
    s.append(rh2("3.1", "Purpose", toc))
    s.append(ul([
        "<b>Show fires clearly:</b> a live public map of NASA detections in Cambodia, by province, district, commune and protected area.",
        "<b>Rank what matters:</b> group fire points into incidents and rank them, so teams know where to go first.",
        "<b>Connect to the field:</b> send tasks to ranger teams and collect their reports with photos.",
        "<b>Warn people safely:</b> send checked alerts in Khmer and English through Telegram after admin approval.",
        "<b>Stay honest:</b> never invent data; show \"no data\" or \"no score\" when something is missing.",
    ]))
    s.append(rh2("3.2", "Scope", toc))
    s.append("<p class=\"i\">Scope describes the features PreyLang-AI delivers. Table 1 lists the main functions.</p>")
    s.append("</div>")
    scope = [
        ("Live Fire Map", "Public satellite map of NASA detections for the last 24 hours, 3 days or 7 days, with risk colours, protected areas, wind, search by place, and Excel download."),
        ("Automatic Data Import", "Downloads NOAA-20 and NOAA-21 fire data every 3 hours, keeps only points inside Cambodia, adds place names and weather, and logs each run."),
        ("Fire Risk Model", "XGBoost model that gives each NOAA-20 detection the chance that NASA detects fire in the same 0.25° area tomorrow, with the top reasons."),
        ("Incidents & Patrol Priority", "Groups fire points less than 1.5 km apart into incidents and ranks them with a 0-100 priority (\"Go here first\")."),
        ("Team Dispatch & Field Reports", "Admins assign the nearest team, send a private task to its Telegram group, and review reports and photos sent from the ranger page."),
        ("Telegram Alerts & Bot", "Alert drafts (incident, daily bulletin, urgent) written by Gemini or a template, checked, approved and sent; a bot answers questions in Khmer and English."),
        ("User Dashboard", "Registered users follow protected areas and see today's status, a 7-day trend and what is new since their last visit."),
        ("Administration", "Overview numbers and charts, incidents, alerts, reports, teams, areas, users, system health, imports and Excel export."),
        ("Accounts & Security", "Separate user and admin sign-in, Google and Facebook sign-in for users, password reset, account lockout, CSRF protection and rate limits."),
    ]
    s.append('<div>' + table("<b>Table 1.</b> PreyLang-AI project scope", ["Function", "Description"],
                                         [(f"<b>{esc(a)}</b>", esc(b)) for a, b in scope], widths=["27%", "73%"]) + "</div>")
    s.append('<div class="cols">')
    s.append(rh2("3.3", "Risk Management", toc))
    s.append("""<p class="i">Risk management means finding what could go wrong, judging how serious it is, and planning how to reduce it.
For PreyLang-AI the most important risks are wrong or missing data, outside services going offline, unsafe or wrong alert text,
and leaking the exact location of rangers. Table 2 lists the main risks and how the system handles them.</p>""")
    s.append("</div>")
    risks = [
        ("Missing satellite data", "Clouds, smoke or the satellite path can hide fires, or NASA can be late.",
         "Days without data show \"no data\", never zero. The bot and alerts never say an area is \"safe\"."),
        ("Outside service down", "NASA, Open-Meteo, Gemini or Telegram may be offline.",
         "Each import is logged; failed weather leaves the score empty; Gemini falls back to a fixed template; sending can be retried."),
        ("Wrong model score", "The model can be wrong, and an old or mismatched model file would give bad scores.",
         "The model only loads if it matches metrics.json and the exact library versions; scores show their meaning and reasons."),
        ("Wrong or unsafe alert text", "AI text could change numbers, name the wrong place, or tell villagers to fight a fire.",
         "Every number and place is checked against the facts; forbidden words are blocked; safety actions are fixed text; an admin must approve."),
        ("Privacy and location leaks", "Exact ranger, team or incident locations could reach the public.",
         "Public data never includes teams or reports; ranger links are long random secrets; photos lose all GPS data."),
        ("Account attacks", "Password guessing, stolen sessions or cross-site requests.",
         "Argon2id passwords, lockout after 5 wrong tries, rate limits, HttpOnly cookies, CSRF tokens, separate admin and user sessions."),
        ("Timeline pressure", "A short schedule limits testing time.",
         "142 automated backend tests and type checks run on every change."),
        ("Server down", "The scheduler runs inside the API process, so a crash stops imports.",
         "Docker restarts the service; the system shows data as stale when the last import is more than 6 hours old."),
    ]
    s.append('<div>' + table("<b>Table 2.</b> Risk management", ["Risk", "Description", "How we reduce it"],
                                         [(f"<b>{esc(a)}</b>", esc(b), esc(c)) for a, b, c in risks],
                                         widths=["20%", "38%", "42%"]) + "</div>")

    # ---------------- IV planning
    s.append('<div class="cols">')
    s.append(rh1("IV", "Planning", toc))
    s.append(rh2("4.1", "Time Management", toc))
    s.append("""<p class="i">Table 3 shows the time plan of the project. The dates of the development tasks come from the project's Git
history, from the first commit on 27 November 2026 to the final merge on 14 December 2026.</p>""")
    s.append("</div>")
    tm = [
        "1. Plan",
        ("1.1 Project idea, scope and repository", "27-Nov-26", "27-Nov-26", "1d"),
        ("1.2 Data collection and model training", "27-Nov-26", "07-Dec-26", "11d"),
        ("1.3 Use case, ERD, data dictionary", "01-Dec-26", "08-Dec-26", "8d"),
        ("1.4 REST API specification", "08-Dec-26", "12-Dec-26", "5d"),
        "2. Develop",
        ("2.1 Core backend: real data, model, incidents, alerts", "08-Dec-26", "08-Dec-26", "1d"),
        ("2.2 Accounts, roles, security, admin workflow", "09-Dec-26", "09-Dec-26", "1d"),
        ("2.3 Admin, user, landing, map and ranger pages", "09-Dec-26", "09-Dec-26", "1d"),
        ("2.4 NOAA-21 import, admin areas, public summary", "12-Dec-26", "12-Dec-26", "1d"),
        ("2.5 Observatory redesign and Telegram news bot", "12-Dec-26", "12-Dec-26", "1d"),
        ("2.6 Admin interface redesign (shared components)", "12-Dec-26", "13-Dec-26", "2d"),
        ("2.7 Landing globe and map redesign", "13-Dec-26", "14-Dec-26", "2d"),
        ("2.8 Team dispatch, required fields, photo viewer", "14-Dec-26", "14-Dec-26", "1d"),
        "3. Test and Document",
        ("3.1 Automated tests (pytest, TypeScript, ESLint)", "08-Dec-26", "14-Dec-26", "7d"),
        ("3.2 Setup guide for Windows and Docker", "09-Dec-26", "12-Dec-26", "4d"),
        ("3.3 Research paper and technical report", "14-Dec-26", "14-Dec-26", "1d"),
    ]
    s.append('<div>' + table("<b>Table 3.</b> Time management", ["Task Name", "Start", "End", "Dur."],
                                         [r if isinstance(r, str) else (esc(r[0]), r[1], r[2], r[3]) for r in tm],
                                         widths=["58%", "15%", "15%", "12%"]) + "</div>")
    s.append('<div class="keep">')
    s.append(rh2("4.2", "HR Management", toc))
    s.append("""<p class="i">Human Resource Management (HRM) is the planned way of sharing work between people in a team. Table 4 shows the
role and responsibilities of each member.</p>""")
    s.append(table("<b>Table 4.</b> HR management", ["Name", "Position", "Responsibility"],
                   [(esc(n), esc(r), esc(d)) for n, r, d in TEAM], widths=["24%", "16%", "60%"]) + "</div>")

    # ---------------- V system design
    s.append('<div class="cols pb">')
    s.append(rh1("V", "System Design", toc))
    s.append(rh2("5.1", "Class Diagram", toc))
    s.append("""<p class="i">A class diagram shows the main classes of a system, their data and how they are linked. Figure 1 shows the main
data classes (stored in the database). Figure 2 shows the service modules that hold the business logic.</p></div>""")
    s.append('<div class="full">' + fig(D.class_domain(), 1, "Class diagram: main data classes") + "</div>")
    s.append('<div class="full">' + fig(D.class_services(), 2, "Class diagram: service modules") + "</div>")
    s.append('<div class="cols pb">')
    s.append(rh2("5.2", "API Document", toc))
    s.append(f"""<p class="i">API means Application Programming Interface: the set of web addresses the web app uses to read and change data.
PreyLang-AI has {N_ENDPOINTS} endpoints. Each request uses a method (GET to read, POST to create or act, PUT or PATCH to change,
DELETE to remove) and returns JSON. Table 5 shows the most important endpoints with real responses from the running system
(shortened). Table 6 lists every endpoint. The live, interactive documentation is available at <i>/docs</i> when the backend runs.</p>
<p class="i">Access levels: <b>Public</b> needs no login; <b>User</b> and <b>Admin</b> need a session cookie of that role, and every
change also needs the X-CSRF-Token header; <b>Ranger link</b> needs the secret in the link; <b>Telegram</b> needs the webhook secret.</p></div>""")
    login_req = {"email": "admin@example.org", "password": "••••••••••"}
    login_res = {"id": 1, "name": "Admin", "email": "admin@example.org", "role": "MANAGER", "role_label": "Admin",
                 "language": "en", "onboarded": True, "home": "/admin"}
    api_rows = [
        ("1", "Auth", "Sign in. Sets an HttpOnly session cookie and a CSRF cookie.", "/api/v1/auth/login", "POST", jpre(login_req), jpre(login_res)),
        ("2", "Health", "Service status: database, model, border file, Gemini.", "/health", "GET", "{}",
         jpre({"status": "ok", "database": "connected", "ml_model_loaded": True, "model_type": "XGBoost",
               "border_filter": "polygon: cambodia_border.geojson", "protected_areas_loaded": 89})),
        ("3", "Public map", "Fire cells for the latest day (0.25° grid).", "/api/v1/public/cells", "GET", "{}", jpre(load("api_cells.json"))),
        ("4", "Public stats", "Detections in the last 24 h by satellite and province.", "/api/v1/public/summary?hours=24", "GET", "{}",
         jpre(load("api_summary.json"))),
        ("5", "Incidents", "Incidents of one day, ranked by patrol priority (admin).", "/api/v1/incidents", "GET", "{}",
         jpre(load("api_incidents.json"))),
        ("6", "Overview", "Top numbers for the admin overview.", "/api/v1/admin/overview", "GET", "{}", jpre(load("api_overview.json"))),
        ("7", "Simulator", "What-if: score made-up inputs (never stored).", "/api/v1/predict", "POST",
         jpre({"fire_count": 5, "max_frp": 12.5, "bright_ti4": 340, "bright_ti5": 295, "temp_max_c": 34, "wind_speed_kmh": 14,
               "wind_direction_deg": 60, "soil_moisture": 0.18, "precip_mm": 0, "lat": 13.2, "lon": 105.2, "generate_advisory": False}),
         jpre({k: v for k, v in load("api_predict.json").items() if k not in ("explanation",)} | {"explanation": {"top_factors": "…"}})),
        ("8", "Assign", "Assign an active team to an incident.", "/api/v1/admin/incidents/{id}/assign", "POST", jpre({"team_id": 3}),
         jpre({"id": 1172, "status": "assigned", "team_id": 3, "team_name": "…", "assigned_at": "…"})),
        ("9", "Ranger", "Send a field report from the private link (form data, optional photo).", "/api/v1/ranger/{token}/reports", "POST",
         jpre({"kind": "farm_burning", "reporter": "Ranger name", "note": "…", "photo": "(file)"}),
         jpre({"id": 12, "incident_id": 1172, "kind": "farm_burning", "has_photo": True, "reviewed_at": None})),
        ("10", "Alerts", "Send an approved alert to the Telegram channel.", "/api/v1/admin/alerts/{id}/send", "POST", "{}",
         jpre({"id": 5, "status": "sent", "writer": "gemini:gemini-2.5-flash", "telegram_message_id": "…"})),
    ]
    s.append(table("<b>Table 5.</b> Web service API document (main endpoints)",
                   ["Nº", "Screen", "Description", "URL", "Method", "Request", "Response"],
                   [(a, f"<b>{b}</b>", esc(c), f'<span class="mono">{esc(d)}</span>', f'<span class="m-{e}">{e}</span>', f, g)
                    for a, b, c, d, e, f, g in api_rows],
                   cls="t api", widths=["4%", "9%", "16%", "15%", "8%", "20%", "28%"]))
    groups = {}
    for m, p, acc, d, tag in ROUTES:
        groups.setdefault(tag or "system", []).append((m, p, acc, ENDPOINT_TEXT.get(p, d) or ENDPOINT_TEXT.get(p, "")))
    rows = []
    for tag, items in groups.items():
        rows.append(esc(tag.title()))
        for m, p, acc, d in items:
            rows.append((f'<span class="m-{m}">{m}</span>', f'<span class="mono">{esc(p)}</span>', esc(acc), esc(d)))
    s.append('<div class="pb">' + table(f"<b>Table 6.</b> All {N_ENDPOINTS} API endpoints", ["Method", "Endpoint", "Access", "Description"],
                                         rows, cls="t small", widths=["8%", "37%", "11%", "44%"]) + "</div>")

    s.append('<div class="cols pb">')
    s.append(rh2("5.3", "Data Dictionary", toc))
    s.append(f"""<p class="i">A data dictionary describes every table and column in the database: the column name, its data type, whether it
may be empty (Null), and whether it is a key. PK means primary key, FK means foreign key (a link to another table), and UQ means
the value must be unique. The {N_TABLES} tables below are generated from the database models in <i>backend/app/models.py</i>.</p>""")
    for i, tb in enumerate(sorted(DD, key=lambda t: list(TABLE_PURPOSE).index(t["table"]) if t["table"] in TABLE_PURPOSE else 99), 7):
        rows = [(f'<span class="mono">{esc(c[0])}</span>', esc(c[1].replace("character varying", "varchar")), c[2], c[3]) for c in tb["cols"]]
        purpose = TABLE_PURPOSE.get(tb["table"], "")
        s.append(table(f"<b>Table {i}.</b> Data Dictionary — {esc(tb['table'])}<br><span style='font-size:8pt'>{esc(purpose)}</span>",
                       ["Field", "Type", "Null", "Key"], rows, cls="t dd", widths=["42%", "34%", "10%", "14%"]))
    s.append("</div>")

    s.append('<div class="cols pb">')
    s.append(rh2("5.4", "ERD Diagram", toc))
    s.append("""<p class="i">An entity relationship diagram (ERD) shows the tables and the links between them. The lines use crow's-foot
notation: a fork means "many", a bar means "one", and a circle means "optional". We split the database into three diagrams:
fire data (Figure 3), operations (Figure 4) and accounts (Figure 5).</p></div>""")
    s.append('<div class="full">' + fig(D.erd_fire(), 3, "Fire data ERD") + "</div>")
    s.append('<div class="full">' + fig(D.erd_ops(), 4, "Operations ERD") + "</div>")
    s.append('<div class="full">' + fig(D.erd_accounts(), 5, "Accounts ERD") + "</div>")

    s.append('<div class="cols pb">')
    s.append(rh2("5.5", "Software Architecture", toc))
    s.append("""<p class="i">Figure 6 shows the software architecture. People use the Next.js web app in their browser or receive messages in
Telegram. The web app forwards every API call to the FastAPI backend. The backend checks the login and role, runs the business
logic in its services, and reads and writes the PostgreSQL database. It also loads the trained model file and the map files
(Cambodia border, 89 protected areas and the communes). A scheduler inside the backend imports new NASA data every three hours.
Docker Compose starts the database, backend and web app together. Figure 7 shows the import pipeline step by step.</p></div>""")
    s.append('<div class="full">' + fig(D.architecture(), 6, "Software architecture") + "</div>")
    s.append('<div class="full">' + fig(D.pipeline(), 7, "Data import pipeline (every 3 hours)") + "</div>")
    s.append('<div class="full">' + fig(D.pattern(), 8, "MVC pattern with a service layer") + "</div>")

    s.append('<div class="cols pb">')
    s.append(rh2("5.6", "Layout Design", toc))
    s.append("""<p class="i">The interface uses a dark forest-green theme with orange and red for fire risk, and a light theme for use in bright
sunlight. Every page has a Khmer / English switch. The figures below are screenshots of the running system with real NASA data
from 13-14 December 2026.</p></div>""")
    shots = [("landing.png", "Landing page"), ("map.png", "Live fire map"), ("login.png", "User sign-in"),
             ("register.png", "Create an account"), ("about.png", "About page: model and test results"),
             ("adminlogin.png", "Admin sign-in"), ("forgot.png", "Forgot password"),
             ("admin_demo.png", "Admin overview (design reference, docs/design)")]
    n = 9
    for i in range(0, len(shots), 2):
        pair = shots[i:i + 2]
        cells = "".join(shot(f, n + j, c) for j, (f, c) in enumerate(pair))
        s.append(f'<div class="shots" style="margin-bottom:6mm">{cells}</div>')
        n += len(pair)

    # ---------------- VI implementation
    s.append('<div class="cols pb">')
    s.append(rh1("VI", "Implementation", toc))
    s.append(rh2("6.1", "Application Flow", toc))
    s.append(f"""<p class="i">The application flow shows the steps each kind of person takes. Figure {n} shows public visitors and registered
users. Figure {n + 1} shows the admin's daily work, from opening the overview to closing an incident. Figure {n + 2} shows the
ranger's steps on the private page and what the system does on its own every three hours.</p></div>""")
    s.append('<div class="full">' + fig(D.flow_public(), n, "Public visitor and user flow", "88%") + "</div>")
    s.append('<div class="full pb">' + fig(D.flow_admin(), n + 1, "Admin flow", "82%") + "</div>")
    s.append('<div class="full pb">' + fig(D.flow_ranger_auto(), n + 2, "Ranger flow and automatic flow") + "</div>")

    s.append('<div class="cols pb">')
    s.append(rh2("6.2", "Code Implementation", toc))
    s.append("""<p class="i">This section shows short parts of the real source code. Listing 1 is the patrol priority rule. Listing 2 scores the
fire points of one grid cell with the model. Listing 3 checks the text that Gemini writes before an admin can send it.
Listing 4 is the CSRF protection that every change request passes through. Listing 5 removes GPS and other hidden data from
ranger photos. Listing 6 is the frontend helper that sends API requests with the right role and CSRF token.</p>""")
    s.append(listing(1, "Patrol priority (incident_service.py)", "backend/app/services/incident_service.py", 78, 96))
    s.append(listing(2, "Scoring one grid cell (scoring_service.py)", "backend/app/services/scoring_service.py", 66, 108))
    s.append(listing(3, "Checking AI-written alert text (alert_service.py)", "backend/app/services/alert_service.py", 132, 148))
    s.append(listing(4, "CSRF middleware (security.py)", "backend/app/security.py", 141, 155))
    s.append(listing(5, "Cleaning ranger photos (report_service.py)", "backend/app/services/report_service.py", 29, 51))
    s.append(listing(6, "Sending API requests from the web app (api.ts)", "frontend/src/lib/api.ts", 221, 253, "ts"))
    s.append("</div>")

    # ---------------- VII evaluation
    s.append('<div class="cols pb">')
    s.append(rh1("VII", "Evaluation", toc))
    s.append(f"""<p class="i">We tested PreyLang-AI with real data. On 13 December 2026 it imported 340 NASA detections inside Cambodia, grouped
them into 165 incidents across 62 grid cells, and ranked 83 incidents as high or critical. On the 2025 test season, which the model
never saw during training, the model reached an accuracy of {T['Accuracy']:.2f}, a precision of {T['Precision']:.2f}, a recall of
{T['Recall']:.2f}, an F1 score of {T['F1']:.2f} and a PR-AUC of {T['PR-AUC']:.2f}. The backend has 142 automated tests: 139 pass,
and the other 3 are older tests that still expect an alert format the team later changed on purpose (public alerts no longer include
the exact map point or the private ranger link). The frontend passes the TypeScript and ESLint checks with no errors.</p>""")
    s.append(rh2("7.1", "Project Strengths", toc))
    s.append(ul([
        "Uses only real, open data and shows \"no data\" or \"no score\" instead of guessing.",
        "One clear score meaning everywhere, with the top reasons for every score.",
        "Turns hundreds of satellite points into a short ranked list with a rule that people can check by hand.",
        "Connects the office and the field through Telegram tasks, a no-login ranger page and photo reports.",
        "Safe alerts: AI text is checked, safety actions are fixed, and nothing is sent without approval.",
        "Strong security and privacy: Argon2id passwords, lockout, CSRF tokens, rate limits, secret ranger links, GPS removed from photos.",
        "Fully bilingual (Khmer and English), responsive, and easy to start with Docker Compose.",
    ]))
    s.append(rh2("7.2", "Project Weaknesses", toc))
    s.append(ul([
        "Satellites pass about twice a day and cannot see through thick cloud or smoke, so some fires are missed.",
        "The model predicts satellite detection tomorrow, not fire damage, and some of its warnings are false alarms.",
        "Only NOAA-20 detections are scored; NOAA-21 detections are shown without a score.",
        "Khmer alert text still needs review by a native speaker.",
        "The scheduler runs inside the API process, and the system depends on outside services (NASA, Open-Meteo, Gemini, Telegram).",
        "iPhone HEIC photos are not yet accepted by the ranger form, and when a re-import regroups incidents, a team assignment can be lost.",
    ]))

    # ---------------- VIII conclusion
    s.append(rh1("VIII", "Conclusion", toc))
    s.append(rh2("8.1", "Summary", toc))
    s.append(f"""<p class="i">PreyLang-AI is a full-stack wildfire early-warning platform for Cambodia. It imports NASA fire data every three hours,
adds weather and place names, scores each fire area with a tested XGBoost model, groups points into incidents, and ranks them with a
simple priority rule. Admins assign teams and send private tasks through Telegram, rangers report back with photos, and the public
gets a live map and checked alerts in Khmer and English. The system has {N_TABLES} database tables, {N_ENDPOINTS} API endpoints and
a full set of automated tests.</p>""")
    s.append(rh2("8.2", "Conclusion", toc))
    s.append("""<p class="i">This project shows that free satellite data, an honest machine-learning model and a clear workflow can help small
forest teams decide where to go first. The most important lesson for our team was that trust matters as much as accuracy: showing
"no data" instead of zero, explaining every score, and checking every AI sentence made the system more useful, not less. In the
future we plan to score NOAA-21 data, retrain the model with field reports, support offline use of the ranger page, accept iPhone
photos, and test the system with protected-area staff during a full dry season.</p>""")
    refs = "".join(f'<div><span>[{i}]</span><span>{esc(a)}: {esc(t)}. <span class="u">{esc(u)}</span> ({YEAR})</span></div>'
                   for i, (a, t, u) in enumerate(REFERENCES, 1))
    s.append(f'<h4 style="margin-top:5mm">References</h4><div class="refs">{refs}</div></div>')
    out = "".join(s)
    # tables between two column blocks: keep one column flow and let the table span both columns
    out = re.sub(r'</div><div>(<table.*?</table>)</div><div class="cols">', r'<div class="span">\1</div>', out, flags=re.S)
    return ph(out)


def report_html(toc_html: str, toc: list) -> str:
    css = REPORT_CSS.replace("%HL%", INSTITUTE_SHORT).replace("%HR%", GENERATION)
    body = report_body(toc).replace("%TOC%", toc_html)
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>{css}</style></head>
<body>{body}</body></html>"""


def toc_html(toc: list, pages: dict) -> str:
    rows = []
    for kind, num, title in toc:
        key = f"{num} {title.upper() if kind == 'm' else title}"
        p = pages.get(key, "")
        cls = "m" if kind == "m" else "s"
        rows.append(f'<div class="r {cls}"><span class="n">{esc(num)}</span><span>{esc(title)}</span>'
                    f'<span class="d"></span><span class="p">{p}</span></div>')
    return "".join(rows)


# =========================================================================== printing

def print_pdf(html_text: str, out: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "doc.html"
        src.write_text(html_text, encoding="utf-8")
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--hide-scrollbars",
                        f"--print-to-pdf={out}", "--virtual-time-budget=4000", src.as_uri()],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)


def find_pages(pdf: Path, toc: list) -> dict:
    """Page number (as printed in the footer) where each heading appears."""
    txt = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    pages = txt.split("\f")
    found = {}
    for kind, num, title in toc:
        key = f"{num} {title.upper() if kind == 'm' else title}"
        pat = re.compile(r"(^|\s{2,})" + re.escape(key) + r"(\s|$)", re.M)
        for i, pg in enumerate(pages[1:], start=2):  # skip the contents page itself
            if pat.search(pg):
                found[key] = i
                break
    return found


def main() -> None:
    work = Path(tempfile.mkdtemp())
    # research paper
    print_pdf(cover_html("RESEARCH PAPER", ["INTRODUCTION", "BACKGROUND", "SYSTEM ARCHITECTURE", "EVALUATION", "CONCLUSION",
                                            "REFERENCE"]), work / "p_cover.pdf")
    print_pdf(paper_html(), work / "p_body.pdf")
    paper_out = OUT / "PreyLang-AI_Research_Paper.pdf"
    subprocess.run(["pdfunite", str(work / "p_cover.pdf"), str(work / "p_body.pdf"), str(paper_out)], check=True)
    # technical report (two passes for the contents page numbers)
    print_pdf(cover_html("TECHNICAL REPORT", ["INTRODUCTION", "REQUIREMENT", "ANALYSIS", "PLANNING", "SYSTEM DESIGN",
                                              "IMPLEMENTATION", "EVALUATION", "CONCLUSION"]), work / "r_cover.pdf")
    toc: list = []
    first = report_html(toc_html([], {}), toc)  # fills toc
    first = report_html(toc_html(toc, {}), [])
    print_pdf(first, work / "r_body.pdf")
    pages = find_pages(work / "r_body.pdf", toc)
    missing = [f"{n} {t}" for k, n, t in toc if f"{n} {t.upper() if k == 'm' else t}" not in pages]
    if missing:
        print("warning: page not found for", missing)
    print_pdf(report_html(toc_html(toc, pages), []), work / "r_body.pdf")
    report_out = OUT / "PreyLang-AI_Technical_Report.pdf"
    subprocess.run(["pdfunite", str(work / "r_cover.pdf"), str(work / "r_body.pdf"), str(report_out)], check=True)
    print("wrote", paper_out)
    print("wrote", report_out)


if __name__ == "__main__":
    main()
