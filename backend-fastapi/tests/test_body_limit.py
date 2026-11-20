"""Limite brute du corps HTTP (#H1)."""
from __future__ import annotations

import asyncio
import json
from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.body_limit import BodyLimitMiddleware
from app.config import Settings
from app.main import create_app


@pytest.fixture()
def limited_client(settings: Settings) -> TestClient:
    return TestClient(create_app(settings_override=replace(settings, max_request_body_bytes=1024)))


def _scope() -> dict[str, Any]:
    return {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/upload",
        "raw_path": b"/upload",
        "query_string": b"",
        "headers": [],
        "client": ("127.0.0.1", 1234),
        "server": ("testserver", 80),
    }


def test_content_length_above_limit_returns_common_413(
    limited_client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = limited_client.post(
        "/api/v1/rag/search",
        content=b"x" * 1025,
        headers={
            **auth_headers,
            "Content-Type": "application/json",
            "Origin": "http://localhost:5173",
        },
    )

    assert response.status_code == 413
    body = response.json()
    assert body["success"] is False
    assert body["statusCode"] == 413
    assert body["code"] == "request.body_too_large"
    assert body["path"] == "/api/v1/rag/search"
    assert body["requestId"]
    # The 413 still crosses the CORS middleware added outside the limiter.
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_valid_body_below_limit_is_unchanged(
    limited_client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = limited_client.post(
        "/api/v1/rag/search",
        content=json.dumps({"query": "réception", "topK": 3}),
        headers={**auth_headers, "Content-Type": "application/json"},
    )

    assert response.status_code == 200
    assert response.json()["query"] == "réception"


def test_chunked_body_without_content_length_is_stopped_at_the_limit() -> None:
    async def scenario() -> list[dict[str, Any]]:
        sent: list[dict[str, Any]] = []

        async def inner_app(scope: dict[str, Any], receive: Any, send: Any) -> None:
            while True:
                message = await receive()
                if not message.get("more_body"):
                    break

        messages = iter([
            {"type": "http.request", "body": b"1234", "more_body": True},
            {"type": "http.request", "body": b"5678", "more_body": True},
        ])

        async def receive() -> dict[str, Any]:
            return next(messages)

        async def send(message: dict[str, Any]) -> None:
            sent.append(message)

        middleware = BodyLimitMiddleware(inner_app, max_bytes=6)
        await middleware(_scope(), receive, send)
        return sent

    sent = asyncio.run(scenario())

    assert sent and sent[0]["type"] == "http.response.start"
    assert sent[0]["status"] == 413
