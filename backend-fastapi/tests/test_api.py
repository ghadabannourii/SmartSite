from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())


PROJECT = {
    "id": "p1",
    "name": "Medina Mall",
    "progress": 30,
    "plannedProgress": 75,
    "budget": 1_000_000,
    "spent": 650_000,
    "openIncidents": 2,
    "dueInDays": 10,
}

MATERIAL = {
    "id": "m1",
    "name": "Ciment 42.5",
    "currentStock": 100,
    "reservedStock": 80,
    "minimumStock": 50,
    "consumption30d": 60,
    "leadTimeDays": 12,
    "supplierReliability": 0.9,
}


def test_health_reports_simulation_mode() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["mode"] == "simulation-locale"
    assert "rag" in body["services"]


def test_predictions_are_deterministic_and_explainable() -> None:
    payload = {"projects": [PROJECT], "materials": [MATERIAL]}
    first = client.post("/api/v1/predictions/recompute", json=payload)
    second = client.post("/api/v1/predictions/recompute", json=payload)
    assert first.status_code == second.status_code == 200
    a, b = first.json(), second.json()
    assert a["simulated"] is True
    scores_a = {item["type"]: item["score"] for item in a["predictions"]}
    scores_b = {item["type"]: item["score"] for item in b["predictions"]}
    assert scores_a == scores_b
    assert scores_a["delay"] > 50
    assert scores_a["budget_overrun"] > 0
    assert scores_a["stockout"] > 0
    assert all(item["factors"] and item["recommendation"] for item in a["predictions"])


def test_rag_adds_indexes_searches_and_cites() -> None:
    created = client.post("/api/v1/rag/documents", json={
        "id": "doc_test_chantier",
        "title": "Plan de reprise du chantier",
        "category": "planning",
        "content": "La dalle du niveau six est reprise par sciage puis béton fibré. Le calendrier est validé.",
    })
    assert created.status_code == 201, created.text
    assert created.json()["chunks"] >= 1

    found = client.post("/api/v1/rag/search", json={"query": "béton fibré dalle", "topK": 3})
    assert found.status_code == 200
    body = found.json()
    assert body["mode"] == "simulation-lexicale"
    assert any(r["documentId"] == "doc_test_chantier" for r in body["results"])
    assert all("citation" in r and r["excerpt"] for r in body["results"])

    history = client.get("/api/v1/rag/history")
    assert any(entry["query"] == "béton fibré dalle" for entry in history.json())

    deleted = client.delete("/api/v1/rag/documents/doc_test_chantier")
    assert deleted.status_code == 204


def test_vision_result_is_explicitly_simulated_and_validates_input() -> None:
    payload = {
        "filename": "casque_chantier.png",
        "contentType": "image/png",
        "sizeBytes": 120_000,
        "analysisType": "helmet",
    }
    response = client.post("/api/v1/vision/analyze", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["simulated"] is True
    assert "Aucun modèle" in body["disclaimer"]
    assert body["detections"][0]["confidence"] <= 1

    invalid = client.post("/api/v1/vision/analyze", json={**payload, "contentType": "application/pdf"})
    assert invalid.status_code == 400
    too_large = client.post("/api/v1/vision/analyze", json={**payload, "sizeBytes": 9_000_000})
    assert too_large.status_code == 400
