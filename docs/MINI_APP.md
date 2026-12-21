# PreyLang AI Telegram Mini App

A guided Khmer / English app with the PLAI robot. It runs at `/mini` inside the existing website, so it uses the same
FastAPI backend, PostgreSQL database, NASA data, Telegram bot and admin panel.

## 1. Test on your computer

1. In `backend/.env` set `ENVIRONMENT=development` and `MINI_DEV_LOGIN=true`.
2. Start PostgreSQL, the backend and the frontend as the README explains. The new tables, lessons and quiz are created
   automatically when the backend starts.
3. Open http://localhost:3000/mini. You are signed in as "Local Tester".
4. Run the tests: `cd backend && pytest -q`, then `cd frontend && npm run lint && npm run build`.

Without `MINI_DEV_LOGIN`, a normal browser opens the app as a guest: lessons, quiz, map, statistics and chat work.
Profile, observations and notifications ask the user to open Telegram.

## 2. Put it online

Telegram only opens **https** addresses.

### Backend (Render)
1. Push this code to GitHub. In Render choose **New > Blueprint** and select the repository (`render.yaml` is included).
2. Fill in the values Render asks for:

| Name | Value |
|---|---|
| `PUBLIC_WEB_URL` | your website, e.g. `https://your-site.vercel.app` |
| `CORS_ORIGINS` | the same address |
| `GEMINI_API_KEY` | key from Google AI Studio. Empty = the chatbot answers only from NASA data and lessons |
| `GEMINI_MODEL` | `gemini-3.8-flash` for a new key; `gemini-2.5-flash` is limited to accounts that already used it |
| `TELEGRAM_BOT_TOKEN` | from BotFather (step 3) |
| `TELEGRAM_BOT_USERNAME` | bot name without `@` |
| `TELEGRAM_PUBLIC_URL` | public channel link, or empty |

3. Open `https://YOUR-API.onrender.com/health`. `database` must be `connected`.
4. Create an admin once, from your computer with the online `DATABASE_URL`: `python -m scripts.create_admin`.

**Photos:** Render's normal disk is cleared at every deploy. Add a Render disk and set `UPLOAD_DIR` to its path, or photos are lost.

### Website (Vercel)
Root directory `frontend`, environment variable `API_PROXY_TARGET=https://YOUR-API.onrender.com`, then **Redeploy**
(this value is read during the build). Open `https://your-site.vercel.app/mini`.

## 3. Connect your bot in BotFather

1. Open [@BotFather](https://t.me/BotFather). Use your bot, or send `/newbot` to create one.
2. Copy the token into `TELEGRAM_BOT_TOKEN` on Render. Never put it in the frontend, in Git or in a chat.
3. Send `/mybots`, choose the bot, then **Bot Settings > Configure Mini App > Enable Mini App** and send
   `https://your-site.vercel.app/mini`. The bot profile now shows an **Open App** button.
4. Connect the menu button and the bot messages. In `backend/.env` on your computer set `TELEGRAM_BOT_TOKEN`,
   `TELEGRAM_WEBHOOK_SECRET` (copy it from Render) and `PUBLIC_WEB_URL`, then run:

```bash
cd backend
python -m scripts.setup_mini_app --webhook https://YOUR-API.onrender.com
```

5. Open the bot in Telegram, press **Start**, then **Open App**.

`/start` also shows an "Open PreyLang AI App" button. Do not run `telegram_poll` and the webhook at the same time.

## 4. Admin

`/admin/mini-app`: review or delete observations and write a note to the sender, add and edit lessons and quiz questions,
see totals. Only admin accounts can open it. "Reviewed" never means officially confirmed, and an observation never becomes
a public alert.

## 5. What is real and what depends on a connection

| Feature | Status |
|---|---|
| Language, guided menus, lessons, quiz, progress, profile, observations, delete my data | Works |
| Satellite hotspots, map, statistics | Works with the existing NASA FIRMS import (`LIVE_IMPORT_ENABLED=true`). Old or missing data is labelled; no sample fires are shown |
| Chatbot | Fire numbers always come from the database. Other questions need `GEMINI_API_KEY` |
| Notifications | The choice is saved and used by the existing alert sender. Messages go out only after an admin approves an alert |
| Official emergency warnings, confirmed incidents | Planned. They need an authority and a verification process |

## 6. Security and privacy

- Telegram's `initData` signature is checked on the server with the bot token for every request, and expires after 24 hours.
- Quiz scores are counted on the server. Requests are rate limited. Photos are re-saved without hidden location data.
- GPS is stored only when the user ticks the consent box.
- Chat questions are not stored. Emails, phone numbers, links and coordinates are removed before Gemini receives a question.
- Users can delete all their data under **Privacy**.

## 7. Before the final

- Ask a native speaker to check the Khmer text: `frontend/src/lib/mini/strings.ts` and the lessons in `/admin/mini-app`.
- Test on one Android phone and one iPhone inside Telegram.
