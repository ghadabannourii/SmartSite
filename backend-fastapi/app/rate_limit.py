"""Limitation de débit par session NestJS authentifiée.

Deux stores sont disponibles :

* ``RateLimiter`` — fenêtre fixe en mémoire, isolée par instance (dev/tests) ;
* ``SqliteRateLimitStore`` — compteurs dans un fichier SQLite partagé, avec
  ``BEGIN IMMEDIATE`` pour que plusieurs workers sur le même hôte comptent
  atomiquement. La production sélectionne automatiquement ce dernier.

Les deux exposent la même interface : ``hit(key, limit, window_seconds, now)``
renvoie ``(allowed, remaining, retry_after_seconds)``.
"""
from __future__ import annotations

import math
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Protocol

from fastapi import Depends, HTTPException, Request, Response, status

from app.config import Settings
from app.security import get_service_settings, require_access_token


class RateLimitStore(Protocol):
    """Contrat commun aux compteurs en mémoire et SQLite."""

    def hit(
        self,
        key: str,
        *,
        limit: int,
        window_seconds: int,
        now: float | None = None,
    ) -> tuple[bool, int, int]: ...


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


class SqliteRateLimitStore:
    """Compteurs partagés entre processus sur le même hôte.

    Chaque ``hit()`` ouvre sa propre connexion et prend ``BEGIN IMMEDIATE`` :
    l'incrément et la décision sont donc atomiques même si plusieurs workers
    utilisent simultanément le même fichier. L'horloge murale est utilisée
    (et non ``monotonic``) car elle est comparable entre processus.
    """

    def __init__(self, path: str) -> None:
        self._path = path
        self._last_cleanup = 0.0
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS rate_limit_windows (
                    key TEXT PRIMARY KEY,
                    window_start REAL NOT NULL,
                    count INTEGER NOT NULL
                )
                """
            )

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        connection = sqlite3.connect(self._path, timeout=5.0, isolation_level=None)
        try:
            connection.execute("PRAGMA busy_timeout = 5000")
            yield connection
        finally:
            connection.close()

    def hit(
        self,
        key: str,
        *,
        limit: int,
        window_seconds: int,
        now: float | None = None,
    ) -> tuple[bool, int, int]:
        """Return `(allowed, remaining, retry_after_seconds)` atomically."""
        current = time.time() if now is None else now
        with self._connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            try:
                row = connection.execute(
                    "SELECT window_start, count FROM rate_limit_windows WHERE key = ?",
                    (key,),
                ).fetchone()
                start, count = row if row is not None else (current, 0)
                if current - start >= window_seconds:
                    start, count = current, 0
                count += 1
                connection.execute(
                    """
                    INSERT INTO rate_limit_windows (key, window_start, count) VALUES (?, ?, ?)
                    ON CONFLICT(key) DO UPDATE SET
                        window_start = excluded.window_start,
                        count = excluded.count
                    """,
                    (key, start, count),
                )
                if current - self._last_cleanup >= 60:
                    connection.execute(
                        "DELETE FROM rate_limit_windows WHERE ? - window_start >= ?",
                        (current, window_seconds),
                    )
                    self._last_cleanup = current
                connection.execute("COMMIT")
            except Exception:
                connection.execute("ROLLBACK")
                raise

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

    limiter: RateLimitStore = request.app.state.rate_limiter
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
