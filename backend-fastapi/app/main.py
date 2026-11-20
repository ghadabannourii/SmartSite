"""SmartSite AI – service FastAPI autonome.

Ce service n'est PAS branché au frontend pour l'instant : il prépare le
raccordement futur des modules IA (prédictions, RAG, vision) et coexiste avec
le backend NestJS sans le modifier.
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import health, predictions, rag, vision


def create_app() -> FastAPI:
    application = FastAPI(
        title="SmartSite AI — FastAPI AI service",
        description="Service IA de démonstration : règles explicables, RAG lexical et vision simulée.",
        version=settings.version,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )
    for module in (health, predictions, rag, vision):
        application.include_router(module.router, prefix=settings.api_prefix)
    return application


app = create_app()
