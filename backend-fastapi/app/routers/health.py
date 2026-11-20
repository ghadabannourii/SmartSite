from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter

from app.config import settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": "smartsite-ai-fastapi",
        "version": settings.version,
        "mode": settings.mode,
        "services": ["predictions", "rag", "vision"],
        "checkedAt": datetime.now(timezone.utc).isoformat(),
    }
