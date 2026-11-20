"""Enveloppe d'erreurs commune, alignée sur le contrat NestJS.

Toutes les réponses d'erreur ont la forme
`{ success, statusCode, code, message, errors, requestId, path, timestamp }`.
Les détails techniques bruts (valeurs reçues, stack, secret) ne sont jamais
renvoyés : `RequestValidationError` est réduit à des références de champ.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

_CODES: dict[int, str] = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    413: "request.body_too_large",
    422: "validation_error",
    429: "rate_limited",
    500: "internal_error",
}
_MESSAGES: dict[int, str] = {
    400: "Requête invalide.",
    401: "Authentification requise.",
    403: "Accès refusé.",
    404: "Ressource introuvable.",
    405: "Méthode non autorisée.",
    409: "Conflit de ressource.",
    413: "Corps de requête trop volumineux.",
    422: "Données de requête invalides.",
    429: "Trop de requêtes.",
    500: "Erreur interne du service.",
}


def _envelope(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    errors: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    return {
        "success": False,
        "statusCode": status_code,
        "code": code,
        "message": message,
        "errors": errors or [],
        "requestId": str(uuid4()),
        "path": request.url.path,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def _json_error(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    errors: list[dict[str, Any]] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body = _envelope(request, status_code, code, message, errors)
    response_headers = dict(headers or {})
    response_headers["X-Request-Id"] = str(body["requestId"])
    return JSONResponse(status_code=status_code, content=body, headers=response_headers)


def body_too_large_response(request: Request) -> JSONResponse:
    """413 avec l'enveloppe commune, utilisée par le middleware ASGI."""
    return _json_error(request, 413, _CODES[413], _MESSAGES[413])


async def http_exception_handler(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    detail = exc.detail
    if isinstance(detail, dict):
        code = str(detail.get("code") or _CODES.get(exc.status_code, "error"))
        message = str(detail.get("message") or _MESSAGES.get(exc.status_code, "Erreur."))
        raw_errors = detail.get("errors")
        errors = raw_errors if isinstance(raw_errors, list) else []
    else:
        code = _CODES.get(exc.status_code, "error")
        message = str(detail) if detail else _MESSAGES.get(exc.status_code, "Erreur.")
        errors = []
    return _json_error(
        request, exc.status_code, code, message, errors, dict(exc.headers or {})
    )


async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    errors: list[dict[str, Any]] = []
    for item in exc.errors():
        location = [
            str(part)
            for part in item.get("loc", ())
            if part not in {"body", "query", "path"}
        ]
        errors.append({
            "field": ".".join(location) or "body",
            "message": str(item.get("msg", "Donnée invalide.")),
            "type": str(item.get("type", "validation_error")),
        })
    return _json_error(
        request,
        422,
        "validation_error",
        _MESSAGES[422],
        errors,
    )


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Masque les erreurs inattendues ; aucun détail n'est journalisé ni renvoyé."""
    return _json_error(request, 500, "internal_error", _MESSAGES[500])


def install_exception_handlers(application: FastAPI) -> None:
    application.add_exception_handler(StarletteHTTPException, http_exception_handler)
    application.add_exception_handler(RequestValidationError, validation_exception_handler)
    application.add_exception_handler(Exception, unhandled_exception_handler)
