from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.schemas import VisionRequest, VisionResponse
from app.services.vision import analyze

router = APIRouter(prefix="/vision", tags=["vision"])


@router.post("/analyze", response_model=VisionResponse)
def analyze_image(payload: VisionRequest) -> VisionResponse:
    try:
        return analyze(payload)
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail={"code": "vision.invalid_request", "message": str(error), "errors": []},
        ) from error


@router.get("/analysis-types")
def analysis_types() -> dict[str, list[str]]:
    from app.schemas import AnalysisType

    return {"types": list(AnalysisType.__args__)}
