from __future__ import annotations

from fastapi import APIRouter

from app.schemas import MaterialSnapshot, PredictionBatch, ProjectSnapshot
from app.services.predictions import predict

router = APIRouter(prefix="/predictions", tags=["predictions"])


@router.post("/recompute", response_model=PredictionBatch)
def recompute(
    projects: list[ProjectSnapshot], materials: list[MaterialSnapshot] | None = None
) -> PredictionBatch:
    """Recalcule les prédictions à partir d'un instantané des données métier."""
    return predict(projects, materials or [])
