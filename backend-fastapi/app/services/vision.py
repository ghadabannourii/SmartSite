"""Analyse d'image simulée – aucune inférence visuelle réelle."""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from app.config import settings
from app.schemas import Detection, VisionRequest, VisionResponse

ALLOWED_TYPES = {"image/png", "image/jpeg", "image/webp"}

LABELS: dict[str, tuple[str, ...]] = {
    "helmet": ("Casque de chantier",),
    "safety_vest": ("Gilet haute visibilité",),
    "ppe_check": ("Casque de chantier", "Gilet haute visibilité", "Chaussures de sécurité"),
    "hazard": ("Zone non sécurisée", "Accès non protégé"),
    "defect": ("Fissure", "Décollement"),
    "progress_comparison": ("État observé", "État de référence"),
}

ADVICE = {
    "helmet": ["Contrôler le port du casque à l'entrée de zone."],
    "safety_vest": ["Rappeler l'obligation du gilet haute visibilité."],
    "ppe_check": ["Compléter la checklist EPI avant accès au chantier."],
    "hazard": ["Mettre la zone en sécurité avant reprise des travaux."],
    "defect": ["Programmer une expertise et consigner l'action corrective."],
    "progress_comparison": ["Comparer avec le planning validé et ajuster les jalons."],
}


def analyze(request: VisionRequest) -> VisionResponse:
    if request.contentType not in ALLOWED_TYPES:
        raise ValueError("Format non pris en charge : utilisez PNG, JPEG ou WebP.")
    if request.sizeBytes > settings.max_upload_bytes:
        raise ValueError(
            f"Fichier trop volumineux : {request.sizeBytes} octets "
            f"(limite {settings.max_upload_bytes} octets)."
        )

    seed = hashlib.sha256(f"{request.filename}:{request.analysisType}".encode("utf-8")).digest()
    labels = LABELS[request.analysisType]
    detections: list[Detection] = []
    for index, label in enumerate(labels):
        offset = seed[index % len(seed)] / 255
        confidence = round(0.45 + offset * 0.5, 2)
        detections.append(Detection(
            label=label,
            confidence=confidence,
            bbox=(
                round(0.08 + offset * 0.35, 3),
                round(0.12 + (1 - offset) * 0.25, 3),
                round(0.42 + offset * 0.35, 3),
                round(0.55 + (1 - offset) * 0.3, 3),
            ),
        ))
    return VisionResponse(
        analysisType=request.analysisType,
        filename=request.filename,
        detections=detections,
        confidence=round(sum(d.confidence for d in detections) / len(detections), 2),
        recommendations=ADVICE[request.analysisType],
        analyzedAt=datetime.now(timezone.utc),
    )
