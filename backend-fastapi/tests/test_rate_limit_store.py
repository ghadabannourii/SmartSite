"""H4 — store de limitation partagé entre workers (SQLite, atomique)."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.rate_limit import RateLimiter, SqliteRateLimitStore

DB = "rate-limit.sqlite3"


def _store(tmp_path: Path) -> SqliteRateLimitStore:
    return SqliteRateLimitStore(str(tmp_path / DB))


def test_sqlite_store_uses_a_fixed_window(tmp_path: Path) -> None:
    store = _store(tmp_path)
    assert store.hit("session", limit=1, window_seconds=60, now=0.0) == (True, 0, 0)
    assert store.hit("session", limit=1, window_seconds=60, now=1.0)[0] is False
    assert store.hit("session", limit=1, window_seconds=60, now=60.0)[0] is True


def test_sqlite_store_is_shared_between_instances(tmp_path: Path) -> None:
    first = _store(tmp_path)
    second = _store(tmp_path)

    assert first.hit("session", limit=1, window_seconds=60)[0] is True
    assert second.hit("session", limit=1, window_seconds=60)[0] is False
    assert second.hit("other-session", limit=1, window_seconds=60)[0] is True


def test_sqlite_store_counts_concurrent_hits_atomically(tmp_path: Path) -> None:
    store = _store(tmp_path)

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(
            pool.map(
                lambda _: store.hit("burst", limit=3, window_seconds=60)[0],
                range(16),
            )
        )

    assert results.count(True) == 3
    assert results.count(False) == 13


def test_two_app_instances_share_the_same_counter(
    tmp_path: Path, settings: Settings, auth_headers: dict[str, str]
) -> None:
    shared = replace(
        settings,
        rate_limit_requests=1,
        rate_limit_store="sqlite",
        rate_limit_sqlite_path=str(tmp_path / DB),
    )
    first = TestClient(create_app(settings_override=shared))
    second = TestClient(create_app(settings_override=shared))

    assert first.get("/api/v1/rag/stats", headers=auth_headers).status_code == 200
    assert second.get("/api/v1/rag/stats", headers=auth_headers).status_code == 429


def test_development_defaults_to_the_in_memory_store(settings: Settings) -> None:
    application = create_app(settings_override=settings)
    assert isinstance(application.state.rate_limiter, RateLimiter)


@pytest.mark.parametrize(("store", "expected"), [("MEMORY", "memory"), ("Sqlite", "sqlite")])
def test_store_name_is_case_insensitive(
    monkeypatch: pytest.MonkeyPatch, store: str, expected: str
) -> None:
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_STORE", store)
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_SQLITE_PATH", "rate-limit.sqlite3")
    assert get_settings().rate_limit_store == expected


def test_unknown_store_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_STORE", "redis")
    with pytest.raises(ValueError, match="RATE_LIMIT_STORE"):
        get_settings()


def test_sqlite_store_requires_a_path(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_STORE", "sqlite")
    monkeypatch.delenv("SMARTSITE_RATE_LIMIT_SQLITE_PATH", raising=False)
    with pytest.raises(ValueError, match="RATE_LIMIT_SQLITE_PATH"):
        get_settings()


def _production_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_ACCESS_SECRET", "prod-access-secret-at-least-32-chars!")
    # Isolate this lot from H2's configuration requirements.
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_ENABLED", "false")


def test_production_forces_sqlite_and_requires_path(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    _production_env(monkeypatch)
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_STORE", "memory")
    monkeypatch.delenv("SMARTSITE_RATE_LIMIT_SQLITE_PATH", raising=False)
    with pytest.raises(ValueError, match="RATE_LIMIT_SQLITE_PATH"):
        get_settings()

    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_SQLITE_PATH", str(tmp_path / DB))
    resolved = get_settings()
    assert resolved.rate_limit_store == "sqlite"
    assert isinstance(create_app(settings_override=resolved).state.rate_limiter, SqliteRateLimitStore)
