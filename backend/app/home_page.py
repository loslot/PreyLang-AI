"""Back-end home page: a live status view of the API, served at "/".

The page reads /health in the browser every 15 seconds, so it needs no templates
and shows the same facts the health check reports.
"""

HOME_PAGE_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PreyLang-AI Back-end</title>
<style>
  :root {
    --bg: #0f1412; --panel: #171e1b; --line: #26302c; --text: #e6ece9; --muted: #8c9a94;
    --ok: #3fb97a; --warn: #e0a33a; --bad: #e25c4b; --accent: #5fb39a;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: var(--bg); color: var(--text);
    font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  main { max-width: 960px; margin: 0 auto; padding: 32px 20px 48px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
  h1 { margin: 0; font-size: 24px; font-weight: 650; }
  .sub { margin: 4px 0 0; color: var(--muted); font-size: 14px; }
  .pill {
    display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px;
    font-weight: 600; font-size: 14px; border: 1px solid var(--line); background: var(--panel);
  }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--muted); flex: none; }
  .ok .dot { background: var(--ok); } .warn .dot { background: var(--warn); } .bad .dot { background: var(--bad); }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 32px 0 12px; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
  .card .label { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 13px; }
  .card .value { font-size: 17px; font-weight: 600; margin-top: 4px; }
  .card .hint { color: var(--muted); font-size: 13px; margin-top: 4px; word-break: break-word; }
  .links a {
    display: block; color: var(--text); text-decoration: none; background: var(--panel);
    border: 1px solid var(--line); border-radius: 10px; padding: 12px 16px;
  }
  .links a:hover { border-color: var(--accent); }
  .links code { color: var(--accent); font-size: 14px; }
  .links span { display: block; color: var(--muted); font-size: 13px; margin-top: 2px; }
  footer { margin-top: 32px; color: var(--muted); font-size: 13px; }
  .error { color: var(--bad); }
</style>
</head>
<body>
<main>
  <header>
    <div>
      <h1>PreyLang-AI Back-end</h1>
      <p class="sub">Wildfire risk API for Cambodia &middot; version <span id="version">__VERSION__</span></p>
    </div>
    <div id="overall" class="pill"><span class="dot"></span><span>Checking&hellip;</span></div>
  </header>

  <h2>System status</h2>
  <div class="grid" id="status"></div>

  <h2>Open</h2>
  <div class="grid links">
    <a href="__FRONTEND__"><code>Website</code><span>The map and dashboards people use</span></a>
    <a href="/docs"><code>/docs</code><span>Try every API endpoint</span></a>
    <a href="/health"><code>/health</code><span>This status as raw JSON</span></a>
    <a href="/api/v1/public/overview"><code>/api/v1/public/overview</code><span>Sample data: public overview</span></a>
  </div>

  <footer>Updated <span id="updated">&ndash;</span> &middot; refreshes every 15 seconds</footer>
</main>

<script>
const STATES = { ok: "ok", warn: "warn", bad: "bad" };

function card(label, value, state, hint) {
  const el = document.createElement("div");
  el.className = "card " + state;
  el.innerHTML = '<div class="label"><span class="dot"></span></div><div class="value"></div>';
  el.querySelector(".label").append(label);
  el.querySelector(".value").textContent = value;
  if (hint) {
    const h = document.createElement("div");
    h.className = "hint";
    h.textContent = hint;
    el.append(h);
  }
  return el;
}

function setOverall(state, text) {
  const el = document.getElementById("overall");
  el.className = "pill " + state;
  el.lastElementChild.textContent = text;
}

async function refresh() {
  const box = document.getElementById("status");
  try {
    const r = await fetch("/health", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const h = await r.json();
    const dbOk = h.database === "connected";
    const borderOk = (h.border_filter || "").startsWith("polygon");
    box.replaceChildren(
      card("API server", "Running", STATES.ok, "Answering requests"),
      card("Database", dbOk ? "Connected" : "Unavailable", dbOk ? STATES.ok : STATES.bad,
           dbOk ? "PostgreSQL" : "Start it with: docker compose up -d postgres"),
      card("ML model", h.ml_model_loaded ? "Loaded" : "Not loaded",
           h.ml_model_loaded ? STATES.ok : STATES.bad,
           h.ml_model_loaded ? (h.model_type || "") : (h.model_detail || h.model_status)),
      card("Border filter", borderOk ? "Cambodia polygon" : "Fallback",
           borderOk ? STATES.ok : STATES.warn, h.border_filter),
      card("Protected areas", String(h.protected_areas_loaded) + " loaded",
           h.protected_areas_loaded > 0 ? STATES.ok : STATES.warn, "Open Development Cambodia"),
      card("Gemini alerts", h.gemini_configured ? "Configured" : "No API key",
           h.gemini_configured ? STATES.ok : STATES.warn,
           h.gemini_configured ? "Khmer and English alerts" : "Set GEMINI_API_KEY in backend/.env"),
      card("Admin account", h.admin_enabled ? "Created" : "Missing",
           h.admin_enabled ? STATES.ok : STATES.warn,
           h.admin_enabled ? "" : "Run: python -m scripts.create_admin"),
    );
    if (h.status === "ok") setOverall(STATES.ok, "All systems working");
    else setOverall(STATES.warn, "Running with problems");
  } catch (e) {
    box.replaceChildren(card("API server", "Cannot read status", STATES.bad, String(e.message || e)));
    setOverall(STATES.bad, "Status unavailable");
  }
  document.getElementById("updated").textContent = new Date().toLocaleTimeString();
}

refresh();
setInterval(refresh, 15000);
</script>
</body>
</html>
"""


def render_home_page(version: str, frontend_url: str) -> str:
    return HOME_PAGE_HTML.replace("__VERSION__", version).replace("__FRONTEND__", frontend_url)
