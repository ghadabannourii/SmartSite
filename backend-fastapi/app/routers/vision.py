from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.security import require_permission
from app.schemas import VisionRequest, VisionResponse
from app.services.vision import analyze

router = APIRouter(prefix="/vision", tags=["vision"])

READ = require_permission("ai.read")
USE = require_permission("ai.use")


@router.post("/analyze", response_model=VisionResponse, dependencies=[Depends(USE)])
def analyze_image(payload: VisionRequest) -> VisionResponse:
    try:
        return analyze(payload)
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail={"code": "vision.invalid_request", "message": str(error), "errors": []},
        ) from error


@router.get("/analysis-types", dependencies=[Depends(READ)])
def analysis_types() -> dict[str, list[str]]:
    from app.schemas import AnalysisType

    return {"types": list(AnalysisType.__args__)}
