"""Step 4, lot 1 — the FastAPI service must not be anonymously usable."""
from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app

PROJECT = {
    "id": "p1",
    "name": "Medina Mall",
    "progress": 30,
    "plannedProgress": 75,
    "budget": 1_000_000,
    "spent": 650_000,
    "openIncidents": 2,
    "dueInDays": 10,
}
MATERIAL = {
    "id": "m1",
    "name": "Ciment 42.5",
    "currentStock": 100,
    "reservedStock": 80,
    "minimumStock": 50,
    "consumption30d": 60,
    "leadTimeDays": 12,
    "supplierReliability": 0.9,
}
RAG_DOC = {
    "title": "Plan de reprise du chantier",
    "category": "planning",
    "content": "La dalle du niveau six est reprise par sciage puis béton fibré. Le calendrier est validé.",
}
VISION = {
    "filename": "casque_chantier.png",
    "contentType": "image/png",
    "sizeBytes": 120_000,
    "analysisType": "helmet",
}
DELETE_DOC_ID = f"doc_secure_delete_{uuid4().hex}"
CREATE_DOC_ID = f"doc_secure_create_{uuid4().hex}"

# method, path, JSON body, expected status with a valid NestJS access token
PROTECTED_ROUTES: tuple[tuple[str, str, dict[str, Any] | None, int], ...] = (
    ("post", "/api/v1/predictions/recompute", {"projects": [PROJECT], "materials": [MATERIAL]}, 200),
    ("get", "/api/v1/rag/documents", None, 200),
    ("post", "/api/v1/rag/documents", {**RAG_DOC, "id": CREATE_DOC_ID}, 201),
    ("post", "/api/v1/rag/search", {"query": "béton fibré dalle", "topK": 3}, 200),
    ("get", "/api/v1/rag/history", None, 200),
    ("get", "/api/v1/rag/stats", None, 200),
    ("delete", f"/api/v1/rag/documents/{DELETE_DOC_ID}", None, 204),
    ("post", "/api/v1/vision/analyze", VISION, 200),
    ("get", "/api/v1/vision/analysis-types", None, 200),
)


def _call(
    client: TestClient,
    method: str,
    path: str,
    payload: dict[str, Any] | None,
    headers: dict[str, str] | None = None,
):
    kwargs: dict[str, Any] = {}
    if payload is not None:
        kwargs["json"] = payload
    if headers is not None:
        kwargs["headers"] = headers
    return getattr(client, method)(path, **kwargs)


@pytest.mark.parametrize(("method", "path", "payload", "expected"), PROTECTED_ROUTES)
def test_protected_routes_reject_missing_jwt(
    client: TestClient, method: str, path: str, payload: dict[str, Any] | None, expected: int
) -> None:
    response = _call(client, method, path, payload)
    assert response.status_code == 401, response.text
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(("method", "path", "payload", "expected"), PROTECTED_ROUTES)
def test_protected_routes_accept_valid_jwt(
    client: TestClient,
    auth_headers: dict[str, str],
    method: str,
    path: str,
    payload: dict[str, Any] | None,
    expected: int,
) -> None:
    if method == "delete":
        created = client.post(
            "/api/v1/rag/documents", json={**RAG_DOC, "id": DELETE_DOC_ID}, headers=auth_headers
        )
        assert created.status_code == 201, created.text

    response = _call(client, method, path, payload, auth_headers)
    assert response.status_code == expected, response.text


@pytest.mark.parametrize(
    "kind",
    (
        "expired",
        "wrong_secret",
        "wrong_issuer",
        "wrong_audience",
        "refresh_token",
        "missing_sid",
        "alg_none",
        "tampered",
        "malformed",
    ),
)
def test_invalid_tokens_are_rejected(
    client: TestClient, make_token: Callable[..., str], kind: str
) -> None:
    if kind == "expired":
        token = make_token({"exp": int(time.time()) - 10})
    elif kind == "wrong_secret":
        token = make_token(secret="another-test-secret-at-least-32-chars!!")
    elif kind == "wrong_issuer":
        token = make_token({"iss": "evil-issuer"})
    elif kind == "wrong_audience":
        token = make_token({"aud": "other-web"})
    elif kind == "refresh_token":
        token = make_token({"type": "refresh"})
    elif kind == "missing_sid":
        token = make_token({"sid": ""})
    elif kind == "alg_none":
        token = make_token(header={"alg": "none", "typ": "JWT"}, signature=b"")
    elif kind == "tampered":
        parts = make_token().split(".")
        parts[1] = parts[1][:-1] + ("A" if parts[1][-1] != "A" else "B")
        token = ".".join(parts)
    else:
        token = "not-a-jwt"

    response = client.get("/api/v1/rag/stats", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401, response.text


def test_audience_list_is_accepted(client: TestClient, make_token: Callable[..., str]) -> None:
    token = make_token({"aud": ["smartsite-web"]})
    response = client.get("/api/v1/rag/stats", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200, response.text


def test_health_remains_public(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_production_without_secret_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_ENVIRONMENT", "production")
    monkeypatch.delenv("JWT_ACCESS_SECRET", raising=False)
    with pytest.raises(ValueError, match="JWT_ACCESS_SECRET"):
        get_settings()


def test_production_with_short_secret_fails(
    monkeypatch: pytest.MonkeyPatch, settings: Settings
) -> None:
    monkeypatch.setenv("SMARTSITE_ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_ACCESS_SECRET", "too-short")
    assert settings.jwt_access_secret  # fixture stays isolated from the env
    with pytest.raises(ValueError, match="32"):
        get_settings()


def test_production_rejects_wildcard_cors(
    monkeypatch: pytest.MonkeyPatch, settings: Settings
) -> None:
    monkeypatch.setenv("SMARTSITE_ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_ACCESS_SECRET", settings.jwt_access_secret)
    monkeypatch.setenv("SMARTSITE_CORS_ORIGINS", "*")
    with pytest.raises(ValueError, match="CORS"):
        get_settings()


def test_malformed_upload_limit_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_MAX_UPLOAD_BYTES", "many")
    with pytest.raises(ValueError, match="SMARTSITE_MAX_UPLOAD_BYTES"):
        get_settings()


def test_docs_and_openapi_are_disabled_by_default(client: TestClient) -> None:
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404, path


def test_docs_can_be_enabled_explicitly_in_development(settings: Settings) -> None:
    docs_client = TestClient(create_app(settings_override=replace(settings, enable_docs=True)))
    assert docs_client.get("/docs").status_code == 200
    assert docs_client.get("/openapi.json").status_code == 200


def test_unknown_host_is_rejected(client: TestClient, settings: Settings) -> None:
    hostile = TestClient(create_app(settings_override=settings), base_url="http://evil.example")
    response = hostile.get("/api/v1/health")
    assert response.status_code == 400


def test_cors_preflight_allows_only_required_headers(client: TestClient) -> None:
    response = client.options(
        "/api/v1/rag/stats",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert response.status_code == 200, response.text
    allowed = {
        value.strip().lower()
        for value in response.headers["access-control-allow-headers"].split(",")
    }
    assert {"authorization", "content-type"} <= allowed
    assert "*" not in allowed

    custom = client.options(
        "/api/v1/rag/stats",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "x-debug",
        },
    )
    assert custom.status_code == 400

    unknown = client.options(
        "/api/v1/rag/stats",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert unknown.status_code == 400


def test_production_never_enables_docs(
    monkeypatch: pytest.MonkeyPatch, settings: Settings, tmp_path: Path
) -> None:
    monkeypatch.setenv("SMARTSITE_ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_ACCESS_SECRET", settings.jwt_access_secret)
    monkeypatch.setenv("SMARTSITE_ENABLE_DOCS", "true")
    # Production also requires the internal session-introspection channel.
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_URL", "http://nestjs:3000/api/v1/auth/internal/session")
    monkeypatch.setenv("SMARTSITE_SESSION_INTROSPECTION_TOKEN", "internal-service-token")
    # Production also forces the shared rate-limit store.
    monkeypatch.setenv("SMARTSITE_RATE_LIMIT_SQLITE_PATH", str(tmp_path / "rate-limit.sqlite3"))
    resolved = get_settings()
    assert resolved.enable_docs is False
    assert resolved.rate_limit_store == "sqlite"


def test_allowed_hosts_are_configurable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_ALLOWED_HOSTS", "ai.smartsite.tn, 10.0.0.5")
    assert get_settings().allowed_hosts == ("ai.smartsite.tn", "10.0.0.5")


# ── Étape 4, lot 3 : entrées strictes et bornées ──────────────────────────────

@pytest.mark.parametrize(
    ("path", "payload"),
    (
        ("/api/v1/predictions/recompute", {"projects": [PROJECT], "unexpected": True}),
        ("/api/v1/rag/documents", {**RAG_DOC, "unexpected": True}),
        ("/api/v1/rag/search", {"query": "béton fibré", "unexpected": True}),
        ("/api/v1/vision/analyze", {**VISION, "unexpected": True}),
    ),
)
def test_request_bodies_reject_unknown_fields(
    client: TestClient,
    auth_headers: dict[str, str],
    path: str,
    payload: dict[str, Any],
) -> None:
    response = client.post(path, json=payload, headers=auth_headers)
    assert response.status_code == 422, response.text


def test_prediction_lists_are_bounded(
    client: TestClient, auth_headers: dict[str, str], settings: Settings
) -> None:
    too_many_projects = {
        "projects": [dict(PROJECT) for _ in range(settings.max_prediction_projects + 1)]
    }
    response = client.post(
        "/api/v1/predictions/recompute", json=too_many_projects, headers=auth_headers
    )
    assert response.status_code == 422, response.text

    too_many_materials = {
        "projects": [PROJECT],
        "materials": [dict(MATERIAL) for _ in range(settings.max_prediction_materials + 1)],
    }
    response = client.post(
        "/api/v1/predictions/recompute", json=too_many_materials, headers=auth_headers
    )
    assert response.status_code == 422, response.text


def test_rag_document_content_is_bounded(
    client: TestClient, auth_headers: dict[str, str], settings: Settings
) -> None:
    payload = {**RAG_DOC, "content": "x" * (settings.rag_max_content_chars + 1)}
    response = client.post("/api/v1/rag/documents", json=payload, headers=auth_headers)
    assert response.status_code == 422, response.text


@pytest.mark.parametrize(
    ("path", "payload"),
    (
        ("/api/v1/predictions/recompute", {"projects": [{**PROJECT, "progress": 101}]}),
        ("/api/v1/predictions/recompute", {"projects": [{**PROJECT, "budget": 0}]}),
        ("/api/v1/predictions/recompute", {"projects": [{**PROJECT, "id": ""}]}),
        ("/api/v1/rag/search", {"query": "a"}),
        ("/api/v1/rag/search", {"query": "béton fibré", "topK": 0}),
        ("/api/v1/rag/documents", {**RAG_DOC, "title": ""}),
        ("/api/v1/vision/analyze", {**VISION, "sizeBytes": 0}),
        ("/api/v1/vision/analyze", {**VISION, "analysisType": "unknown"}),
    ),
)
def test_malformed_values_are_rejected(
    client: TestClient,
    auth_headers: dict[str, str],
    path: str,
    payload: dict[str, Any],
) -> None:
    response = client.post(path, json=payload, headers=auth_headers)
    assert response.status_code == 422, response.text


def test_invalid_rag_limit_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMARTSITE_RAG_MAX_DOCUMENTS", "0")
    with pytest.raises(ValueError, match="SMARTSITE_RAG_MAX_DOCUMENTS"):
        get_settings()
