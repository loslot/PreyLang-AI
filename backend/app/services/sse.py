"""Server-Sent Events: push a JSON payload to the browser whenever it changes (used by the notification bells)."""
import asyncio
import json
import time
from typing import Any, Callable

from fastapi import Request
from fastapi.responses import StreamingResponse

from app.database import SessionLocal


def stream(request: Request, build: Callable[[Any], Any], every_s: float = 3.0, max_s: float = 600.0) -> StreamingResponse:
    """Re-run build(db) every few seconds and send it only when it changed. The browser reconnects by
    itself after max_s, which keeps long-lived connections and stale sessions in check."""

    async def gen():
        last, quiet, started = None, 0.0, time.monotonic()
        yield "retry: 3000\n\n"
        while time.monotonic() - started < max_s:
            if await request.is_disconnected():
                break
            with SessionLocal() as db:
                data = json.dumps(build(db), default=str, ensure_ascii=False)
            if data != last:
                last, quiet = data, 0.0
                yield f"event: update\ndata: {data}\n\n"
            else:
                quiet += every_s
                if quiet >= 15:
                    quiet = 0.0
                    yield ": ping\n\n"  # keeps proxies from closing an idle connection
            await asyncio.sleep(every_s)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
