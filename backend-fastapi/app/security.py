"""Validation du JWT NestJS côté FastAPI, sans dépendance supplémentaire.

Le contrat est celui de `backend/src/modules/auth/token.service.ts` :
HS256, `sub`, `jti`, `sid`, `role`, `type: "access"`, issuer/audience et `exp`.
La session (`sid`) est ensuite vérifiée auprès de l'endpoint interne NestJS
via l'introspecteur injecté par `create_app` (fail closed). Hors production,
l'introspecteur neutre garde le comportement historique des tests.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import time
from collections.abc import Callable
from typing import Any

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings
from app.permissions import has_permission
from app.session import SessionIntrospector

bearer_scheme = HTTPBearer(auto_error=False)
_INVALID_TOKEN = "Jeton d'accès invalide ou expiré."


def _unauthorized(
    message: str = _INVALID_TOKEN, *, code: str = "auth.invalid_token"
) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"code": code, "message": message, "errors": []},
        headers={"WWW-Authenticate": "Bearer"},
    )


def _decode_segment(segment: str) -> bytes:
    return base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4))


def _audience_matches(value: object, expected: str) -> bool:
    if isinstance(value, str):
        return hmac.compare_digest(value, expected)
    if isinstance(value, list):
        return any(isinstance(item, str) and hmac.compare_digest(item, expected) for item in value)
    return False


def verify_access_token(
    token: str,
    settings: Settings,
    *,
    now: float | None = None,
) -> dict[str, Any]:
    """Return the verified claims or raise a 401. Never leak the failing rule."""
    try:
        header_part, payload_part, signature_part = token.split(".")
        header = json.loads(_decode_segment(header_part))
        payload = json.loads(_decode_segment(payload_part))
        signature = _decode_segment(signature_part)
        signing_input = f"{header_part}.{payload_part}".encode("ascii")
    except (ValueError, UnicodeDecodeError, binascii.Error) as exc:
        raise _unauthorized() from exc

    if not isinstance(header, dict) or not isinstance(payload, dict):
        raise _unauthorized()
    if header.get("alg") != "HS256":
        raise _unauthorized()

    expected = hmac.new(
        settings.jwt_access_secret.encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()
    if not hmac.compare_digest(signature, expected):
        raise _unauthorized()

    current = time.time() if now is None else now
    expires = payload.get("exp")
    if isinstance(expires, bool) or not isinstance(expires, (int, float)) or current >= expires:
        raise _unauthorized()
    not_before = payload.get("nbf")
    if not_before is not None:
        if isinstance(not_before, bool) or not isinstance(not_before, (int, float)) or current < not_before:
            raise _unauthorized()

    subject = payload.get("sub")
    session_id = payload.get("sid")
    if not isinstance(subject, str) or not subject:
        raise _unauthorized()
    if not isinstance(session_id, str) or not session_id:
        raise _unauthorized()
    if payload.get("type") != "access":
        raise _unauthorized()
    if not hmac.compare_digest(str(payload.get("iss", "")), settings.jwt_issuer):
        raise _unauthorized()
    if not _audience_matches(payload.get("aud"), settings.jwt_audience):
        raise _unauthorized()

    return payload


def get_service_settings(request: Request) -> Settings:
    """Settings injected by `create_app`, so tests can use an isolated secret."""
    return request.app.state.settings


def get_session_introspector(request: Request) -> SessionIntrospector:
    """Introspector installed by `create_app` (noop when the check is disabled)."""
    return request.app.state.session_introspector


def require_access_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_service_settings),
    introspector: SessionIntrospector = Depends(get_session_introspector),
) -> dict[str, Any]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized("Authentification requise.", code="auth.required")
    claims = verify_access_token(credentials.credentials, settings)
    if not introspector.is_active(str(claims["sub"]), str(claims["sid"])):
        raise _unauthorized(
            "Session inactive ou révoquée.", code="auth.session_inactive"
        )
    return claims


def require_permission(
    code: str,
) -> Callable[[dict[str, Any]], dict[str, Any]]:
    """Factory for a route dependency enforcing a server-side permission.

    The role comes from the signed JWT, never from a client-supplied
    `permissions` claim. FastAPI caches `require_access_token`, so the session
    introspection still happens exactly once per request.
    """

    def dependency(
        claims: dict[str, Any] = Depends(require_access_token),
    ) -> dict[str, Any]:
        if not has_permission(claims.get("role"), code):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "auth.permission_denied",
                    "message": "Permission insuffisante pour cette ressource.",
                    "errors": [],
                },
            )
        return claims

    return dependency
