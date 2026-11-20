from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.security import require_permission
from app.schemas import (
    RagDocument,
    RagDocumentIn,
    RagHistoryEntry,
    RagQuery,
    RagSearchResponse,
    RagStats,
)
from app.services.rag import engine

router = APIRouter(prefix="/rag", tags=["rag"])

READ = require_permission("ai.read")
USE = require_permission("ai.use")


@router.get("/documents", response_model=list[RagDocument], dependencies=[Depends(READ)])
def list_documents() -> list[RagDocument]:
    return engine.list_documents()


@router.post(
    "/documents",
    response_model=RagDocument,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(USE)],
)
def add_document(payload: RagDocumentIn) -> RagDocument:
    try:
        return engine.add(payload)
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail={"code": "rag.document_rejected", "message": str(error), "errors": []},
        ) from error


@router.delete(
    "/documents/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(USE)],
)
def delete_document(document_id: str) -> None:
    if not engine.delete(document_id):
        raise HTTPException(
            status_code=404,
            detail={
                "code": "rag.document_not_found",
                "message": "Document introuvable.",
                "errors": [],
            },
        )


@router.post("/search", response_model=RagSearchResponse, dependencies=[Depends(USE)])
def search(payload: RagQuery) -> RagSearchResponse:
    return engine.search(payload)


@router.get("/history", response_model=list[RagHistoryEntry], dependencies=[Depends(READ)])
def history(limit: int = Query(default=20, ge=1, le=200)) -> list[RagHistoryEntry]:
    return engine.history[-limit:]


@router.get("/stats", response_model=RagStats, dependencies=[Depends(READ)])
def stats() -> RagStats:
    return engine.stats()
