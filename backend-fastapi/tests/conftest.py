"""Shared HTTP clients and an independent HS256 token signer for tests."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

TEST_SECRET = "test-access-secret-at-least-32-chars!!"


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def sign_token(
    claims: dict[str, Any],
    secret: str,
    *,
    header: dict[str, str] | None = None,
    signature: bytes | None = None,
) -> str:
    """Sign claims independently of app.security so a shared bug cannot hide."""
    header_part = _b64(
        json.dumps(header or {"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode()
    )
    payload_part = _b64(json.dumps(claims, separators=(",", ":")).encode())
    signing_input = f"{header_part}.{payload_part}"
    raw_signature = signature
    if raw_signature is None:
        raw_signature = hmac.new(
            secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256
        ).digest()
    return f"{signing_input}.{_b64(raw_signature)}"


def access_claims(**overrides: Any) -> dict[str, Any]:
    issued = int(time.time())
    claims: dict[str, Any] = {
        "sub": "65f0c3a2b9d4e8f1a2b3c4d9",
        "jti": "11111111-2222-3333-4444-555555555555",
        "sid": "session-test-1",
        "role": "PROJECT_MANAGER",
        "type": "access",
        "iss": "smartsite-ai",
        "aud": "smartsite-web",
        "iat": issued,
        "exp": issued + 300,
    }
    claims.update(overrides)
    return claims


@pytest.fixture()
def settings() -> Settings:
    return Settings(jwt_access_secret=TEST_SECRET)


@pytest.fixture()
def client(settings: Settings) -> TestClient:
    return TestClient(create_app(settings_override=settings))


@pytest.fixture()
def make_token(settings: Settings) -> Callable[..., str]:
    def build(
        overrides: dict[str, Any] | None = None,
        *,
        header: dict[str, str] | None = None,
        secret: str | None = None,
        signature: bytes | None = None,
    ) -> str:
        claims = access_claims()
        if overrides:
            claims.update(overrides)
        return sign_token(
            claims,
            secret or settings.jwt_access_secret,
            header=header,
            signature=signature,
        )

    return build


@pytest.fixture()
def auth_headers(make_token: Callable[..., str]) -> dict[str, str]:
    return {"Authorization": f"Bearer {make_token()}"}
