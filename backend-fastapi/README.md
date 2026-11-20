# SmartSite AI — service FastAPI (branche `feature/backend-fastapi`)

Service Python autonome qui prépare le raccordement futur des modules IA du frontend.
Il **coexiste** avec le backend NestJS existant : aucun fichier de `backend/` n'est modifié.

> ⚠️ Toutes les réponses sont des **simulations déterministes locales** : pas de LLM, pas
> d'embedding, pas de modèle de vision, pas d'accès MongoDB. Les résultats sont étiquetés
> `simulated: true` ou `mode: simulation-lexicale`.

## Démarrage

```bash
cd backend-fastapi
python -m venv .venv
# Windows : .venv\Scripts\activate  |  Linux/macOS : source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```

Documentation interactive : `http://localhost:8001/docs`.
Variables optionnelles : `SMARTSITE_CORS_ORIGINS` (CSV), `SMARTSITE_MAX_UPLOAD_BYTES`,
`SMARTSITE_RAG_CHUNK_SIZE`, `SMARTSITE_RAG_CHUNK_OVERLAP`.

## Endpoints

| Méthode | Route | Rôle |
| --- | --- | --- |
| GET | `/api/v1/health` | État du service et mode de simulation |
| POST | `/api/v1/predictions/recompute` | Recalcule risques de retard, budget, rupture et QHSE à partir d'un instantané métier |
| GET/POST/DELETE | `/api/v1/rag/documents` | CRUD du corpus documentaire (chunking + index TF-IDF en mémoire) |
| POST | `/api/v1/rag/search` | Recherche lexicale avec extraits et citations |
| GET | `/api/v1/rag/history`, `/api/v1/rag/stats` | Historique et statistiques du moteur |
| POST | `/api/v1/vision/analyze` | Résultats de vision simulés, avec validation MIME/taille |
| GET | `/api/v1/vision/analysis-types` | Types d'analyse disponibles |

## Tests

```bash
cd backend-fastapi
python -m pytest -q
```

29 tests are executed locally: 25 service unit tests (`tests/test_services.py`) and 4 HTTP
tests (`tests/test_api.py`). The same command runs in `.github/workflows/ci.yml` via the
`fastapi-tests` job (Python 3.11).

## Raccordement futur

1. Le frontend continue d'utiliser ses services mock ; ce service reste optionnel.
2. Lors de l'intégration, un adaptateur HTTP côté frontend enverra les instantanés
   (projets, matériaux) à `/predictions/recompute` et les documents à `/rag/*`.
3. Le JWT NestJS devra être validé par ce service (middleware à ajouter) avant mise en production.
4. Le moteur `app/services/rag.py` est isolé derrière une classe : il peut être remplacé par
   un service d'embeddings réel sans changer les routes.
