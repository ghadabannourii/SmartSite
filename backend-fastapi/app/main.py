"""SmartSite AI – service FastAPI autonome.

Ce service n'est PAS branché au frontend pour l'instant : il prépare le
raccordement futur des modules IA (prédictions, RAG, vision) et coexiste avec
le backend NestJS sans le modifier. Toutes les routes IA exigent désormais le
JWT d'accès NestJS ; seul `/health` reste public pour les sondes.
"""
from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, settings as default_settings
from app.routers import health, predictions, rag, vision
from app.security import require_access_token


def create_app(settings_override: Settings | None = None) -> FastAPI:
    resolved = settings_override or default_settings
    application = FastAPI(
        title="SmartSite AI — FastAPI AI service",
        description="Service IA de démonstration : règles explicables, RAG lexical et vision simulée.",
        version=resolved.version,
    )
    application.state.settings = resolved
    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(resolved.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    application.include_router(health.router, prefix=resolved.api_prefix)
    for module in (predictions, rag, vision):
        application.include_router(
            module.router,
            prefix=resolved.api_prefix,
            dependencies=[Depends(require_access_token)],
        )
    return application


app = create_app()
