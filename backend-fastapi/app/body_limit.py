"""Limite brute du corps HTTP, avant tout parsing Pydantic.

Le `Content-Length` est rejeté immédiatement quand il est trop grand. Pour les
corps chunkés (sans `Content-Length`), le flux ASGI est compté sans être mis en
mémoire : dès que le seuil est dépassé, la requête est interrompue avec la même
enveloppe 413 que les autres erreurs.
"""
from __future__ import annotations

from typing import Any, Awaitable, Callable

from starlette.requests import Request

from app.errors import body_too_large_response

ASGIApp = Callable[[dict[str, Any], Callable[[], Awaitable[dict[str, Any]]], Callable[[dict[str, Any]], Awaitable[None]]], Awaitable[None]]


class _BodyTooLarge(Exception):
    pass


class BodyLimitMiddleware:
    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(
        self,
        scope: dict[str, Any],
        receive: Callable[[], Awaitable[dict[str, Any]]],
        send: Callable[[dict[str, Any]], Awaitable[None]],
    ) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        request = Request(scope)
        declared = request.headers.get("content-length")
        if declared and declared.isdigit() and int(declared) > self.max_bytes:
            await body_too_large_response(request)(scope, receive, send)
            return

        consumed = 0
        response_started = False

        async def limited_receive() -> dict[str, Any]:
            nonlocal consumed
            message = await receive()
            if message.get("type") == "http.request":
                consumed += len(message.get("body", b""))
                if consumed > self.max_bytes:
                    raise _BodyTooLarge
            return message

        async def tracking_send(message: dict[str, Any]) -> None:
            nonlocal response_started
            if message.get("type") == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except _BodyTooLarge:
            # Once headers are out we cannot replace the response; the client
            # simply gets an aborted body instead of a misleading success.
            if not response_started:
                await body_too_large_response(request)(scope, receive, send)
