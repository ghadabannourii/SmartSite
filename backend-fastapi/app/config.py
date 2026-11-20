"""Configuration centralisée du service FastAPI.

Aucun secret n'est lu depuis le navigateur : ce service est côté serveur et
sera protégé par le JWT NestJS lors de l'intégration future.
"""
from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    cors_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )
    max_upload_bytes: int = 5 * 1024 * 1024
    rag_chunk_size: int = 420
    rag_chunk_overlap: int = 60
    api_prefix: str = "/api/v1"
    version: str = "0.1.0"
    mode: str = "simulation-locale"


def get_settings() -> Settings:
    origins = os.getenv("SMARTSITE_CORS_ORIGINS", "").strip()
    defaults = Settings()
    return Settings(
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()) or defaults.cors_origins,
        max_upload_bytes=int(os.getenv("SMARTSITE_MAX_UPLOAD_BYTES", str(defaults.max_upload_bytes))),
        rag_chunk_size=int(os.getenv("SMARTSITE_RAG_CHUNK_SIZE", str(defaults.rag_chunk_size))),
        rag_chunk_overlap=int(os.getenv("SMARTSITE_RAG_CHUNK_OVERLAP", str(defaults.rag_chunk_overlap))),
    )


settings = get_settings()
