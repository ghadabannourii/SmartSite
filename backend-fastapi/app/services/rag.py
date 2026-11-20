"""Moteur RAG lexical de démonstration.

Pipeline : document → découpage en chunks → index TF-IDF → recherche →
extraits cités. Aucun embedding ni LLM n'est utilisé.
"""
from __future__ import annotations

import math
import re
import threading
import unicodedata
import uuid
from collections import Counter
from datetime import datetime, timezone

from app.config import Settings, settings
from app.schemas import (
    RagDocument,
    RagDocumentIn,
    RagHistoryEntry,
    RagQuery,
    RagResult,
    RagSearchResponse,
    RagStats,
)

_TOKEN = re.compile(r"\w+", re.UNICODE)


def tokenize(text: str) -> list[str]:
    normalized = "".join(
        c for c in unicodedata.normalize("NFD", text.lower()) if unicodedata.category(c) != "Mn"
    )
    return [t for t in _TOKEN.findall(normalized) if len(t) > 1]


def chunk_text(text: str, size: int | None = None, overlap: int | None = None) -> list[str]:
    size = size or settings.rag_chunk_size
    overlap = overlap if overlap is not None else settings.rag_chunk_overlap
    words = text.split()
    if not words:
        return []
    step = max(1, size - overlap)
    chunks: list[str] = []
    for start in range(0, len(words), step):
        chunk = " ".join(words[start:start + size])
        if chunk:
            chunks.append(chunk)
        if start + size >= len(words):
            break
    return chunks


SEED_DOCUMENTS: tuple[RagDocumentIn, ...] = (
    RagDocumentIn(
        id="doc_reception_provisoire",
        title="Procédure de réception provisoire",
        category="qualite",
        content=(
            "La réception provisoire est prononcée après achèvement des travaux et remise des documents "
            "contractuels. Les réserves sont consignées dans un procès-verbal et leur levée doit intervenir "
            "avant la réception définitive. Le maître d'ouvrage dispose d'un délai contractuel pour signer "
            "le procès-verbal. Les garanties de parfait achèvement courent à compter de cette date."
        ),
    ),
    RagDocumentIn(
        id="doc_beton_fibre",
        title="Reprise des dalles par béton fibré",
        category="technique",
        projectId="p1",
        content=(
            "Après expertise contradictoire, une zone de dalle présentant une fissuration est reprise par "
            "sciage puis coulage de béton fibré. La zone est mise en sécurité avant intervention. Le "
            "procès-verbal d'expertise est transmis au client et le calendrier de reprise est confirmé "
            "sans impact sur les niveaux supérieurs."
        ),
    ),
    RagDocumentIn(
        id="doc_epi_chantier",
        title="Port des équipements de protection individuelle",
        category="qhse",
        content=(
            "Le casque, le gilet de sécurité et les chaussures de protection sont obligatoires sur tout "
            "chantier. Une inspection quotidienne est réalisée par le responsable QHSE. Tout manquement "
            "donne lieu à une action corrective et à une sensibilisation de l'équipe concernée."
        ),
    ),
    RagDocumentIn(
        id="doc_commandes_livraisons",
        title="Suivi des commandes et livraisons partielles",
        category="achats",
        content=(
            "Une commande d'achat peut faire l'objet de plusieurs réceptions partielles. Seules les "
            "quantités acceptées après inspection qualité alimentent le stock de l'entrepôt de destination. "
            "Les quantités rejetées ou endommagées sont enregistrées séparément et déclenchent une "
            "réclamation auprès du fournisseur."
        ),
    ),
)


class RagEngine:
    """Moteur en mémoire, remplaçable par un service d'embedding plus tard.

    Les handlers FastAPI sont synchrones et exécutés dans un pool de threads :
    `documents`, `_chunks`, `history` et `_search_count` sont donc protégés par
    un verre réentrant unique. Chaque opération publique est atomique.
    """

    def __init__(self, settings_override: Settings | None = None, *, seed: bool = True) -> None:
        self._settings = settings_override or settings
        self._lock = threading.RLock()
        self.documents: dict[str, RagDocument] = {}
        self._chunks: list[dict[str, object]] = []
        self.history: list[RagHistoryEntry] = []
        self._search_count = 0
        if seed:
            for document in SEED_DOCUMENTS:
                self.add(document)

    def add(self, payload: RagDocumentIn) -> RagDocument:
        with self._lock:
            return self._add_unlocked(payload)

    def _add_unlocked(self, payload: RagDocumentIn) -> RagDocument:
        doc_id = payload.id or f"doc_{uuid.uuid4().hex[:10]}"
        if doc_id in self.documents:
            raise ValueError(f"Le document {doc_id} existe déjà.")
        if len(self.documents) >= self._settings.rag_max_documents:
            raise ValueError("Le corpus RAG est plein.")
        parts = chunk_text(
            payload.content,
            size=self._settings.rag_chunk_size,
            overlap=self._settings.rag_chunk_overlap,
        )
        if not parts:
            raise ValueError("Le document ne contient pas de texte exploitable.")
        if len(parts) > self._settings.rag_max_chunks_per_document:
            raise ValueError("Le document dépasse la limite de chunks indexables.")
        now = datetime.now(timezone.utc)
        document = RagDocument(
            **payload.model_dump(exclude={"id"}),
            id=doc_id,
            chunks=len(parts),
            indexedAt=now,
        )
        self.documents[doc_id] = document
        for index, part in enumerate(parts):
            self._chunks.append({
                "documentId": doc_id,
                "chunkIndex": index,
                "text": part,
                "tokens": Counter(tokenize(part)),
            })
        return document

    def list_documents(self) -> list[RagDocument]:
        with self._lock:
            return list(self.documents.values())

    def delete(self, doc_id: str) -> bool:
        with self._lock:
            return self._delete_unlocked(doc_id)

    def _delete_unlocked(self, doc_id: str) -> bool:
        if doc_id not in self.documents:
            return False
        del self.documents[doc_id]
        self._chunks = [c for c in self._chunks if c["documentId"] != doc_id]
        return True

    def search(self, query: RagQuery) -> RagSearchResponse:
        with self._lock:
            return self._search_unlocked(query)

    def _search_unlocked(self, query: RagQuery) -> RagSearchResponse:
        terms = tokenize(query.query)
        scored: list[RagResult] = []
        if terms:
            doc_freq: Counter[str] = Counter()
            for chunk in self._chunks:
                tokens = chunk["tokens"]
                assert isinstance(tokens, Counter)
                for term in set(terms):
                    if term in tokens:
                        doc_freq[term] += 1
            total = len(self._chunks)
            idf = {
                term: math.log(1 + total / (1 + doc_freq[term])) for term in terms
            }
            query_tf = Counter(terms)
            query_norm = math.sqrt(sum(v * v for v in query_tf.values())) or 1.0

            for chunk in self._chunks:
                tokens = chunk["tokens"]
                assert isinstance(tokens, Counter)
                vector = {term: float(tokens.get(term, 0)) * idf[term] for term in terms}
                numerator = sum(vector[term] * query_tf[term] for term in terms)
                norm = math.sqrt(sum(v * v for v in vector.values())) or 1.0
                score = numerator / (norm * query_norm)
                if score <= 0:
                    continue
                document = self.documents[str(chunk["documentId"])]
                if query.projectId and document.projectId != query.projectId:
                    continue
                text = str(chunk["text"])
                scored.append(RagResult(
                    documentId=document.id,
                    title=document.title,
                    category=document.category,
                    projectId=document.projectId,
                    chunkIndex=int(chunk["chunkIndex"]),
                    excerpt=text[:280] + ("…" if len(text) > 280 else ""),
                    score=round(score, 4),
                    citation=f"[{document.id}#chunk:{chunk['chunkIndex']}] {document.title}",
                ))

        scored.sort(key=lambda item: (-item.score, item.documentId, item.chunkIndex))
        results = scored[: query.topK]
        if results:
            answer = (
                "Réponse simulée à partir des passages indexés les plus proches :\n"
                + "\n".join(f"- {r.excerpt} ({r.citation})" for r in results[:3])
            )
        else:
            answer = "Aucun passage indexé ne correspond à cette recherche (moteur lexical de démonstration)."

        self.history.append(RagHistoryEntry(
            query=query.query,
            resultIds=[f"{r.documentId}#{r.chunkIndex}" for r in results],
            at=datetime.now(timezone.utc),
        ))
        if len(self.history) > self._settings.rag_max_history:
            del self.history[:-self._settings.rag_max_history]
        self._search_count += 1
        return RagSearchResponse(
            query=query.query,
            results=results,
            answer=answer,
            searchedAt=datetime.now(timezone.utc),
        )

    def stats(self) -> RagStats:
        with self._lock:
            return RagStats(
                documents=len(self.documents),
                chunks=len(self._chunks),
                searches=self._search_count,
            )


engine = RagEngine()
