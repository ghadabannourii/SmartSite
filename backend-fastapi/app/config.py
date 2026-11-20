"""Configuration centralisée du service FastAPI.

Aucun secret n'est lu depuis le navigateur : ce service est côté serveur et
valide le JWT émis par NestJS. Les deux services partagent donc
`JWT_ACCESS_SECRET`, `JWT_ISSUER` et `JWT_AUDIENCE`.
"""
from __future__ import annotations

import os
import secrets
from dataclasses import dataclass


def _positive_int(name: str, default: int, *, minimum: int = 1) -> int:
    """Parse an integer env var without crashing the import on a typo."""
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} doit être un entier valide.") from exc
    if value < minimum:
        raise ValueError(f"{name} doit être supérieur ou égal à {minimum}.")
    return value


def _bool_env(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    value = raw.strip().lower()
    if value in {"1", "true", "yes", "on"}:
        return True
    if value in {"0", "false", "no", "off"}:
        return False
    return default


def _positive_float(name: str, default: float, *, minimum: float = 0.0) -> float:
    """Parse a float env var without crashing the import on a typo."""
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        value = float(raw)
    except ValueError as exc:
        raise ValueError(f"{name} doit être un nombre valide.") from exc
    if value <= minimum:
        raise ValueError(f"{name} doit être supérieur à {minimum}.")
    return value


@dataclass(frozen=True)
class Settings:
    cors_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )
    allowed_hosts: tuple[str, ...] = ("localhost", "127.0.0.1", "testserver")
    enable_docs: bool = False
    max_upload_bytes: int = 5 * 1024 * 1024
    max_request_body_bytes: int = 8 * 1024 * 1024
    max_prediction_projects: int = 200
    max_prediction_materials: int = 200
    rag_chunk_size: int = 420
    rag_chunk_overlap: int = 60
    rag_max_documents: int = 200
    rag_max_content_chars: int = 20_000
    rag_max_chunks_per_document: int = 64
    rag_max_history: int = 100
    rate_limit_enabled: bool = True
    rate_limit_requests: int = 60
    rate_limit_window_seconds: int = 60
    # "memory" is per worker; "sqlite" shares the counters across processes
    # on the same host (a shared volume). Production defaults to sqlite.
    rate_limit_store: str = "memory"
    rate_limit_sqlite_path: str = ""
    api_prefix: str = "/api/v1"
    version: str = "0.1.0"
    mode: str = "simulation-locale"
    environment: str = "development"
    jwt_access_secret: str = ""
    jwt_issuer: str = "smartsite-ai"
    jwt_audience: str = "smartsite-web"
    # Session (`sid`) introspection against the internal NestJS endpoint.
    # Enabled by default in production so a revoked session cannot keep using a
    # still-valid access token; opt-in for local/dev deployments.
    session_introspection_enabled: bool = False
    session_introspection_url: str = ""
    session_introspection_token: str = ""
    session_introspection_timeout_seconds: float = 2.0
    # Development-only: a random secret keeps the service fail-closed even when
    # the operator forgot JWT_ACCESS_SECRET, but NestJS tokens won't validate.
    ephemeral_secret: bool = False


def get_settings() -> Settings:
    defaults = Settings()
    environment = os.getenv("SMARTSITE_ENVIRONMENT", defaults.environment).strip() or defaults.environment
    production = environment.lower() in {"production", "prod"}

    origins_raw = os.getenv("SMARTSITE_CORS_ORIGINS", "").strip()
    origins = tuple(o.strip() for o in origins_raw.split(",") if o.strip()) or defaults.cors_origins
    if production and "*" in origins:
        raise ValueError("SMARTSITE_CORS_ORIGINS ne peut pas être '*' en production.")

    hosts_raw = os.getenv("SMARTSITE_ALLOWED_HOSTS", "").strip()
    hosts = tuple(h.strip() for h in hosts_raw.split(",") if h.strip()) or defaults.allowed_hosts
    enable_docs = _bool_env("SMARTSITE_ENABLE_DOCS", False)
    rate_limit_enabled = _bool_env("SMARTSITE_RATE_LIMIT_ENABLED", True)
    if production:
        # The schema and the interactive UI are never exposed in production.
        enable_docs = False

    secret = os.getenv("JWT_ACCESS_SECRET", "").strip()
    ephemeral = False
    if not secret:
        if production:
            raise ValueError("JWT_ACCESS_SECRET est obligatoire en production (32 caractères minimum).")
        secret = secrets.token_urlsafe(48)
        ephemeral = True
    elif production and len(secret) < 32:
        raise ValueError("JWT_ACCESS_SECRET doit contenir au moins 32 caractères en production.")

    # A revoked NestJS session must not keep working until the JWT expires.
    # Production enables this automatically; refusing to start when the internal
    # channel is undefined is deliberate fail-closed behaviour.
    session_introspection_enabled = _bool_env(
        "SMARTSITE_SESSION_INTROSPECTION_ENABLED", production
    )
    session_introspection_url = os.getenv("SMARTSITE_SESSION_INTROSPECTION_URL", "").strip()
    session_introspection_token = os.getenv("SMARTSITE_SESSION_INTROSPECTION_TOKEN", "").strip()
    if session_introspection_enabled and (
        not session_introspection_url or not session_introspection_token
    ):
        raise ValueError(
            "SMARTSITE_SESSION_INTROSPECTION_URL et SMARTSITE_SESSION_INTROSPECTION_TOKEN "
            "sont obligatoires quand l'introspection de session est activée."
        )

    rate_limit_store = os.getenv("SMARTSITE_RATE_LIMIT_STORE", "memory").strip().lower()
    rate_limit_sqlite_path = os.getenv("SMARTSITE_RATE_LIMIT_SQLITE_PATH", "").strip()
    if production and rate_limit_store == "memory":
        rate_limit_store = "sqlite"
    if rate_limit_store not in {"memory", "sqlite"}:
        raise ValueError("SMARTSITE_RATE_LIMIT_STORE doit valoir 'memory' ou 'sqlite'.")
    if rate_limit_store == "sqlite" and not rate_limit_sqlite_path:
        raise ValueError(
            "SMARTSITE_RATE_LIMIT_SQLITE_PATH est obligatoire avec le store 'sqlite'."
        )

    return Settings(
        cors_origins=origins,
        allowed_hosts=hosts,
        enable_docs=enable_docs,
        max_upload_bytes=_positive_int("SMARTSITE_MAX_UPLOAD_BYTES", defaults.max_upload_bytes),
        max_request_body_bytes=_positive_int(
            "SMARTSITE_MAX_REQUEST_BODY_BYTES", defaults.max_request_body_bytes
        ),
        max_prediction_projects=_positive_int(
            "SMARTSITE_MAX_PREDICTION_PROJECTS", defaults.max_prediction_projects
        ),
        max_prediction_materials=_positive_int(
            "SMARTSITE_MAX_PREDICTION_MATERIALS", defaults.max_prediction_materials
        ),
        rag_chunk_size=_positive_int("SMARTSITE_RAG_CHUNK_SIZE", defaults.rag_chunk_size),
        rag_chunk_overlap=_positive_int(
            "SMARTSITE_RAG_CHUNK_OVERLAP", defaults.rag_chunk_overlap, minimum=0
        ),
        rag_max_documents=_positive_int(
            "SMARTSITE_RAG_MAX_DOCUMENTS", defaults.rag_max_documents
        ),
        rag_max_content_chars=_positive_int(
            "SMARTSITE_RAG_MAX_CONTENT_CHARS", defaults.rag_max_content_chars
        ),
        rag_max_chunks_per_document=_positive_int(
            "SMARTSITE_RAG_MAX_CHUNKS_PER_DOCUMENT", defaults.rag_max_chunks_per_document
        ),
        rag_max_history=_positive_int("SMARTSITE_RAG_MAX_HISTORY", defaults.rag_max_history),
        rate_limit_enabled=rate_limit_enabled,
        rate_limit_requests=_positive_int(
            "SMARTSITE_RATE_LIMIT_REQUESTS", defaults.rate_limit_requests
        ),
        rate_limit_window_seconds=_positive_int(
            "SMARTSITE_RATE_LIMIT_WINDOW_SECONDS", defaults.rate_limit_window_seconds
        ),
        rate_limit_store=rate_limit_store,
        rate_limit_sqlite_path=rate_limit_sqlite_path,
        environment=environment,
        jwt_access_secret=secret,
        jwt_issuer=os.getenv("JWT_ISSUER", defaults.jwt_issuer).strip() or defaults.jwt_issuer,
        jwt_audience=os.getenv("JWT_AUDIENCE", defaults.jwt_audience).strip() or defaults.jwt_audience,
        session_introspection_enabled=session_introspection_enabled,
        session_introspection_url=session_introspection_url,
        session_introspection_token=session_introspection_token,
        session_introspection_timeout_seconds=_positive_float(
            "SMARTSITE_SESSION_INTROSPECTION_TIMEOUT_SECONDS",
            defaults.session_introspection_timeout_seconds,
        ),
        ephemeral_secret=ephemeral,
    )


settings = get_settings()
