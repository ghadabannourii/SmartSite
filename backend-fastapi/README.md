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
# Définir JWT_ACCESS_SECRET (identique au backend NestJS, 32 caractères minimum)
uvicorn app.main:app --reload --port 8001
```

Toutes les routes IA exigent `Authorization: Bearer <access token NestJS>` et sont limitées
à 60 requêtes par minute et par session (`sub` + `sid`). `/api/v1/health`
reste public et non limité pour les sondes. En développement, si `JWT_ACCESS_SECRET` est absent, un secret
éphémère est généré : le service reste fermé mais les jetons NestJS ne sont pas acceptés.
En production (`SMARTSITE_ENVIRONMENT=production`), l'absence de secret, un secret trop court
ou `SMARTSITE_CORS_ORIGINS=*` font échouer le démarrage. `TrustedHostMiddleware` rejette les
`Host` inconnus (400). Le CORS n'autorise que les origines configurées et les en-têtes
`Authorization`/`Content-Type`.

Documentation interactive : désactivée par défaut (`/docs`, `/redoc` et `/openapi.json`
renvoient 404). Poser `SMARTSITE_ENABLE_DOCS=true` pour l'activer en développement ; elle
reste désactivée en production. Variables : `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`,
`SMARTSITE_ENVIRONMENT`, `SMARTSITE_CORS_ORIGINS` (CSV), `SMARTSITE_ALLOWED_HOSTS` (CSV),
`SMARTSITE_ENABLE_DOCS`, `SMARTSITE_MAX_UPLOAD_BYTES`, `SMARTSITE_MAX_REQUEST_BODY_BYTES`,
`SMARTSITE_MAX_PREDICTION_PROJECTS`, `SMARTSITE_MAX_PREDICTION_MATERIALS`,
`SMARTSITE_RAG_CHUNK_SIZE`, `SMARTSITE_RAG_CHUNK_OVERLAP`, `SMARTSITE_RAG_MAX_DOCUMENTS`,
`SMARTSITE_RAG_MAX_CONTENT_CHARS`, `SMARTSITE_RAG_MAX_CHUNKS_PER_DOCUMENT`, `SMARTSITE_RAG_MAX_HISTORY`,
`SMARTSITE_RATE_LIMIT_ENABLED`, `SMARTSITE_RATE_LIMIT_REQUESTS`,
`SMARTSITE_RATE_LIMIT_WINDOW_SECONDS`, `SMARTSITE_RATE_LIMIT_STORE`,
`SMARTSITE_RATE_LIMIT_SQLITE_PATH`, `SMARTSITE_SESSION_INTROSPECTION_ENABLED`,
`SMARTSITE_SESSION_INTROSPECTION_URL` et `SMARTSITE_SESSION_INTROSPECTION_TOKEN`.
Voir `.env.example`.

Les corps de requête refusent les champs inconnus (`extra="forbid"`) et sont bornés :
listes `projects`/`materials`, longueur du contenu RAG, taille `sizeBytes`, `topK` et
identifiants. Le moteur RAG borne aussi le nombre de documents, de chunks par document
et d'entrées d'historique ; le compteur `stats().searches` reste le total réel même quand
l'historique est tronqué. Aucun comportement de simulation n'a changé.

Toutes les erreurs (400, 401, 404, 422, 429, 404 générique, 500) utilisent désormais l'enveloppe
`{ success, statusCode, code, message, errors, requestId, path, timestamp }` et l'en-tête
`X-Request-Id`. Les codes incluent `auth.required`, `auth.invalid_token`, `rate_limit.exceeded`,
`validation_error`, `vision.invalid_request`, `rag.document_rejected`, `rag.document_not_found`,
`not_found` et `internal_error`. Les erreurs de validation ne renvoient ni valeur reçue ni contexte
interne, seulement les références de champ. Une réponse 429 ajoute `Retry-After`,
`X-RateLimit-Limit`, `X-RateLimit-Remaining` et `X-RateLimit-Reset`. Le limiteur par défaut reste
en mémoire pour le développement ; la production force automatiquement le store SQLite partagé
(`SMARTSITE_RATE_LIMIT_SQLITE_PATH`), qui couvre plusieurs workers sur un même hôte. Un déploiement
multi-hôtes nécessiterait un store centralisé (Redis).

Les rôles et permissions sont vérifiés **côté serveur** depuis le champ `role` signé du JWT :
catalogue miroir des 7 rôles / 54 permissions de NestJS (`app/permissions.py`). `GET` exige
`ai.read`, `POST`/`DELETE` exigent `ai.use` ; les champs `permissions`/`isAdmin` forgés dans un
JWT valide sont ignorés. La révocation de session est vérifiée via `POST /auth/internal/session`
sur NestJS quand l'introspection est activée (automatique en production).

## Endpoints

| Méthode | Route | Auth | Rôle |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | publique | État du service et mode de simulation |
| POST | `/api/v1/predictions/recompute` | JWT | Recalcule risques de retard, budget, rupture et QHSE à partir d'un instantané métier |
| GET/POST/DELETE | `/api/v1/rag/documents` | JWT | CRUD du corpus documentaire (chunking + index TF-IDF en mémoire) |
| POST | `/api/v1/rag/search` | JWT | Recherche lexicale avec extraits et citations |
| GET | `/api/v1/rag/history`, `/api/v1/rag/stats` | JWT | Historique et statistiques du moteur |
| POST | `/api/v1/vision/analyze` | JWT | Résultats de vision simulés, avec validation MIME/taille |
| GET | `/api/v1/vision/analysis-types` | JWT | Types d'analyse disponibles |

Sauf `/api/v1/health`, ces routes sont comptées dans la fenêtre de débit configurée. La clé est
dérivée du `sub` et du `sid` du jeton vérifié : deux sessions distinctes ont des quotas distincts.

## Conteneur (image FastAPI)

```bash
# Depuis la racine du dépôt
docker build -t smartsite-ai -f backend-fastapi/Dockerfile backend-fastapi

# Depuis backend/ : service optionnel, profil « ai »
docker compose --profile ai up -d --build
```

L'image utilise Python 3.11, installe les dépendances épinglées, exécute sous un utilisateur
non-root et expose `/api/v1/health` sur le port 8001 pour le `HEALTHCHECK`. Le store de limitation
SQLite est monté sur un volume dédié. Le service reste **optionnel** (profil `ai`) et n'est pas
démarré par un `docker compose up` standard ; il n'est pas non plus branché au frontend. CI
construit l'image sans la publier (`fastapi-docker`).

## Tests

```bash
cd backend-fastapi
python -m pytest -q
```

**206 tests** are executed locally with Python 3.11 (`py -3.11 -m pytest -q`, or `python -m
pytest -q` when 3.11 is the default). They cover service units (`tests/test_services.py`), HTTP
(`tests/test_api.py`), security/RBAC (`tests/test_security.py`, `tests/test_permissions.py`,
`tests/test_permissions_parity.py`; helpers in `tests/conftest.py`), rate-limit/error envelopes
(`tests/test_rate_limit_errors.py`, `tests/test_rate_limit_store.py`) and RAG concurrency
(`tests/test_rag_concurrency.py`). The same command runs in the canonical
`.github/workflows/ci.yml` via the `fastapi-tests` job (`JWT_ACCESS_SECRET` is provided
workflow-wide).

## Raccordement futur

1. Le frontend continue d'utiliser ses services mock ; ce service reste optionnel.
2. Lors de l'intégration, un adaptateur HTTP côté frontend enverra les instantanés
   (projets, matériaux) à `/predictions/recompute` et les documents à `/rag/*`.
3. Le JWT NestJS est validé par `app/security.py`, la révocation de session (`sid`) est
   introspectée via l'endpoint interne protégé de NestJS, et les permissions sont appliquées
   côté serveur. La production échoue fermée si ces réglages manquent.
4. Le moteur `app/services/rag.py` est isolé derrière une classe et thread-safe (`RLock`) : il
   peut être remplacé par un service d'embeddings réel sans changer les routes.
5. Le limiteur `app/rate_limit.py` propose un store SQLite partagé entre workers d'un même hôte.
   Un store centralisé (Redis) resterait à prévoir pour un déploiement multi-hôtes.
6. **Aucun modèle réel n'est prouvé** : ni LLM, ni embedding, ni vision, ni base vectorielle, ni
   version/pinning de provider. Tant que ce n'est pas le cas, toutes les réponses restent marquées
   `simulated: true` et ne doivent pas être présentées comme de l'IA réelle.
