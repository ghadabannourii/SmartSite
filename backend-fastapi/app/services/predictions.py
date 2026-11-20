"""Règles explicables de prédiction – aucune inférence réelle.

Les scores sont deterministes : une même entrée produit toujours le même
résultat, ce qui permet de tester les parcours métier du frontend.
"""
from __future__ import annotations

from datetime import datetime, timezone

from app.schemas import MaterialSnapshot, Prediction, PredictionBatch, ProjectSnapshot


def clamp(value: float) -> float:
    return round(max(0.0, min(100.0, value)), 1)


def risk_from_score(score: float) -> str:
    if score >= 75:
        return "critical"
    if score >= 50:
        return "high"
    if score >= 25:
        return "medium"
    return "low"


def _project_predictions(project: ProjectSnapshot, now: datetime) -> list[Prediction]:
    predictions: list[Prediction] = []

    delay_gap = project.plannedProgress - project.progress
    delay_score = clamp(delay_gap * 2.2 + max(project.dueInDays, 0) * 4 + project.openIncidents * 6)
    delay_factors = [
        f"avancement réel {project.progress:g}% contre {project.plannedProgress:g}% prévu",
        f"échéance dans {project.dueInDays} jour(s)",
        f"{project.openIncidents} incident(s) ouvert(s)",
    ]
    predictions.append(Prediction(
        entityId=project.id,
        entityType="project",
        type="delay",
        score=delay_score,
        risk=risk_from_score(delay_score),
        explanation="Le retard estimé combine l'écart d'avancement, l'échéance et les incidents ouverts.",
        factors=delay_factors,
        recommendation="Résequencer les tâches critiques et renforcer l'équipe si le risque reste élevé.",
        calculatedAt=now,
    ))

    consumption_ratio = project.spent / project.budget
    budget_gap = (consumption_ratio - project.progress / 100) * 140
    budget_score = clamp(budget_gap)
    predictions.append(Prediction(
        entityId=project.id,
        entityType="project",
        type="budget_overrun",
        score=budget_score,
        risk=risk_from_score(budget_score),
        explanation="Le dépassement potentiel compare le budget consommé à l'avancement physique.",
        factors=[
            f"budget consommé {consumption_ratio:.0%}",
            f"avancement {project.progress:g}%",
        ],
        recommendation="Valider les situations de travaux restantes et arbitrer les postes à risque.",
        calculatedAt=now,
    ))

    qhse_score = clamp(project.openIncidents * 18 + max(0, project.dueInDays) * 1.5)
    predictions.append(Prediction(
        entityId=project.id,
        entityType="project",
        type="qhse",
        score=qhse_score,
        risk=risk_from_score(qhse_score),
        explanation="Le risque QHSE est fonction du nombre d'incidents ouverts et de la pression de délai.",
        factors=[f"{project.openIncidents} incident(s) non clôturé(s)"],
        recommendation="Planifier une revue QHSE et clôturer les actions correctives en retard.",
        calculatedAt=now,
    ))
    return predictions


def _material_predictions(material: MaterialSnapshot, now: datetime) -> list[Prediction]:
    available = max(0.0, material.currentStock - material.reservedStock)
    daily = material.consumption30d / 30 if material.consumption30d > 0 else 0.0
    cover_days = available / daily if daily > 0 else 365
    pressure = 100 * (material.leadTimeDays / max(cover_days, 1))
    stock_score = clamp(pressure * material.supplierReliability)
    predictions = [Prediction(
        entityId=material.id,
        entityType="material",
        type="stockout",
        score=stock_score,
        risk=risk_from_score(stock_score),
        explanation="Le risque de rupture compare la couverture de stock au délai d'approvisionnement.",
        factors=[
            f"stock disponible {available:g} (stock actuel - réservé)",
            f"couverture estimée {min(cover_days, 365):.0f} jour(s)",
            f"délai fournisseur {material.leadTimeDays} jour(s)",
        ],
        recommendation="Déclencher une commande si la couverture devient inférieure au délai fournisseur.",
        calculatedAt=now,
    )]

    if material.minimumStock > 0 and available < material.minimumStock:
        predictions[0].factors.append(f"stock disponible sous le seuil minimum ({material.minimumStock:g})")
    return predictions


def predict(projects: list[ProjectSnapshot], materials: list[MaterialSnapshot]) -> PredictionBatch:
    now = datetime.now(timezone.utc)
    items = [p for project in projects for p in _project_predictions(project, now)]
    items += [p for material in materials for p in _material_predictions(material, now)]
    return PredictionBatch(generatedAt=now, predictions=items)
