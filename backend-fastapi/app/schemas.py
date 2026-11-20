"""Contrats Pydantic – miroir des types TypeScript du frontend.

Les modèles de requête refusent les champs inconnus (`extra="forbid"`) et portent
des bornes explicites : un payload bizarre ou volumineux est rejeté avec 422
avant d'atteindre les services de simulation. Les limites sont lues depuis
`app.config` au démarrage du processus.
"""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.config import settings

RiskLevel = Literal["low", "medium", "high", "critical"]
ProjectStatus = Literal["planning", "active", "at-risk", "delayed", "completed"]


class StrictModel(BaseModel):
    """Tout modèle qui accepte des données externes refuse les champs inconnus."""

    model_config = ConfigDict(extra="forbid")


class ProjectSnapshot(StrictModel):
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=200)
    progress: float = Field(ge=0, le=100)
    plannedProgress: float = Field(ge=0, le=100)
    budget: float = Field(gt=0)
    spent: float = Field(ge=0)
    openIncidents: int = Field(default=0, ge=0)
    dueInDays: int = Field(default=0)


class MaterialSnapshot(StrictModel):
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=200)
    currentStock: float = Field(ge=0)
    reservedStock: float = Field(ge=0)
    minimumStock: float = Field(ge=0)
    consumption30d: float = Field(ge=0)
    leadTimeDays: int = Field(default=7, ge=0)
    supplierReliability: float = Field(default=0.8, ge=0, le=1)


class PredictionInput(StrictModel):
    """Corps de `POST /predictions/recompute` (mêmes clés que l'ancien body)."""

    projects: list[ProjectSnapshot] = Field(max_length=settings.max_prediction_projects)
    materials: list[MaterialSnapshot] = Field(
        default_factory=list, max_length=settings.max_prediction_materials
    )


class Prediction(StrictModel):
    entityId: str
    entityType: Literal["project", "material"]
    type: Literal["delay", "budget_overrun", "stockout", "qhse"]
    score: float = Field(ge=0, le=100)
    risk: RiskLevel
    explanation: str
    factors: list[str]
    recommendation: str
    calculatedAt: datetime
    status: Literal["computed"] = "computed"


class PredictionBatch(StrictModel):
    mode: Literal["regles-explicables"] = "regles-explicables"
    simulated: bool = True
    generatedAt: datetime
    predictions: list[Prediction]


class RagDocumentIn(StrictModel):
    id: str | None = Field(default=None, max_length=128)
    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="general", min_length=1, max_length=60)
    projectId: str | None = Field(default=None, max_length=128)
    content: str = Field(min_length=10, max_length=settings.rag_max_content_chars)
    status: Literal["indexed", "draft"] = "indexed"


class RagDocument(RagDocumentIn):
    id: str
    chunks: int
    indexedAt: datetime


class RagQuery(StrictModel):
    query: str = Field(min_length=2, max_length=500)
    topK: int = Field(default=5, ge=1, le=20)
    projectId: str | None = Field(default=None, max_length=128)


class RagResult(StrictModel):
    documentId: str
    title: str
    category: str
    projectId: str | None
    chunkIndex: int
    excerpt: str
    score: float
    citation: str


class RagSearchResponse(StrictModel):
    mode: Literal["simulation-lexicale"] = "simulation-lexicale"
    simulated: bool = True
    query: str
    results: list[RagResult]
    answer: str
    searchedAt: datetime


class RagHistoryEntry(StrictModel):
    query: str
    resultIds: list[str]
    at: datetime


class RagStats(StrictModel):
    documents: int
    chunks: int
    searches: int
    mode: Literal["simulation-lexicale"] = "simulation-lexicale"
    simulated: bool = True


AnalysisType = Literal[
    "helmet", "safety_vest", "ppe_check", "hazard", "defect", "progress_comparison"
]


class VisionRequest(StrictModel):
    filename: str = Field(min_length=1, max_length=255)
    contentType: str = Field(min_length=1, max_length=100)
    sizeBytes: int = Field(gt=0, le=settings.max_upload_bytes)
    analysisType: AnalysisType


class Detection(StrictModel):
    label: str
    confidence: float = Field(ge=0, le=1)
    bbox: tuple[float, float, float, float]


class VisionResponse(StrictModel):
    simulated: bool = True
    disclaimer: str = "Aucun modèle de vision n'est exécuté : résultats déterministes de démonstration."
    analysisType: AnalysisType
    filename: str
    detections: list[Detection]
    confidence: float
    recommendations: list[str]
    analyzedAt: datetime
