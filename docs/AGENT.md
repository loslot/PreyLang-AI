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
- Pages (`app/`): `/` = public live map on top (full screen) + the former landing page below it (`components/public/LandingContent.tsx`); `/map` redirects to `/` (next.config, keeps `?fire=` / `?near=`), `/about`, `/access`, `/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/dashboard` (+`/profile`) for users, `/admin/login`, `/admin/{dashboard,incidents,alerts,areas,teams,users,reports,system,settings}`, `/r/[token]` ranger report.
- `middleware.ts`: page guard. It calls `/api/v1/auth/me` with `X-Auth-Scope`. There are separate cookies `pl_user_session` / `pl_admin_session`.
- `lib/api.ts`: typed API client and shared types. `lib/auth.tsx`: session. `lib/prefs.tsx`: language (`km` default / `en`), theme, reduce-motion.
- i18n: strings are `{ km, en }` objects (`BiLabel`) in `lib/*Strings.ts`, used through `t(label)`. Khmer still needs a native-speaker review.
- Components: `admin/` (AdminShell, IncidentTable/Drawer, ReportDrawer, PhotoViewer, AlertsPanel, Charts…), `map/` (FireMap, CellMap, basemaps, riskColors),
  `manager/` (MapView, GoHereFirst, TimeRiver, WindParticles), `live/`, `public/`, `user/`, `ui/`, `RiskSimulator.tsx`, `WhyThisScore.tsx`.
- Static geo data: `public/geo/*.geojson`.
- Admin UI kit (`components/admin/ui.tsx`, `PageHeader.tsx`): `Card` (accepts any HTML props, `as=`), `Chip` (variants such as `team`, `reviewing`),
  `EmptyState`, `Segmented`, `useToast`, and `btn(kind, size)` with kinds `default|primary|outline|danger` and sizes `sm|md`. Reuse them.
- Drawer pattern (copy `IncidentDrawer` / `ReportDrawer`): `fixed inset-0 z-50` with a dim backdrop and a right `motion.aside`, wrapped in `<AnimatePresence>`.
  Close with Escape (skip it if `e.defaultPrevented`), ×, or a backdrop click. `PhotoViewer` sits above it at z-70 and takes Escape first.
- Theme tokens live in `app/globals.css` `@theme`: `bg panel raised edge text muted faint accent secondary indigo danger warn fire-*`.
  `fire-*` is used **only** for fire and risk. Dark is the default; light is `html[data-theme="light"]`.
  Add class `theme-light` to force the light palette on one subtree (the ranger page `/r/[token]`, read in sunlight). No hex colours in components except map layers and brand logos.
- User location (register, account settings) is chosen, never typed: `components/ui/LocationSelect.tsx`, four linked dropdowns
  (province > district > commune > village) fed by `GET /api/v1/layers/admin-units?parent=<code>` (MEF 2025 list,
  `services/geography_service.py`). Stored as the official English names; the API rejects any chain not on the list.
- Times: `lib/time.ts` → `cambodiaTime(iso, lang)` (UTC+7) and `hhmm()`. The API sends UTC.

## Features changed in this branch (Dev_Vandeth, Dec 2026, not yet committed unless git says otherwise)
- **Login / register design** (`components/auth/`):
  - **Current (Dec 2026, the user's decision):** `/login`, `/admin/login`, `/register`, `/forgot-password` and `/reset-password` use `SpaceAuthLayout` (animated 3D solar system,
    `components/space/`, glass panel, `space-*` CSS in `globals.css`). Keep it: it is the one allowed exception to the calm-UI rule below.
    Inside its right panel the form is the forest-green design: `AuthCard3D` + `AuthHeading` + `LoginForm` (green fields, `auth3d-key` button),
    The panel has a theme switch: it gets `.theme-dark` or `.theme-light` (globals.css) from the site theme, which brings back the
    forest palette over the sky-blue `space-ui` tokens. Light mode = light frosted panel and white card; the solar system stays dark.
    It respects reduce motion (still frame, no shooting stars).
  - Older design (`AuthFrame`, no page uses it now), kept for reference:
  - `AuthFrame.tsx`: shared by login, admin login, register, forgot and reset pages. Left: the public FireMap (**do not touch the map**).
    Right: the form column, which now has `EarthBackdrop.tsx` behind it.
  - `EarthBackdrop.tsx`: blurred EOX Sentinel‑2 satellite tiles (z6, x49–51, y28–30, centred on Cambodia) plus the required
    "Imagery: Sentinel‑2 cloudless 2024 by EOX (CC BY‑NC‑SA 4.0)" credit line.
  - `AuthCard3D.tsx`: a frosted glass card with a soft shadow and a **subtle 2.5° tilt** toward the mouse (off on touch screens
    and with reduce motion). All sign-in pages (user and admin) use the green tone; `tone="indigo"` exists but is not used.
  - CSS classes in `globals.css`: `.auth3d*`, `.auth3d-key` (button with a pressed-down look), `.earth-backdrop*`.
  - Login pages: `app/login`, `app/admin/login` → `AuthCard3D` + `AuthHeading` + `LoginForm`. `app/register/page.tsx` uses the same card,
    has icon inputs, and groups the location fields (village/commune/district/province) in a 2×2 grid inside a fieldset.
  - `PasswordField icon` = the login styling (lock icon). Without `icon` it keeps the plain style (used by account settings).
- **Admin Reports** (`app/admin/reports/page.tsx`):
  - Opens on the **All** tab, loads the list once (`fetchReports()`, newest 200), and filters "To review" (`!reviewed_at`) on the client.
    Both tab counts are always known.
  - Click a card (or press Enter on it) → `ReportDrawer`. The photo and "mark reviewed" buttons on a card use `stopPropagation`.
- **ReportDrawer** (`components/admin/ReportDrawer.tsx`, 560/680px wide):
  - Large uncropped photo on a blurred copy of itself, with Enlarge / Full size / Download buttons.
  - A strip of all photos from the same fire.
  - The full note, the reporter, sent and reviewed times (Cambodia time).
  - The linked fire, loaded with `fetchIncidentDetail`: badges, place, coordinates, team, an "Open this fire" link, Google Maps,
    and other reports on the fire (click one to switch to it).
- **PhotoViewer** (`components/admin/PhotoViewer.tsx`):
  - Optional `gallery` prop for previous / next (arrows, ← →).
  - Zoom 100–300% (click the photo, +/− keys or buttons; the photo can be scrolled when zoomed).
  - Download and full-size buttons.
  - Used by the report cards, the ReportDrawer and the incident panel.
- **Incidents deep link**: `/admin/incidents?date=YYYY-MM-DD&incident=ID` opens that incident's drawer.
  When a date is given, the page loads 120 days of dates so the day picker includes it.
- Field report data (`FieldReport`): `id, incident_id|null, kind (fire|farm_burning|false_alarm|put_out), note, reporter, has_photo,
  created_at, reviewed_at`. Photo URL: `reportPhotoUrl(id)` → `/api/v1/reports/{id}/photo?scope=admin`, admin-only, EXIF already stripped.

## How the user likes to work (important)
- Wants a **clean, calm UI**. Flashy effects (spinning globe, glows, glare, floating icons) were rejected: "if I am a user I will be shocked".
  Exception: the solar system animation on the login, admin login and register pages is wanted. Keep it.
  Subtle depth is fine: a soft shadow, a small tilt, a button that presses down, blur and glass.
- Likes visual features with images and maps. "We can scroll", so bigger content is OK.
- "Don't touch the map" when asked to restyle something next to it.
- Messages are short. Infer the target page from context and confirm with a screenshot.

## Checking UI changes visually (no Playwright installed)
```bash
cd frontend && npx next dev -p 3100        # run in the background; stop it afterwards
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --disable-gpu --hide-scrollbars \
  --window-size=1440,900 [--force-dark-mode] --virtual-time-budget=8000 --screenshot="<scratchpad>/x.png" http://localhost:3100/login
```
- Edge headless never renders narrower than about 500px, so use 520px for "mobile".
- Theme follows `--force-dark-mode`.
- Pages behind a login (`/admin/*`, `/dashboard`) need the backend, a session and data. Without them, only type-check and lint
  (`npx tsc --noEmit -p .`, `npx eslint <paths>`).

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
- Telegram bot `@PreyLangbot` (renamed from @preylang_alerts_bot in Dec 2026) is polled from a teammate's machine. A local poller gets 409 Conflict and the local subscriber count stays 0.
- `backend/models/preylangai_model.broken.pkl` is a leftover. The app loads `preylangai_model.pkl`.
- `AGENT.md` itself is listed in `.gitignore` (the user added this), so it stays local and is never committed.
- Windows: shell edits via Python should write with `newline="\n"`. Git warns about LF→CRLF; that's harmless.
- `fetchReports(unreviewed)` still accepts the flag, but the Reports page no longer uses it.

## Git
- Repo: github.com/loslot/PreyLang-AI. Main branch: `main`. This user works on `Dev_Vandeth`. Other branches: `Los`, `Dev_Raksa`, `piseth`.

## Telegram Mini App (`/mini`)
- Frontend: `frontend/src/components/mini/` (screens), `frontend/src/lib/mini/` (API client, Telegram SDK, all text), styles in `app/mini/mini.css`.
- Backend: `routers/mini.py`, `services/mini_auth.py` (initData check), `services/mini_chat_service.py` (chatbot), `services/mini_content.py` (first lessons and quiz). Tables `mini_*`, migration 0011.
- Identity is Telegram's signed initData on every request (`Authorization: tma ...`). No cookies, no CSRF token.
- Observations are private and can never become "confirmed". Admin: `/admin/mini-app`. Guide: `docs/MINI_APP.md`.
