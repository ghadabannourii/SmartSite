"""Contrats Pydantic – miroir des types TypeScript du frontend."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

RiskLevel = Literal["low", "medium", "high", "critical"]
ProjectStatus = Literal["planning", "active", "at-risk", "delayed", "completed"]


class ProjectSnapshot(BaseModel):
    id: str
    name: str
    progress: float = Field(ge=0, le=100)
    plannedProgress: float = Field(ge=0, le=100)
    budget: float = Field(gt=0)
    spent: float = Field(ge=0)
    openIncidents: int = Field(default=0, ge=0)
    dueInDays: int = Field(default=0)


class MaterialSnapshot(BaseModel):
    id: str
    name: str
    currentStock: float = Field(ge=0)
    reservedStock: float = Field(ge=0)
    minimumStock: float = Field(ge=0)
    consumption30d: float = Field(ge=0)
    leadTimeDays: int = Field(default=7, ge=0)
    supplierReliability: float = Field(default=0.8, ge=0, le=1)


class Prediction(BaseModel):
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


class PredictionBatch(BaseModel):
    mode: Literal["regles-explicables"] = "regles-explicables"
    simulated: bool = True
    generatedAt: datetime
    predictions: list[Prediction]


class RagDocumentIn(BaseModel):
    id: str | None = None
    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="general", max_length=60)
    projectId: str | None = None
    content: str = Field(min_length=10)
    status: Literal["indexed", "draft"] = "indexed"


class RagDocument(RagDocumentIn):
    id: str
    chunks: int
    indexedAt: datetime


class RagQuery(BaseModel):
    query: str = Field(min_length=2, max_length=500)
    topK: int = Field(default=5, ge=1, le=20)
    projectId: str | None = None


class RagResult(BaseModel):
    documentId: str
    title: str
    category: str
    projectId: str | None
    chunkIndex: int
    excerpt: str
    score: float
    citation: str


class RagSearchResponse(BaseModel):
    mode: Literal["simulation-lexicale"] = "simulation-lexicale"
    query: str
    results: list[RagResult]
    answer: str
    searchedAt: datetime


class RagHistoryEntry(BaseModel):
    query: str
    resultIds: list[str]
    at: datetime


class RagStats(BaseModel):
    documents: int
    chunks: int
    searches: int
    mode: Literal["simulation-lexicale"] = "simulation-lexicale"


AnalysisType = Literal[
    "helmet", "safety_vest", "ppe_check", "hazard", "defect", "progress_comparison"
]


class VisionRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    contentType: str
    sizeBytes: int = Field(gt=0)
    analysisType: AnalysisType


class Detection(BaseModel):
    label: str
    confidence: float = Field(ge=0, le=1)
    bbox: tuple[float, float, float, float]


class VisionResponse(BaseModel):
    simulated: bool = True
    disclaimer: str = "Aucun modèle de vision n'est exécuté : résultats déterministes de démonstration."
    analysisType: AnalysisType
    filename: str
    detections: list[Detection]
    confidence: float
    recommendations: list[str]
    analyzedAt: datetime
