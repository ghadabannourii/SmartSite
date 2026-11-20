"""Limitation de débit en mémoire, par session NestJS authentifiée.

Pas de dépendance supplémentaire : une fenêtre fixe par `sub`/`sid` suffit à
protéger les routes IA locales. L'état est volontairement isolé par instance
d'application (donc par test) et n'est pas partagé entre workers : un déploiement
multi-workers devra remplacer ce composant par un store centralisé.
"""
from __future__ import annotations

import math
import threading
import time
from typing import Any

from fastapi import Depends, HTTPException, Request, Response, status

from app.config import Settings
from app.security import get_service_settings, require_access_token


class RateLimiter:
    """Fenêtre fixe thread-safe, avec nettoyage périodique des clés expirées."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._windows: dict[str, tuple[float, int]] = {}

    def hit(
        self,
        key: str,
        *,
        limit: int,
        window_seconds: int,
        now: float | None = None,
    ) -> tuple[bool, int, int]:
        """Return `(allowed, remaining, retry_after_seconds)`."""
        current = time.monotonic() if now is None else now
        with self._lock:
            start, count = self._windows.get(key, (current, 0))
            if current - start >= window_seconds:
                start, count = current, 0
            count += 1
            self._windows[key] = (start, count)

            if len(self._windows) > 1000:
                self._windows = {
                    name: value
                    for name, value in self._windows.items()
                    if current - value[0] < window_seconds
                }

            if count > limit:
                retry_after = max(1, math.ceil(window_seconds - (current - start)))
                return False, 0, retry_after
            return True, max(0, limit - count), 0


def rate_limit_dependency(
    request: Request,
    response: Response,
    claims: dict[str, Any] = Depends(require_access_token),
    settings: Settings = Depends(get_service_settings),
) -> None:
    """Applique la limite après validation du JWT, jamais à `/health`."""
    if not settings.rate_limit_enabled:
        return

    limiter: RateLimiter = request.app.state.rate_limiter
    key = f"sub:{claims.get('sub', 'unknown')}|sid:{claims.get('sid', 'unknown')}"
    allowed, remaining, retry_after = limiter.hit(
        key,
        limit=settings.rate_limit_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )
    reset_at = int(time.time()) + (retry_after or settings.rate_limit_window_seconds)
    response.headers["X-RateLimit-Limit"] = str(settings.rate_limit_requests)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    response.headers["X-RateLimit-Reset"] = str(reset_at)

    if not allowed:
        headers = {
            "Retry-After": str(retry_after),
            "X-RateLimit-Limit": str(settings.rate_limit_requests),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": str(reset_at),
        }
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "rate_limit.exceeded",
                "message": "Trop de requêtes, réessayez plus tard.",
                "errors": [],
            },
            headers=headers,
        )
