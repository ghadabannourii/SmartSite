"""Étape 4, lot 4 — limitation de débit et erreurs normalisées."""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.rate_limit import RateLimiter

VISION_PAYLOAD: dict[str, Any] = {
    "filename": "casque_chantier.png",
    "contentType": "image/png",
    "sizeBytes": 120_000,
    "analysisType": "helmet",
}


def test_rate_limiter_fixed_window_resets() -> None:
    limiter = RateLimiter()
    assert limiter.hit("session", limit=1, window_seconds=60, now=0.0) == (True, 0, 0)
    assert limiter.hit("session", limit=1, window_seconds=60, now=1.0)[0] is False
    assert limiter.hit("session", limit=1, window_seconds=60, now=60.0)[0] is True


def test_rate_limit_returns_429_with_headers_and_envelope(
    client: TestClient, auth_headers: dict[str, str], settings: Settings
) -> None:
    limited = TestClient(create_app(settings_override=replace(settings, rate_limit_requests=2)))
    for _ in range(2):
        assert limited.get("/api/v1/rag/stats", headers=auth_headers).status_code == 200

    response = limited.get("/api/v1/rag/stats", headers=auth_headers)
    assert response.status_code == 429, response.text
    assert response.headers["retry-after"].isdigit()
    assert response.headers["x-ratelimit-limit"] == "2"
    assert response.headers["x-ratelimit-remaining"] == "0"
    assert "x-ratelimit-reset" in response.headers

    body = response.json()
    assert body["success"] is False
    assert body["statusCode"] == 429
    assert body["code"] == "rate_limit.exceeded"
    assert body["path"] == "/api/v1/rag/stats"
    assert body["requestId"]
    assert response.headers["x-request-id"] == body["requestId"]
    assert body["errors"] == []


def test_rate_limit_is_scoped_to_the_authenticated_session(
    auth_headers: dict[str, str],
    make_token: Callable[..., str],
    settings: Settings,
) -> None:
    limited = TestClient(create_app(settings_override=replace(settings, rate_limit_requests=1)))
    other_headers = {
        "Authorization": f"Bearer {make_token({'sub': 'autre-utilisateur', 'sid': 'session-autre'})}"
    }

    assert limited.get("/api/v1/rag/stats", headers=auth_headers).status_code == 200
    assert limited.get("/api/v1/rag/stats", headers=auth_headers).status_code == 429
    assert limited.get("/api/v1/rag/stats", headers=other_headers).status_code == 200


def test_rate_limit_can_be_disabled(
    auth_headers: dict[str, str], settings: Settings
) -> None:
    disabled = TestClient(
        create_app(
            settings_override=replace(
                settings, rate_limit_enabled=False, rate_limit_requests=1
            )
        )
    )
    for _ in range(3):
        assert disabled.get("/api/v1/rag/stats", headers=auth_headers).status_code == 200


def test_health_is_not_rate_limited(
    auth_headers: dict[str, str], settings: Settings
) -> None:
    limited = TestClient(create_app(settings_override=replace(settings, rate_limit_requests=1)))
    assert limited.get("/api/v1/health").status_code == 200
    assert limited.get("/api/v1/health").status_code == 200
    assert limited.get("/api/v1/health").status_code == 200
    assert limited.get("/api/v1/rag/stats", headers=auth_headers).status_code == 200


def test_rate_limit_settings_are_configurable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_ENABLED", "false")
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_REQUESTS", "7")
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_WINDOW_SECONDS", "30")
    parsed = get_settings()
    assert parsed.rate_limit_enabled is False
    assert parsed.rate_limit_requests == 7
    assert parsed.rate_limit_window_seconds == 30


def test_error_envelope_for_missing_token(client: TestClient) -> None:
    response = client.get("/api/v1/rag/stats")
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    body = response.json()
    assert body["success"] is False
    assert body["statusCode"] == 401
    assert body["code"] == "auth.required"
    assert body["message"] == "Authentification requise."
    assert body["errors"] == []
    assert response.headers["x-request-id"] == body["requestId"]


def test_error_envelope_for_business_error(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = client.post(
        "/api/v1/vision/analyze",
        json={**VISION_PAYLOAD, "contentType": "application/pdf"},
        headers=auth_headers,
    )
    assert response.status_code == 400
    body = response.json()
    assert body["success"] is False
    assert body["code"] == "vision.invalid_request"
    assert "Format non pris en charge" in body["message"]
    assert body["errors"] == []


def test_error_envelope_for_missing_document(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = client.delete(
        f"/api/v1/rag/documents/doc_absent_{uuid4().hex}", headers=auth_headers
    )
    assert response.status_code == 404
    body = response.json()
    assert body["code"] == "rag.document_not_found"
    assert body["message"] == "Document introuvable."


def test_validation_envelope_lists_fields_without_echoing_input(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = client.post(
        "/api/v1/rag/search",
        json={"query": "béton fibré", "topK": "abc", "secret": "do-not-echo"},
        headers=auth_headers,
    )
    assert response.status_code == 422
    body = response.json()
    assert body["success"] is False
    assert body["code"] == "validation_error"
    fields = {error["field"] for error in body["errors"]}
    assert {"topK", "secret"} <= fields
    assert all("input" not in error and "ctx" not in error for error in body["errors"])
    assert "do-not-echo" not in response.text


def test_unknown_route_uses_the_same_envelope(client: TestClient) -> None:
    response = client.get("/api/v1/route-inexistante")
    assert response.status_code == 404
    body = response.json()
    assert body["success"] is False
    assert body["code"] == "not_found"
    assert body["path"] == "/api/v1/route-inexistante"
    assert body["requestId"]
