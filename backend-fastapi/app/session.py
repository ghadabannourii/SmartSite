"""Vérification de la session NestJS référencée par le `sid` du JWT.

FastAPI ne parle pas à MongoDB : il demande à NestJS si la session est toujours
active via `POST /auth/internal/session`, protégé par un secret partagé hors
navigateur. Toute anomalie (timeout, statut inattendu, réponse mal formée)
refuse le jeton : **fail closed**. Quand l'introspection est désactivée, un
implémentation neutre conserve le comportement des tests et du développement.
"""
from __future__ import annotations

from typing import Any, Protocol

import httpx


class SessionIntrospector(Protocol):
    """Contrat minimal consommé par la dépendance d'authentification."""

    def is_active(self, user_id: str, session_id: str) -> bool: ...


class NoopSessionIntrospector:
    """Utilisé hors production : ne bloque aucune session."""

    def is_active(self, user_id: str, session_id: str) -> bool:
        return True


class HttpSessionIntrospector:
    """Client interne qui interroge NestJS ; refuse tout échec d'introspection."""

    def __init__(
        self,
        url: str,
        token: str,
        timeout_seconds: float,
        *,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._url = url
        self._token = token
        self._client = httpx.Client(
            timeout=timeout_seconds,
            transport=transport,
        )

    def is_active(self, user_id: str, session_id: str) -> bool:
        try:
            response = self._client.post(
                self._url,
                json={"userId": user_id, "sessionId": session_id},
                headers={"X-Internal-Service-Token": self._token},
            )
        except Exception:
            # Un réseau indisponible ne doit jamais se transformer en accès.
            return False

        if response.status_code != 200:
            return False
        try:
            body: Any = response.json()
        except ValueError:
            return False
        if not isinstance(body, dict):
            return False
        data = body.get("data")
        if not isinstance(data, dict):
            return False
        return data.get("active") is True
