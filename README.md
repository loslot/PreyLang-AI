# Cambodia Wildfire Risk & Early Warning Hub

Full-stack environmental early-warning application that ingests NASA FIRMS wildfire hotspots filtered to Cambodia (`10.0°–14.8°N`, `102.3°–107.7°E`), enriches each grid cell with Open-Meteo fire-weather & soil moisture telemetry, overlays Open Development Cambodia (ODC) protected area polygons, scores risk via a scikit-learn ML pipeline, generates structured **Khmer (`ភាសាខ្មែរ`) & English** community alerts using Google's Gemini API, persists records in PostgreSQL, and visualizes everything on an interactive Next.js + MapLibre satellite map dashboard (Khmer / English).

---

## Start Backend and Frontend (exact commands)

Run each block from the repository root, in its own terminal. Setup (venv, `npm install`, `.env` files) is described under [Manual Local Setup](#manual-local-setup-postgresql--fastapi--nextjs).

**Terminal 1 – PostgreSQL** (Docker, listens on `localhost:5434`, which `backend/.env` points to):
```bash
docker compose up -d postgres
```

**Terminal 2 – Backend** (FastAPI on http://localhost:8002):
```bash
cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8002
```

**Terminal 3 – Frontend** (Next.js on http://localhost:3000):
```bash
cd frontend && npm run dev
```

Then open **http://localhost:3000**. API docs: **http://localhost:8002/docs**.

- **Map:** satellite basemap (Esri World Imagery, roads/boundaries from OpenFreeMap). Place names follow the
  language switch (ខ្មែរ / EN) in the top bar.
- **Accounts:** http://localhost:3000/login. Admins go to `/admin`, users to `/dashboard`.
  - Create your admin (asks for email + password, nothing is stored in Git):
    `cd backend && source .venv/bin/activate && python -m scripts.create_admin`
  - Users register themselves at `/register` (always role USER) and land on `/dashboard`.
  - Optional: `TELEGRAM_PUBLIC_URL=https://t.me/<channel>` in `backend/.env` shows the public
    alert channel on the user dashboard (hidden when empty).
  - Forgot password (no email service): `python -m scripts.reset_link someone@example.org`
    prints a one-time link valid 30 minutes. Send it privately; nothing is emailed.
  - The frontend proxies `/api/*` to FastAPI (`API_PROXY_TARGET`, default `http://localhost:8002`,
    fixed at build time), so the HttpOnly session cookie stays same-origin.
- **Telegram alerts:** set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (e.g. `@your_channel`, bot must be a channel
  admin) in `backend/.env`. In `/admin` → *Telegram alerts*: draft → approve → send. Nothing is sent automatically.
- **Model:** `backend/models/preylangai_model.pkl` (XGBoost, trained on NOAA-20 VIIRS seasons 2021–2024, tested on 2025).
  Live imports use NOAA-20 first and fall back to S-NPP.

---

## Architecture Overview

```text
cambodia-wildfire-hub/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, lifespan DB init, /health
│   │   ├── config.py            # Env-var configuration (pydantic-settings)
│   │   ├── database.py          # SQLAlchemy 2.0 engine & session management
│   │   ├── models.py            # wildfire_hotspots, weather_observations, ai_advisories
│   │   ├── schemas.py           # Pydantic v2 request/response contracts
│   │   ├── services/
│   │   │   ├── firms_service.py     # Cambodia bounding-box filter & GeoJSON point-in-polygon
│   │   │   ├── weather_service.py   # Open-Meteo async client + DB grid cache + offline fallback
│   │   │   ├── ml_service.py        # Joblib ML pipeline loader + calibrated scorer fallback
│   │   │   └── gemini_service.py    # Google GenAI SDK Khmer/English alert generator + fallback
│   │   └── routers/
│   │       ├── hotspots.py      # /api/v1/ingest/firms-csv, /api/v1/hotspots, /api/v1/advisories/generate/{id}
│   │       ├── predict.py       # /api/v1/predict (What-If Simulator & live persistence)
│   │       └── layers.py        # /api/v1/layers/protected-areas (GeoJSON FeatureCollection)
│   ├── data/
│   │   ├── sample_firms_cambodia.csv
│   │   └── protected_areas.geojson
│   ├── models/
│   │   ├── preylangai_model.pkl     # Trained XGBoost model, NOAA-20 VIIRS (never trained or overwritten by the app)
│   │   ├── metrics.json             # Model type, features, test results
│   │   └── requirements_model.txt   # Exact library versions the model needs
│   └── tests/test_api.py
├── frontend/
│   └── src/
│       ├── app/page.tsx         # KPI cards, filter bar, map, charts, simulator, feed
│       ├── components/
│       │   ├── manager/MapView.tsx  # MapLibre satellite map, Khmer/EN place names, protected areas
│       │   ├── admin/AlertsPanel.tsx # Telegram alerts: draft → approve → send
│       │   └── RiskSimulator.tsx    # Live What-If Risk Simulator
│       └── lib/api.ts
└── docker-compose.yml
```

---

## Quick Start with Docker Compose

1. Optionally export your Gemini API key (if omitted, the app uses a structured Khmer/English template fallback so demos never crash):
   ```bash
   export GEMINI_API_KEY="your-gemini-api-key"
   ```
2. Start PostgreSQL, FastAPI, and Next.js:
   ```bash
   docker compose up --build
   ```
3. Open **http://localhost:3000** in your browser and click **Load Sample Cambodia FIRMS** to ingest the bundled NASA FIRMS CSV, fetch weather, run ML predictions, and generate Khmer advisories.

---

## Manual Local Setup (PostgreSQL + FastAPI + Next.js)

### 1. PostgreSQL 15+
Create the database:
```bash
createdb cambodia_wildfire
# Or via psql:
# psql -U postgres -c "CREATE DATABASE cambodia_wildfire;"
```

### 2. Backend (FastAPI + ML Pipeline)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt

cp .env.example .env
# Edit .env and set DATABASE_URL and (optionally) GEMINI_API_KEY

# The model is NOT trained here. Put the trained artifact in backend/models/:
#   preylangai_model.pkl, metrics.json, requirements_model.txt (exact pinned versions)
# (source: docs/preylangai_output.zip; protected_areas.geojson from the same zip goes in backend/data/)
# The API refuses to score if the .pkl does not match metrics.json or the pinned versions.
# Set ADMIN_API_KEY in .env: import / alert endpoints need the X-Admin-Key header.
# Database migrations (Alembic) run automatically at startup.

# Run FastAPI server
uvicorn app.main:app --reload --port 8002
```
API docs will be available at **http://localhost:8002/docs** and health status at **http://localhost:8002/health**.

### 3. Frontend (Next.js App Router)
```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```
Open **http://localhost:3000**.

---

## Key API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service, database, ML model, and Gemini configuration status |
| `POST` | `/api/v1/ingest/firms-csv` | Upload CSV (`file`) or pass `?use_sample=true` to filter Cambodia hotspots, enrich weather, run ML scoring, and store in PostgreSQL |
| `GET` | `/api/v1/hotspots` | Query hotspots with `risk_level`, `start_date`, `end_date`, `protected_area` filters + KPI summaries |
| `POST` | `/api/v1/predict` | Score custom weather/fire telemetry via ML model and generate Khmer/English advisory |
| `POST` | `/api/v1/advisories/generate/{hotspot_id}` | Generate & persist a fresh Gemini Khmer advisory for a hotspot |
| `GET` | `/api/v1/layers/protected-areas` | Return Cambodia Protected Areas GeoJSON FeatureCollection |

---

## Running Backend Tests

```bash
cd backend
pytest -v
```
