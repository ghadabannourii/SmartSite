# SmartSite AI — README technique complet des modifications

> Branche : `feature/backend-fastapi` · 20 novembre 2026.
>
> **Cible** : un agent IA doit pouvoir reconstruire tout le projet sans lire le code source.
> Historique poussé avant cette mise à jour : 11 commits (`cf1dbc1` → `97c4f05`), 37 fichiers créés.
> Historique détaillé : [`SMARTSITE-IMPLEMENTATION-REPORT.md`](SMARTSITE-IMPLEMENTATION-REPORT.md).

## Sommaire

1. Architecture et frontières
2. Historique et inventaire fichier par fichier
3. Utilisateurs, rôles et permissions
4. Dashboards et écrans
5. Modules techniques
6. Modèle de données et relations
7. Corrections appliquées
8. Tests et validations
9. Exclusions et restes
10. Liens

---

## 1. Architecture et frontières

| Composant | Chemin | Rôle | État réel |
| --- | --- | --- | --- |
| Frontend | `frontend/` | React 18 + TypeScript 5.8 + Vite 5, React Router 6, Zustand 5, TanStack Query 5, shadcn/ui, Recharts, Leaflet, Vitest | **Aucun `fetch`** : `localStorage` préfixé `smartsite_`, latence simulée 350 ms. |
| Backend NestJS | `backend/` | API MongoDB, JWT, OTP, rôles/permissions, 28 modules importés dans `AppModule` | Existe mais **non branché** au frontend. |
| Service FastAPI | `backend-fastapi/` | IA déterministe sous `/api/v1` : health, prédictions, RAG, vision | Autonome, **sans JWT/RBAC/DB pour l'instant**. |
| CI | `.github/workflows/ci.yml` | Workflow racine canonique | 12 jobs : 4 frontend, 6 backend, 1 FastAPI, 1 gate. |

Contraintes conservées : aucun appel HTTP branché, aucun mock supprimé, aucune stack/route réécrite,
aucun identifiant de permission modifié, IA toujours étiquetée « simulation ».

---

## 2. Historique et inventaire fichier par fichier

### 2.1 Commits

| Commit | Objet | Fichiers créés |
| --- | --- | --- |
| `cf1dbc1` | `feat(fastapi): add standalone simulated AI service` | 18 |
| `1d8a831` | `test(fastapi): add unit tests and FastAPI CI job` | 2 (+1 modifié) |
| `33780a8` | `test(backend): add unit specs so test:cov finds tests` | 1 |
| `ccb8006` | `feat(frontend): finalize mock business workflows, RBAC and AI simulation` | 6 (+56 modifiés) |
| `41e34f1` | `docs: record final delivery commit in frontend report` | 0 |
| `3e33ef2` | `Finalise audit, tests and CI across frontend and docs` | 9 (+22 modifiés) |
| `261f257` | `docs: reconcile delivery status with pushed final commit` | 0 |
| `fcf83e2` | `docs: add complete delivery audit registry to README` | 0 |
| `06db204` | `docs: add standalone README of all modifications` | 1 |
| `4b5f9f5` | `docs: condense modifications README for AI agents` | 0 |
| `97c4f05` | `docs: add technical architecture and data model to modifications README` | 0 |

### 2.2 Fichiers créés — service FastAPI (18)

| Fichier | Symboles / contenu clés | Détail fonctionnel |
| --- | --- | --- |
| `backend-fastapi/.gitignore` | `__pycache__/`, `.pytest_cache/`, `.venv/`, `*.py[cod]` | Exclut les artefacts Python du dépôt. |
| `backend-fastapi/README.md` | Démarrage, endpoints, tests, raccordement futur | `uvicorn app.main:app --reload --port 8001`, `/docs`, variables `SMARTSITE_*`. |
| `backend-fastapi/pyproject.toml` | `project.name`, `requires-python >=3.11`, `pytest.ini_options` | `pythonpath = ["."]`, `testpaths = ["tests"]`. |
| `backend-fastapi/requirements.txt` | `fastapi`, `uvicorn[standard]`, `pydantic`, `httpx`, `pytest` | Versions bornées (FastAPI <1, Pydantic <3, pytest <9). |
| `backend-fastapi/app/__init__.py` | Package vide | Marqueur de package Python. |
| `backend-fastapi/app/config.py` | `@dataclass Settings`, `get_settings()` | `api_prefix = /api/v1`, `mode = simulation-locale`, CORS localhost:5173, `max_upload_bytes = 5 Mo`, chunk RAG 420/60, surcharge par variables d'environnement. |
| `backend-fastapi/app/main.py` | `create_app()`, `app` | `FastAPI` + `CORSMiddleware` (`allow_credentials=False`), inclusion des 4 routeurs avec le préfixe `/api/v1`. |
| `backend-fastapi/app/routers/__init__.py` | Package vide | Marqueur de package. |
| `backend-fastapi/app/routers/health.py` | `GET /health` | Renvoie `status`, `service`, `version`, `mode`, `services`, `checkedAt`. |
| `backend-fastapi/app/routers/predictions.py` | `POST /predictions/recompute` | Reçoit `list[ProjectSnapshot]` + `list[MaterialSnapshot]`, renvoie `PredictionBatch`. |
| `backend-fastapi/app/routers/rag.py` | `GET/POST/DELETE /rag/documents`, `POST /rag/search`, `GET /rag/history`, `GET /rag/stats` | CRUD corpus, recherche, historique borné `1..200`, statistiques. |
| `backend-fastapi/app/routers/vision.py` | `POST /vision/analyze`, `GET /vision/analysis-types` | Analyse simulée ; `ValueError` → HTTP 400. |
| `backend-fastapi/app/schemas.py` | `ProjectSnapshot`, `MaterialSnapshot`, `Prediction`, `PredictionBatch`, `RagDocumentIn`, `RagDocument`, `RagQuery`, `RagResult`, `RagSearchResponse`, `RagHistoryEntry`, `RagStats`, `VisionRequest`, `Detection`, `VisionResponse` | Pydantic v2 avec `Field` de bornes ; `simulated: bool = True`, `mode = regles-explicables` / `simulation-lexicale`. |
| `backend-fastapi/app/services/__init__.py` | Package vide | Marqueur de package. |
| `backend-fastapi/app/services/predictions.py` | `clamp()`, `risk_from_score()`, `_project_predictions()`, `_material_predictions()`, `predict()` | Règles : retard = écart d'avancement × 2,2 + échéance × 4 + incidents × 6 ; budget = consommation − avancement ; QHSE = incidents × 18 ; rupture = pression couverture/délai × fiabilité. Scores 0–100, seuils 25/50/75. |
| `backend-fastapi/app/services/rag.py` | `tokenize()`, `chunk_text()`, `SEED_DOCUMENTS`, `RagEngine`, `engine` | 4 documents de départ (réception, béton fibré, EPI, livraisons) ; chunking 420/60 ; TF-IDF en mémoire ; citations `[doc#chunk:n]` ; filtre `projectId`. |
| `backend-fastapi/app/services/vision.py` | `ALLOWED_TYPES`, `LABELS`, `ADVICE`, `analyze()` | PNG/JPEG/WebP, limite 5 Mo, détections dérivées d'un SHA-256 `filename:type` ; `bbox` borné ; recommandations par type. |
| `backend-fastapi/tests/test_api.py` | 4 tests HTTP | Health, prédictions déterministes et explicables, RAG complet (ajout/recherche/historique/suppression), vision simulée + refus PDF/trop volumineux. |

### 2.3 Fichiers créés — CI et tests backend (3)

| Fichier | Détail |
| --- | --- |
| `.github/workflows/ci.yml` | Workflow racine unique. `paths` incluent `frontend/**`, `backend/**`, `backend-fastapi/**`. Jobs : `frontend-typecheck`, `frontend-tests`, `frontend-lint`, `frontend-build`, `lint`, `build`, `unit-tests`, `e2e-tests`, `security`, `docker`, `fastapi-tests`, `deploy-gate`. Artifact `frontend-dist` avec `if-no-files-found: ignore`. |
| `backend-fastapi/tests/test_services.py` | 15 fonctions de test, 25 cas avec `@pytest.mark.parametrize` : bornage `clamp`, seuils de risque, déterminisme des prédictions, réaction retard/budget/stock, tokenisation accentuée, chunking, moteur RAG (rang/citation/suppression/filtre projet), vision déterministe, MIME/taille/type invalides. |
| `backend/src/common/utils/utils.spec.ts` | 21 tests Vitest : `time.util` (casse/espaces/fallback, délai sans mutation), `query.util` (échappement regex, champs de tri autorisés, dates), `password-policy.util` (robustesse, longueur, mots courants, email, espaces/répétitions), `reference.util` (préfixe sans accent, compteur atomique, départ à 1). Corrige « No test files found » pour `test:cov`. |

### 2.4 Fichiers créés — frontend (4)

| Fichier | Symboles clés | Détail |
| --- | --- | --- |
| `frontend/src/services/mock/client-scope.ts` | `resolveClientIdForUser()`, `isProjectVisibleToClient()`, `clientProjects()` | Périmètre CLIENT : `user.clientId` direct, sinon dérivé des projets assignés ; ambiguïté → `null` ; aucun repli sur un autre client. |
| `frontend/src/services/mock/current-user.ts` | `currentUser()`, `currentUserId(explicitId?)`, `currentUserRole()` | Lit `smartsite_auth` ; acteur explicite prioritaire ; sinon utilisateur connecté ; sinon `'system'`. |
| `frontend/src/services/mock/password.service.ts` | `StoredCredential`, `demoCredentials.set/verify/has` | Sel aléatoire 16 octets, SHA-256 Web Crypto, fallback FNV-1a en environnement de test ; supprime l'ancien stock `passwords` en clair. |
| `frontend/src/test/foundations.test.ts` | 7 tests | Persistance avec validation de forme, connexion mot de passe démo, absence de mot de passe en clair, pas de raccourci sur compte désactivé, étanchéité notifications, reset qui préserve session/UI, refus de désactiver le dernier SUPER_ADMIN. |

### 2.5 Fichiers créés — documentation (6)

| Fichier | Détail |
| --- | --- |
| `README.md` | Documentation principale en 9 parties : architecture, démarrage, rôles, modules, commandes, audit final, registre d'audit complet des livrables. |
| `docs/FRONTEND-REMAINING-WORK.md` | Rapport frontend 16 points + addendum final (44/42/29 tests, CRUD équipes terminé, commits poussés). |
| `docs/SMARTSITE-FINAL-AUDIT.md` | Matrice `Module / Fonctionnalité / État réel / Problème identifié / Action nécessaire / Priorité`, produite avant corrections ; synthèse par domaine et risques prioritaires. |
| `docs/SMARTSITE-IMPLEMENTATION-REPORT.md` | 10 sections : état initial, conservé, terminé, 18 bugs (fichier/cause/correction/preuve), fichiers, tests réels, restes, intégration, commandes, recommandations. |
| `docs/SMARTSITE-PHASE7-INTEGRATION.md` | Matrice `Frontend / Service mock / Endpoint / Écart` et plan HTTP, enveloppe/erreurs, JWT/refresh/OTP/cookies, pagination, upload, audit, temps réel, FastAPI JWT/RBAC, ordre de migration. Aucun câblage. |
| `docs/README-MODIFICATIONS.md` | Ce fichier : registre technique complet pour agent IA. |

### 2.6 Fichiers créés — tests ciblés finaux (6)

| Fichier | Tests | Couverture |
| --- | --- | --- |
| `frontend/src/test/mock-workflows.test.ts` | 6 | Cycle de vie équipe (create → rename → toggle → delete sans lien projet résiduel), rejet doublons/responsable externe, périmètre CLIENT ambigu refusé, stock disponible et refus de sur-sortie, transitions demande + approbateur `u2`, CSV audit avec utilisateur réel et guillemets échappés. |
| `frontend/src/test/procurement-planning-incidents.test.ts` | 5 | Cycle PO `DRAFT → PENDING_APPROVAL → APPROVED → SENT`, clôture anticipée refusée, réception partielle (2 acceptées sur 5 → stock 1 202) et refus de réception excessive, tâches (affectation obligatoire, `DONE` → 100 %, `reopen` → 99 %), avancement hors bornes refusé, incidents (transitions, actions correctives requises avant `resolved`). |
| `frontend/src/test/ai-reports.test.ts` | 5 | Tool calling stock avec `simulated: true`, RAG lexical avec score > 0 et historique, vision étiquetée « Détections simulées », KPI avec `projectsInScope = 1` sur `p1`, CSV/JSON dérivés du même dataset. |
| `backend/src/common/constants/permissions.spec.ts` | 7 | Parité exacte des 54 clés frontend/backend lues comme texte, groupes/labels, permissions sensibles, vocabulaire d'actions (`read_only` UI only), matrice des 7 rôles, `SUPER_ADMIN` = catalogue complet, invariants. |
| `backend/src/common/constants/workflow-status.spec.ts` | 5 | Graphes clos demande/commande/incident (terminaux sans sortie), chemins de retour `REJECTED → DRAFT`, `DELIVERED → CLOSED`, vocabularies uniques et non vides. |
| `backend/src/common/utils/security-crypto.spec.ts` | 9 | HMAC OTP, SHA-256 connu, formats codes/jetons, paramètres Argon2id configurés et par défaut, `verify` ne jette pas, dummy hash mis en cache, politique 10 caractères / 3 classes / email insensible à la casse. |

### 2.7 Fichiers modifiés — lots principaux

| Lot | Fichiers | Effet global |
| --- | --- | --- |
| `ccb8006` — socle (4) | `frontend/src/App.tsx`, `components/3d/LoginScene.tsx`, `components/common/SupplierProximitySelector.tsx`, `components/dashboard/DashboardLayout.tsx` | Routes protégées, redirects par rôle, scène de connexion, sélecteur de proximité fournisseur, shell dashboard. |
| `ccb8006` — constantes (1) | `frontend/src/constants/ai-tools.ts` | Registre des outils IA et schémas d'appel simulés. |
| `ccb8006` — pages (25) | `pages/Dashboard.tsx`, `Login.tsx`, `ai/{AICopilot,AIPredictions,ComputerVision,RAG,ToolCalling}.tsx`, `clients/{ClientForm,Clients,ClientDetail}.tsx`, `employees/{EmployeeForm,Employees}.tsx`, `incidents/{IncidentDetail,Incidents}.tsx`, `materials/{Materials,MaterialsEnhanced}.tsx`, `materials/components/{DeliveryTrackingView,NewOrderDialog}.tsx`, `notifications/Notifications.tsx`, `planning/Planning.tsx`, `portal/ClientPortal.tsx`, `procurement/Procurement.tsx`, `progress/Progress.tsx`, `projects/{ProjectDetail,ProjectForm,Projects}.tsx`, `reports/Reports.tsx`, `settings/Settings.tsx`, `suppliers/{SupplierDetail,SupplierForm,Suppliers}.tsx`, `users/Users.tsx` | Finalisation des parcours métier, états vides/erreur/chargement, RBAC, libellés IA simulée. |
| `ccb8006` — services mock (18) | `ai`, `audit`, `auth`, `clients`, `delivery-tracking`, `employees`, `incidents`, `materials`, `notifications`, `permissions`, `planning`, `procurement`, `projects`, `reset-demo`, `storage`, `suppliers`, `tool-calling`, `users` | Règles métier, audit centralisé, persistance `smartsite_`, isolation client, reset contrôlé. |
| `ccb8006` —état/types (2) | `stores/auth-store.ts`, `types/index.ts` | Session persistée, contrats partagés des entités. |
| `3e33ef2` — CI/docs (3) | `.github/workflows/ci.yml`, `README.md`, `docs/FRONTEND-REMAINING-WORK.md` | 12 jobs, addendum final, chiffres réconciliés. |
| `3e33ef2` — pages (11) | `Dashboard`, `ai/AICopilot`, `ai/ComputerVision`, `ai/ToolCalling`, `audit/AuditLogs`, `employees/Employees`, `incidents/IncidentDetail`, `materials/MaterialsEnhanced`, `planning/Planning`, `progress/Progress`, `projects/ProjectForm` | Permissions, CRUD équipes, async sûr, audit réel, erreurs, tri ISO, coordonnée `0`. |
| `3e33ef2` — services (8) | `client-scope`, `current-user`, `delivery-tracking`, `employees`, `procurement`, `projects`, `rag`, `reports` | Isolation CLIENT, acteur explicite, ETA, doublons équipe, `DRAFT`, snapshot audit, tri RAG, KPI. |
| Docs correctifs | `README.md`, `docs/FRONTEND-REMAINING-WORK.md`, `docs/SMARTSITE-IMPLEMENTATION-REPORT.md`, `docs/README-MODIFICATIONS.md` | Statuts commit/push, registres et addendums. |

### 2.8 Détail des 8 services mock modifiés en `3e33ef2`

| Service | API touchée | Comportement final |
| --- | --- | --- |
| `client-scope.ts` | `resolveClientIdForUser`, `isProjectVisibleToClient`, `clientProjects` | Compare uniquement `clientId` et `assignedProjects` ; `teamIds` n'est plus comparé à des IDs utilisateur. |
| `current-user.ts` | `currentUserId(explicitId?)` | `explicitId ?? currentUser()?.id ?? 'system'` ; un approbateur `u2` ou correcteur `u6` n'est plus écrasé. |
| `delivery-tracking.service.ts` | `createOrder`, `startDelivery`, `updateProgress`, `completePayment`, `sendMessage`, `getById`, `getAll`, `deleteOrder`, `getStats`, `interpolate` | `estimatedArrival` / `deliveredAt` pilotent ETA et retard ; `delayed` n'est plus figé à 0. |
| `employees.mock-service.ts` | `list`, `getAll`, `getById`, `getHistory`, `create`, `update`, `delete`, `toggleStatus`, `getStats`, `listTeams`, `getTeamById`, `getTeamConflicts`, `toggleTeamStatus`, `createTeam`, `updateTeam`, `deleteTeam`, `resetToDefaults` | CRUD équipes complet ; doublons de nom/membres rejetés ; `leadId` doit appartenir à `memberIds` ; suppression met à jour `Project.teamIds` et `Employee.teamId`. |
| `procurement.mock-service.ts` | `listPOs`, `getAllPOs`, `getPOById`, `createPO`, `updatePO`, `submitPO`, `approvePO`, `rejectPO`, `sendPO`, `cancelPO`, `closePO`, `getPOStats`, `listDeliveries`, `getDeliveryById`, `createDelivery`, `receiveDelivery`, `inspectDelivery` | `PO_TRANSITIONS` closes ; `DRAFT` accepté à la création ; réception crédite le stock de la quantité **acceptée** seulement. |
| `projects.mock-service.ts` | `list`, `getAll`, `getDeleted`, `getById`, `getHistory`, `create`, `update`, `delete`, `restore`, `getStats`, `resetToDefaults` | Snapshot d'audit capturé **avant** la restauration ; suppression logique et suppression des liens équipes/membres cohérentes. |
| `rag.mock.ts` | `normalizeText`, `tokenize`, `queryTerms`, `filterPassages`, `ragSearch`, `synthesizeAnswer`, `formatDate`, `ragCorpusStats` | Comparateur `(-a.score) || ...` corrigé en comparateur parenthesé score puis date. |
| `reports.mock-service.ts` | `getDashboardStats`, `getMonthlyProgressData`, `getMonthlyCostData`, `getProjectStatusDistribution`, `getIncidentTrend`, `getMaterialConsumptionByProject`, `getProcurementByMonth`, `getReportDataset`, `getIncidentsByCategorySeries`, `getProcurementSeries`, `listClientReports`, `registerReportDownload`, `reportCsv`, `listPortalDocuments`, `documentCsv`, `listSavedReports`, `saveReport`, `deleteSavedReport`, `toCsv`, `datasetJson` | KPI et séries recalculés depuis projets/tâches/incidents/commandes ; `projectIds` filtre chaque série ; aucun fallback statique. |

### 2.9 Étape 3, lot 1 — adapters métier et façades (11 fichiers créés)

| Fichier | Rôle réel |
| --- | --- |
| `frontend/src/services/api/pagination.ts` | `toPaginated()` : `meta.limit`/`meta.pageSize` → `PaginatedResult.pageSize`, `total`, `page`, `totalPages`. |
| `frontend/src/services/api/projects.api-service.ts` | CRUD projets, `/projects/stats`, historique via `/audit-logs?module=Projects` ; champs DTO whitelistés ; corbeille vide et restauration refusée. |
| `frontend/src/services/api/clients.api-service.ts` | CRUD `/clients`, mapping sans repli vers `MOCK_CLIENTS`. |
| `frontend/src/services/api/users.api-service.ts` | `/users`, ids opaques, `peekAll`/`peekByEmail` inertes, création avec mot de passe obligatoire. |
| `frontend/src/services/api/employees.api-service.ts` | Lecture seule `/employees/all`, `/employees` et `/teams/all`. |
| `frontend/src/services/projects.service.ts` | Façade projets démo/API ; réexporte les types mock. |
| `frontend/src/services/clients.service.ts` | Façade clients démo/API. |
| `frontend/src/services/users.service.ts` | Façade utilisateurs démo/API ; aucun croisement avec l'annuaire `u1`. |
| `frontend/src/services/employees.service.ts` | Façade employés/équipes : lecture API, écritures démo uniquement (erreur explicite en API). |
| `frontend/src/test/api-business.test.ts` | 9 tests de l'API boundary : whitelist DTO, pagination, IDs démo non transmis, corbeille absente, stats, référentiels, refus d'écriture. |
| `frontend/src/stores/auth-store.api.test.ts` | Modifié : vérifie `PATCH /users/:id` via `usersApiService.update` et l'absence d'écriture mock. |

Pages et composants passés aux façades : `src/pages/projects/{Projects,ProjectForm,ProjectDetail}.tsx`, `src/pages/Dashboard.tsx`, `src/components/dashboard/CommandPalette.tsx`, `src/stores/auth-store.ts`. Aucun nouveau `VITE_*`, aucun secret, aucune simulation supprimée.

### 2.10 Étape 3, lot 2 — écritures employés/équipes (1 fichier créé, 5 modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `frontend/src/services/api/team-conflicts.ts` | **Nouveau** : dérive pure des conflits d'équipe depuis les employés/projets chargés via l'API (aucun `localStorage`, aucun endpoint inventé). |
| `frontend/src/services/api/employees.api-service.ts` | Complété : `POST/PATCH/DELETE /employees` et `/teams`, `GET/:id`, historique `/audit-logs?module=Employees&search=<id>` ; whitelist DTO et filtrage ObjectId. |
| `frontend/src/services/employees.service.ts` | Façade complétée : écritures réelles en API, délégation des conflits au calcul API avec les lignes chargées. |
| `frontend/src/pages/employees/Employees.tsx` | CRUD employés/équipes, bascules et historique via la façade. |
| `frontend/src/pages/employees/EmployeeForm.tsx` | Création/édition via la façade ; affectations prises dans la source de données active. |
| `frontend/src/test/api-business.test.ts` | Étendu de 9 à 19 tests : écritures, bascules `PATCH`, conflits dérivés, historique d'audit, refus des IDs démo. |

Aucune route de bascule ni de conflit n'a été supposée : les statuts passent par `PATCH /:id` et les conflits sont calculés localement sur des données API. Aucune simulation démo supprimée, aucun secret ni nouveau `VITE_*`.

### 2.11 Étape 3, lot 3 — tâches de planning (2 fichiers créés, 4 modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `frontend/src/services/api/tasks.api-service.ts` | **Nouveau** : mapping `/tasks`, pagination de `getAll()` (aucun `/tasks/all` n'existe), `/tasks/stats` → compteurs UI, whitelist DTO, ObjectIds filtrés, `isLate` dérivé des dates API. |
| `frontend/src/services/planning.service.ts` | **Nouveau** : façade démo/API des tâches ; transition par `PATCH /:id/status`, réouverture `DONE → IN_PROGRESS` ; relevés d'avancement volontairement absents. |
| `frontend/src/pages/planning/Planning.tsx` | CRUD, déplacements de colonne, réouverture, suppression et chargement des référentiels via les façades. |
| `frontend/src/pages/projects/ProjectDetail.tsx` | Tâches du projet lues/créées via la façade. |
| `frontend/src/pages/Dashboard.tsx` | Statistiques tâches via `planningService.getStats()`. |
| `frontend/src/test/api-business.test.ts` | Étendu de 19 à 26 tests : pagination, `isLate`, stats `byStatus`, whitelist, transitions, IDs démo refusés. |

Les 13 transitions backend font foi ; aucun endpoint de réouverture ni `/tasks/all` n'a été inventé. Les relevés d'avancement sont passés à la façade au lot 4. Aucune simulation démo supprimée, aucun secret ni nouveau `VITE_*`.

### 2.12 Étape 3, lot 4 — relevés d'avancement (2 fichiers créés, 2 modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `frontend/src/services/api/progress.api-service.ts` | **Nouveau** : mapping `/progress`, `getAll()` paginé, `getStats()`, `POST /progress`, `POST /:id/validate`, `DELETE /:id`, historique dérivé de `/audit-logs?module=Progress`, whitelist DTO, filtrage ObjectId. |
| `frontend/src/services/progress.service.ts` | **Nouveau** : façade démo/API des relevés ; `getMaterials()` renvoie `[]` en API faute d'endpoint dédié, `validateProgress()` ignore l'ID validateur démo. |
| `frontend/src/pages/progress/Progress.tsx` | Chargement et écritures via les façades, identité depuis `useAuthStore`, stats API, garde `tasks.update` en API (`projects.update` conservé en démo). |
| `frontend/src/test/api-business.test.ts` | Étendu de 26 à 36 tests : pagination, whitelist et premier `taskId` d'une sélection démo, IDs invalides refusés, validation sans `validatedById`, suppression, stats, historique d'audit et 403 → `[]`. |

`taskIds[]` est réduit au premier `taskId` accepté par `CreateProgressUpdateDto` ; les matériels par relevé restent vides en API plutôt que simulés. Aucun endpoint d'historique/matériels n'a été inventé, aucune simulation démo supprimée, aucun secret ni nouveau `VITE_*`.

### 2.13 Étape 3, lot 5 — notifications (2 fichiers créés, 4 modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `frontend/src/services/api/notifications.api-service.ts` | **Nouveau** : mapping `recipientId`→`userId`, `GET /notifications` paginé, `/count`, `/:id`, `PATCH /mark-read`/`/mark-all-read`/`/:id/mark-unread`, `DELETE /:id`/`/all`, filtres DTO et validation des IDs. |
| `frontend/src/services/notifications.service.ts` | **Nouveau** : façade démo/API ; `userId` ignoré en API (scope destinataire côté backend), préférences = valeurs par défaut en mémoire au lot 5 puis déléguées à `settingsService` au lot 6, aucun `localStorage` touché en API. |
| `frontend/src/pages/notifications/Notifications.tsx` | Liste, préférences, marquage et suppression via la façade ; catégories mute et heures de silence inchangées. |
| `frontend/src/components/dashboard/DashboardLayout.tsx` | Liste déroulante et compteur non lus via la façade. |
| `frontend/src/pages/Dashboard.tsx` | Notifications récentes via la façade. |
| `frontend/src/test/api-business.test.ts` | Étendu de 36 à 43 tests : pagination, mapping destinataire, filtres, compteur, verbes de mutation, IDs démo refusés, préférences sans stockage local (remplacées au lot 6), 404 → `null`. |

Le backend scopant chaque lecture/écriture au destinataire authentifié, aucun `u1` n'est envoyé à l'API. `POST /notifications` reste une action admin non exposée à l'UI ; aucune route de préférences n'était branchée au lot 5 — le lot 6 corrige ce point. Aucune simulation démo supprimée, aucun secret ni nouveau `VITE_*`.

### 2.14 Étape 3, lot 6 — préférences utilisateur (2 fichiers créés, 4 modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `frontend/src/services/api/settings.api-service.ts` | **Nouveau** : mapping de `UserPreference`, `GET /settings/preferences`, `PATCH /settings/preferences`, `POST /settings/preferences/reset`, whitelist `UpdateUserPreferencesDto`, validation locale, valeurs sûres. |
| `frontend/src/services/settings.service.ts` | **Nouveau** : façade démo/API ; route réelle en API, `settingsMockService` inchangé en démo, `userId` jamais envoyé. |
| `frontend/src/pages/settings/Settings.tsx` | Chargement, sauvegarde et reset via la façade ; toast API distinct du stockage local démo. |
| `frontend/src/services/notifications.service.ts` | Préférences déléguées à `settingsService` au lieu des valeurs par défaut en mémoire du lot 5. |
| `frontend/src/test/api-business.test.ts` | Étendu de 43 à 48 tests : mapping, absence d'identifiant envoyé, whitelist du PATCH, rejet des valeurs invalides, reset, réponses malformées. |
| `frontend/src/test/api-auth-screens.test.tsx` | Mock de `settingsApiService` pour garder les tests UI hors réseau. |

Seules les routes utilisateur sont appelées : `GET/PATCH /settings` (plateforme) reste intact. `userId`, `updatedAt` et les champs inconnus sont supprimés avant l'envoi ; le backend dérive l'acteur du jeton. Aucun ObjectId n'est joint au catalogue démo, aucune simulation supprimée, aucun secret ni nouveau `VITE_*`.

Validation : typecheck OK · `api-business` **48/48** · **14 fichiers / 137 tests** · lint **0 erreur / 35 warnings préexistants** · build OK (3681 modules, 15,79 s) · `git diff --check` propre.

### 2.15 Étape 3, lot 7 — création d'utilisateur API (3 fichiers modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `frontend/src/pages/users/Users.tsx` | Liste, création, modification, bascule et suppression via `usersService` ; mot de passe initial exigé seulement à la création API, champ masqué en démo, mot de passe retiré avant l'appel au mock, bouton reset masqué en API. |
| `frontend/src/services/api/users.api-service.ts` | Commentaire du contrat `POST /users` mis à jour : le mot de passe est maintenant collecté par le formulaire API. Whitelist et mapping inchangés. |
| `frontend/src/test/api-business.test.ts` | Étendu de 48 à 50 tests : création avec mot de passe et champs autorisés, suppression des champs démo (`userId`, `lastLogin`, inconnus), refus sans mot de passe avant HTTP, aucun appel au mock en API. |

`POST /users` est désormais réellement utilisé par l'interface. Le corps ne contient que les champs de `CreateUserDto` ; aucun `u1`, aucun mot de passe envoyé au mock ou stocké en `localStorage`, aucun secret ni nouveau `VITE_*`. Le bouton de réinitialisation reste démo car le backend n'a pas de route dédiée dans `/users` (#F7).

Validation : typecheck OK · `api-business` **50/50** · **14 fichiers / 139 tests** · lint **0 erreur / 35 warnings préexistants** · build OK (3681 modules, 14,12 s) · `git diff --check` propre.

### 2.16 Étape 4, lot 1 — JWT FastAPI (2 fichiers créés dans `app/`, 2 dans `tests/`, 4 modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `backend-fastapi/app/security.py` | **Nouveau** : vérification HS256 stdlib (`alg`, signature, `exp`/`nbf`, `iss`, `aud`, `sub`, `sid`, `type=access`) et dépendance `require_access_token` → 401 `WWW-Authenticate: Bearer`. |
| `backend-fastapi/app/config.py` | Secret partagé `JWT_ACCESS_SECRET`, `JWT_ISSUER`/`JWT_AUDIENCE`, environnement, validation des entiers, refus de `CORS_ORIGINS=*` en production, secret éphémère en développement seulement. |
| `backend-fastapi/app/main.py` | `create_app(settings_override=None)` ; `/health` public, 9 routes IA protégées par la dépendance d'auth. |
| `backend-fastapi/tests/conftest.py`, `backend-fastapi/tests/test_security.py` | **Nouveaux** : client isolé, signeur indépendant, 33 tests de sécurité (9 routes × 2, 9 jetons invalides, config, health, audience liste). |
| `backend-fastapi/tests/test_api.py` | 4 tests HTTP existants passés aux fixtures avec `Authorization: Bearer`. |
| `backend-fastapi/.gitignore`, `backend-fastapi/.env.example`, `backend-fastapi/README.md` | `.env` ignoré, modèle de configuration sans secret réel, documentation de l'auth et des 62 tests (68 après le lot 2). |

Les 9 routes IA ne sont plus anonymement accessibles ; `/health` reste public pour les sondes. Aucun secret n'est journalisé ni ajouté au frontend, aucun service de simulation ni schéma Pydantic n'a changé. La révocation de session (`sid`) reste non vérifiée faute d'accès MongoDB depuis FastAPI.

Validation : `python -m pytest -q` **62 passed** (29 + 33), 1 warning `pytest-asyncio` non bloquant, 0,55 s · même résultat avec le secret du workflow CI · `git diff --check` propre.

### 2.17 Étape 4, lot 2 — surface d'attaque FastAPI réduite (4 fichiers modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `backend-fastapi/app/config.py` | `allowed_hosts` et `enable_docs`, parsing CSV, documentation désactivée même en production si l'option est posée. |
| `backend-fastapi/app/main.py` | `/docs`, `/redoc`, `/openapi.json` conditionnels ; `TrustedHostMiddleware` ; CORS limité à `Authorization`/`Content-Type`. |
| `backend-fastapi/.env.example`, `backend-fastapi/README.md` | Nouvelles variables documentées, démarrage et tests mis à jour (68 cas, 85 après le lot 3). |
| `backend-fastapi/tests/test_security.py` | Six cas ajoutés : docs 404 par défaut, opt-in dev, hôte inconnu 400, preflight CORS strict, docs interdits en prod, hôtes configurables. |

Aucun service IA ni schéma Pydantic modifié : les 9 routes restent JWT-protégées et `/health` public. Aucun secret ni nouveau `VITE_*`.

Validation : `python -m pytest -q` **68 passed** (62 + 6), 1 warning `pytest-asyncio` non bloquant, 0,69 s · `git diff --check` propre.

### 2.18 Étape 4, lot 3 — entrées Pydantic strictes et bornées (7 fichiers modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `backend-fastapi/app/schemas.py` | `StrictModel` (`extra="forbid"`) pour les 15 modèles, `PredictionInput` (mêmes clés JSON), bornes sur IDs, noms, listes `projects`/`materials`, contenu RAG, `topK`, `contentType` et `sizeBytes`. |
| `backend-fastapi/app/config.py` | Six nouvelles limites configurables (`SMARTSITE_MAX_PREDICTION_*`, `SMARTSITE_RAG_MAX_*`), validées par `_positive_int()`. |
| `backend-fastapi/app/routers/predictions.py` | Corps unique `PredictionInput`; JSON valide inchangé. |
| `backend-fastapi/app/services/rag.py` | Plafonds documents/chunks/historique ; `stats().searches` reste le total des recherches même après troncature. |
| `backend-fastapi/tests/test_security.py`, `tests/test_services.py`, `tests/test_api.py` | 17 cas ajoutés/adaptés : 422 sur champs inconnus, listes trop longues, contenu trop long et valeurs malformées ; plafonds RAG unitaires ; garde MIME/taille toujours couverte. |
| `backend-fastapi/.env.example`, `backend-fastapi/README.md` | Nouvelles variables et documentation des bornes, 85 tests annoncés. |

Aucun champ JSON valide n'a changé, aucune règle de simulation n'a été modifiée. Le rate limit et le format d'erreurs commun restent pour le lot 4 ; aucun secret ni `VITE_*` ajouté.

Validation : `python -m pytest -q` **85 passed** (68 + 17), 1 warning `pytest-asyncio` non bloquant, 0,78 s · même résultat avec le secret CI · `git diff --check` propre.

### 2.19 Étape 4, lot 4 — rate limiting et erreurs normalisées (6 fichiers créés/modifiés)

| Fichier | Rôle réel |
| --- | --- |
| `backend-fastapi/app/rate_limit.py` | **Créé** : limiteur en mémoire à fenêtre fixe, clé `sub`+`sid`, en-têtes `X-RateLimit-*` et `Retry-After`, dépendance appliquée après le JWT. |
| `backend-fastapi/app/errors.py` | **Créé** : enveloppe d'erreur unique, `X-Request-Id`, handlers HTTP/validation/exception sans fuite de `input`/`ctx`. |
| `backend-fastapi/app/main.py`, `app/config.py`, `app/security.py` | Halte au montage du limiteur et des handlers ; 3 réglages de quota ; 401 avec codes `auth.required`/`auth.invalid_token`. |
| `backend-fastapi/app/routers/rag.py`, `app/routers/vision.py` | Codes `rag.document_rejected`, `rag.document_not_found`, `vision.invalid_request` sur les erreurs métier existantes. |
| `backend-fastapi/tests/test_rate_limit_errors.py` | **Créé** : 11 cas (fenêtre fixe, 429 et en-têtes, isolation par session, désactivation, health exempt, config, enveloppes 401/400/404/422/404). |
| `backend-fastapi/.env.example`, `backend-fastapi/README.md` | Trois variables documentées, quotas/enveloppe expliqués, 96 tests annoncés et avertissement multi-workers. |

Aucun endpoint, corps valide, règle de simulation ni marqueur `simulated` modifié ; `/health` reste public et illimité. Le quota est de 60 requêtes / 60 s par session et le limiteur reste par instance (store partagé à prévoir en multi-workers). Aucun secret ni `VITE_*` ajouté.

Validation : `python -m pytest -q` **96 passed** (85 + 11), 1 warning `pytest-asyncio` non bloquant, 1,10 s · même résultat avec le secret CI · `git diff --check` propre.

---

## 3. Utilisateurs, rôles et permissions

### 3.1 Comptes de démonstration (`frontend/src/mocks/users.mock.ts`)

| ID | Nom | Rôle | Email | Projets | Accueil |
| --- | --- | --- | --- | --- | --- |
| `u1` | Mohamed Ben Salah | SUPER_ADMIN | `admin@smartsite.tn` | `p1`–`p5` | `/dashboard` |
| `u2` | Nadia Trabelsi | DIRECTOR | `director@smartsite.tn` | `p1`–`p8` | `/dashboard` |
| `u3` | Karim Mansour | PROJECT_MANAGER | `project.manager@smartsite.tn` | `p1`–`p3` | `/dashboard` |
| `u4` | Salma Hamdi | SITE_MANAGER | `site.manager@smartsite.tn` | `p1`, `p4` | `/dashboard` |
| `u5` | Youssef Boughanmi | PROCUREMENT_MANAGER | `procurement@smartsite.tn` | `p1`–`p5` | `/procurement` |
| `u6` | Amira Rekik | QHSE_MANAGER | `qhse@smartsite.tn` | `p1`–`p6` | `/incidents` |
| `u7` | Tarek Chaabane | CLIENT | `client@smartsite.tn` | `p1`, `p3` → `cl1` | `/client/overview` |
| `u8` | Ines Belhadj | PROJECT_MANAGER | `ines.belhadj@smartsite.tn` | `p4`–`p6` | `/dashboard` |
| `u9` | Walid Jebali | SITE_MANAGER | `walid.jebali@smartsite.tn` | `p2`, `p5` | `/dashboard` |
| `u10` | Leila Khelifi | QHSE_MANAGER (inactive) | `leila.khelifi@smartsite.tn` | `p6`–`p8` | `/incidents` |

`DEMO_CREDENTIALS` couvre `u1`–`u7`, mot de passe `Demo@2026`. `u8`–`u10` sont des données de
démonstration sans identifiant de connexion enregistré. `u7` est le contact de `cl1`
(Groupe Immobilier Carthage) ; son `clientId` est dérivé de `p1`/`p3`, non codé en dur.

### 3.2 Matrice rôles → accès

54 permissions / 17 groupes sont définies de façon identique dans
`frontend/src/constants/permissions.ts`, `frontend/src/constants/permission-catalog.ts` et
`backend/src/common/constants/permissions.ts`. Permissions effectives = matrice du rôle +
overrides utilisateur (`granted` / `revoked`) calculés par `effectivePermissions()`.

| Rôle | Libellé | Droits clés | Interdits notables |
| --- | --- | --- | --- |
| SUPER_ADMIN | Super Administrateur | Tout : 54 permissions, CRUD users/permissions, audit, settings | Aucun. |
| DIRECTOR | Directeur | Lecture globale, update projets/clients, `orders.approve`, reports/export, audit.read, permissions.read, ai.read/use | CRUD users, permissions.update, suppressions, actions terrain. |
| PROJECT_MANAGER | Chef de Projet | CRUD projets/tâches, materials create/approve, orders.create, reports/export, ai.read/use | users, permissions, audit, orders.approve/cancel, incidents.update/delete. |
| SITE_MANAGER | Chef de Chantier | materials receive/transfer, inventory.adjust, deliveries.receive, tasks create/update, incidents create/update | ai, audit, permissions, users, clients, suppliers, tasks.delete, reports.export. |
| PROCUREMENT_MANAGER | Responsable Achats | suppliers create/update, materials update, orders CRUD/approve/cancel, deliveries.receive, reports/export | projects, tasks, incidents, ai, audit, permissions, users. |
| QHSE_MANAGER | Responsable QHSE | Incidents CRUD complet, reports/export, ai.read, settings.read | tasks, materials, orders, deliveries, suppliers, clients, users, audit. |
| CLIENT | Client | `projects.read`, `reports.read`, `notifications.read` | Tout le reste ; espace scellé `/client/*`. |

Attention : `Team.leadId`, `Warehouse.managerId` et `Task.assigneeIds` référencent des **Employee**
(`e*`), pas des User (`u*`).

---

## 4. Dashboards et écrans

| Espace | Route | Contenu | Garde |
| --- | --- | --- | --- |
| Dashboard interne | `/dashboard` | KPI projets (actifs, budget, terminés, retardés), employés, incidents, stock, commandes ; KPI « selon vos accès » : tâches en retard/terminées, événements audit 7 j, alertes non lues ; graphiques avancement 6 mois, statuts, carte, prédictions IA | Rôles internes ; chaque carte conditionnée par `usePermission()`. |
| Accueil achats | `/procurement` | commandes, livraisons, fournisseurs | `orders.read` ou `deliveries.read`. |
| Accueil QHSE | `/incidents` | incidents et actions correctives | `incidents.read`. |
| Portail client | `/client/*` | overview, progress, milestones, reports, documents, messages, profile | `allowedRoles: ['CLIENT']`, zones `/client`, `/notifications`, `/settings`. |
| IA | `/ai-copilot`, `/ai-predictions`, `/rag`, `/computer-vision`, `/tool-calling` | Copilot, prédictions, RAG, vision simulée, tool calling | `ai.read` / `ai.use` ; étiquette simulation. |
| Administration | `/users`, `/permissions`, `/audit`, `/settings`, `/notifications` | Utilisateurs, matrice, journal, préférences, alertes | Permissions dédiées. |

`ProtectedRoute` lit la matrice effective (rôle + overrides). CLIENT hors de ses zones →
`/unauthorized`. Redirections de connexion : `/dashboard`, `/procurement`, `/incidents`,
`/client/overview`.

---

## 5. Modules techniques

### Frontend (`frontend/src`)

| Groupe | Pages / services |
| --- | --- |
| Management | projects, employees/teams, clients, suppliers + `*.mock-service.ts`. |
| Opérations | materials (stock, ETA, réception), procurement (demandes → commandes → livraisons), planning, progress, incidents. |
| Intelligence | Copilot, prédictions, RAG, Computer Vision, Tool Calling, reports + `ai.mock-service.ts`, `rag.mock.ts`. |
| Administration | users, permissions, audit, notifications, settings + stores `auth`, `permissions`, `ui`. |
| Client | `pages/portal/ClientPortal.tsx` + `client-scope.ts`. |

### Backend NestJS (`backend/src/app.module.ts`)

| Groupe | Modules importés |
| --- | --- |
| Infrastructure | `MailModule`, `SecurityModule`, `DatabaseModule`. |
| Transverse | `AuditModule`, `RolesModule`, `PermissionsModule`. |
| Identité | `UsersModule`, `AuthModule` (JWT, refresh, OTP, captcha, throttle). |
| Plateforme | `SettingsModule`, `HealthModule`. |
| Management | `ProjectsModule`, `ClientsModule`, `EmployeesModule`, `TeamsModule`, `SuppliersModule`. |
| Stocks | `MaterialsModule`, `InventoryModule`, `WarehousesModule`, `StockMovementsModule`, `MaterialRequestsModule`. |
| Achats | `PurchaseOrdersModule`, `DeliveriesModule`. |
| Opérations | `TasksModule`, `ProgressModule`, `IncidentsModule`. |
| Communication / analytics | `NotificationsModule`, `ReportsModule`, `FilesModule`. |

Guards globaux : `ThrottlerGuard` → `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard`, avec
`ResponseInterceptor` et `AllExceptionsFilter`.

### FastAPI

| Endpoint | Rôle |
| --- | --- |
| `GET /api/v1/health` | État du service, mode `simulation-locale`. |
| `POST /api/v1/predictions/recompute` | Règles retard, budget, QHSE, rupture à partir de snapshots. |
| `GET/POST/DELETE /api/v1/rag/documents[...]` | Corpus en mémoire, chunking + TF-IDF. |
| `POST /api/v1/rag/search`, `GET /api/v1/rag/history`, `GET /api/v1/rag/stats` | Recherche, historique, statistiques. |
| `POST /api/v1/vision/analyze`, `GET /api/v1/vision/analysis-types` | Détections simulées, validation MIME/taille. |

---

## 6. Modèle de données et relations

Convention : frontend = IDs lisibles (`u1`, `p1`, `cl1`, `e1`) ; backend = `ObjectId` MongoDB.
Ne jamais mélanger les deux dans un test ou un futur mapping HTTP.

```mermaid
erDiagram
  CLIENT ||--o{ PROJECT : clientId
  USER ||--o{ PROJECT : "projectManagerId / siteManagerId"
  USER }o--o{ PROJECT : assignedProjects
  PROJECT ||--o{ TEAM : teamIds
  PROJECT ||--o{ EMPLOYEE : employeeIds
  TEAM }o--o{ EMPLOYEE : memberIds
  TEAM ||--|| EMPLOYEE : leadId
  SUPPLIER ||--o{ MATERIAL : supplierId
  WAREHOUSE ||--o{ MATERIAL : warehouseId
  PROJECT ||--o{ WAREHOUSE : projectId
  MATERIAL ||--o{ INVENTORY : "materialId + warehouseId"
  PROJECT ||--o{ MATERIAL_REQUEST : projectId
  USER ||--o{ MATERIAL_REQUEST : "requestedById / approvedById"
  MATERIAL_REQUEST ||--o| PURCHASE_ORDER : purchaseOrderId
  SUPPLIER ||--o{ PURCHASE_ORDER : supplierId
  PURCHASE_ORDER ||--o{ DELIVERY : purchaseOrderId
  SUPPLIER ||--o{ DELIVERY : supplierId
  WAREHOUSE ||--o{ DELIVERY : warehouseId
  MATERIAL ||--o{ DELIVERY_ITEM : "items[].materialId"
  DELIVERY ||--o{ STOCK_MOVEMENT : deliveryId
  MATERIAL ||--o{ STOCK_MOVEMENT : materialId
  WAREHOUSE ||--o{ STOCK_MOVEMENT : "warehouseId / destinationWarehouseId"
  PROJECT ||--o{ TASK : projectId
  TASK ||--o| TASK : parentTaskId
  TASK }o--o{ EMPLOYEE : assigneeIds
  TEAM ||--o{ TASK : teamId
  PROJECT ||--o{ PROGRESS_UPDATE : projectId
  TASK ||--o| PROGRESS_UPDATE : taskId
  PROJECT ||--o{ INCIDENT : projectId
  USER ||--o{ INCIDENT : "reportedById / correctiveActions.assignedToId"
  USER ||--o{ AUDIT_LOG : "userId / actorId"
  USER ||--o{ NOTIFICATION : "userId / actorId"
  USER ||--o{ CONVERSATION : userId
  USER ||--o{ RAG_DOCUMENT : uploadedById
  PROJECT ||--o| RAG_DOCUMENT : projectId
  USER ||--o{ CV_ANALYSIS : uploadedById
  PROJECT ||--o| CV_ANALYSIS : projectId
  USER ||--o{ FILE : uploadedById
  PROJECT ||--o| FILE : projectId
```

Points d'attention :

- Périmètre CLIENT : `clientId` direct, sinon dérivé des projets assignés ; plusieurs clients →
  `null`. `teamIds` n'est **pas** utilisé pour ce périmètre.
- Chaîne d'achat : `MaterialRequest` → `PurchaseOrder` → `Delivery` → quantité **acceptée** →
  `StockMovement`/`Inventory`.
- `Task.dependencies` est une relation many-to-many auto-référente en plus de `parentTaskId`.
- Audit : acteur explicite prioritaire, sinon `currentUserId()` connecté, sinon `'system'`.
- Auth backend : `RefreshToken`, `OtpChallenge`, `PasswordResetTicket`, `LoginAttempt`, `IpThrottle`
  → tous liés à `User`.
- Droits persistés : `RolePermissionConfig` (matrice par rôle) et `UserPermissionOverride` (par user).

---

## 7. Corrections appliquées

| Fichier | Cause | Correction | Preuve |
| --- | --- | --- | --- |
| `projects.mock-service.ts` | Snapshot audit pris après mutation de restauration. | Capture avant mutation. | Suite frontend. |
| `ProjectForm.tsx` | `!lat`/`!lng` rejetaient `0` ; code requis à tort. | `Number.isFinite`, code optionnel. | `tsc` + lint + build. |
| `client-scope.ts` | `teamIds` comparés à des IDs utilisateur. | Comparaison supprimée. | `mock-workflows.test.ts`. |
| `rag.mock.ts` | Priorité `||` sur le ternaire de tri. | Comparateur parenthesé. | `ai-reports.test.ts`. |
| `delivery-tracking.service.ts` | `delayed` toujours `0`. | ETA calculé. | Test réception partielle. |
| `MaterialsEnhanced.tsx` | Matériaux supprimés réinjectés depuis `extras`. | Service source unique. | Suite frontend. |
| `Progress.tsx` | Tri sur date formatée. | Tri ISO. | Test planning/avancement. |
| `IncidentDetail.tsx` | « Introuvable » masquait l'erreur. | Erreur avant, retry. | Suite frontend. |
| `AuditLogs.tsx` | `u1` et IP fixes inventés. | `currentUserId()`, IP supprimée. | `mock-workflows.test.ts`. |
| `reports.mock-service.ts` | KPI statiques et périmètre faux. | Recalcul filtré. | `ai-reports.test.ts`. |
| `Dashboard.tsx` | KPI exposés hors droits. | Filtrage permissions/client. | Suite frontend. |
| Pages IA / Planning / Materials | Actions sensibles non gardées. | `Can`, confirmations, libellés simulation. | `ai-reports.test.ts`. |
| `ToolCalling.tsx` | State update après démontage. | `mountedRef`. | 3 runs `npm test` propres. |
| `current-user.ts` | Acteur explicite écrasé. | Priorité à l'acteur fourni. | Tests transitions `u2`/`u6`. |
| `procurement.mock-service.ts` | `DRAFT` initial refusé. | `DRAFT` accepté. | Cycle PO testé. |
| `employees.mock-service.ts` | Doublons/responsable externe acceptés. | Rejets explicites. | `mock-workflows.test.ts`. |
| `Employees.tsx` | CRUD équipes incomplet. | CRUD complet dans l'onglet existant. | `mock-workflows.test.ts`. |
| `.github/workflows/ci.yml` | Frontend absent de la CI. | 4 jobs frontend, 12 jobs. | Parsing YAML. |

---

## 8. Tests et validations

| Commande exacte | Résultat |
| --- | --- |
| `cd frontend && npx tsc --noEmit -p tsconfig.app.json && npm test && npm run lint && npm run build` | OK · 8 fichiers / 44 tests · 0 erreur / 35 warnings · build 3 658 modules / 14,08 s |
| `cd backend && npm test && npm run test:cov && npm run lint && npm run build` | OK · 4 fichiers / 42 tests · 100 % statements / 94,93 % branches / 100 % functions / 100 % lines |
| `cd backend-fastapi && python -m pytest -q` | 29 passed, 1 warning pytest-asyncio, 0,74 s |

Sous PowerShell : `cmd /c "cd <dossier> && <commandes>"`.

CI validée par parsing YAML : `frontend-typecheck`, `frontend-tests`, `frontend-lint`,
`frontend-build`, `lint`, `build`, `unit-tests`, `e2e-tests`, `security`, `docker`,
`fastapi-tests`, `deploy-gate`. Résultat du runner distant non lu localement.

---

## 9. Exclusions et restes

Initialement exclus puis **intégrés au lot 7** : `backend/src/common/utils/serialize.util.ts`,
`backend/test/phase1-smoke.e2e-spec.ts`, `backend/vitest.config.e2e.ts`,
`backend/test/{auth,business,rbac}.e2e-spec.ts`, `backend/test/{global-setup,setup-env}.ts`,
`backend/test/helpers/`. Restent exclus volontairement : `backend/.github/` (CI obsolète, le
workflow racine reste canonique) et `backend/test/probe-mms.mjs` (script de diagnostic). Voir §17.

Restes : pas de HTTP branché, pas de vrai LLM/embedding/vision, pas d'export PDF ; backend à durcir
(`@Roles()`, périmètre `CLIENT` serveur, upload multipart, permissions tâches/commandes) ; FastAPI
à sécuriser (JWT, RBAC, payloads bornés) ; i18n arabe/RTL et accessibilité partiels.

---

## 10. Liens

- [`README.md`](../README.md) — documentation principale, Parties I–IX.
- [`SMARTSITE-FINAL-AUDIT.md`](SMARTSITE-FINAL-AUDIT.md) — audit initial avant corrections.
- [`SMARTSITE-IMPLEMENTATION-REPORT.md`](SMARTSITE-IMPLEMENTATION-REPORT.md) — bugs, fichiers, tests.
- [`SMARTSITE-PHASE7-INTEGRATION.md`](SMARTSITE-PHASE7-INTEGRATION.md) — intégration HTTP future.
- [`FRONTEND-REMAINING-WORK.md`](FRONTEND-REMAINING-WORK.md) — rapport frontend 16 points.

---

## 11. PHASE 0 et Étape 1 — ajouts (20 novembre 2026)

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `docs/SMARTSITE-CURRENT-STATE-AUDIT.md` | Nouveau | Matrice d'état obligatoire (domaines, états `COMPLETED`/`PARTIAL`/`MOCK`/`MISSING`/`NEEDS_VERIFICATION`, fichiers, problèmes, actions, priorités), inventaire des 189 endpoints, tests réellement exécutés, plan ordonné. Mis à jour après le lot 1 (section 9). |
| `backend/src/modules/reports/reports.service.ts` | Modifié | Isolation CLIENT des rapports : achats scopés aux projets authentifiés, alertes stock refusées au CLIENT. |
| `backend/src/modules/reports/reports-isolation.spec.ts` | Nouveau | 7 tests d'isolation et de non-régression des rôles internes. |

Validation du lot 1 : backend **5 fichiers / 49 tests passés**, lint **0 erreur**, `nest build` OK,
`git diff --check` propre. La baisse de couverture agrégée (116 → 560 statements au dénominateur) est
un artefact de mesure lié à l'import de `reports.service.ts` dans le nouveau spec, pas une régression
fonctionnelle. Détails complets dans la section 11 de
[`SMARTSITE-IMPLEMENTATION-REPORT.md`](SMARTSITE-IMPLEMENTATION-REPORT.md).

### Lot 2 — #B7 permissions d'écriture des fichiers

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/modules/files/files.controller.ts` | Modifié | `@Roles(...INTERNAL_ROLES)` sur upload et delete ; lecture inchangée pour `CLIENT`. |
| `backend/src/modules/files/files.service.ts` | Modifié | Refus serveur de `CLIENT` sur upload/delete avant tout effet de bord. |
| `backend/src/modules/files/files-write-isolation.spec.ts` | Nouveau | 7 tests de guards, refus CLIENT et non-régression des rôles internes. |

L'option `projects.update` initialement envisagée a été écartée après lecture de la matrice : les rôles
`SITE_MANAGER`, `PROCUREMENT_MANAGER` et `QHSE_MANAGER` ne la détiennent pas. Solution retenue sans
modifier les 54 permissions. Validation : **6 fichiers / 56 tests passés**, lint 0 erreur, build OK.
Détails dans la section 12 du rapport d'implémentation.

### Lot 3 — #B8 validation des 13 transitions

| Fichier | Nature | Contenu |
| --- | --- | --- |
| 3 fichiers `dto/*.dto.ts` (material-requests, purchase-orders, deliveries) | Modifiés | 5 DTO de classe avec `class-validator`, dont `rejectionReason` requis sur le rejet. |
| 3 contrôleurs correspondants | Modifiés | Remplacement des 13 corps inline par les DTO ; routes et statuts inchangés. |
| `backend/src/modules/transition-dto-validation.spec.ts` | Nouveau | 9 tests de validation runtime et de garde-fou « aucun corps inline ». |

Validation : **7 fichiers / 65 tests passés**, lint 0 erreur, build OK. Détails dans la section 13 du
rapport d'implémentation.

### Lot 4 — #B1-#B5 corrections d'authentification

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/modules/auth/auth.service.ts` | Modifié | Réponse d'inscription identique dans tous les cas (#B1) ; ticket reset consommé après validation (#B3) ; action CAPTCHA transmise (#B5). |
| `backend/src/modules/auth/otp.service.ts` | Modifié | Limites de tentatives et de renvois enforcées dans les filtres atomiques (#B2). |
| `backend/src/modules/auth/token.service.ts` | Modifié | Compte validé avant rotation ; famille révoquée si inactif, aucun jeton émis (#B4). |
| `backend/src/modules/auth/captcha.service.ts` | Modifié | `CAPTCHA_ACTIONS` exporté ; action v3 vérifiée, jetons v2 conservés (#B5). |
| `backend/src/modules/auth/auth-security-regression.spec.ts` | Nouveau | 16 tests de non-régression des 5 correctifs. |

Validation : **8 fichiers / 81 tests passés**, lint 0 erreur (warnings préexistants), build OK.
Détails dans la section 14 du rapport d'implémentation et la section 9 de l'audit d'état courant.

### Lot 5 — #B9 permissions d'écriture des commentaires de tâches

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/modules/tasks/tasks.controller.ts` | Modifié | `POST` et `DELETE /tasks/:id/comments` passent de `tasks.read` à `tasks.update` ; le `GET` reste en `tasks.read`. |
| `backend/src/modules/tasks/tasks-comment-permissions.spec.ts` | Nouveau | 6 tests : gardes des 3 routes, aucune capacité perdue pour les 4 rôles ayant `tasks.read`, refus CLIENT, invariant 7 rôles / 54 permissions. |

Validation : **9 fichiers / 87 tests passés**, lint 0 erreur (warnings préexistants), build OK.
Détails dans la section 15 du rapport d'implémentation et la section 9 de l'audit d'état courant.

### Lot 6 — suite de l'isolation CLIENT (#B6)

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/modules/reports/reports.service.ts` | Modifié | Dashboard CLIENT sans projet : `taskAggregation([])` au lieu de `null`, plus de compteurs globaux. |
| `backend/src/modules/files/files.service.ts` | Modifié | `isPublic` ne contourne plus l'anti-IDOR pour un CLIENT ; rôles internes et auteur inchangés. |
| `backend/src/modules/progress/progress.service.ts` | Modifié | `list()` et `stats()` intersectent le scope avec le projet demandé au lieu de l'écraser. |
| `README.md` | Modifié | Documentation `isPublic` alignée sur le comportement sécurisé (décision utilisateur). |
| `backend/src/modules/client-scope-regression.spec.ts` | Nouveau | 11 tests de non-régression des 3 correctifs. |

Validation : **10 fichiers / 98 tests passés**, lint 0 erreur (warnings préexistants), build OK.
Détails dans la section 16 du rapport d'implémentation et la section 9 de l'audit d'état courant.

### Lot 7 — Intégration et exécution de la suite E2E

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/vitest.config.e2e.ts` | Modifié | `globalSetup`, `setupFiles`, `fileParallelism: false`, timeouts 60 s / 180 s. |
| `backend/test/global-setup.ts` | Nouveau | Un seul `MongoMemoryServer` partagé, URI écrite dans un fichier temporaire. |
| `backend/test/setup-env.ts` | Nouveau | Lit l'URI dans chaque worker et injecte l'environnement de test. |
| `backend/test/helpers/test-app.helper.ts` | Nouveau | Fabrique l'app NestJS par base de données isolée et fournit `seedAndMintToken()`. |
| `backend/test/{auth,rbac,business}.e2e-spec.ts` | Nouveaux | 57 tests : auth/OTP/reset, matrice RBAC, projets/commandes/incidents. |
| `backend/test/phase1-smoke.e2e-spec.ts` | Modifié | Réutilise le serveur MongoDB global. |
| `backend/src/common/utils/serialize.util.ts` | Modifié | Requis par les E2E : sérialisation des documents Mongoose hydratés (cycle `$__`, `toObject()`), sans lui 3 tests échouent. |

Validation : **4 fichiers / 57 tests E2E passés** (`npm run test:e2e`) et **10 fichiers / 98 tests unitaires passés** ; lint 0 erreur, build OK.
Détails dans la section 17 du rapport d'implémentation et la section 9 de l'audit d'état courant.

## Étape 2 — Intégration auth

### Lot 1 — Client HTTP, configuration et reCAPTCHA v3

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `frontend/.env.example` | Nouveau | `VITE_AUTH_MODE=demo`, `VITE_API_BASE_URL`, `VITE_RECAPTCHA_SITE_KEY` vide ; aucune valeur secrète. |
| `frontend/.gitignore` | Modifié | `.env`/`.env.*` ignorés, `.env.example` autorisé. |
| `frontend/src/lib/auth-config.ts` | Nouveau | Mode `demo` par défaut et sous Vitest, base URL normalisée, clé reCAPTCHA publique. |
| `frontend/src/lib/auth-token.ts` | Nouveau | Access token en mémoire uniquement, jamais dans `localStorage`. |
| `frontend/src/lib/api.ts` | Nouveau | Enveloppe déballée, `ApiError`, `credentials: 'include'`, refresh 401 single-flight. |
| `frontend/src/lib/recaptcha.ts` | Nouveau | Actions exactes `register` / `login` / `forgot_password`. |
| `frontend/src/lib/{api,recaptcha}.test.ts` | Nouveaux | 15 tests : enveloppe, erreurs, refresh concurrent, configuration, actions CAPTCHA. |

Validation : typecheck OK · **10 fichiers / 59 tests passés** · lint **0 erreur / 35 warnings préexistants** · build OK.
Détails dans la section 18 du rapport d'implémentation et la section 9-bis de l'audit d'état courant.

### Lot 2 — Fournisseur auth API et état OTP

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `frontend/src/services/api/auth.api-service.ts` | Nouveau | Login OTP, verify/resend, register sans auto-login, forgot/reset, `me`, change-password, logout HTTP ; mapping `PublicUser` → `User` sans conversion d'ObjectId. |
| `frontend/src/stores/auth-store.ts` | Modifié | Challenges OTP/reset, `restoreSession()`, `isRestoring`, permissions serveur en mode API, raccourcis démo désactivés. |
| `frontend/src/hooks/usePermission.ts` | Modifié | Source de vérité : permissions backend en API, matrice locale en démo. |
| `frontend/src/services/api/auth.api-service.test.ts` | Nouveau | 11 tests du fournisseur API. |
| `frontend/src/stores/auth-store.api.test.ts` | Nouveau | 9 tests du store en mode API simulé. |

Validation : typecheck OK · **12 fichiers / 79 tests passés** · lint **0 erreur / 35 warnings préexistants** · build OK (3663 modules).
Détails dans la section 19 du rapport d'implémentation et la section 9-bis de l'audit d'état courant. Écarts #F7 (référence de challenge reset absente côté backend) et #F8 (écrans non câblés) documentés avant le lot 3.

### Lot 3 — Écrans auth, bootstrap et paramètres API

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `frontend/src/pages/Login.tsx` | Modifié | Écran OTP (email masqué, compte à rebours, renvoi, annulation), raccourcis démo masqués en API, reset générique sans `challengeId`. |
| `frontend/src/pages/Register.tsx` | Modifié | Validation alignée sur `RegisterDto`, redirection `/login` sans session ; démo inchangée. |
| `frontend/src/App.tsx` | Modifié | `SessionBootstrap` + `isRestoring`, gardes utilisant `permissionsFor()`. |
| `frontend/src/pages/settings/Settings.tsx` | Modifié | Profil verrouillé en API, mot de passe via API, textes conformes au mode. |
| `frontend/src/test/api-auth-screens.test.tsx` | Nouveau | 10 tests UI des parcours API avec contrôles de non-régression démo. |

Validation : typecheck OK · **13 fichiers / 89 tests passés** · lint **0 erreur / 35 warnings préexistants** · build OK (13,31 s).
Détails dans la section 20 du rapport d'implémentation et la section 9-bis de l'audit d'état courant. #F8 résolu ; #F7 reste ouvert côté backend.

### Complément — limite d'upload unique (#B15)

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/modules/files/file-upload-options.ts` | Nouveau | Conversion de `MAX_UPLOAD_MB` en octets, avec repli à 10 Mo. |
| `backend/src/modules/files/files.module.ts` | Modifié | `MulterModule.registerAsync()` injecte `ConfigService`. |
| `backend/src/modules/files/files.controller.ts` | Modifié | Retrait du plafond littéral de 20 Mo. |
| `backend/src/modules/files/file-upload-options.spec.ts` | Nouveau | 3 tests de la limite et du câblage Multer. |

Validation : **11 fichiers / 101 tests backend passés**, lint 0 erreur, build OK. Le driver S3/minIO reste différé ; `#B15` est clos pour la partie limite.

### Étape 7, lot UX — navigation et isolation (#F1, #F2, #F4, #F5, #F6)

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `frontend/src/constants/route-access.ts` | Nouveau | Gardes de routes partagés entre `App.tsx` et les tests de parité. |
| `frontend/src/constants/navigation.ts` | Modifié | Permissions IA (`ai.read` / `ai.use`), Achats `any`, rôles centralisés. |
| `frontend/src/App.tsx` | Modifié | Routes dérivées de `routeGuard()` ; redirection publique unifiée. |
| `frontend/src/utils/home-route.ts` | Nouveau | Destination sûre par rôle (CLIENT → portail, invité → login). |
| `frontend/src/pages/Unauthorized.tsx` | Modifié | Retour contextuel sans boucle. |
| `frontend/src/components/dashboard/CommandPalette.tsx` | Modifié | Aucune recherche portefeuille pour CLIENT (isolation des données). |
| `frontend/src/pages/users/Users.tsx` | Modifié | Réinitialisation clairement étiquetée « simulation » en démo. |
| `frontend/src/test/route-access.test.ts`, `nav-rbac.test.tsx`, `command-palette.test.tsx` | Nouveaux | 10 tests de parité, RBAC et isolation. |

Validation : typecheck OK · **16 fichiers / 149 tests frontend passés** · lint 0 erreur / warnings préexistants · build OK. Détails dans la section 33 du rapport d'implémentation.

### Étape 2, lot `#F7` — référence de reset par email uniquement

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/modules/auth/auth.service.ts` | Modifié | La vraie `challengeId` part dans l'email de reset (et sur le resend `password_reset`), jamais dans la réponse API. |
| `backend/src/modules/mail/mail.templates.ts` | Modifié | Référence + code dans le template `reset-password`, avec échappement HTML via `infoRow()`. |
| `backend/src/modules/mail/mail.templates.spec.ts` | Nouveau | 2 tests du contenu et de l'échappement. |
| `backend/src/modules/auth/auth-security-regression.spec.ts` | Modifié | 3 tests du canal de confiance et de l'anti-énumération. |
| `backend/test/auth.e2e-spec.ts` | Modifié | Parcours réel register → forgot → outbox mail → verify → rejet du rejeu. |
| `frontend/src/stores/auth-store.ts` | Modifié | Plus de `challengeId` stockée ; `verifyResetOtp(code, reference)` valide le format 24 hex. |
| `frontend/src/pages/Login.tsx` | Modifié | Trois étapes : demande, référence + code, nouveau mot de passe. |
| `frontend/src/stores/auth-store.api.test.ts`, `frontend/src/test/api-auth-screens.test.tsx` | Modifiés | Parcours explicite et référence invalide couverts. |

Validation backend : **12 fichiers / 106 tests**, E2E **4 fichiers / 58 tests**, lint 0 erreur, build OK.
Validation frontend : typecheck OK · **16 fichiers / 150 tests** · lint 0 erreur · build OK. Détails dans la section 34 du rapport. `#F7` est clos.

### Étape 4, lot H1 — limite brute du corps FastAPI

`app/body_limit.py` **nouveau** (ASGI : `Content-Length` + comptage des chunks), `app/errors.py` (code 413),
`app/config.py`, `.env.example` (`SMARTSITE_MAX_REQUEST_BODY_BYTES`) et `app/main.py` (middleware).
`tests/test_body_limit.py` **nouveau** : 3 tests. Validation Python 3.11 : **3 passed**.
Détails dans la section 35 du rapport.

### Étape 4, lot H2 — introspection du `sid` NestJS

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/config/configuration.ts` | Modifié | `internal.serviceToken` depuis `INTERNAL_SERVICE_TOKEN`. |
| `backend/src/modules/auth/dto/auth.dto.ts` | Modifié | `IntrospectSessionDto` validé. |
| `backend/src/modules/auth/auth.service.ts`, `auth.controller.ts` | Modifiés | `POST /auth/internal/session` protégé par secret partagé (`timingSafeEqual`) ; délègue à `isSessionActive()`. |
| `backend/test/helpers/test-app.helper.ts`, `test/auth.e2e-spec.ts` | Modifiés | Secret de test, `sessionId` minté, 2 tests actif/révoqué et refus sans secret. |
| `backend-fastapi/app/session.py` | Nouveau | Introspecteur HTTP fail-closed + variante neutre hors production. |
| `backend-fastapi/app/config.py`, `.env.example`, `app/security.py`, `app/main.py` | Modifiés | 4 réglages, activation auto en production, vérification dans `require_access_token()`. |
| `backend-fastapi/tests/test_session.py` | Nouveau | 15 tests du parcours actif/révoqué et des défaillances. |
| `backend-fastapi/tests/test_security.py` | Modifié | Test production mis à jour pour le nouveau prérequis. |

Validation backend : build OK · **12 fichiers / 106 tests** · E2E **4 fichiers / 60 tests** · lint 0 erreur.
Validation FastAPI : **114 passed**. Détails dans la section 36 du rapport.

### Étape 4, lot H3 — RBAC serveur FastAPI

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend-fastapi/app/permissions.py` | Nouveau | Miroir serveur des 7 rôles / 54 permissions de NestJS, dérivé du `role` signé du JWT. |
| `backend-fastapi/app/security.py` | Modifié | `require_permission(code)` → 403 `auth.permission_denied`. |
| `backend-fastapi/app/routers/{predictions,rag,vision}.py` | Modifiés | GET protégés par `ai.read`, POST/DELETE par `ai.use`. |
| `backend-fastapi/tests/test_permissions.py`, `test_permissions_parity.py` | Nouveaux | 77 tests de RBAC et de parité avec `permissions.ts`. |

Validation FastAPI : **191 passed**. Les champs `permissions`/`isAdmin` forgés dans un JWT valide sont ignorés ; `CLIENT` et les rôles sans IA sont refusés. Détails dans la section 37 du rapport.

### Étape 4, lot H4 — store de limitation partagé (SQLite)

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend-fastapi/app/rate_limit.py` | Modifié | Protocole `RateLimitStore` + `SqliteRateLimitStore` atomique (`BEGIN IMMEDIATE`, cross-process). |
| `backend-fastapi/app/config.py`, `.env.example`, `app/main.py` | Modifiés | `SMARTSITE_RATE_LIMIT_STORE` / `..._SQLITE_PATH`, production → `sqlite` forcé, sélection dans `create_app()`. |
| `backend-fastapi/tests/test_rate_limit_store.py` | Nouveau | 10 tests dont partage entre instances et 16 accès concurrents → 3 autorisés. |
| `backend-fastapi/tests/test_security.py` | Modifié | Test production mis à jour pour le prérequis SQLite. |

Validation FastAPI : **201 passed** (dont avec la configuration CI). Couvre les workers sur un même hôte ; un store Redis resterait nécessaire pour du multi-hôtes. Détails dans la section 38 du rapport.

### Étape 4, lot H5 — concurrence du moteur RAG

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend-fastapi/app/services/rag.py` | Modifié | `RLock` réentrant ; `add`/`list_documents`/`delete`/`search`/`stats` atomiques. |
| `backend-fastapi/tests/test_rag_concurrency.py` | Nouveau | 5 tests `ThreadPoolExecutor` (ajouts, capacité, doublons, historique, suppression concurrente). |

Validation FastAPI : **206 passed**. Détails dans la section 39 du rapport.

### Sécurité — filtre projectId écrasant le périmètre CLIENT

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/src/modules/{warehouses,purchase-orders,deliveries,incidents}/*.service.ts` | Modifiés | Intersection du `projectId` demandé avec les projets accessibles au lieu d'un écrasement. |
| `backend/src/modules/client-scope-regression.spec.ts` | Étendu | 14 tests de non-régression (périmètre CLIENT, projet possédé, rôle interne). |

Validation backend : build OK · unitaires **12 fichiers / 120 tests** · E2E **4 fichiers / 60 tests** · lint 0 erreur. Détails dans la section 40 du rapport.

### Étape 3 — adaptateur API des commentaires de tâches

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `frontend/src/services/api/tasks.api-service.ts` | Modifié | `listComments` / `addComment` / `removeComment` branchés sur les vraies routes NestJS ; `{ content }` seul, jamais de `userId`. |
| `frontend/src/services/planning.service.ts` | Modifié | Façade API + repli démo pour les trois méthodes. |
| `frontend/src/test/api-business.test.ts` | Étendu | 4 tests HTTP (liste, corps strict, validations avant appel, suppression). |

Validation frontend : **16 fichiers / 154 tests**, typecheck OK, lint 0 erreur, build OK. Détails dans la section 41 du rapport.

### Étape 5 — marqueurs de simulation et README FastAPI

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend-fastapi/app/schemas.py` | Modifié | `simulated: true` ajouté à `RagSearchResponse` et `RagStats`. |
| `backend-fastapi/tests/test_api.py`, `test_services.py` | Modifiés | Assertions sur le marqueur (206 tests inchangés). |
| `backend-fastapi/README.md` | Mis à jour | 206 tests, H2/H4 livrés, variables complètes, avertissement « pas d'IA réelle prouvée ». |

Validation FastAPI : **206 passed**. Détails dans la section 42 du rapport.

### Étape 8 — image FastAPI et CI/CD

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend-fastapi/Dockerfile`, `.dockerignore` | Nouveaux | Image Python 3.11 non-root, healthcheck public, contexte de build nettoyé. |
| `backend/docker-compose.yml` | Modifié | Service `ai` optionnel (profil `ai`), store SQLite sur volume, introspection vers NestJS. |
| `.github/workflows/ci.yml` | Modifié | Job `fastapi-docker` (build sans push) ; gate 13 jobs, message « aucun déploiement » explicite. |
| `backend-fastapi/README.md` | Mis à jour | Commandes Docker/compose. |

Validation : `docker compose --profile ai config --quiet` OK, YAML CI valide (13 jobs), FastAPI **206 passed**. Le job CI `fastapi-docker` a échoué une première fois (`requirements.txt` absent du contexte de build) ; correctif `COPY requirements.txt ./` + étape de démarrage et de sonde `/api/v1/health` ajoutée. Avec le daemon Docker démarré, les deux images ont été construites localement et le conteneur FastAPI vérifié (`healthy`, health 200, route protégée 401, service compose `ai` healthy). La stack complète reste bloquée par le `.env` local non valide en production. Détails dans les sections 43 et 44 du rapport.
