"""SmartSite AI – service FastAPI autonome.

Ce service n'est PAS branché au frontend pour l'instant : il prépare le
raccordement futur des modules IA (prédictions, RAG, vision) et coexiste avec
le backend NestJS sans le modifier. Toutes les routes IA exigent désormais le
JWT d'accès NestJS et sont limitées par session ; seul `/health` reste public.
"""
from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from app.body_limit import BodyLimitMiddleware
from app.config import Settings, settings as default_settings
from app.errors import install_exception_handlers
from app.rate_limit import (
    RateLimiter,
    RateLimitStore,
    SqliteRateLimitStore,
    rate_limit_dependency,
)
from app.routers import health, predictions, rag, vision
from app.security import require_access_token
from app.session import (
    HttpSessionIntrospector,
    NoopSessionIntrospector,
    SessionIntrospector,
)


def _build_introspector(resolved: Settings) -> SessionIntrospector:
    if not resolved.session_introspection_enabled:
        return NoopSessionIntrospector()
    return HttpSessionIntrospector(
        url=resolved.session_introspection_url,
        token=resolved.session_introspection_token,
        timeout_seconds=resolved.session_introspection_timeout_seconds,
    )


def _build_rate_limiter(resolved: Settings) -> RateLimitStore:
    if resolved.rate_limit_store == "sqlite":
        return SqliteRateLimitStore(resolved.rate_limit_sqlite_path)
    return RateLimiter()


def create_app(
    settings_override: Settings | None = None,
    session_introspector: SessionIntrospector | None = None,
    rate_limiter: RateLimitStore | None = None,
) -> FastAPI:
    resolved = settings_override or default_settings
    docs_url = "/docs" if resolved.enable_docs else None
    application = FastAPI(
        title="SmartSite AI — FastAPI AI service",
        description="Service IA de démonstration : règles explicables, RAG lexical et vision simulée.",
        version=resolved.version,
        docs_url=docs_url,
        redoc_url="/redoc" if resolved.enable_docs else None,
        openapi_url="/openapi.json" if resolved.enable_docs else None,
    )
    application.state.settings = resolved
    application.state.rate_limiter = rate_limiter or _build_rate_limiter(resolved)
    application.state.session_introspector = (
        session_introspector or _build_introspector(resolved)
    )
    install_exception_handlers(application)
    # Added first so the 413 still crosses CORS handling on its way out.
    application.add_middleware(
        BodyLimitMiddleware,
        max_bytes=resolved.max_request_body_bytes,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(resolved.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    # Added last so the host check runs before CORS handling.
    application.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=list(resolved.allowed_hosts),
    )

    application.include_router(health.router, prefix=resolved.api_prefix)
    for module in (predictions, rag, vision):
        application.include_router(
            module.router,
            prefix=resolved.api_prefix,
            dependencies=[Depends(require_access_token), Depends(rate_limit_dependency)],
        )
    return application


app = create_app()
