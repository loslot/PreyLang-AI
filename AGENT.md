# AGENT.md — quick notes for AI agents working on PreyLang-AI

Short orientation notes so a future session doesn't have to re-read the whole repo.
The README holds the full setup guide. This file is the condensed map.

## What it is
Cambodia wildfire early-warning hub (hackathon project). It does this:
NASA FIRMS VIIRS hotspots → keep only points inside Cambodia's border polygon → Open-Meteo weather per
0.25° cell → XGBoost score → group into incidents → rank for ranger patrols → Telegram alerts
(Khmer + English) → Next.js + MapLibre map and dashboards.

**What the score means (use it everywhere):** the chance that NASA FIRMS detects fire in the *same 0.25° cell tomorrow*.
Risk tiers (`ml_service.score_to_risk_level`): LOW < 0.30 ≤ MEDIUM < 0.55 ≤ HIGH < 0.80 ≤ CRITICAL.

## Stack and ports
| Part | Tech | Port |
|---|---|---|
| DB | PostgreSQL 16 (docker compose service `postgres`) | host **5434** → 5432 |
| Backend | FastAPI, SQLAlchemy 2, Alembic, pydantic-settings, slowapi | **8002** (Docker maps 8002→8000) |
| Frontend | Next.js 15 App Router, React 19, Tailwind 4, maplibre-gl, motion, lucide | **3000** |

The frontend proxies `/api/*` and `/health` to `API_PROXY_TARGET` (default `http://localhost:8002`, see `frontend/next.config.ts`).
If FastAPI runs on another port, the map shows no data. Use `localhost`, not `127.0.0.1`, or cookies break.

## Run (Windows, PowerShell)
```powershell
docker compose up -d postgres
cd backend; .\.venv\Scripts\Activate.ps1; uvicorn app.main:app --reload --port 8002
cd frontend; npm run dev
cd backend; python -m scripts.create_admin     # the only way to create an admin (interactive)
cd backend; pytest -q                          # tests: isolated SQLite, no network (tests/conftest.py)
cd frontend; npm run lint; npm run build
```
Alembic migrations run automatically at API startup (`init_db`). Migrations: `backend/migrations/versions/0001…0009`.
Empty map: as admin, open System → "Download latest NASA data", or "Load replay data" when offline (`backend/data/replay/`).

## Backend layout (`backend/app/`)
- `main.py`: app, middleware (SlowAPI, CSRF, CORS), lifespan starts `live_import_loop` (if `LIVE_IMPORT_ENABLED`) and `dispatch_loop` (always), and `/health`.
- `config.py`: env settings. `.env.example` documents every variable.
- `models.py`: tables `wildfire_hotspots, weather_observations, ai_advisories, import_runs, incidents, alerts, field_reports, users, user_sessions, oauth_identities, password_resets, followed_areas, teams, audit_events, telegram_subscribers, telegram_question_logs`.
  Roles: `MANAGER` (shown as "Admin" in the UI) and `USER`.
- `security.py`: Argon2id, opaque session tokens (SHA-256 stored), CSRF double-submit, rate limiter, `require_admin`.
- `routers/` (all under `/api/v1`):
  - `auth` `/auth/*` (csrf, register, login, logout, me, change-password, reset), `oauth` `/auth/oauth/{google|facebook}/start|callback`
  - `public` `/public/*` (overview, cells, days, ticker, summary, detections, wind, export.xlsx): no login
  - `me` `/me/*`: user dashboard (followed areas, overview)
  - `admin` `/admin/*`: imports (live/replay/csv), rescore, alerts draft→approve→send/discard, early-warning, field reports
  - `admin_ops` `/admin/*`: overview, activity, teams CRUD, assign/notify-team/report-link/nearest-team, auto-assign, incident status, users (block/delete), export
  - `incidents`: incidents list/detail/dates, report photo, areas/summary, model/metrics, status
  - `hotspots`: ingest CSV, hotspots list, advisories. `predict`: `/predict`, `/simulator/config` (What-If simulator). `layers`: protected-areas GeoJSON
  - `ranger` `/ranger/{token}`: one-time link where rangers submit field reports with photos (frontend `/r/[token]`)
  - `telegram`: webhook and admin status/tracking
- `services/` (each file opens with a docstring that states its rules, so read those first):
  `firms_service` (CSV parsing, border/protected-area geometry), `weather_service` (Open-Meteo, **no invented fallback**),
  `ml_service` (loads the pkl and **checks it against metrics.json + requirements_model.txt; no fallback scorer**),
  `scoring_service` (scores per cell-day, **NOAA-20 only**; NOAA-21 is shown unscored as `not_model_satellite`),
  `incident_service` (links detections into incidents; priority = 50·score + 20·protected + 15·FRP + 15·count),
  `import_service`, `scheduler`, `send_schedule` (Cambodia time UTC+7, quiet hours, re-reads `.env` live),
  `alert_service` (Gemini writes the summary only; numbers and safety actions are fixed text),
  `dispatch_service` (nearest team, private Telegram task), `telegram_bot_service` (km/en bot with strict privacy rules),
  `gemini_service`, `report_service` (strips photo EXIF/GPS), `stats_service`, `area_service`, `simulator_service`, `audit`.
- `scripts/`: `create_admin`, `reset_link <email>`, `telegram_poll` (long-poll worker), `build_admin_areas`, `export_weather_snapshot`.
- `models/preylangai_model.pkl`: XGBoost trained on NOAA-20 seasons 2021–2024 and tested on 2025 (PR-AUC 0.86).
  **Never retrain or overwrite it from the app.** Its library versions are pinned in `models/requirements_model.txt`.

## Frontend layout (`frontend/src/`)
- Pages (`app/`): `/` landing, `/map` public live map, `/about`, `/access`, `/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/dashboard` (+`/profile`) for users, `/admin/login`, `/admin/{dashboard,incidents,alerts,areas,teams,users,reports,system,settings}`, `/r/[token]` ranger report.
- `middleware.ts`: page guard. It calls `/api/v1/auth/me` with `X-Auth-Scope`. There are separate cookies `pl_user_session` / `pl_admin_session`.
- `lib/api.ts`: typed API client and shared types. `lib/auth.tsx`: session. `lib/prefs.tsx`: language (`km` default / `en`), theme, reduce-motion.
- i18n: strings are `{ km, en }` objects (`BiLabel`) in `lib/*Strings.ts`, used through `t(label)`. Khmer still needs a native-speaker review.
- Components: `admin/` (AdminShell, IncidentTable/Drawer, AlertsPanel, Charts…), `map/` (FireMap, CellMap, basemaps, riskColors),
  `manager/` (MapView, GoHereFirst, TimeRiver, WindParticles), `live/`, `public/`, `user/`, `ui/`, `RiskSimulator.tsx`, `WhyThisScore.tsx`.
- Static geo data: `public/geo/*.geojson`.

## Project rules / conventions (keep these)
- Use only real data. Never fill in missing values or simulate detections. Show "unavailable" states instead.
- Never call an area "safe". Say "no fires detected by satellite".
- Telegram channel alerts need an admin's approval unless `AUTO_EARLY_WARNING_ENABLED` / `AUTO_ASSIGN_ENABLED` is on.
- Never store or log the bot's `/near` coordinates. Never expose ranger, team or incident locations publicly.
- Explanation contributions are log-odds. Never show them as percentages.
- Secrets live in `backend/.env` (gitignored). Never commit `.env`.

## Gotchas
- `frontend/.next-e2e/` build artifacts are committed to git by accident. They are noise, so skip them when searching.
- The README has small inconsistencies (one Windows step uses port 8005; it mentions branch `redesign-accounts`). The real default is 8002.
- Telegram bot `@preylang_alerts_bot` is polled from a teammate's machine. A local poller gets 409 Conflict and the local subscriber count stays 0.
- `backend/models/preylangai_model.broken.pkl` is a leftover. The app loads `preylangai_model.pkl`.

## Git
- Repo: github.com/loslot/PreyLang-AI. Main branch: `main`. This user works on `Dev_Vandeth`. Other branches: `Los`, `Dev_Raksa`, `piseth`.
