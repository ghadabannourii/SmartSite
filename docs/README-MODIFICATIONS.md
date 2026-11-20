# SmartSite AI — README technique des modifications (agent IA)

> Branche : `feature/backend-fastapi` · 20 novembre 2026.
>
> Point d'entrée pour un agent IA : architecture, utilisateurs/rôles, dashboards, modules, relations
> entre entités, corrections, tests et limites. 9 commits de livraison (`cf1dbc1` → `06db204`) plus
> la mise à jour technique courante. Détails exhaustifs : [`SMARTSITE-IMPLEMENTATION-REPORT.md`](SMARTSITE-IMPLEMENTATION-REPORT.md).

## 1. Architecture et frontières

| Composant | Chemin | Rôle | État réel |
| --- | --- | --- | --- |
| Frontend | `frontend/` | React + TypeScript + Vite, pages, RBAC, services mock | **Aucun `fetch`** : données en `localStorage` préfixé `smartsite_`, latence simulée 350 ms. |
| Backend NestJS | `backend/` | API MongoDB, JWT, OTP, rôles/permissions, 28 modules importés dans `AppModule` | Existe mais **non branché** au frontend. |
| Service FastAPI | `backend-fastapi/` | IA simulée déterministe sous `/api/v1` : health, prédictions, RAG, vision | Autonome, **sans JWT/RBAC pour l'instant**. |
| CI | `.github/workflows/ci.yml` | 12 jobs : 4 frontend, 6 backend, 1 FastAPI, 1 gate | Workflow racine canonique. |

Règles respectées : aucun appel HTTP branché, aucun mock supprimé, aucune stack/route réécrite,
aucun identifiant de permission modifié, IA toujours étiquetée « simulation ».

## 2. Ce qui a été livré

| Lot | Fichiers | Rôle |
| --- | --- | --- |
| FastAPI (18) | `backend-fastapi/app/*`, `tests/test_api.py`, `tests/test_services.py`, config | Service IA autonome, 4 tests HTTP + 25 tests services. |
| Backend `test:cov` (1) | `backend/src/common/utils/utils.spec.ts` | 21 tests utilitaires, corrige « No test files found ». |
| Frontend `ccb8006` (62) | `frontend/src/**` : App, composants, ~30 pages, ~21 services mock, types, store, tests + docs | Parcours métier, RBAC, audit, stocks, achats, planning, IA simulée. |
| Passe finale `3e33ef2` (31) | 9 créés / 22 modifiés | 16 tests frontend, 21 specs backend, corrections UI/services, CI frontend, 3 docs de clôture. |
| Docs (3 commits) | `README.md`, `docs/*.md` | Réconciliation des statuts, registre d'audit, ce document technique. |

Fichiers créés par la passe finale : `docs/SMARTSITE-FINAL-AUDIT.md`,
`docs/SMARTSITE-IMPLEMENTATION-REPORT.md`, `docs/SMARTSITE-PHASE7-INTEGRATION.md`,
`frontend/src/test/{mock-workflows,procurement-planning-incidents,ai-reports}.test.ts`,
`backend/src/common/constants/{permissions,workflow-status}.spec.ts`,
`backend/src/common/utils/security-crypto.spec.ts`.

Fichiers modifiés par la passe finale : `.github/workflows/ci.yml`, `README.md`,
`docs/FRONTEND-REMAINING-WORK.md`, 11 pages React (`Dashboard`, `ai/AICopilot`, `ai/ComputerVision`,
`ai/ToolCalling`, `audit/AuditLogs`, `employees/Employees`, `incidents/IncidentDetail`,
`materials/MaterialsEnhanced`, `planning/Planning`, `progress/Progress`, `projects/ProjectForm`) et
8 services mock (`client-scope`, `current-user`, `delivery-tracking`, `employees`, `procurement`,
`projects`, `rag`, `reports`).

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
(Groupe Immobilier Carthage) ; son `clientId` est dérivé de ses projets, pas codé en dur.

### 3.2 Matrice rôles → accès

54 permissions / 17 groupes sont définies de façon identique dans
`frontend/src/constants/permissions.ts` et `backend/src/common/constants/permissions.ts`.
Les permissions effectives = matrice du rôle + overrides par utilisateur (`granted` / `revoked`).

| Rôle | Libellé | Droits clés | Interdits notables |
| --- | --- | --- | --- |
| SUPER_ADMIN | Super Administrateur | Tout : 54 permissions, CRUD users/permissions, audit, settings | Aucun. |
| DIRECTOR | Directeur | Lecture globale, update projets/clients, `orders.approve`, reports/export, audit.read, permissions.read, ai.read/use | CRUD users, permissions.update, suppressions, actions terrain. |
| PROJECT_MANAGER | Chef de Projet | CRUD projets/tâches, materials create/approve, orders.create, reports/export, ai.read/use | users, permissions, audit, orders.approve/cancel, incidents.update/delete. |
| SITE_MANAGER | Chef de Chantier | materials receive/transfer, inventory.adjust, deliveries.receive, tasks create/update, incidents create/update | ai, audit, permissions, users, clients, suppliers, tasks.delete, reports.export. |
| PROCUREMENT_MANAGER | Responsable Achats | suppliers create/update, materials update, orders CRUD/approve/cancel, deliveries.receive, reports/export | projects, tasks, incidents, ai, audit, permissions, users. |
| QHSE_MANAGER | Responsable QHSE | Incidents CRUD complet, reports/export, ai.read, settings.read | tasks, materials, orders, deliveries, suppliers, clients, users, audit. |
| CLIENT | Client | `projects.read`, `reports.read`, `notifications.read` | Tout le reste ; espace scellé `/client/*`. |

Important : `Team.leadId` et `Warehouse.managerId` référencent un **Employee**, pas un User ;
`Task.assigneeIds` référence aussi des Employees. Ne pas confondre `User.id` (`u*`) et
`Employee.id` (`e*`).

## 4. Dashboards et écrans

| Espace | Route | Contenu | Garde |
| --- | --- | --- | --- |
| Dashboard interne | `/dashboard` | KPI projets, employés, incidents, stock, commandes ; KPI « selon vos accès » : tâches, audit 7 j, alertes non lues ; graphiques avancement 6 mois, statuts, carte projets, prédictions IA | Rôles internes ; chaque KPI est conditionné par `usePermission()`. |
| Accueil achats | `/procurement` | commandes, livraisons, fournisseurs | Redirection par rôle + `orders.read`/`deliveries.read`. |
| Accueil QHSE | `/incidents` | incidents, actions correctives | Redirection par rôle + `incidents.read`. |
| Portail client | `/client/*` | overview, progress, milestones, reports, documents, messages, profile | `allowedRoles: ['CLIENT']` ; zones autorisées `/client`, `/notifications`, `/settings`. |
| IA | `/ai-copilot`, `/ai-predictions`, `/rag`, `/computer-vision`, `/tool-calling` | Copilot, prédictions, RAG lexical, vision simulée, tool calling | `ai.read` ou `ai.use` ; mentions simulation obligatoires. |
| Administration | `/users`, `/permissions`, `/audit`, `/settings`, `/notifications` | Utilisateurs, matrice de droits, journal, préférences, alertes | Permissions dédiées. |

Le garde `ProtectedRoute` lit la matrice **effective** (rôle + overrides) ; `CLIENT` est redirigé vers
`/unauthorized` hors de ses zones. Les redirections de connexion sont définies dans `ROLE_DASHBOARD_REDIRECT`
et `App.tsx` : `/dashboard`, `/procurement`, `/incidents` ou `/client/overview`.

## 5. Modules techniques

### Frontend (`frontend/src`)

| Groupe | Pages / services |
| --- | --- |
| Management | projects, employees/teams, clients, suppliers + `*.mock-service.ts`. |
| Opérations | materials (stock, ETA, réception), procurement (demandes → commandes → livraisons), planning, progress, incidents. |
| Intelligence | Copilot, prédictions, RAG, Computer Vision, Tool Calling, reports + `ai.mock-service.ts`, `rag.mock.ts`. |
| Administration | users, permissions, audit, notifications, settings + stores `auth`/`permissions`/`ui`. |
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

Guards globaux dans l'ordre : `ThrottlerGuard` → `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard`,
avec `ResponseInterceptor` et `AllExceptionsFilter`.

### FastAPI (`backend-fastapi/app`)

| Endpoint | Rôle |
| --- | --- |
| `GET /api/v1/health` | État du service, mode `simulation-locale`. |
| `POST /api/v1/predictions/recompute` | Prédictions déterministes à partir de snapshots projets/matériaux. |
| `GET/POST/DELETE /api/v1/rag/documents[...]` | Corpus documentaire simulé, chunking lexical. |
| `POST /api/v1/rag/search`, `GET /api/v1/rag/history`, `GET /api/v1/rag/stats` | Recherche et observabilité RAG. |
| `POST /api/v1/vision/analyze`, `GET /api/v1/vision/analysis-types` | Détections simulées PPE/s-site/progression/défaut. |

## 6. Modèle de données et relations

Convention : le frontend utilise des IDs lisibles (`u1`, `p1`, `cl1`, `e1`) ; le backend utilise des
`ObjectId` MongoDB. Ne jamais mélanger les deux dans un test ou un futur mapping HTTP.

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

- Périmètre CLIENT : `clientId` direct, sinon dérivé des projets assignés ; si plusieurs clients
  sont possibles, `resolveClientIdForUser()` renvoie `null` (refus de fuite). `teamIds` n'est **pas**
  utilisé pour ce périmètre (correctif apporté).
- Chaîne d'achat : `MaterialRequest` → `PurchaseOrder` → `Delivery` → quantité **acceptée** →
  `StockMovement` / `Inventory`. Une réception partielle ne crédite que la quantité acceptée.
- `Task.dependencies` est une relation many-to-many auto-référente, en plus de `parentTaskId`.
- `AuditLog` et les événements métier utilisent l'acteur explicite quand il est fourni ; sinon
  `currentUserId()` (utilisateur connecté, puis `'system'`).
- collections d'authentification côté backend : `RefreshToken`, `OtpChallenge`, `PasswordResetTicket`,
  `LoginAttempt`, `IpThrottle` → toutes liées à `User`.
- `RolePermissionConfig` et `UserPermissionOverride` portent la matrice de droits persistée.

## 7. Corrections essentielles

- `client-scope.ts` : comparaison `teamIds` ↔ IDs utilisateur supprimée ; `current-user.ts` : acteur
  explicite prioritaire.
- `projects.mock-service.ts` : snapshot d'audit avant mutation ; `AuditLogs.tsx` : utilisateur réel,
  IP fabriquée supprimée.
- `procurement.mock-service.ts` : statut initial `DRAFT` accepté ; stock crédité sur quantité acceptée.
- `employees.mock-service.ts` / `Employees.tsx` : CRUD équipes complet, doublons et responsable hors
  membres rejetés.
- `rag.mock.ts` : comparateur de tri parenthesé (score puis date) ; `reports.mock-service.ts` : KPI et
  périmètre recalculés.
- `ToolCalling.tsx` : `mountedRef` contre les mises à jour après démontage.
- `IncidentDetail.tsx` : erreur affichée avant « introuvable » + retry ; `Progress.tsx` : tri ISO ;
  `MaterialsEnhanced.tsx` : matériaux supprimés non réinjectés ; `ProjectForm.tsx` : coordonnée `0`
  acceptée et code optionnel.
- `.github/workflows/ci.yml` : `frontend/**` ajouté aux `paths`, 4 jobs frontend, 12 jobs au total.

## 8. Validations réelles

| Commande exacte | Résultat |
| --- | --- |
| `cd frontend && npx tsc --noEmit -p tsconfig.app.json && npm test && npm run lint && npm run build` | OK · 8 fichiers / 44 tests · 0 erreur / 35 warnings · build 3 658 modules / 14,08 s |
| `cd backend && npm test && npm run test:cov && npm run lint && npm run build` | OK · 4 fichiers / 42 tests · 100 % statements / 94,93 % branches / 100 % functions / 100 % lines |
| `cd backend-fastapi && python -m pytest -q` | 29 passed, 1 warning pytest-asyncio, 0,74 s |

CI validée par parsing YAML : `frontend-typecheck`, `frontend-tests`, `frontend-lint`, `frontend-build`,
`lint`, `build`, `unit-tests`, `e2e-tests`, `security`, `docker`, `fastapi-tests`, `deploy-gate`.

## 9. Exclusions volontaires et restes

Exclus des commits : `backend/src/common/utils/serialize.util.ts`, `backend/test/phase1-smoke.e2e-spec.ts`,
`backend/vitest.config.e2e.ts`, `backend/.github/`, `backend/test/{auth,business,rbac}.e2e-spec.ts`,
`backend/test/{global-setup,setup-env}.ts`, `backend/test/helpers/`, `backend/test/probe-mms.mjs`.

Restes : pas de HTTP branché, pas de vrai LLM/embedding/vision, pas d'export PDF ; backend à durcir
(`@Roles()`, périmètre `CLIENT` serveur, upload multipart) ; FastAPI à sécuriser (JWT, RBAC, payloads
bornés) ; i18n arabe/RTL et audit responsive/accessibilité partiels ; résultat CI distant non lu.

## 10. Liens

- [`README.md`](../README.md) — documentation principale, Parties I–IX.
- [`SMARTSITE-FINAL-AUDIT.md`](SMARTSITE-FINAL-AUDIT.md) — audit initial avant corrections.
- [`SMARTSITE-IMPLEMENTATION-REPORT.md`](SMARTSITE-IMPLEMENTATION-REPORT.md) — détails complets.
- [`SMARTSITE-PHASE7-INTEGRATION.md`](SMARTSITE-PHASE7-INTEGRATION.md) — intégration HTTP future.
- [`FRONTEND-REMAINING-WORK.md`](FRONTEND-REMAINING-WORK.md) — rapport frontend 16 points.
