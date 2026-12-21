"""Optional local Telegram long-poll worker. Run only when webhook delivery is disabled."""

import asyncio
import logging

import httpx

from app.config import get_settings
from app.database import SessionLocal
from app.services.telegram_bot_service import dispatch_telegram_action, handle_update, register_bot_commands

logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")
logger = logging.getLogger("telegram-poll")
logging.getLogger("httpx").setLevel(logging.WARNING)  # its request lines contain the bot token


async def main() -> None:
    token = get_settings().telegram_bot_token.strip()
    if not token:
        raise SystemExit("TELEGRAM_BOT_TOKEN is not configured")
    url = f"https://api.telegram.org/bot{token}/getUpdates"
    offset: int | None = None
    timeout = httpx.Timeout(40.0, connect=10.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        logger.info("Telegram long polling started; ensure no webhook is configured")
        if not await register_bot_commands(client, token):
            logger.warning("Could not update the bot's command list")
        while True:
            try:
                response = await client.get(
                    url,
                    params={"timeout": 30, "allowed_updates": '["message","callback_query"]', **({"offset": offset} if offset is not None else {})},
                )
                response.raise_for_status()
                payload = response.json()
                if not payload.get("ok"):
                    raise RuntimeError(payload.get("description", "Telegram getUpdates failed"))
                for update in payload.get("result", []):
                    offset = int(update["update_id"]) + 1
                    with SessionLocal() as db:
                        action = await handle_update(db, update)
                    if action:
                        await dispatch_telegram_action(action)
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # keep the optional dev worker alive across temporary network failures
                logger.warning("Polling failed (%s); retrying in 3 seconds", type(exc).__name__)
                await asyncio.sleep(3)


if __name__ == "__main__":
    asyncio.run(main())
