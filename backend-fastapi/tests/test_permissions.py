"""RBAC serveur FastAPI : le rôle signé commande l'accès, pas le client."""
from __future__ import annotations

from collections.abc import Callable
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

READ_ROUTES: tuple[tuple[str, str], ...] = (
    ("get", "/api/v1/rag/documents"),
    ("get", "/api/v1/rag/history"),
    ("get", "/api/v1/rag/stats"),
    ("get", "/api/v1/vision/analysis-types"),
)
USE_ROUTES = ("predictions", "rag_create", "rag_search", "rag_delete", "vision")

FULL_ROLES = ("SUPER_ADMIN", "DIRECTOR", "PROJECT_MANAGER")
READ_ONLY_ROLES = ("QHSE_MANAGER",)
NO_AI_ROLES = ("SITE_MANAGER", "PROCUREMENT_MANAGER", "CLIENT", "UNKNOWN_ROLE")

PROJECT = {
    "id": "p-rbac",
    "name": "Chantier RBAC",
    "progress": 30,
    "plannedProgress": 75,
    "budget": 1_000_000,
    "spent": 650_000,
    "openIncidents": 2,
    "dueInDays": 10,
}
VISION = {
    "filename": "casque.png",
    "contentType": "image/png",
    "sizeBytes": 1000,
    "analysisType": "helmet",
}


def _token_headers(make_token: Callable[..., str], role: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {make_token({'role': role})}"}


def _call_use_route(
    client: TestClient,
    headers: dict[str, str],
    route: str,
) -> Any:
    """Each case is self-contained, because the RAG engine is a module singleton."""
    if route == "predictions":
        return client.post(
            "/api/v1/predictions/recompute", json={"projects": [PROJECT]}, headers=headers
        )
    if route == "rag_create":
        return client.post(
            "/api/v1/rag/documents",
            json={
                "id": f"rbac_{uuid4().hex}",
                "title": "Doc RBAC",
                "category": "planning",
                "content": "Contenu de test pour le contrôle des permissions.",
            },
            headers=headers,
        )
    if route == "rag_search":
        return client.post(
            "/api/v1/rag/search", json={"query": "béton fibré", "topK": 2}, headers=headers
        )
    if route == "rag_delete":
        document_id = f"rbac_{uuid4().hex}"
        client.post(
            "/api/v1/rag/documents",
            json={
                "id": document_id,
                "title": "Doc à supprimer",
                "category": "planning",
                "content": "Document créé puis supprimé dans le même test.",
            },
            headers=headers,
        )
        return client.delete(f"/api/v1/rag/documents/{document_id}", headers=headers)
    return client.post("/api/v1/vision/analyze", json=VISION, headers=headers)


def _assert_forbidden(response: Any, role: str, path: str) -> None:
    assert response.status_code == 403, (role, path, response.text)
    body = response.json()
    assert body["code"] == "auth.permission_denied"
    assert body["statusCode"] == 403
    assert body["success"] is False


@pytest.mark.parametrize("role", FULL_ROLES)
@pytest.mark.parametrize(("method", "path"), READ_ROUTES)
def test_full_ai_roles_can_read(
    client: TestClient,
    make_token: Callable[..., str],
    role: str,
    method: str,
    path: str,
) -> None:
    response = getattr(client, method)(path, headers=_token_headers(make_token, role))
    assert response.status_code == 200, (role, path, response.text)


@pytest.mark.parametrize("role", FULL_ROLES)
@pytest.mark.parametrize("route", USE_ROUTES)
def test_full_ai_roles_can_infer_and_mutate(
    client: TestClient,
    make_token: Callable[..., str],
    role: str,
    route: str,
) -> None:
    response = _call_use_route(client, _token_headers(make_token, role), route)
    assert response.status_code in {200, 201, 204}, (role, route, response.text)


@pytest.mark.parametrize("role", READ_ONLY_ROLES)
@pytest.mark.parametrize(("method", "path"), READ_ROUTES)
def test_read_only_ai_role_can_read(
    client: TestClient,
    make_token: Callable[..., str],
    role: str,
    method: str,
    path: str,
) -> None:
    response = getattr(client, method)(path, headers=_token_headers(make_token, role))
    assert response.status_code == 200, (role, path, response.text)


@pytest.mark.parametrize("role", READ_ONLY_ROLES + NO_AI_ROLES)
@pytest.mark.parametrize("route", USE_ROUTES)
def test_only_ai_use_roles_can_mutate_or_infer(
    client: TestClient,
    make_token: Callable[..., str],
    role: str,
    route: str,
) -> None:
    response = _call_use_route(client, _token_headers(make_token, role), route)
    _assert_forbidden(response, role, route)


@pytest.mark.parametrize("role", NO_AI_ROLES)
@pytest.mark.parametrize(("method", "path"), READ_ROUTES)
def test_roles_without_ai_permission_cannot_read(
    client: TestClient,
    make_token: Callable[..., str],
    role: str,
    method: str,
    path: str,
) -> None:
    response = getattr(client, method)(path, headers=_token_headers(make_token, role))
    _assert_forbidden(response, role, path)


def test_client_supplied_permissions_claim_is_ignored(
    client: TestClient, make_token: Callable[..., str]
) -> None:
    token = make_token({
        "role": "CLIENT",
        "permissions": ["ai.read", "ai.use", "users.delete"],
        "isAdmin": True,
    })
    response = client.get("/api/v1/rag/stats", headers={"Authorization": f"Bearer {token}"})
    _assert_forbidden(response, "CLIENT", "stats")


def test_missing_role_is_denied(client: TestClient, make_token: Callable[..., str]) -> None:
    token = make_token({"role": None})
    response = client.get("/api/v1/rag/stats", headers={"Authorization": f"Bearer {token}"})
    _assert_forbidden(response, "no-role", "stats")


def test_authentication_is_checked_before_permission(
    settings: Any, make_token: Callable[..., str]
) -> None:
    """A revoked session must return 401 even when the role would be allowed."""
    import httpx

    from app.main import create_app
    from app.session import HttpSessionIntrospector

    introspector = HttpSessionIntrospector(
        "http://nestjs:3000/api/v1/auth/internal/session",
        "internal-token",
        1.0,
        transport=httpx.MockTransport(
            lambda request: httpx.Response(200, json={"data": {"active": False}})
        ),
    )
    client = TestClient(
        create_app(settings_override=settings, session_introspector=introspector)
    )
    token = make_token({"role": "SUPER_ADMIN"})
    response = client.get("/api/v1/rag/stats", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401, response.text
    assert response.json()["code"] == "auth.session_inactive"
