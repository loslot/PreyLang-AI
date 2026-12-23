"""Connect the deployed Mini App to your Telegram bot.

Run from backend/ after both sites are online:
    python -m scripts.setup_mini_app                                   # menu button only
    python -m scripts.setup_mini_app --webhook https://your-api.onrender.com   # menu button + bot messages

Reads TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and PUBLIC_WEB_URL from backend/.env.
"""

import argparse
import sys

import httpx

from app.config import get_settings
from app.services.telegram_bot_service import BOT_COMMANDS


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--webhook", metavar="API_URL", help="public https address of the FastAPI backend")
    args = ap.parse_args()
    s = get_settings()
    token = s.telegram_bot_token.strip()
    if not token:
        print("TELEGRAM_BOT_TOKEN is empty in backend/.env.")
        return 1
    if not s.mini_app_url:
        print("PUBLIC_WEB_URL must be your https website address, e.g. https://preylang-ai.vercel.app")
        return 1
    if args.webhook and (not args.webhook.startswith("https://") or not s.telegram_webhook_secret.strip()):
        print("--webhook needs an https address, and TELEGRAM_WEBHOOK_SECRET must be set.")
        return 1

    def call(method: str, payload: dict) -> bool:
        try:
            r = httpx.post(f"https://api.telegram.org/bot{token}/{method}", json=payload, timeout=20).json()
        except (httpx.HTTPError, ValueError) as exc:
            print(f"{method}: could not reach Telegram ({type(exc).__name__})")  # never print the URL: it has the token
            return False
        print(f"{method}: {'OK' if r.get('ok') else r.get('description')}")
        return bool(r.get("ok"))

    for lang, code in (("en", None), ("km", "km")):
        cmds = [{"command": c, "description": d} for c, d in BOT_COMMANDS[lang]]
        call("setMyCommands", {"commands": cmds, **({"language_code": code} if code else {})})
    ok = call("setChatMenuButton", {"menu_button": {"type": "web_app", "text": "PreyLang AI", "web_app": {"url": s.mini_app_url}}})
    if args.webhook:
        ok = call("setWebhook", {"url": f"{args.webhook.rstrip('/')}/api/v1/telegram/webhook",
                                 "secret_token": s.telegram_webhook_secret.strip(),
                                 "allowed_updates": ["message", "callback_query"]}) and ok
    print(f"Mini App address: {s.mini_app_url}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
