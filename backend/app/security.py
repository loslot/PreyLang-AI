"""Admin-key protection and rate limiting."""

import hmac
from typing import Optional

from fastapi import Header, HTTPException, status
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings

limiter = Limiter(
    key_func=get_remote_address,
    default_limits=["300/minute"],
    enabled=get_settings().rate_limit_enabled,
)

# Per-route limits
LIMIT_PREDICT = "30/minute"
LIMIT_ADMIN = "20/minute"
LIMIT_IMPORT = "6/minute"


def require_admin(x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key")) -> None:
    """Allow the request only with the correct X-Admin-Key header.

    If ADMIN_API_KEY is not configured, admin endpoints are disabled rather than open.
    """
    expected = get_settings().admin_api_key.strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin endpoints are disabled: set ADMIN_API_KEY on the server.",
        )
    if not x_admin_key or not hmac.compare_digest(x_admin_key.encode(), expected.encode()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or wrong admin key (X-Admin-Key header).",
        )
