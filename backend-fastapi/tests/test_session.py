"""Introspection du `sid` NestJS côté FastAPI (production hardening)."""
from __future__ import annotations

import json
from typing import Any, Callable

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.session import HttpSessionIntrospector, NoopSessionIntrospector

INTROSPECTION_URL = "http://nestjs:3000/api/v1/auth/internal/session"
INTERNAL_TOKEN = "nestjs-internal-token-32-chars!!!"
ROUTE = "/api/v1/rag/stats"
SUB = "65f0c3a2b9d4e8f1a2b3c4d9"
SID = "session-test-1"


def _client_with(
    handler: Callable[[httpx.Request], httpx.Response],
    settings: Settings,
) -> TestClient:
    introspector = HttpSessionIntrospector(
        INTROSPECTION_URL,
        INTERNAL_TOKEN,
        1.0,
        transport=httpx.MockTransport(handler),
    )
    return TestClient(
        create_app(settings_override=settings, session_introspector=introspector)
    )


def test_active_session_calls_nest_with_the_internal_token(
    settings: Settings, auth_headers: dict[str, str]
) -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"success": True, "data": {"active": True}})

    response = _client_with(handler, settings).get(ROUTE, headers=auth_headers)

    assert response.status_code == 200, response.text
    assert len(seen) == 1
    assert str(seen[0].url) == INTROSPECTION_URL
    assert seen[0].headers["x-internal-service-token"] == INTERNAL_TOKEN
    assert json.loads(seen[0].content) == {"userId": SUB, "sessionId": SID}


def test_revoked_session_is_rejected_with_a_dedicated_code(
    settings: Settings, auth_headers: dict[str, str]
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"data": {"active": False}})

    response = _client_with(handler, settings).get(ROUTE, headers=auth_headers)

    assert response.status_code == 401, response.text
    body = response.json()
    assert body["code"] == "auth.session_inactive"
    assert body["statusCode"] == 401
    assert body["success"] is False
    assert "session" in body["message"].lower()


@pytest.mark.parametrize(
    "handler",
    (
        lambda request: httpx.Response(500, json={"data": {"active": True}}),
        lambda request: httpx.Response(503),
        lambda request: httpx.Response(200, text="not-json"),
        lambda request: httpx.Response(200, json={}),
        lambda request: httpx.Response(200, json={"data": "unexpected"}),
        lambda request: httpx.Response(200, json={"data": {"active": "true"}}),
        lambda request: (_ for _ in ()).throw(httpx.ConnectError("NestJS unreachable")),
        lambda request: (_ for _ in ()).throw(httpx.ReadTimeout("too slow")),
    ),
)
def test_introspection_failures_fail_closed(
    handler: Callable[[httpx.Request], httpx.Response],
    settings: Settings,
    auth_headers: dict[str, str],
) -> None:
    response = _client_with(handler, settings).get(ROUTE, headers=auth_headers)

    assert response.status_code == 401, response.text
    assert response.json()["code"] == "auth.session_inactive"


def test_introspection_is_disabled_by_default_in_development(
    settings: Settings, auth_headers: dict[str, str]
) -> None:
    client = TestClient(create_app(settings_override=settings))
    assert settings.session_introspection_enabled is False
    assert isinstance(client.app.state.session_introspector, NoopSessionIntrospector)
    assert client.get(ROUTE, headers=auth_headers).status_code == 200


def test_production_requires_the_internal_channel(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_ACCESS_SECRET", "prod-access-secret-at-least-32-chars!")
    monkeypatch.delenv("SMARTSITE_SESSION_INTROSPECTION_URL", raising=False)
    monkeypatch.delenv("SMARTSITE_SESSION_INTROSPECTION_TOKEN", raising=False)

    with pytest.raises(ValueError, match="INTROSPECTION"):
        get_settings()


def test_development_can_opt_in_explicitly(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_ENABLED", "true")
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_URL", INTROSPECTION_URL)
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_TOKEN", INTERNAL_TOKEN)

    resolved = get_settings()
    assert resolved.session_introspection_enabled is True
    assert resolved.session_introspection_url == INTROSPECTION_URL
    assert resolved.session_introspection_token == INTERNAL_TOKEN
    assert isinstance(
        create_app(settings_override=resolved).state.session_introspector,
        HttpSessionIntrospector,
    )


def test_invalid_introspection_timeout_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_ENABLED", "true")
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_URL", INTROSPECTION_URL)
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_TOKEN", INTERNAL_TOKEN)
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_TIMEOUT_SECONDS", "0")

    with pytest.raises(ValueError, match="TIMEOUT"):
        get_settings()


def test_health_stays_public_even_when_introspection_fails(
    settings: Settings, auth_headers: dict[str, str]
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("NestJS unreachable")

    response = _client_with(handler, settings).get("/api/v1/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
