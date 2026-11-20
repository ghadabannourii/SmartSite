"""Tests unitaires des services de simulation (sans couche HTTP)."""
from __future__ import annotations

from dataclasses import replace

from pydantic import ValidationError
import pytest

from app.config import settings
from app.schemas import (
    MaterialSnapshot,
    ProjectSnapshot,
    RagDocumentIn,
    RagQuery,
    VisionRequest,
)
from app.services.predictions import clamp, predict, risk_from_score
from app.services.rag import RagEngine, chunk_text, tokenize
from app.services.vision import analyze


def _project(**overrides: object) -> ProjectSnapshot:
    data: dict[str, object] = {
        "id": "p-unit",
        "name": "Projet unitaire",
        "progress": 50,
        "plannedProgress": 50,
        "budget": 1_000_000,
        "spent": 500_000,
        "openIncidents": 0,
        "dueInDays": 0,
    }
    data.update(overrides)
    return ProjectSnapshot(**data)  # type: ignore[arg-type]


def _material(**overrides: object) -> MaterialSnapshot:
    data: dict[str, object] = {
        "id": "m-unit",
        "name": "Matériau unitaire",
        "currentStock": 500,
        "reservedStock": 0,
        "minimumStock": 50,
        "consumption30d": 30,
        "leadTimeDays": 7,
        "supplierReliability": 0.8,
    }
    data.update(overrides)
    return MaterialSnapshot(**data)  # type: ignore[arg-type]


def _vision(**overrides: object) -> VisionRequest:
    data: dict[str, object] = {
        "filename": "casque_chantier.png",
        "contentType": "image/png",
        "sizeBytes": 120_000,
        "analysisType": "helmet",
    }
    data.update(overrides)
    return VisionRequest(**data)  # type: ignore[arg-type]


# ── Prédictions ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize(
    ("value", "expected"),
    [(-12.34, 0.0), (42.06, 42.1), (101.0, 100.0)],
)
def test_clamp_bounds_and_rounds(value: float, expected: float) -> None:
    assert clamp(value) == expected


@pytest.mark.parametrize(
    ("score", "expected"),
    [
        (0.0, "low"),
        (24.9, "low"),
        (25.0, "medium"),
        (49.9, "medium"),
        (50.0, "high"),
        (74.9, "high"),
        (75.0, "critical"),
        (100.0, "critical"),
    ],
)
def test_risk_from_score_uses_documented_thresholds(score: float, expected: str) -> None:
    assert risk_from_score(score) == expected


def test_predictions_are_deterministic_bounded_and_explainable() -> None:
    first = predict([_project()], [_material()])
    second = predict([_project()], [_material()])

    def signature(batch: object) -> list[tuple[object, ...]]:
        return [
            (
                item.entityId,
                item.entityType,
                item.type,
                item.score,
                item.risk,
                tuple(item.factors),
                item.recommendation,
            )
            for item in batch.predictions  # type: ignore[attr-defined]
        ]

    assert first.mode == "regles-explicables"
    assert first.simulated is True
    assert first.generatedAt.tzinfo is not None
    assert signature(first) == signature(second)
    assert len(first.predictions) == 4
    assert {item.type for item in first.predictions} == {
        "delay",
        "budget_overrun",
        "qhse",
        "stockout",
    }
    assert all(0 <= item.score <= 100 for item in first.predictions)
    assert all(item.risk == risk_from_score(item.score) for item in first.predictions)
    assert all(item.factors and item.recommendation for item in first.predictions)
    assert all(item.calculatedAt.tzinfo is not None for item in first.predictions)


def test_delay_score_reacts_to_gap_deadline_and_incidents() -> None:
    calm = next(
        item for item in predict([_project(progress=80, plannedProgress=80)], []).predictions
        if item.type == "delay"
    )
    stressed = next(
        item for item in predict([
            _project(progress=30, plannedProgress=75, dueInDays=10, openIncidents=2)
        ], []).predictions if item.type == "delay"
    )

    assert calm.score == 0.0
    assert calm.risk == "low"
    assert stressed.score == 100.0
    assert stressed.risk == "critical"
    assert "2 incident(s) ouvert(s)" in stressed.factors


def test_budget_score_compares_consumption_to_physical_progress() -> None:
    item = next(
        p for p in predict([_project(progress=20, spent=900_000)], []).predictions
        if p.type == "budget_overrun"
    )
    assert item.score == pytest.approx(98.0)
    assert item.risk == "critical"
    assert any("budget consommé" in factor for factor in item.factors)


def test_stockout_reserves_stock_and_flags_below_minimum() -> None:
    item = predict([], [
        _material(
            currentStock=100,
            reservedStock=80,
            minimumStock=50,
            consumption30d=60,
            leadTimeDays=12,
            supplierReliability=0.9,
        )
    ]).predictions[0]

    assert item.score == 100.0
    assert item.risk == "critical"
    assert "stock disponible 20" in item.factors[0]
    assert any("sous le seuil minimum" in factor for factor in item.factors)


def test_stockout_without_consumption_stays_low() -> None:
    item = predict([], [_material(consumption30d=0, leadTimeDays=7)]).predictions[0]
    assert item.score < 25
    assert item.risk == "low"


# ── RAG lexical ────────────────────────────────────────────────────────────────

def test_tokenize_normalizes_accents_and_discards_short_words() -> None:
    assert tokenize("Réception PROVISOIRE d'une dalle") == [
        "reception",
        "provisoire",
        "une",
        "dalle",
    ]


def test_chunk_text_respects_size_and_overlap() -> None:
    assert chunk_text("a b c d e f g h i j", size=4, overlap=1) == [
        "a b c d",
        "d e f g",
        "g h i j",
    ]
    assert chunk_text("   ") == []


def test_rag_engine_indexes_ranks_cites_and_deletes() -> None:
    engine = RagEngine()
    before = engine.stats()

    created = engine.add(RagDocumentIn(
        id="doc_unit_orbilathe",
        title="Protocole orbilathe",
        category="technique",
        content=(
            "Le protocole orbilathe impose une mesure polarimetrique avant coulage. "
            "La dalle est ensuite securisee par un dispositif dédié."
        ),
    ))
    assert created.chunks >= 1

    with pytest.raises(ValueError, match="existe déjà"):
        engine.add(RagDocumentIn(
            id="doc_unit_orbilathe",
            title="Doublon",
            content="Ce contenu est suffisamment long pour être indexé.",
        ))

    response = engine.search(RagQuery(query="polarimétrique orbilathe", topK=5))
    assert response.mode == "simulation-lexicale"
    assert response.simulated is True
    assert response.results
    top = response.results[0]
    assert top.documentId == "doc_unit_orbilathe"
    assert top.citation.startswith("[doc_unit_orbilathe#chunk:")
    assert top.excerpt
    assert 0 < top.score <= 1

    after_add = engine.stats()
    assert after_add.simulated is True
    assert after_add.documents == before.documents + 1
    assert after_add.chunks == before.chunks + created.chunks

    assert engine.delete("doc_unit_orbilathe") is True
    assert engine.delete("doc_unit_orbilathe") is False
    assert engine.stats().documents == before.documents
    assert engine.stats().chunks == before.chunks


def test_rag_project_filter_hides_other_projects_and_empty_answer() -> None:
    engine = RagEngine()

    scoped = engine.search(RagQuery(query="béton fibré dalle", projectId="p1", topK=10))
    assert scoped.results
    assert all(result.projectId == "p1" for result in scoped.results)

    empty = engine.search(RagQuery(query="béton fibré dalle", projectId="p999", topK=10))
    assert empty.results == []
    assert "Aucun passage" in empty.answer
    assert engine.history[-1].query == "béton fibré dalle"
    assert engine.history[-1].resultIds == []


def test_rag_engine_enforces_corpus_chunk_and_history_caps() -> None:
    capped = replace(
        settings,
        rag_chunk_size=3,
        rag_chunk_overlap=0,
        rag_max_documents=2,
        rag_max_chunks_per_document=3,
        rag_max_history=2,
    )
    engine = RagEngine(settings_override=capped, seed=False)
    content = "alpha beta gamma delta epsilon zeta eta"  # 7 mots → 3 chunks

    first = engine.add(RagDocumentIn(id="doc_cap_1", title="Cap un", content=content))
    assert first.chunks == 3

    with pytest.raises(ValueError, match="chunks indexables"):
        engine.add(RagDocumentIn(
            id="doc_cap_trop_long",
            title="Trop long",
            content=" ".join(f"mot{index}" for index in range(12)),  # 4 chunks
        ))

    engine.add(RagDocumentIn(id="doc_cap_2", title="Cap deux", content=content))
    with pytest.raises(ValueError, match="corpus RAG est plein"):
        engine.add(RagDocumentIn(id="doc_cap_3", title="Cap trois", content=content))

    for _ in range(5):
        engine.search(RagQuery(query="alpha beta", topK=1))

    assert len(engine.history) == capped.rag_max_history
    assert engine.history[-1].query == "alpha beta"
    assert engine.stats().documents == 2
    assert engine.stats().searches == 5  # total conservé malgré l'historique tronqué


# ── Vision simulée ─────────────────────────────────────────────────────────────

def test_vision_is_simulated_deterministic_and_bounded() -> None:
    first = analyze(_vision())
    second = analyze(_vision())

    assert first.simulated is True
    assert "Aucun modèle" in first.disclaimer
    assert first.analysisType == "helmet"
    assert first.filename == "casque_chantier.png"
    assert len(first.detections) == 1
    assert [
        (item.label, item.confidence, item.bbox) for item in first.detections
    ] == [
        (item.label, item.confidence, item.bbox) for item in second.detections
    ]

    for detection in first.detections:
        assert 0 <= detection.confidence <= 1
        x1, y1, x2, y2 = detection.bbox
        assert 0 <= x1 < x2 <= 1
        assert 0 <= y1 < y2 <= 1

    assert first.confidence == first.detections[0].confidence
    assert first.recommendations


@pytest.mark.parametrize("content_type", ["application/pdf", "image/gif"])
def test_vision_rejects_unsupported_mime(content_type: str) -> None:
    with pytest.raises(ValueError, match="Format non pris en charge"):
        analyze(_vision(contentType=content_type))


def test_vision_rejects_oversized_file() -> None:
    # La garde métier reste active si un appel interne contourne Pydantic.
    request = _vision()
    oversized = VisionRequest.model_construct(
        **{**request.model_dump(), "sizeBytes": settings.max_upload_bytes + 1}
    )
    with pytest.raises(ValueError, match="Fichier trop volumineux"):
        analyze(oversized)


def test_vision_schema_rejects_oversized_file() -> None:
    with pytest.raises(ValidationError):
        _vision(sizeBytes=settings.max_upload_bytes + 1)


def test_vision_schema_rejects_unknown_analysis_type() -> None:
    with pytest.raises(ValidationError):
        _vision(analysisType="unknown")
