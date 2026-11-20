from __future__ import annotations

from fastapi import APIRouter, Depends

from app.security import require_permission
from app.schemas import PredictionBatch, PredictionInput
from app.services.predictions import predict

router = APIRouter(prefix="/predictions", tags=["predictions"])


@router.post("/recompute", response_model=PredictionBatch, dependencies=[Depends(require_permission("ai.use"))])
def recompute(payload: PredictionInput) -> PredictionBatch:
    """Recalcule les prédictions à partir d'un instantané borné des données métier."""
    return predict(payload.projects, payload.materials)
