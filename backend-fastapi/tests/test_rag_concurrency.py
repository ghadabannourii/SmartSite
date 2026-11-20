"""H5 — accès concurrent au moteur RAG partagé (handlers FastAPI en threadpool)."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace

from app.config import Settings
from app.schemas import RagDocumentIn, RagQuery
from app.services.rag import RagEngine


def _document(index: int) -> RagDocumentIn:
    return RagDocumentIn(
        id=f"doc_concurrent_{index}",
        title=f"Document {index}",
        category="technique",
        content="Le béton fibré est coulé après sciage de la dalle fissurée du niveau six.",
    )


def test_concurrent_adds_keep_every_document() -> None:
    engine = RagEngine(seed=False)

    with ThreadPoolExecutor(max_workers=8) as pool:
        added = list(pool.map(lambda i: engine.add(_document(i)).id, range(24)))

    assert len(set(added)) == 24
    stats = engine.stats()
    assert stats.documents == 24
    assert stats.chunks == sum(doc.chunks for doc in engine.list_documents())


def test_concurrent_adds_of_the_same_id_keep_exactly_one() -> None:
    engine = RagEngine(seed=False)
    results: list[bool] = []

    def add_same_id(_: int) -> None:
        try:
            engine.add(_document(0))
        except ValueError:
            results.append(False)
        else:
            results.append(True)

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(add_same_id, range(16)))

    assert results.count(True) == 1
    assert results.count(False) == 15
    assert engine.stats().documents == 1


def test_concurrent_adds_cannot_exceed_the_capacity(settings: Settings) -> None:
    capped = replace(settings, rag_max_documents=3)
    engine = RagEngine(settings_override=capped, seed=False)

    def try_add(index: int) -> bool:
        try:
            engine.add(_document(index))
        except ValueError:
            return False
        return True

    with ThreadPoolExecutor(max_workers=8) as pool:
        admitted = list(pool.map(try_add, range(16)))

    assert admitted.count(True) == 3
    assert engine.stats().documents == 3


def test_concurrent_searches_record_every_search() -> None:
    engine = RagEngine(seed=False)
    engine.add(_document(0))
    query = RagQuery(query="béton fibré", topK=2)

    with ThreadPoolExecutor(max_workers=8) as pool:
        responses = list(pool.map(lambda _: engine.search(query), range(24)))

    assert len(responses) == 24
    assert all(response.results for response in responses)
    assert engine.stats().searches == 24
    assert len(engine.history) == 24


def test_delete_during_search_never_breaks() -> None:
    engine = RagEngine(seed=False)
    engine.add(_document(0))
    query = RagQuery(query="dalle fissurée", topK=2)

    def search(_: int) -> None:
        engine.search(query)

    def delete(_: int) -> None:
        engine.delete("doc_concurrent_0")

    with ThreadPoolExecutor(max_workers=8) as pool:
        searches = [pool.submit(search, i) for i in range(24)]
        deletes = [pool.submit(delete, i) for i in range(4)]
        for future in searches + deletes:
            future.result()

    assert engine.stats().documents == 0
    assert engine.stats().chunks == 0
    assert engine.stats().searches == 24
