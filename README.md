# Cambodia Wildfire Risk & Early Warning Hub

**Phase 1 MVP:** next-day wildfire risk by 0.25° cell, Khmer-first Telegram updates (`@preylangAI_alert`), and Gemini Multimodal Vision report verification into the admin review queue, with zero forest hardware. The 7-day dashboard views are history/trends; the predictive model currently estimates next-day risk only. See [Phase 1 scope, datasets, benchmark, limitations, licensing, and roadmap](docs/PHASE1_MVP.md).

Full-stack environmental early-warning application that ingests NASA FIRMS wildfire hotspots filtered to Cambodia (`10.0°–14.8°N`, `102.3°–107.7°E`), enriches each grid cell with Open-Meteo fire-weather & soil moisture telemetry, overlays Open Development Cambodia (ODC) protected area polygons, scores risk via a scikit-learn ML pipeline, generates structured **Khmer (`ភាសាខ្មែរ`) & English** community alerts using Google's Gemini API, persists records in PostgreSQL, and visualizes everything on an interactive Next.js + MapLibre satellite map dashboard (Khmer / English).

**Telegram Mini App:** the guided Khmer / English app with the PLAI robot is at `/mini`. Setup, BotFather steps and deployment: [docs/MINI_APP.md](docs/MINI_APP.md).

---

## Start Backend and Frontend (exact commands)

Run each block from the repository root, in its own terminal. Setup (venv, `npm install`, `.env` files) is described under [Manual Local Setup](#manual-local-setup-postgresql--fastapi--nextjs).

**Terminal 1 – PostgreSQL** (Docker, listens on `localhost:5434`, which `backend/.env` points to):
```bash
docker compose up -d postgres
```

**Terminal 2 – Backend** (FastAPI on http://localhost:8002):
```bash
cd /d/competition/PreyLang-AI/backend
source .venv/Scripts/activate
uvicorn app.main:app --reload --port 8002
```

**Terminal 3 – Frontend** (Next.js on http://localhost:3000):
```bash
cd frontend && npm run dev
```
**Terminal 4 – telegram** (http://localhost:3000/mini)
```bash
 cd /d/competition/PreyLang-AI/backend
 source .venv/Scripts/activate
 python -m scripts.telegram_poll
```

The optional Telegram long-poll worker runs separately in another terminal with
`cd ~/PreyLangAI/backend && .venv/bin/python -m scripts.telegram_poll`; it requires
`TELEGRAM_BOT_TOKEN` and is not needed to start the API.

Then open **http://localhost:3000**. API docs: **http://localhost:8002/docs**.

- **Map:** satellite basemap (Esri World Imagery, roads/boundaries from OpenFreeMap). Place names follow the
  language switch (ខ្មែរ / EN) in the top bar.
- **Accounts:** users sign in at http://localhost:3000/login and use `/dashboard`; admins sign in separately at `/admin/login` and use `/admin/dashboard`. The two roles have separate browser sessions, so both can stay signed in in separate tabs.
  - Create your admin (the admin username is their email; asks for email + password, nothing is stored in Git):
    `cd backend && source .venv/bin/activate && python -m scripts.create_admin`
  - Users register themselves at `/register` (always role USER) and land on `/dashboard`.
  - Registration collects village, commune, district, and province. Users and admins can edit their own name, email, password, and location in account settings; changing email requires the current password. A new email address (registration or change) is accepted only with a 6-digit code sent to it, so production needs the email settings below. Both can add, change, or remove a profile photo there (JPEG, PNG or WebP up to 8 MB; stored in the database as a 512×512 JPEG with all metadata, including GPS, removed).
  - User sign-in and registration also support Google when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set in `backend/.env`. Configure the callback as `http://localhost:3000/api/v1/auth/oauth/google/callback` (replace the origin in production). A new Google account creates a password and chooses a location once (`/set-password`) before the dashboard opens, because changing the email or password and deleting the account ask for it.
  - User password recovery is at `/forgot-password`. Configure SMTP settings in `backend/.env` for reset emails to be delivered; the reset endpoint gives the same response whether or not the email matches an account.
  - Admins can permanently delete user accounts from **Admin → Users**. Other admin accounts and the current admin account cannot be deleted there.
  - Optional: `TELEGRAM_PUBLIC_URL=https://t.me/preylangAI_alert` in `backend/.env` shows the public
    alert channel on the user dashboard (hidden when empty).
  - Admin recovery fallback: `python -m scripts.reset_link someone@example.org` prints a one-time link valid 30 minutes. Send it privately when SMTP is not configured.
  - The frontend proxies `/api/*` to FastAPI (`API_PROXY_TARGET`, default `http://localhost:8002`,
    fixed at build time), so the HttpOnly session cookie stays same-origin.
- **Telegram alerts:** set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (e.g. `@your_channel`, bot must be a channel
  admin) in `backend/.env`. In `/admin` → *Telegram alerts*: draft → approve → send. Nothing is sent automatically.
- **Secrets:** `FIRMS_MAP_KEY`, `TELEGRAM_BOT_TOKEN`, and `GEMINI_API_KEY` are backend-only environment variables. Do not use `NEXT_PUBLIC_*` for secrets.
- **Cambodia open data:** run `cd backend && python -m scripts.sync_cambodia_open_data` to cache MEF villages and optional geographical names. Village names/codes have no coordinates. Download the ODC CPA SQLite file into `backend/data/cpa_en-2.sqlite`, then run `python -m scripts.convert_cpa_sqlite`; optional layers stay empty when missing.
- **Model:** `backend/models/preylangai_model.pkl` (XGBoost, trained on NOAA-20 VIIRS seasons 2021–2024, tested on 2025).
  Live imports bring NOAA-20 **and** NOAA-21 (never S-NPP). The model scores NOAA-20 rows only;
  NOAA-21 rows appear on the map, labelled, without a model score.
- **The web app proxies to the API on port 8002.** If you start FastAPI on another port, set
  `API_PROXY_TARGET` before `npm run dev`, or the map shows no data.

## Data sync and Vercel deployment

The MEF sync is an explicit backend maintenance command: `cd backend && python -m scripts.sync_cambodia_open_data`. It paginates the public API, writes non-empty results to `backend/data/`, and leaves an existing cache intact on timeouts or API errors. ODC management-zone GeoJSON and CPA SQLite are optional local files; place them at the paths in `backend/.env.example`, convert CPA with `python -m scripts.convert_cpa_sqlite`, then restart the backend. Missing layers are returned as empty collections. No village coordinates are inferred from MEF names/codes.

For Vercel, deploy the Next.js app with **Root Directory** `frontend` and set `API_PROXY_TARGET` to the public HTTPS origin of the separately hosted FastAPI service before building. Set backend secrets only in that backend host's environment; never set FIRMS, Telegram, or Gemini secrets as Vercel `NEXT_PUBLIC_*` variables. Configure backend `PUBLIC_WEB_URL`, `CORS_ORIGINS`, `ENVIRONMENT=production`, and the production database URL there. Keep the database and writable report-upload storage on persistent services. Run Alembic migrations and create the admin account on the backend before the demo. Optional ODC/MEF caches can be included in the backend image or mounted under `backend/data/`.

---

## Set Up and Run on Windows

Tested steps for Windows 10/11 with **PowerShell**. Run every block from the folder named in it.

### 1. Install the tools (once)

| Tool | Version | Notes |
| :--- | :--- | :--- |
| [Git for Windows](https://git-scm.com/download/win) | latest | |
| [Python](https://www.python.org/downloads/windows/) | **3.12** | Tick **"Add python.exe to PATH"**. The model needs Python 3.11 or newer; 3.12 matches the Docker image. |
| [Node.js](https://nodejs.org/) | **22 LTS** | Includes `npm`. |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | latest | Uses WSL 2. Start it before step 3. Only needed for the database. |

Check them in a new PowerShell window:
```powershell
git --version
py -3.12 --version
node --version
docker --version
```

PowerShell blocks virtual-environment scripts by default. Allow them for your user (once):
```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

### 2. Get the code
```powershell
git clone https://github.com/loslot/PreyLang-AI.git
cd PreyLang-AI
git checkout redesign-accounts
```
The trained model (`backend\models\preylangai_model.pkl`) and map data (`backend\data\`) are already in the repository.

### 3. Start the database (PostgreSQL in Docker)
From the repository root, with Docker Desktop running:
```powershell
docker compose up -d postgres
```
It listens on `localhost:5434` (user `postgres`, password `postgres`, database `cambodia_wildfire`), which matches `backend\.env.example`.

> **Without Docker:** install [PostgreSQL 16 for Windows](https://www.postgresql.org/download/windows/), create a database named
> `cambodia_wildfire`, and change `DATABASE_URL` in `backend\.env` to your port and password, e.g.
> `postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/cambodia_wildfire`.

### 4. Backend (FastAPI), first time
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```
Open `backend\.env` in an editor if you want Telegram (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_PUBLIC_URL`), Gemini (`GEMINI_API_KEY`), Google sign-in (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`), or password reset email (`SMTP_*`). Everything else works with the defaults. Never commit `.env`.

Database tables are created automatically (Alembic migrations) when the API starts.

### 5. Create your admin account (once)
With the virtual environment active, in `backend`:
```powershell
python -m scripts.create_admin
```
It asks for your email, name and password (10+ characters; typing is hidden). There is no default admin.

### 6. Frontend (Next.js), first time
In a new PowerShell window, from the repository root:
```powershell
cd frontend
npm install
```
No frontend `.env` is needed for local use: the frontend forwards `/api/*` to `http://localhost:8002` by default.
To point it elsewhere, set `API_PROXY_TARGET` in `frontend\.env.local` before `npm run dev` / `npm run build`.

### 7. Run it (every day)
Use two PowerShell windows (and keep Docker Desktop running).

Docker Desktop - WSL not installed
**Window 1, backend** (http://localhost:8002):
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8002
```

**Window 2, frontend** (http://localhost:3000):
```powershell
cd frontend
npm run dev
```

Open **http://localhost:3000**:
- `/` landing page and `/map` live map (no login)
- `/login`: user accounts only; admin sign-in is at `/admin/login`
- `/dashboard`: private user dashboard; `/admin/dashboard`: private admin dashboard
- Admin accounts are created by the backend script. Admin sign-in uses the admin email as the username; public registration always creates a User account.
- The browser keeps independent `pl_user_session` and `pl_admin_session` cookies, so a user tab and an admin tab can be signed in at once.
  - **Web security:** Backend passwords use Argon2id; sessions use random opaque tokens stored as SHA-256 hashes, with role-specific `HttpOnly`, `SameSite=Lax` cookies (`Secure` in production). Mutating requests use role-specific double-submit CSRF tokens, API routes enforce roles server-side, login attempts are rate-limited and locked after repeated failures, and login errors do not reveal whether an account exists. OAuth uses one-time state cookies, verified Google email, and stores provider subject IDs without provider access tokens. Password reset links are random, single-use, hashed in the database, and time-limited. Frontend route middleware protects dashboard pages and sends `Cache-Control: private, no-store`; Next.js adds `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS and a base CSP; the API adds its own `nosniff`, frame, CSP, HSTS (production) and `no-store` headers. Rate limits key on each visitor's IP read from `X-Forwarded-For` using `TRUSTED_PROXY_HOPS` (2 for Vercel + Render, 0 locally). `/docs` and `/openapi.json` are off in production unless `API_DOCS_ENABLED=true`.
- `/register`: create a normal user account
- API docs: http://localhost:8002/docs

If the map is empty, log in as admin and open **System → Download latest NASA data** (or **Load replay data** when offline).

### 8. Useful commands
```powershell
# Reset link for a user who forgot their password (printed, not emailed; valid 30 minutes)
cd backend; .\.venv\Scripts\Activate.ps1
python -m scripts.reset_link someone@example.org

# Backend tests
pytest -q

# Frontend lint and production build
cd ..\frontend
npm run lint
npm run build
npm run start

# Stop the database (data is kept in a Docker volume)
docker compose stop postgres
```

### Windows troubleshooting
- **`Activate.ps1 cannot be loaded`**: run the `Set-ExecutionPolicy` command from step 1, then open a new window.
- **`py` not found**: reinstall Python with "Add to PATH", or use `python` instead of `py -3.12`.
- **`pip install` fails building numpy/xgboost**: you are probably on Python 3.13+ or 32-bit Python. Install 64-bit Python 3.12 and recreate `.venv` (`Remove-Item -Recurse .venv`).
- **Port already in use** (`8002`, `3000` or `5434`): find the process with `netstat -ano | findstr :8002`, then stop it with `taskkill /PID <pid> /F`.
- **`docker compose` cannot connect**: start Docker Desktop and wait until it says *Engine running*.
- **Login works but you are sent back to `/login`**: always use the same address (`http://localhost:3000`). The session cookie for `localhost` is not sent to `127.0.0.1`, and the other way round.
- **`create_admin` says it needs an interactive terminal**: run it directly in PowerShell or Windows Terminal, not through a pipe or an IDE "Run" button.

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
# Admin endpoints need an admin login: create one with `python -m scripts.create_admin`.
# Database migrations (Alembic) run automatically at startup.

# Run FastAPI server
uvicorn app.main:app --reload --port 8002
```
API docs will be available at **http://localhost:8002/docs** and health status at **http://localhost:8002/health**.

### 3. Frontend (Next.js App Router)
```bash
cd frontend
npm install
npm run dev   # no .env needed; set API_PROXY_TARGET only if FastAPI is not on localhost:8002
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


Dont run this again
```
telegram_poll.py
```