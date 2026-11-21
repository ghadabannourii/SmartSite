# SmartSite AI — Audit de l'état réel (PHASE 0)

> Date : 20 novembre 2026 · Branche : `feature/backend-fastapi` · Dernier commit : `6aca26b`
>
> **Périmètre** : audit statique complet du code source, puis exécution réelle des trois suites de
> validation. Le code source est la référence finale ; ce document consigne les écarts avec la
> documentation. **Aucun fichier existant n'a été modifié pendant la PHASE 0**, seul ce document a
> été créé.

> **Mises à jour post-audit (source de vérité)** : les lots suivants ont refermé des écarts listés
> plus bas dans les tableaux historiques. Le rapport d'implémentation sections 32 et suivantes fait
> foi pour ces lots. À ce jour : **#B15 est clos** (limite Multer alignée sur `MAX_UPLOAD_MB` ; S3
> reste différé), **Python 3.11 vérifié localement** (206 tests FastAPI), **#F1/#F2/#F4/#F5/#F6 clos**
> (parité nav↔routes, `/unauthorized` sans boucle, wording démo, palette isolée pour CLIENT — rapport
> section 33), **#F7 clos** (référence de reset transmise par email uniquement — rapport section 34),
> **H1 clos** (limite brute du corps HTTP — section 35), **H2 clos** (introspection `sid` — section 36)
> et **H3 clos** (RBAC serveur depuis les 7 rôles / 54 permissions — section 37) et
> **H4 clos** (store de limitation partagé SQLite — section 38) et
> **H5 clos** (concurrence du moteur RAG — section 39). La production hardening
> FastAPI (H1–H5) est donc complète. Les autres écarts listés plus bas restent ouverts
> tant qu'un rapport postérieur ne dit pas le contraire.

## Légende des états

| État | Signification |
| --- | --- |
| `COMPLETED` | Implémenté réellement, vérifié dans le code (et testé si indiqué). |
| `PARTIAL` | Existe mais incomplet, non sécurisé ou non branché. |
| `MOCK` | Simulation explicite et étiquetée, fonctionnelle pour la démo. |
| `MISSING` | Absent du code. |
| `NEEDS_VERIFICATION` | Non vérifiable par statique seul (runtime, CI distante, concurrence). |

---

## 0. État Git et périmètre

| Domaine | Fonctionnalité | État réel | Fichiers | Problème | Action | Priorité |
|---|---|---|---|---|---|---|
| Git | Branche de travail | `COMPLETED` | — | `feature/backend-fastapi`, HEAD `0946b07` (« fix(scope): close remaining CLIENT data leaks in reports, files and progress ») puis lot 7 E2E. Aucun conflit. | Aucune. | — |
| Git | Travail préexistant non commité | `COMPLETED` (lot 7 pour les E2E) | `backend/.github/`, `backend/test/probe-mms.mjs` | Les 9 chemins E2E (`serialize.util.ts`, `phase1-smoke.e2e-spec.ts`, `vitest.config.e2e.ts`, `auth/business/rbac.e2e-spec.ts`, `global-setup.ts`, `setup-env.ts`, `helpers/`) sont intégrés et exécutés au lot 7. Restent volontairement non suivis : `backend/.github/` (CI obsolète, workflow racine canonique) et `backend/test/probe-mms.mjs` (script de diagnostic ponctuel). | Ne pas écraser ces deux chemins. | — |
| Docs | Écart documentation ↔ code | `PARTIAL` | `backend/AGENTS.md`, `backend/docs/PHASE-0-AUDIT.md`, `.env.example` | `AGENTS.md` affirme un `ObserveModule` câblé et `OBSERVE_APP_KEY/SECRET` : **absent** de `app.module.ts` et de `.env.example`. Docs annoncent « 28 modules » : en réalité 30 imports (28 métier/infra + 2 dynamiques). | Corriger les documents pour refléter le code réel. Ne pas créer de module factice. | P2 |

---

## 1. Frontend (`frontend/`)

### 1.1 Architecture et surface

| Domaine | Fonctionnalité | État réel | Fichiers | Problème | Action | Priorité |
|---|---|---|---|---|---|---|
| Frontend | Stack et démarrage | `COMPLETED` | `frontend/package.json`, `vite.config.ts`, `tsconfig.app.json` | React 18, TS 5.8, Vite 5, Router 6, Zustand 5, TanStack Query 5. Typecheck/tests/lint/build verts. | Aucune. | — |
| Frontend | Routage | `COMPLETED` | `src/App.tsx:145-200` | 40 routes : publiques (`/`, `/login`, `/register`, `/unauthorized`), `/dashboard`, management, opérations, IA, admin, `/client/*`, redirects legacy, 404. | Aucune. | — |
| Frontend | Gardes de route | `COMPLETED` | `src/App.tsx:68-122` | `ProtectedRoute` : non-auth → `/login` ; CLIENT hors zones → `/unauthorized` ; contrôle rôle + permission via matrice live. `PublicRoute` redirige selon le rôle. | Aucune, sauf bugs #F1/#F2 ci-dessous. | — |
| Frontend | Pages | `COMPLETED` | `src/pages/**` (39 `.tsx`) | 32 pages routées + formulaires enfants. États loading/empty/error/success présents (`PageSkeleton`, `EmptyState`, toasts). | Aucune, sauf #F3. | — |
| Frontend | Services mock | `MOCK` | `src/services/mock/*.ts` (24 fichiers) | Persistance `localStorage`, préfixe `smartsite_`, latence 350 ms (`storage.service.ts:5-10`). CRUD métier complet et règles de transitions. | Conserver en mode démo ; prévoir bascule configuration vers API (Phase 1). | P1 |
| Frontend | Stores Zustand | `COMPLETED` | `src/stores/{auth,permissions,ui}-store.ts` | Session persistée `smartsite_auth`, matrice live, i18n FR/EN/AR, thème. Reset préserve `auth`/`ui`/`auth_session` (vérifié, non-bug). | Aucune. | — |
| Frontend | RBAC | `COMPLETED` | `src/constants/permissions.ts`, `permission-catalog.ts`, `src/hooks/usePermission.ts`, `src/components/common/PermissionGate.tsx` | 7 rôles, 54 permissions, 17 groupes. `Can`, `IfPermission`, hooks `usePermission/useAnyPermission`, nav filtrée. | Voir #F1 (nav IA non alignée). | P1 |
| Frontend | Typage entités | `COMPLETED` | `src/types/index.ts` (575 lignes) | Interfaces pour toutes les entités, unions de statuts, `PaginatedResult<T>`, `ApiResponse<T>`. Aucun ID branding, aucun type généré depuis OpenAPI. | Générer/aligner les types lors du branchement API. | P2 |
| Frontend | Validation formulaires | `COMPLETED` | Zod dans 15+ pages | `safeParse` + mapping `path` → erreurs champ. Validation métier complémentaire dans les services mock. | Aucune, sauf #F3. | — |
| Frontend | Client HTTP | `COMPLETED` (étape 2, lot 1) | `src/lib/api.ts`, `src/lib/auth-token.ts` | Client `fetch` centralisé : enveloppe `{success,data}`, `ApiError` typée, `credentials: 'include'`, bearer en mémoire, **refresh 401 single-flight** (une seule rotation pour N requêtes concurrentes). Aucun `useQuery`/`useMutation` ajouté ; le mode `demo` reste le défaut. | Aucune. | — |
| Frontend | Fournisseur auth API + état OTP | `COMPLETED` (étape 2, lot 2) | `src/services/api/auth.api-service.ts`, `src/stores/auth-store.ts`, `src/hooks/usePermission.ts` | `authApiService` couvre login OTP, verify/resend, register sans auto-login, forgot/reset, `me`, change-password et logout HTTP. Le store expose `loginChallenge`, `resetChallenge`, `restoreSession()` et les actions OTP ; la démo reste inchangée. | Aucune. | — |
| Frontend | Écrans auth réels et bootstrap | `COMPLETED` (étape 2, lot 3) | `src/pages/Login.tsx`, `src/pages/Register.tsx`, `src/App.tsx`, `src/pages/settings/Settings.tsx` | Écran OTP (code masqué, compte à rebours, renvoi, annulation), 7 raccourcis démo masqués en API, register sans auto-login (redirect `/login`), `SessionBootstrap` avec `isRestoring`, permissions serveur dans les gardes, paramètres sans ObjectId envoyé au mock. | #F7 clos : référence + code saisis depuis l'email (section 34). | — |
| Frontend | Configuration environnement | `COMPLETED` (étape 2, lot 1) | `frontend/.env.example`, `frontend/.gitignore`, `src/lib/auth-config.ts` | `VITE_AUTH_MODE` (défaut `demo`, forcé `demo` sous Vitest), `VITE_API_BASE_URL`, `VITE_RECAPTCHA_SITE_KEY`. `.env`/`.env.*` ignorés, `.env.example` seul versionné, aucune valeur secrète. | Aucune. | — |
| Frontend | Projets + référentiels (API) | `PARTIAL` (étape 3, lots 1-3) | `src/services/api/{projects,clients,users,employees}.api-service.ts`, `src/services/api/team-conflicts.ts`, `src/services/{projects,clients,users,employees}.service.ts`, `src/pages/projects/*`, `src/pages/employees/*`, `src/pages/Dashboard.tsx`, `src/components/dashboard/CommandPalette.tsx` | Façades démo/API basées sur `isApiMode()` : CRUD projets/clients/utilisateurs **et employés/équipes** via les endpoints NestJS réels, stats projets et historiques d'audit réels. Les bascules de statut passent par `PATCH` (aucune route dédiée) et les conflits d'équipe sont dérivés des lignes chargées depuis l'API. La corbeille/restauration projet, sans endpoint backend, reste masquée en API et échoue explicitement. | Création d'utilisateur (mot de passe non collecté) et autres domaines métier (lots suivants). | P1 |
| Frontend | Planning & tâches (API) | `PARTIAL` (étape 3, lot 3) | `src/services/api/tasks.api-service.ts`, `src/services/planning.service.ts`, `src/pages/planning/Planning.tsx`, `src/pages/projects/ProjectDetail.tsx`, `src/pages/Dashboard.tsx` | CRUD tâches et stats réels via `/tasks`, `/tasks/stats`, `/tasks/:id/status` ; `getAll()` parcourt la liste paginée (pas de `/tasks/all`). Les 13 transitions du backend font foi ; `isLate` est dérivé localement des dates API. Les commentaires de tâches restent démo (aucun branchement UI). | Brancher les commentaires de tâches puis les autres domaines opérationnels. | P1 |
| Frontend | Relevés d'avancement (API) | `PARTIAL` (étape 3, lot 4) | `src/services/api/progress.api-service.ts` (nouveau), `src/services/progress.service.ts` (nouveau), `src/pages/progress/Progress.tsx`, `src/test/api-business.test.ts` | CRUD réel via `GET /progress` paginé, `GET /progress/:id`, `POST /progress`, `POST /progress/:id/validate`, `DELETE /progress/:id`, stats `GET /progress/stats` et historique dérivé de `GET /audit-logs?module=Progress`. `taskIds[]` démo → premier `taskId` backend ; validateur issu du token (aucun `validatedById` envoyé) ; pas d'endpoint matériels par relevé ni de liste dédiée : `getMaterials()` renvoie `[]` en API. La garde d'écriture API utilise `tasks.update` (le backend l'exige), la démo garde `projects.update`. | Matériels par relevé et commentaires : exposer un endpoint backend avant de brancher ; autres domaines opérationnels. | P1 |
| Frontend | Notifications (API) | `PARTIAL` (étape 3, lot 5) | `src/services/api/notifications.api-service.ts` (nouveau), `src/services/notifications.service.ts` (nouveau), `src/pages/notifications/Notifications.tsx`, `src/components/dashboard/DashboardLayout.tsx`, `src/pages/Dashboard.tsx`, `src/test/api-business.test.ts` | Liste paginée `GET /notifications` (bouclée, pas de route supposée), compteur `GET /notifications/count`, détail, `PATCH /notifications/mark-read`/`mark-all-read`/`:id/mark-unread`, `DELETE /notifications/:id`/`all`. Le backend scopant tout au destinataire authentifié, le `userId` démo est ignoré en API et jamais envoyé ; `recipientId` est mappé vers `userId`. Préférences désormais branchées au lot 6 via `/settings/preferences`. `POST /notifications` (admin) non exposé. | Pushes temps réel : exposer un endpoint backend avant de brancher ; portail client et autres domaines opérationnels. | P1 |
| Frontend | Préférences utilisateur (API) | `PARTIAL` (étape 3, lot 6) | `src/services/api/settings.api-service.ts` (nouveau), `src/services/settings.service.ts` (nouveau), `src/pages/settings/Settings.tsx`, `src/services/notifications.service.ts`, `src/test/api-business.test.ts`, `src/test/api-auth-screens.test.tsx` | Lecture/écriture/réinitialisation réelles via `GET /settings/preferences`, `PATCH /settings/preferences` et `POST /settings/preferences/reset`. Le `userId` démo est ignoré : le backend tire l'acteur du jeton ; la whitelist `UpdateUserPreferencesDto` est appliquée (`userId`, `updatedAt`, champs inconnus supprimés) et les réponses malformées retombent sur des valeurs sûres. Les routes plateforme `GET/PATCH /settings` restent intactes. | Pushes temps réel et traduction des préférences en envoi effectif ; autres domaines opérationnels. | P1 |
| Backend ↔ Frontend | Comptes utilisateurs (API) | `COMPLETED` (étape 3, lots 1 et 7) | `src/stores/auth-store.ts`, `src/pages/users/Users.tsx`, `src/services/users.service.ts`, `src/services/api/users.api-service.ts` | `updateUser()` appelle `PATCH /users/:id` via la façade avec un ObjectId opaque ; aucun identifiant backend n'atteint `usersMockService` ni le catalogue `u1`/`u2`. `Users.tsx` collecte désormais le mot de passe initial en API et appelle `POST /users` via la façade ; le mot de passe n'est jamais envoyé au mock ni stocké en `localStorage`. Le bouton de réinitialisation reste démo (aucune route backend dédiée dans `/users`). | Brancher la réinitialisation sur le parcours `/auth/forgot-password` une fois #F7 arbitré. | P2 |
| Frontend | Tests | `COMPLETED` | `src/test/*.test.ts{,x}` (10 fichiers) + `src/lib/{api,recaptcha}.test.ts` + `src/services/api/auth.api-service.test.ts` + `src/stores/auth-store.api.test.ts` | **139 tests exécutés, 139 passés** (44 existants préservés + 15 étape 2 lot 1 + 20 lot 2 + 10 lot 3 + 26 étape 3 lots 1-3 + 10 lot 4 + 7 lot 5 + 5 lot 6 + 2 lot 7). Nouvelle couverture : enveloppe/erreurs/refresh, actions CAPTCHA, mapping `PublicUser`→`User`, OTP, permissions serveur, UI OTP/register/bootstrap/settings, absence d'appel aux mocks en mode API et adapters métier (whitelist DTO, `meta.pageSize`, IDs opaques, écritures employés/équipes, bascules par `PATCH`, conflits dérivés, tâches paginées/transitions/stats, relevés `/progress` paginés/validation/historique d'audit, notifications paginées/scopées destinataire/filtres/mutations, préférences réelles/whitelist/reset/valeurs sûres, création utilisateur avec mot de passe obligatoire/whitelist et refus des opérations sans endpoint). | Combler #F4 écarts de test. | P1 |

### 1.2 Bugs etécarts frontend confirmés

| Domaine | Fonctionnalité | État réel | Fichiers | Problème | Action | Priorité |
|---|---|---|---|---|---|---|
| Frontend | Navigation IA vs gardes | `PARTIAL` | `src/constants/navigation.ts:26,57-61`, `src/utils/nav-access.ts:14`, `src/App.tsx:173-177`, `src/constants/permissions.ts:62-93` | **#F1** : liens IA affichés par rôle statique alors que les routes exigent `ai.read`/`ai.use`. `SITE_MANAGER` et `PROCUREMENT_MANAGER` voient des liens menant à `/unauthorized` ; `QHSE_MANAGER` voit Tool Calling sans `ai.use`. | Résoudre la visibilité via `effectivePermissions` (comme le reste de la nav) ; ajouter test de parité nav↔route. | P1 |
| Frontend | Récupération `/unauthorized` | `PARTIAL` | `src/pages/Unauthorized.tsx:16-22`, `src/App.tsx:66,134,151` | **#F2** : lien unique vers `/dashboard`, or CLIENT en est exclu → boucle `/unauthorized`. | Choisir la destination selon le rôle (`/client/overview` pour CLIENT). Test associé. | P1 |
| Frontend | Écran Matériaux routé | `PARTIAL` | `src/App.tsx:34,165`, `src/pages/materials/MaterialsEnhanced.tsx:1254,1259` | **#F3** : `/materials` utilise `MaterialsEnhanced` dont les boutons Éditer/QR sont des toasts. Le `Materials.tsx` complet n'est atteint que par un test. | Raccorder les actions manquantes de `MaterialsEnhanced` au service réel, sans changer la route. | P1 |
| Frontend | Réinitialisation mot de passe | `MOCK` | `src/pages/users/Users.tsx:209-215` | **#F5** : message « email envoyé » mais seule la date `lastLogin` locale est réécrite ; aucun service mail. | Étiqueter clairement « simulation » côté UI en attendant NestJS. | P2 |
| Frontend | IA (5 modules) | `MOCK` | `pages/ai/*`, `services/mock/{ai.mock-service,rag.mock,tool-calling.mock-service}.ts`, `constants/ai-tools.ts` | **#F6** : simulations déterministes correctement étiquetées (Copilot, prédictions, RAG lexical, vision, tool calling). 10 outils : 6 lecture / 4 écriture. Aucun LLM, embedding, vector DB ni inférence. | Conserver le mode simulation ; transformer en Phase 5 sans perdre contrats ni libellés. | P2 |
| Frontend | Tests RBAC/écrans | `PARTIAL` | `src/test/nav-rbac.test.tsx:35-53`, `src/test/screens.test.tsx:8,34` | **#F4** : pas de test d'alignement nav↔garde ni de la boucle #F2 ; les tests d'écran ciblent `Materials.tsx` (non routé). | Ajouter les tests manquants. | P1 |
| Backend ↔ Frontend | Référence de challenge reset | `BLOCKED` | `backend/src/modules/auth/auth.service.ts:330-361,363-378`, `backend/src/modules/mail/mail.templates.ts:158-170` | **#F7** : `POST /auth/forgot-password` répond uniquement `{sent,message}` (anti-énumération) et l'email ne contient que le code OTP. Le client n'a donc aucun `challengeId` à envoyer à `/verify-reset-otp`. Le store le documente et refuse d'inventer une valeur. | Décider d'un canal sûr (référence incluse dans l'email ou endpoint constant-time) avant d'activer l'écran de reset en mode API. | P0 (lot 3) |
| Frontend | #F8 — écrans demo-shaped | `RESOLVED` (étape 2, lot 3) | `src/pages/Login.tsx`, `src/pages/Register.tsx`, `src/App.tsx`, `src/pages/settings/Settings.tsx` | **#F8 corrigé** : `otpRequired` ouvre l'écran de vérification, `register()` redirige vers `/login` sans session en API, `restoreSession()` est appelé au montage derrière `isRestoring`, les gardes utilisent `permissionsFor()` (serveur en API, matrice locale en démo) et les raccourcis démo sont masqués. | Aucune. | — |

---

## 2. Backend NestJS (`backend/`)

### 2.1 Socle, modules et sécurité

| Domaine | Fonctionnalité | État réel | Fichiers | Problème | Action | Priorité |
|---|---|---|---|---|---|---|
| NestJS | Bootstrap / pipeline global | `COMPLETED` | `src/main.ts`, `src/configure-app.ts:32-121` | Helmet, cookie-parser, limits, `RequestIdMiddleware`, `SanitizeMiddleware`, `OriginCheckMiddleware`, CORS allowlist, préfixe `/api/v1`, `ValidationPipe` strict (whitelist/forbid/transform), Swagger, envelope, filtre d'exceptions. | Aucune, sauf #B16. | — |
| NestJS | Graphe de modules | `COMPLETED` | `src/app.module.ts:40-104` | 30 imports : `ConfigModule`, `ThrottlerModule` + **28 modules** métier/infra. 4 guards globaux (`ThrottlerGuard → JwtAuthGuard → RolesGuard → PermissionsGuard`), 1 interceptor, 1 filtre. | Aucune. Corriger la doc « 28 ». | — |
| NestJS | Authentification | `COMPLETED` (lot 4) | `src/modules/auth/{auth,captcha,otp,token}.service.ts`, `auth-security-regression.spec.ts` | Argon2id, JWT access, refresh hachés avec rotation + détection de réutilisation + révocation de famille, OTP, CAPTCHA, throttle persistant. **#B1-#B5 corrigés** : réponse d'inscription identique dans tous les cas, limite OTP et renvois atomiques, ticket reset consommé après validation, rotation refusée pour un compte inactif avant toute écriture, action reCAPTCHA v3 liée à l'endpoint (v2 conservé). | Aucune pour #B1-#B5. | — |
| NestJS | Autorisation | `COMPLETED` | `src/common/guards/{jwt-auth,roles,permissions}.guard.ts`, `src/modules/auth/jwt.strategy.ts:32-60` | Permissions **résolues depuis MongoDB à chaque requête**. 7 rôles / 54 permissions alignés avec le frontend. `@Permissions()` ×162, `@RequireAnyPermissions()` ×6, `@Public()` ×10, `@Throttle()` ×9. `@Roles()` existe mais **0 usage**. | Aucune pour le socle. | — |
| NestJS | Isolation CLIENT serveur | `COMPLETED` (lots 1 + 6) | `projects.service.ts:26-45`, `reports.service.ts:177-192,290-323`, `files.service.ts:218-240`, `progress.service.ts:28-77`, `reports-isolation.spec.ts`, `client-scope-regression.spec.ts` | **#B6 traité**. Lot 1 : achats scopés, alertes stock refusées au CLIENT. Lot 6 : (a) dashboard CLIENT sans projet → `taskAggregation([])` au lieu de `null` (plus de compteurs globaux) ; (b) `isPublic` ne lève plus l'anti-IDOR pour un CLIENT (décision utilisateur, `README.md` mis à jour) ; (c) `progress.list/stats` intersectent le scope au lieu de l'écraser avec `query.projectId`. Revue complète des routes accessibles au CLIENT : projects, notifications, reports, files, auth/me, settings/preferences sont sûres. **Aucun module `documents` ni `milestones` n'existe dans le code** (26 modules réels). | Aucune pour #B6 ; E2E intégrés et exécutés au lot 7. | — |
| NestJS | Validation DTO | `COMPLETED` (lot 3) | 24 fichiers DTO (90 classes), `transition-dto-validation.spec.ts` | **#B8 corrigé** : les 13 corps inline (4 demandes matériel, 6 commandes, 3 livraisons) utilisent désormais 5 DTO de classe avec `class-validator`. `rejectionReason` est requis sur le rejet, conformément à la règle métier existante. Aucun `@Body() body: { ... }` ne subsiste. | Aucune pour #B8. | — |
| NestJS | Permissions fichiers | `COMPLETED` (lot 2) | `src/modules/files/files.controller.ts`, `files.service.ts`, `files-write-isolation.spec.ts` | **#B7 corrigé** : upload et delete exigent désormais `@Roles(...INTERNAL_ROLES)` en plus de `projects.read`, avec refus `CLIENT` dans le service (défense en profondeur). Les 3 routes de lecture restent accessibles au `CLIENT` (portail). Aucun identifiant de permission modifié. **Écart documenté** : l'option `projects.update` initialement envisagée a été écartée après relecture de la matrice — `SITE_MANAGER`, `PROCUREMENT_MANAGER` et `QHSE_MANAGER` ne la détiennent pas et auraient perdu leurs uploads. | Aucune pour #B7 ; #B15 (limites 10/20 Mo) reste ouvert. | — |
| NestJS | Commentaires tâches | `COMPLETED` (lot 5) | `src/modules/tasks/tasks.controller.ts:144-162`, `tasks-comment-permissions.spec.ts` | **#B9 corrigé** : `POST` et `DELETE /tasks/:id/comments` exigent désormais `tasks.update` au lieu de `tasks.read`. `GET /:id/comments` reste en `tasks.read`. Vérification sur la matrice réelle : les 4 rôles ayant `tasks.read` (SUPER_ADMIN, DIRECTOR, PROJECT_MANAGER, SITE_MANAGER) ont tous aussi `tasks.update` — aucune capacité perdue. La règle auteur/modération du service est inchangée. | Aucune pour #B9. | — |
| NestJS | Stockage fichiers | `PARTIAL` | `src/modules/files/files.service.ts:43-69` | Stockage local opérationnel ; driver S3 lève volontairement « not yet configured ». **#B15** : limite Multer 20 Mo vs 10 Mo validés (incohérence doc/effet). | Harmoniser les limites ; implémenter S3/minIO si retenu. | P1 |
| NestJS | Modules AI côté backend | `MISSING` | — | Aucun controller/service AI. Seules les permissions `ai.read`/`ai.use` existent. | Prévoir les endpoints IA en Phase 4/5 (proxy FastAPI). | P1 |
| NestJS | Télémétrie Observe | `MISSING` | `backend/AGENTS.md:28`, `backend/docs/PHASE-0-AUDIT.md:30,45` | **#B12** : documenté mais totalement absent du code et de la config. | Corriger la documentation (pas d'ajout de module fictif). | P2 |
| NestJS | Audit serveur | `COMPLETED` | `src/modules/audit/*` | 3 endpoints, enregistrement des événements, rétention configurée. Vérifier l'absence de secrets/PII dans les charges utiles lors de l'intégration. | Revue ciblée en Phase 1. | P1 |
| NestJS | Tests | `COMPLETED` (lot 7) | 10 `*.spec.ts` (98 cas runtime) + 4 `*.e2e-spec.ts` (57 cas exécutés) | **98 tests unitaires exécutés, 98 passés** (`reports-isolation` 7, `files-write-isolation` 7, `transition-dto-validation` 9, `auth-security-regression` 16, `tasks-comment-permissions` 6, `client-scope-regression` 11). **E2E : 4 fichiers / 57 tests passés** avec un `MongoMemoryServer` unique partagé (lot 7), suite désormais versionnée. | Aucune. | — |

### 2.2 Endpoints réellement disponibles (189, préfixe `/api/v1`)

| Domaine | Base | Méthodes / chemins | État réel | Fichiers | Problème | Action | Priorité |
|---|---|---|---|---|---|---|---|
| Auth | `/auth` | POST `/register`, `/login`, `/verify-login-otp`, `/resend-otp`, `/refresh`, `/logout`, `/logout-all`, `/change-password`, `/forgot-password`, `/verify-reset-otp`, `/reset-password` ; GET `/me`, `/sessions`, `/sessions/history` ; DELETE `/sessions/:sessionId` (15) | `COMPLETED` (lot 4) | `auth.controller.ts`, `auth-security-regression.spec.ts` | #B1-#B5 corrigés, 16 tests. Aucune route ni champ de requête modifié. | — | — |
| Health | `/health` | GET `/`, `/ready` (2) — `@Public()` | `COMPLETED` | `health.controller.ts` | Aucun. | — | — |
| Projects | `/projects` | GET `/stats`,`/all`,`/`,`/:id` ; POST `/` ; PATCH `/:id` ; DELETE `/:id` (7) | `COMPLETED` | `projects.controller.ts` | #B6 partiel (#B16 null guard) | Durcir. | P1 |
| Clients | `/clients` | GET `/stats`,`/all`,`/`,`/:id` ; POST `/` ; PATCH `/:id` ; DELETE `/:id` (7) | `COMPLETED` | `clients.controller.ts` | Aucun bloquant. | — | — |
| Users | `/users` | GET `/stats`,`/`,`/:id`,`/:id/permissions` ; POST `/` ; PATCH `/:id` ; POST `/:id/toggle-status` ; DELETE `/:id` (8) | `COMPLETED` | `users.controller.ts` | Aucun bloquant. | — | — |
| Employees | `/employees` | GET `/stats`,`/all`,`/`,`/:id` ; POST `/` ; PATCH `/:id` ; DELETE `/:id` (7) | `COMPLETED` | `employees.controller.ts` | Aucun. | — | — |
| Teams | `/teams` | GET `/stats`,`/all`,`/`,`/:id` ; POST `/` ; PATCH `/:id` ; DELETE `/:id` (7) | `COMPLETED` | `teams.controller.ts` | Aucun. | — | — |
| Roles | `/roles` | GET `/`,`/:code` ; PUT `/:code/permissions` ; POST `/:code/permissions/toggle`,`/group` (5) | `COMPLETED` | `roles.controller.ts` | Aucun. | — | — |
| Permissions | `/permissions` | GET `/`,`/catalog`,`/matrix`,`/me`,`/roles-with/:permission`,`/overrides`,`/overrides/:userId` ; PUT/DELETE `/overrides/:userId` (9) | `COMPLETED` | `permissions.controller.ts` | Avertissement lint `await-thenable` ligne 22. | Nettoyer. | P2 |
| Suppliers | `/suppliers` | GET `/stats`,`/all`,`/nearby`,`/`,`/:id` ; POST `/` ; PATCH `/:id` ; DELETE `/:id` (8) | `COMPLETED` | `suppliers.controller.ts` | Aucun. | — | — |
| Materials | `/materials` | GET `/stats`,`/all`,`/low-stock`,`/`,`/:id` ; POST `/` ; PATCH `/:id` ; DELETE `/:id` (8) | `COMPLETED` | `materials.controller.ts` | Aucun. | — | — |
| Inventory | `/inventory` | GET `/stats`,`/low-stock`,`/materials/:materialId`,`/warehouses/:warehouseId`,`/`,`/:id` (6) | `COMPLETED` | `inventory.controller.ts` | Aucun. | — | — |
| Warehouses | `/warehouses` | GET `/stats`,`/all`,`/`,`/:id` ; POST `/` ; PATCH `/:id` ; DELETE `/:id` (7) | `COMPLETED` | `warehouses.controller.ts` | Aucun. | — | — |
| Stock movements | `/stock-movements` | GET `/stats`,`/`,`/:id` ; POST `/` (4) | `COMPLETED` | `stock-movements.controller.ts` | Aucun. | — | — |
| Material requests | `/material-requests` | GET `/stats`,`/`,`/:id` ; POST `/`; PATCH `/:id`,`/:id/transition` ; POST `/:id/{submit,approve,reject,cancel}` ; DELETE `/:id` (11) | `COMPLETED` (lot 3) | `material-requests.controller.ts`, `dto/material-requests.dto.ts` | #B8 corrigé (4 DTO validés). Routes et statuts inchangés. | — | — |
| Purchase orders | `/purchase-orders` | GET `/stats`,`/`,`/:id` ; POST `/` ; PATCH `/:id`,`/:id/transition` ; POST `/:id/{submit,approve,reject,send,close,cancel}` ; DELETE `/:id` (13) | `COMPLETED` (lot 3) | `purchase-orders.controller.ts`, `dto/purchase-orders.dto.ts` | #B8 corrigé (6 actions sous `PurchaseOrderActionDto`). | — | — |
| Deliveries | `/deliveries` | GET `/stats`,`/`,`/:id` ; POST `/` ; PATCH `/:id/transition` ; POST `/:id/{receive,dispatch,inspect,reject}` ; DELETE `/:id` (10) | `COMPLETED` (lot 3) | `deliveries.controller.ts`, `dto/deliveries.dto.ts` | #B8 corrigé (3 actions sous `DeliveryActionDto`). | — | — |
| Tasks | `/tasks` | GET `/stats`,`/my`,`/`,`/:id`,`/:id/comments` ; POST `/`,`/:id/comments` ; PATCH `/:id`,`/:id/status` ; DELETE `/:id`,`/:id/comments/:commentId` (11) | `COMPLETED` (lot 5) | `tasks.controller.ts:144-162`, `tasks-comment-permissions.spec.ts` | #B9 corrigé : écritures de commentaires en `tasks.update`, lecture en `tasks.read`. Routes et catalogue 7 rôles / 54 permissions inchangés. | — | — |
| Progress | `/progress` | GET `/stats`,`/`,`/:id` ; POST `/`,`/:id/validate` ; DELETE `/:id` (6) | `COMPLETED` | `progress.controller.ts` | Aucun. | — | — |
| Incidents | `/incidents` | GET `/stats`,`/`,`/:id` ; POST `/` ; PATCH `/:id`,`/:id/transition`,`/:id/corrective-actions/:actionId` ; POST `/:id/corrective-actions` ; DELETE `/:id` (9) | `COMPLETED` | `incidents.controller.ts` | Aucun. | — | — |
| Notifications | `/notifications` | GET `/count`,`/`,`/:id` ; POST `/` ; PATCH `/mark-read`,`/mark-all-read`,`/:id/mark-unread` ; DELETE `/all`,`/:id` (9) | `COMPLETED` | `notifications.controller.ts` | Aucun. | — | — |
| Reports | `/reports` | GET `/dashboard`,`/project-progress`,`/incident-trend`,`/budget-consumption`,`/procurement`,`/stock-alerts`,`/project-status-distribution` (7) | `COMPLETED` (lot 1) | `reports.service.ts:290-323`, `reports-isolation.spec.ts` | #B6 corrigé pour les 2 agrégations : achats scopés aux projets du CLIENT, alertes stock refusées au CLIENT. Aucun ID de permission ni route modifié. | Aucune pour ces 2 endpoints ; revue des autres modules en cours. | — |
| Files | `/files` | GET `/`,`/:id`,`/:id/download` ; POST `/upload` ; DELETE `/:id` (5) | `PARTIAL` (lot 2 #B7 traité) | `files.controller.ts`, `files.service.ts`, `files-write-isolation.spec.ts` | #B7 corrigé (write = rôles internes uniquement, lecture CLIENT conservée) ; #B15 (10/20 Mo, S3) reste ouvert. | Harmoniser les limites ; implémenter le stockage objet. | P1 |
| Audit | `/audit-logs` | GET `/`,`/modules`,`/:id` (3) | `COMPLETED` | `audit.controller.ts` | Aucun. | — | — |
| Settings | `/settings` | GET `/`,`/preferences` ; PATCH `/`,`/preferences` ; POST `/preferences/reset` (5) | `COMPLETED` | `settings.controller.ts` | Aucun. | — | — |
| **Total** | **25 controllers** | **189 endpoints** (GET 95, POST 49, PATCH 23, PUT 2, DELETE 20) | — | `src/modules/**` | 103 `ParseObjectIdPipe`, 30 `@ApiBearerAuth()`. | — | — |

---

## 3. Service FastAPI (`backend-fastapi/`)

| Domaine | Fonctionnalité | État réel | Fichiers | Problème | Action | Priorité |
|---|---|---|---|---|---|---|
| FastAPI | Application / CORS / auth | `COMPLETED` (étape 4, lots 1-4) | `app/main.py`, `app/config.py`, `app/security.py`, `app/errors.py`, `app/rate_limit.py` | `/api/v1`, 4 routeurs. JWT NestJS vérifié sur les 9 routes IA, `/health` public et non limité. `TrustedHostMiddleware` (hôtes configurables), CORS limité aux origines configurées et aux en-têtes `Authorization`/`Content-Type`, `allow_credentials=False`. `/docs`, `/redoc` et `/openapi.json` désactivés par défaut (opt-in dev uniquement). Les erreurs sont normalisées et le débit est limité par session. | Aucune pour la surface HTTP ; garder l'introspection de session pour la production. | — |
| FastAPI | Health | `COMPLETED` | `app/routers/health.py:12-21` | `GET /health` → `status`, `mode=simulation-locale`, `services`, `checkedAt`. Réponse non typée (`dict`). | Typper avec un modèle Pydantic. | P2 |
| FastAPI | Prédictions | `MOCK` | `app/services/predictions.py`, `schemas.py:35-52` | 4 règles déterministes : retard (`gap×2.2 + échéance×4 + incidents×6`), budget (`(consommation−avancement)×140`), QHSE (`incidents×18 + échéance×1.5`), rupture (`pression×fiabilité`). Scores 0–100, seuils 25/50/75, `simulated=True`, `mode=regles-explicables`. **#A1** : échéances dépassées comptées 0 (`max(...,0)`) ; **#A2** : fiabilité multiplie le risque à l'envers ; **#A3** : horodatages non déterministes malgré la mention. | Corriger #A1/#A2 ; documenter #A3 ; garder `simulated=True`. | P1 |
| FastAPI | RAG | `MOCK` | `app/services/rag.py`, `app/routers/rag.py` | 6 endpoints. Chunking 420/60, TF-IDF cosinus sur termes de requête, 4 documents seed, citations `[doc#chunk:n]`, filtre `projectId`, historique et stats. **Aucun embedding, vector DB ni LLM**. **#A6** : `status="draft"` recherchable ; **#A7** : historique non purgé après suppression ; **#A8** : état en mémoire (non persistant, divergent multi-workers) ; **#A13** : IDF calculé avant filtre projet. | Corriger #A6/#A7 ; définir persistance ; conserver `mode=simulation-lexicale`. | P1 |
| FastAPI | Vision | `MOCK` | `app/services/vision.py`, `app/routers/vision.py` | 2 endpoints. PNG/JPEG/WebP, 5 Mo, 6 types d'analyse, détections dérivées de `sha256(filename:type)`, bbox bornés, `simulated=True` + disclaimer. **#A9** : le hash ignore le contenu de l'image ; **#A10** : validation « MIME/taille » sur métadonnées JSON seulement, pas de fichier uploadé. | Ne pas annoncer comme réel ; ajouter `UploadFile` + lecture magic bytes quand la vraie inférence arrivera. | P1 |
| FastAPI | Schémas Pydantic | `COMPLETED` | `app/schemas.py` (15 modèles, 3 alias) | Lot 3 : `StrictModel` refuse `extra` sur tous les modèles ; bornes sur IDs, noms, listes `projects`/`materials`, contenu RAG (20 000 caractères), `sizeBytes` (limite d'upload), `topK`, `contentType`. Marqueurs de simulation conservés sur 5 champs. Reste : `ProjectStatus` alias inutilisé ; bornes de réponse (`RagResult.score`, `Detection.bbox`, `VisionResponse.confidence`) déjà assurées par les services. | Retirer l'alias mort si désiré. | P2 |
| FastAPI | Gestion d'erreurs | `COMPLETED` (étape 4, lot 4) | `app/errors.py`, `app/main.py`, `app/security.py`, `app/routers/rag.py`, `app/routers/vision.py` | Enveloppe unique `{success,statusCode,code,message,errors,requestId,path,timestamp}` + `X-Request-Id` pour 401/400/404/422/429/500. Codes métier `auth.required`, `auth.invalid_token`, `rate_limit.exceeded`, `validation_error`, `vision.invalid_request`, `rag.document_rejected`, `rag.document_not_found`, `not_found`, `internal_error`. Les erreurs Pydantic n'exposent ni valeur reçue ni contexte interne. | Prévoir un adaptateur côté client lors du raccordement (aucun appel aujourd'hui). | P2 |
| FastAPI | Limites / sécurité | `PARTIAL` | `app/main.py`, `app/config.py`, `app/security.py`, `app/schemas.py`, `app/services/rag.py`, `app/rate_limit.py`, `app/errors.py` | Lots 1 à 4 : 401 sans JWT valide, secret partagé, hôtes de confiance, CORS strict, docs désactivées, champs inconnus refusés (422), listes et tailles bornées, corpus/historique RAG plafonnés, 60 requêtes/minute par session, erreurs enveloppées. Restent : pas de RBAC, de limite brute du corps HTTP, d'introspection de session ni de store de rate limit partagé entre workers. | Ajouter RBAC/limite brute et un store partagé si multi-workers. | P1 |
| FastAPI | Tests | `COMPLETED` | `tests/test_api.py` (4), `tests/test_services.py` (27), `tests/test_security.py` (54), `tests/test_rate_limit_errors.py` (11), `tests/conftest.py` | **96 tests exécutés, 96 passés** (voir §5). Couverture : 401 sur les 9 routes protégées, jetons invalides, `/health` public, config fail-fast, docs 404, hôte inconnu, CORS strict, 422 sur champs inconnus/listes trop longues/contenu RAG trop long/valeurs malformées, plafonds RAG, fenêtre fixe et isolation par session du rate limit, enveloppe 400/401/404/422/429 et `X-Request-Id`. Restent : concurrence `RagEngine`, limite brute du corps et Python 3.11 en CI. | Combler ces derniers écarts lors des étapes suivantes. | P2 |
| FastAPI | Intégration NestJS | `MISSING` | `app/security.py`, `backend/src/modules/auth/token.service.ts` | Aucun appel réseau vers FastAPI depuis NestJS ou le frontend. Le contrat JWT est désormais aligné (`JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`) et vérifié côté FastAPI ; la validité de la session `sid` reste à contrôler via NestJS. Corps = `{"projects":[…],"materials":[…]}`. Codes d'erreur et enums français à mapper. | Définir contrats OpenAPI partagés + endpoint d'introspection de session. | P0 |

---

## 4. Cohérence inter-composants

| Domaine | Fonctionnalité | État réel | Fichiers | Problème | Action | Priorité |
|---|---|---|---|---|---|---|
| Cohérence | 54 permissions / 7 rôles | `COMPLETED` | `frontend/src/constants/{permissions,permission-catalog}.ts`, `backend/src/common/constants/permissions.ts` | Parité exacte des clés et matrices (test backend `permissions.spec.ts` ×7). `CLIENT = projects.read, reports.read, notifications.read`. | Aucune. | — |
| Cohérence | Statuts métier | `COMPLETED` | `backend/src/common/constants/enums.ts`, `frontend/src/types/index.ts` | ProjectStatus, TaskStatus, MaterialRequestStatus, PurchaseOrderStatus, DeliveryStatus alignés. `MovementType` backend ajoute `RELEASE_RESERVATION`/`CONSUMPTION` (documenté). | Aucune. | — |
| Cohérence | Conventions d'IDs | `COMPLETED` (avec garde-fou) | `frontend/src/types/index.ts`, `*.schema.ts` | Frontend `u1/p1/cl1/e1`, backend `ObjectId`. Aucun mapping HTTP encore. | Ne jamais mélanger ; mapper explicitement en Phase 1. | P0 |
| Cohérence | Formats de réponses | `PARTIAL` | `backend/src/common/interceptors/response.interceptor.ts`, `backend-fastapi/app/errors.py`, `ApiResponse<T>` frontend (type non utilisé) | Le service FastAPI renvoie désormais la même enveloppe d'erreur que NestJS (`success`, `statusCode`, `code`, `message`, `errors`, `requestId`, `path`, `timestamp`) ; `ApiResponse<T>` n'est toujours pas consommé par le frontend et aucun adaptateur n'existe. | Utiliser l'enveloppe côté client lors du raccordement. | P2 |
| Cohérence | Formats de dates | `PARTIAL` | `schemas.py`, DTO NestJS, frontend | ISO 8601 UTC côté FastAPI, strings ISO côté NestJS, formatting local côté frontend (tri ISO corrigé). | Centraliser le formatage localisé en Phase 7. | P2 |
| Cohérence | Règles métier | `PARTIAL` | `frontend/src/services/mock/*`, `backend/src/modules/*` | Workflows (demande → commande → livraison → stock, incidents, tâches) existent des deux côtés mais **ne partagent pas encore de source de vérité**. Frontend = mémoire locale, backend = MongoDB. | Migration progressive avec mode démo/API explicite (Phase 1). | P0 |
| Cohérence | IA | `PARTIAL` | `frontend/src/pages/ai/*`, `backend-fastapi/*` | Mêmes domaines (Copilot, prédictions, RAG, vision, tool calling) mais contrats distincts, sans pont. Permissions `ai.read/use` côté backend sans endpoint. | Passer par NestJS pour préserver RBAC. | P1 |

---

## 5. Tests réellement exécutés et résultats (20 nov. 2026)

Commandes exactes exécutées localement, telles que demandées :

| Commande | Résultat réel |
|---|---|
| `cd frontend && npx tsc --noEmit -p tsconfig.app.json && npm test && npm run lint && npm run build` | **OK (phase 0)** · typecheck sans erreur · **8 fichiers / 44 tests passés** · lint **0 erreur / 35 warnings** · build ✓ 3658 modules. **OK (étape 2, lot 1)** : typecheck sans erreur · **10 fichiers / 59 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ **3658 modules** en 13,77 s. **OK (étape 2, lot 2)** : typecheck sans erreur · **12 fichiers / 79 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ **3663 modules** en 13,43 s. **OK (étape 2, lot 3)** : typecheck sans erreur · **13 fichiers / 89 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ en 13,31 s. **OK (étape 3, lot 1)** : typecheck sans erreur · **14 fichiers / 98 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ 3672 modules en 28,28 s · `git diff --check` propre. **OK (étape 3, lot 2)** : typecheck sans erreur · **14 fichiers / 108 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ 3673 modules en 13,66 s · `git diff --check` propre. **OK (étape 3, lot 3)** : typecheck sans erreur · **14 fichiers / 115 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ 3675 modules en 24,38 s · `git diff --check` propre. **OK (étape 3, lot 4)** : typecheck sans erreur · **14 fichiers / 125 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ 3677 modules en 14,93 s · `git diff --check` propre. **OK (étape 3, lot 5)** : typecheck sans erreur · **14 fichiers / 132 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ 3679 modules en 14,56 s · `git diff --check` propre. **OK (étape 3, lot 6)** : typecheck sans erreur · **14 fichiers / 137 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ 3681 modules en 15,79 s · `git diff --check` propre. **OK (étape 3, lot 7)** : typecheck sans erreur · **14 fichiers / 139 tests passés** · lint **0 erreur / 35 warnings** (aucun nouveau) · build ✓ 3681 modules en 14,12 s · `git diff --check` propre. |
| `cd backend && npm test && npm run test:cov && npm run lint && npm run build` | **OK (PHASE 0)** · **4 fichiers / 42 tests passés** · couverture **100 % statements (116/116), 94,93 % branches (75/79), 100 % functions (25/25), 100 % lines (109/109)** · lint **0 erreur** · `nest build` OK. **OK (Étape 1, lot 1)** : **5 fichiers / 49 tests passés** · lint **0 erreur** · `nest build` OK · couverture **35,53 % statements (199/560), 21,98 % branches (91/414), 27,67 % functions (31/112), 40,12 % lines (187/466)** — baisse **uniquement due à l'élargissement du dénominateur** : le nouveau spec importe `reports.service.ts` et 9 modules de dépendances (560 statements au lieu de 116), dont `projects.service.ts`, `pagination.dto.ts`, `business.exception.ts`, `mongo.util.ts` et `serialize.util.ts`. Les fichiers précédemment couverts restent à 100 % ; ce n'est pas une régression fonctionnelle. **OK (Étape 1, lot 2)** : **6 fichiers / 56 tests passés** · lint **0 erreur** · `nest build` OK · couverture **34,08 % statements (256/751), 19,43 % branches (103/530), 26,53 % functions (39/147), 37,87 % lines (242/639)** — même phénomène de dénominateur (le spec fichiers importe le contrôleur, le service et l'audit). **OK (Étape 1, lot 3)** : **7 fichiers / 65 tests passés** · lint **0 erreur** · `nest build` OK · couverture **33,55 % statements (256/763), 19,43 % branches (103/530), 24,52 % functions (39/159), 37,17 % lines (242/651)** — dénominateur élargi par les imports DTO des trois modules. **OK (Étape 1, lot 4)** : **8 fichiers / 81 tests passés** · lint **0 erreur** (warnings préexistants uniquement) · `nest build` OK · couverture **31,64 % statements (469/1482), 18,93 % branches (202/1067), 25,17 % functions (74/294), 34,18 % lines (454/1328)** — dénominateur élargi une nouvelle fois par les imports des services auth (le spec charge `AuthService`, `OtpService`, `TokenService`, `CaptchaService` et leurs dépendances). **OK (Étape 1, lot 5)** : **9 fichiers / 87 tests passés** · lint **0 erreur** (warnings préexistants uniquement) · `nest build` OK · couverture **27,95 % statements (478/1710), 16,46 % branches (202/1227), 21,95 % functions (74/337), 30,44 % lines (463/1521)** — le spec de permissions charge le contrôleur, la matrice de rôles et les décorateurs, ce qui élargit encore le dénominateur ; aucune régression fonctionnelle. |
| `cd backend && npm run test:e2e` | **OK (Étape 1, lot 7)** · **4 fichiers / 57 tests passés** en 20,65 s avec `mongodb-memory-server` partagé (`auth`, `rbac`, `business`, `phase1-smoke`). Seuls avertissements : dépréciation Mongoose `new` sur `findOneAndUpdate`/`findOneAndReplace`. |
| `cd backend-fastapi && python -m pytest -q` | **OK** · **29 passed** avant étape 4, **62 passed** après le lot 1 (33 cas JWT/config), puis **68 passed** après le lot 2 (6 cas docs/hôtes/CORS), **85 passed** après le lot 3 (17 cas de bornes et plafonds) et **96 passed** après le lot 4 (11 cas rate limit/erreurs), 1 warning `pytest-asyncio` non bloquant, 1,10 s (Python 3.14 local ; CI fixe 3.11 → `NEEDS_VERIFICATION` en environnement CI). |

Détail frontend (139) : `permissions` 9 · `screens` 8 · `foundations` 7 · `mock-workflows` 6 · `ai-reports` 5 · `procurement-planning-incidents` 5 · `nav-rbac` 3 · `example` 1 · `api` 10 · `recaptcha` 5 · `auth.api-service` 11 · `auth-store.api` 9 · `api-auth-screens` 10 · **`api-business` 50 (9 lot 1 + 10 lot 2 + 7 lot 3 + 10 lot 4 + 7 lot 5 + 5 lot 6 + 2 lot 7)**.

Détail backend unitaire (98 cas runtime) : `utils.spec` 21 · `security-crypto.spec` 9 · `permissions.spec` 7 · `workflow-status.spec` 5 · `reports-isolation.spec` 7 · `files-write-isolation.spec` 7 · `transition-dto-validation.spec` 9 · `auth-security-regression.spec` 16 · `tasks-comment-permissions.spec` 6 · `client-scope-regression.spec` 11. (L'inventaire statique initial ne comptait que 34 blocs `it(` ; les cas paramétrés de `utils.spec` portaient le total exécuté à 42 avant l'Étape 1.)

Détail FastAPI (96) : `test_api` 4 · `test_services` 27 cas (17 fonctions, paramétrages 3+8+2) · `test_security` 54 cas (lot 1 : 9 routes × 2 + 9 jetons invalides + audience liste + health + 4 config ; lot 2 : docs 404, opt-in docs, hôte inconnu, CORS strict, docs production, hôtes configurables ; lot 3 : 4 champs inconnus, 2 listes trop longues, 1 contenu RAG trop long, 8 valeurs malformées, 1 limite RAG invalide) · `test_rate_limit_errors` 11 cas (fenêtre fixe, 429 avec en-têtes, isolation par session, désactivation, `/health` exempt, config env, enveloppes 401/400/404/422/404 générique).

**Non exécutés / non vérifiés** : CI GitHub distante (12 jobs déclarés, résultat du runner non lu), concurrence `RagEngine`, exécution Python 3.11 en CI. Les E2E NestJS sont désormais exécutés et versionnés (lot 7).

---

## 6. Problèmes de sécurité prioritaires (classés)

| Priorité | Problème | Référence | Impact |
|---|---|---|---|
| **P0 — RÉSOLU (étape 4, lot 1)** | Aucune authentification sur les 10 endpoints FastAPI | §3 | Corrigé : JWT NestJS vérifié sur les 9 routes IA ; `/health` seul reste public. |
| **P0 — lots 1 + 6 traités** | Fuite d'agrégats globaux pour `CLIENT` (`procurementByMonth`, `stockAlerts`, dashboard sans projet) | #B6 | **Corrigé** : achats scopés, alertes stock refusées au CLIENT, dashboard sans projet renvoie des totaux à zéro. 18 tests de non-régression. Revue #B6 terminée. |
| **P0 — lot 6 traité** | `isPublic` contourne l'anti-IDOR des fichiers | #B6 | **Corrigé** : un CLIENT doit posséder le projet même pour un fichier public (arbitrage utilisateur, `README.md` mis à jour) ; rôles internes inchangés. |
| **P1 — lot 6 traité** | `progress.list/stats` écrasent le scope avec `query.projectId` | #B6 | **Corrigé** : intersection du scope et du projet demandé, fail closed sur un ID arbitraire. |
| **P0 — lot 2 traité** | Upload/delete de fichiers avec `projects.read` (détenu par `CLIENT`) | #B7 | **Corrigé** : `@Roles(...INTERNAL_ROLES)` + refus serveur `CLIENT`, 7 tests. Lecture CLIENT conservée intentionnellement pour le portail. |
| **P0 — lot 3 traité** | 13 endpoints de transition sans DTO validé | #B8 | **Corrigé** : 5 DTO validés, 9 tests, garde-fou contre les corps inline. |
| **P0 — étape 2 lot 1 traité** | Aucun client HTTP / config d'environnement frontend | §1.1 | **Corrigé** : client `fetch` centralisé, `.env.example`, mode `demo` par défaut, reCAPTCHA v3. Reste à brancher le fournisseur d'API et les écrans (lots 2-3). |
| **P0 — lot 7 traité** | Travail E2E non commité (57 tests) | §0 | **Corrigé** : suite versionnée et exécutée (4 fichiers / 57 tests passés). Le correctif de sérialisation des documents Mongoose est intégré avec elle. |
| **P1 — lot 4 traité** | Énumération de comptes à l'inscription | #B1 | **Corrigé** : réponse strictement identique (message + email masqué) pour compte créé, existant ou en conflit. |
| **P1 — lot 4 traité** | Course sur limite de tentatives OTP | #B2 | **Corrigé** : `attempts < max` et `resends < max` + fenêtre de cooldown dans les filtres atomiques. |
| **P1 — lot 4 traité** | Ticket reset consommé avant validation du mot de passe | #B3 | **Corrigé** : revendication après validation, avant écriture du mot de passe (atomicité conservée). |
| **P1 — lot 4 traité** | Rotation refresh avant validation finale de l'utilisateur | #B4 | **Corrigé** : compte vérifié avant toute écriture ; famille révoquée si inactif/supprimé. |
| **P1 — lot 4 traité** | Action reCAPTCHA non liée | #B5 | **Corrigé** : action v3 liée par endpoint ; jetons v2 (sans score/action) toujours acceptés. |
| **P1 — lot 5 traité** | Commentaires tâches en `tasks.read` | #B9 | **Corrigé** : écritures en `tasks.update`, lecture conservée en `tasks.read`. Aucune capacité retirée ; 7 rôles / 54 permissions inchangés. |
| **P1** | Frontend : nav IA désalignée des gardes, boucle `/unauthorized`, écran Matériaux partiel | #F1-#F3 | Expérience et perception de sécurité dégradées. |
| **P1** | FastAPI : règles retard/fiabilité erronées, état non persistant, erreurs non normalisées | #A1-#A13 | Résultats trompeurs malgré l'étiquette simulation. |
| **P2** | Incohérences documentaires (Observe, « 28 modules », limites upload 10/20 Mo, `INITIAL_ADMIN_*` vs `ADMIN_*`, `FRONTEND_URL` vs `APP_URL`) | #B12, #B15, §0 | Documentation non fiable. |

---

## 7. Plan d'exécution ordonné (dépendances et priorités)

| Étape | Travaux | Dépendances | Priorité | Critère d'acceptation |
|---|---|---|---|---|
| **0 — Audit** | ✅ Réalisé : ce document + 3 audits parallèles + 3 suites exécutées. | Aucune | P0 | Matrice produite, écarts documentés. |
| **1 — Sécurité NestJS** | **Lots 1 ✅ #B6 rapports, 2 ✅ #B7 fichiers, 3 ✅ #B8 DTO, 4 ✅ #B1-#B5 auth, 5 ✅ #B9 commentaires, 6 ✅ suite #B6, 7 ✅ intégration E2E livrés** ; étape terminée. | Étape 0 | **P0** | Tests unitaires verts (98 tests) et E2E verts (57 tests), tous versionnés. Critère rempli. |
| **2 — Auth frontend/backend** | **Lots 1 ✅ client HTTP/config/reCAPTCHA, 2 ✅ fournisseur API + store OTP, 3 ✅ écrans/bootstrap et 4 ✅ #F7 livrés** : la référence de reset vient de l'email, jamais de la réponse API. | Étape 1 (guards fiables) | **P0** | Parcours de connexion et de réinitialisation réels vers NestJS opérationnels. |
| **3 — Intégration métier** | **Lots 1-7 ✅ projets, référentiels, écritures employés/équipes, tâches de planning, relevés d'avancement, notifications, préférences utilisateur et création d'utilisateur livrés** ; migration progressive domaine par domaine avec bascule démo/API explicite : management → stocks → achats → opérations → reporting → portail client. | Étapes 1+2 | **P1** | Chaque domaine branché de l'UI jusqu'à MongoDB ; mode démo intact ; aucun mélange silencieux. Critère partiellement rempli (projets, employés/équipes, tâches, relevés, notifications, préférences et comptes utilisateurs). |
| **4 — Sécurité FastAPI** | **Lots 1 à 3 livrés** : JWT NestJS vérifié (HS256, `exp`/`iss`/`aud`/`type=access`), 9 routes IA protégées, `/health` public, config fail-fast, docs/hôtes/CORS durcis, corps stricts et bornés, plafonds RAG. Restent : rate limit, enveloppe d'erreurs commune, RBAC fin et introspection de session. | Étape 2 (NestJS émetteur) | **P1** (reste) | Critère partiellement rempli : aucun endpoint IA joignable sans jeton valide, entrées bornées ; rate limit, erreurs normalisées et introspection de session restant à faire. |
| **5 — Intégration IA** | Copilot (Ollama), RAG (embeddings + vector store + citations réelles), outils (6 lecture/4 écriture), prédictions ML évaluées, vision (YOLO). **Conserver le mode simulation étiqueté.** | Étapes 3+4 | **P1** | Chaque module declare `mode: real|simulation` ; modèles réels évalués et versionnés avant annonce. |
| **6 — Fonctionnalités complémentaires** | Stockage objet sécurisé, contrats, factures (sans paiement réel), export PDF, notifications temps réel. | Étape 3 | **P2** | Parcours complets et permissions respectées. |
| **7 — UX / i18n / qualité** | Responsive, accessibilité clavier/contrastes, FR/EN/AR RTL, correction #F1-#F5, tests nav↔route. | Étape 3 | **P1** | 0 régression visuelle ; tests d'accessibilité et de parité nav ajoutés. |
| **8 — CI/CD et déploiement** | Docker 3 services + compose, healthchecks, volumes MongoDB, environnements dev/test/staging/prod, observabilité justifiée. | Étapes 1-7 | **P1** | CI 12 jobs verte sur runner ; staging documenté ; aucun identifiant démo en prod. |

Règle de séquencement : une étape bloquante est documentée ; seuls les travaux indépendants se poursuivent. Qualité et intégration réelles priment sur la quantité.

---

## 8. Décisions conservées et limites de cet audit

- Aucune fonctionnalité simulée n'a été supprimée ; aucune route ni identifiant de permission modifié.
- Le travail backend non commité n'a été **ni modifié ni intégré**.
- Les 37 fichiers créés et les 12 commits documentés dans `README-MODIFICATIONS.md` restent la base.
- Cet audit est **statique + exécution des suites locales** ; il ne valide pas le comportement HTTP réel (aucun serveur démarré, aucune base MongoDB contactée, aucun appel FastAPI effectué), conformément à la consigne de préparation uniquement.
- Prochaine action autorisée : **Étape 1**, par petits lots cohérents, avec rapport de validation après chaque lot.

---

## 9. Suivi de l'Étape 1 — lots livrés

### Lot 1 — Isolation CLIENT des rapports (#B6) · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Modifications | `backend/src/modules/reports/reports.service.ts` : `procurementByMonth()` appelle `resolveProjectScope(user, query.projectId)` et ajoute `projectId: { $in: scope }` au `$match` ; `stockAlerts()` retourne `[]` pour `CLIENT` au lieu d'ignorer l'utilisateur. Ajout de `backend/src/modules/reports/reports-isolation.spec.ts` (7 tests). |
| Fichiers concernés | 2 fichiers backend. Aucun autre fichier source, aucune route, aucune permission, aucun mock, aucun test existant modifié. |
| Fonctionnalités ajoutées | Aucune nouvelle fonctionnalité ; durcissement de deux agrégations existantes. |
| Fonctionnalités conservées | 189 endpoints, 7 rôles / 54 permissions, workflows, simulations IA et travail non commité préexistant intacts. Le périmètre des rôles internes est inchangé (aucun filtre ajouté sans `projectId` explicite). |
| Tests exécutés | `npx vitest run src/modules/reports/reports-isolation.spec.ts` → **7/7** ; chaîne backend complète → **5 fichiers / 49 tests passés** ; `npm run lint` → **0 erreur** ; `npm run build` (`nest build`) → **OK**. |
| Résultats réels | Couverture agrégée 35,53 % stmts / 21,98 % branches / 27,67 % funcs / 40,12 % lines après import de `reports.service.ts` dans le spec (dénominateur 116 → 560 statements). Les fichiers couverts auparavant restent à 100 %. Aucun test supprimé ni assoupli. |
| Problèmes restants | #B6 sur les autres modules ; #B8 DTO ; #B1-#B5 auth ; #B9 commentaires ; E2E non commités/non exécutés. |
| Risques | Décision métier assumée : les commandes sans `projectId` sont exclues des rapports CLIENT (fail closed) ; les alertes de stock sont globalement indisponibles au CLIENT car `Material` n'est pas project-scoped. À valider avec le métier si le portail client doit afficher des stocks. |
| Prochaine étape | Lot 2 (livré) : #B7 permissions d'upload/delete de fichiers. |

### Lot 2 — Permissions d'écriture des fichiers (#B7) · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ option annoncée | L'option « passer upload/delete en `projects.update` » a été annoncée avant relecture de la matrice. Le code montre que `SITE_MANAGER`, `PROCUREMENT_MANAGER` et `QHSE_MANAGER` **ne détiennent pas** `projects.update` (`permissions.ts:211-265`). L'appliquer aurait supprimé leurs uploads de chantier/QHSE/achats. Solution retenue : guard de rôles existant + refus serveur, sans toucher aux 54 permissions. |
| Modifications | `files.controller.ts` : `@Roles(...INTERNAL_ROLES)` ajouté à `POST /files/upload` et `DELETE /files/:id`, `@Permissions('projects.read')` conservé partout. `files.service.ts` : `assertWritableActor()` rejette `CLIENT` avant validation/accès disque/DB dans `upload()` et `remove()`. Nouveau `files-write-isolation.spec.ts` (7 tests). |
| Fichiers concernés | 3 fichiers backend. Aucune permission, route, entité, migration ou simulation modifiée. |
| Fonctionnalités ajoutées | Aucune : durcissement de deux routes d'écriture existantes. |
| Fonctionnalités conservées | Lecture des fichiers (liste, métadonnées, download) toujours ouverte à `CLIENT` pour le portail ; capacités d'upload/delete de **tous les rôles internes** inchangées ; 189 endpoints, 7 rôles / 54 permissions intacts. |
| Tests exécutés | Spec dédié **7/7** ; chaîne backend complète **6 fichiers / 56 tests passés** ; lint **0 erreur** (aucun nouveau warning) ; `nest build` OK ; `git diff --check` propre. |
| Résultats réels | Couverture agrégée 34,08 % stmts / 19,43 % branches / 26,53 % funcs / 37,87 % lines (dénominateur 751 statements, le spec important contrôleur + service + audit). Aucun test supprimé ni assoupli. |
| Problèmes restants | #B15 (limite Multer 20 Mo vs service 10 Mo, driver S3 non configuré) ; #B6 autres modules ; #B8 ; #B1-#B5 ; #B9 ; E2E. |
| Risques | Un override MongoDB accordant `projects.update` à un `CLIENT` ne contournera pas le refus de rôle. En revanche, si le portail client doit permettre l'ajout de documents, il faudra créer une permission dédiée avec migration documentée — choix volontairement différé pour préserver l'invariant 54. |
| Prochaine étape | Lot 3 (livré) : #B8 — DTO validés pour les 13 endpoints de transition. |

### Lot 3 — Validation DTO des 13 transitions (#B8) · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Modifications | 5 DTO de classe ajoutés : `MaterialRequestActionDto`, `MaterialRequestRejectActionDto` (`rejectionReason` requis, règle métier existante), `MaterialRequestCancelActionDto`, `PurchaseOrderActionDto`, `DeliveryActionDto`. Les 13 `@Body()` inline sont remplacés dans les 3 contrôleurs. Nouveau `transition-dto-validation.spec.ts` (9 tests). |
| Fichiers concernés | 7 fichiers backend. Aucune route, aucun statut, aucune permission, aucun service métier modifié. |
| Fonctionnalités ajoutées | Aucune : validation runtime appliquée à des endpoints existants. |
| Fonctionnalités conservées | Chemins, statuts cibles, permissions et audit des 13 transitions identiques. Le corps vide reste accepté (champs optionnels) ; seul le typage et la longueur sont désormais vérifiés, conformément au `ValidationPipe` global (whitelist + forbidNonWhitelisted). |
| Tests exécutés | Spec dédié **9/9** ; chaîne backend complète **7 fichiers / 65 tests passés** ; lint **0 erreur**, aucun nouveau warning ; `nest build` OK ; `git diff --check` propre. |
| Résultats réels | Couverture agrégée 33,55 % stmts / 19,43 % branches / 24,52 % funcs / 37,17 % lines (dénominateur 763 statements). Le test de garde-fou vérifie aussi qu'aucun `@Body() body: { ... }` ne subsiste dans les trois contrôleurs. |
| Problèmes restants | #B1-#B5 auth, #B9 commentaires, #B6 autres modules, #B15, E2E non commités. |
| Risques | Champs inconnus désormais rejetés par `forbidNonWhitelisted` : un client qui envoyait `status` dans le corps d'une action fixe recevra 400. C'est le comportement attendu du `ValidationPipe` global, à confirmer lors des tests E2E. |
| Prochaine étape | Lot 4 (livré) : #B1-#B5 — corrections auth. |

### Lot 4 — Corrections d'authentification (#B1-#B5) · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| #B1 — énumération | Une seule méthode privée `registrationResponse(email)` produit la réponse des 3 issues (créé, doublon, conflit de course) : `registered`, message générique identique, `email: maskEmail(email)`. L'email masqué dérive de la valeur **soumise** (déjà connue de l'appelant) : l'E2E non commité attendait ce champ, il est conservé sans rien révéler. |
| #B2 — courses OTP | `verify()` : `attempts: { $lt: challenge.maxAttempts }` ajouté au filtre atomique du `$inc`, avec distinction « code consommé » (400) / « tentatives épuisées » (429) sur échec. `resend()` : mêmes garde-fou atomiques sur `resends < max` et `lastSentAt <= cutoff` (fenêtre de cooldown), avec erreur 429/400 cohérente. |
| #B3 — ticket reset | `resetPassword()` valide d'abord le compte, la politique et la différence avec le mot de passe actuel ; **puis** revendique le ticket avec `{ usedAt: null, expiresAt: { $gt: now } }` ; **puis seulement** écrit le nouveau mot de passe. Un mot de passe invalide ne brûle plus le lien, la double réutilisation reste bloquée. |
| #B4 — rotation refresh | `TokenService.rotate()` lit l'état réel du compte (`role`, `status`, `deletedAt`) **avant** le `findOneAndUpdate` de rotation. Inactif/supprimé → révocation de **toute la famille** (`user_inactive`) et 401, sans nouveau jeton ni signature JWT. Le rôle live remplace l'ancien repli silencieux `?? 'CLIENT'`. |
| #B5 — CAPTCHA | `CAPTCHA_ACTIONS = { register, login, forgotPassword }` exporté ; `assertValid(token, ip, action)` vérifie `payload.action` pour v3 (score ou action présent). Les jetons v2 (ni score ni action) restent valides. Les 3 endpoints passent leur action. |
| Fichiers concernés | `auth.service.ts`, `otp.service.ts`, `token.service.ts`, `captcha.service.ts`, nouveau `auth-security-regression.spec.ts` (16 tests). Aucune route, DTO de requête, permission ou simulation modifiée. |
| Fonctionnalités conservées | 15 endpoints auth, 189 endpoints au total, 7 rôles / 54 permissions, parcours OTP/reset/rotation, format de réponse d'inscription attendu par l'E2E, jetons reCAPTCHA v2. |
| Tests exécutés | Spec dédié **16/16** ; chaîne backend complète **8 fichiers / 81 tests passés** ; lint **0 erreur** (les warnings `Types`/`durationToMs`/`PublicUser` de `auth.service.ts` sont préexistants) ; `nest build` OK ; `git diff --check` propre. |
| Résultats réels | Couverture agrégée 31,64 % stmts / 18,93 % branches / 25,17 % funcs / 34,18 % lines (dénominateur 1482 statements après import des 4 services auth). Aucun test supprimé ni assoupli. |
| Problèmes restants | #B9 commentaires tâches, revue #B6 autres modules, #B15 limites fichiers, E2E non commités/non exécutés. |
| Risques | **Action reCAPTCHA à câbler côté frontend en Étape 2** : les jetons v3 devront utiliser exactement `register`, `login`, `forgot_password`. Le frontend n'a aujourd'hui aucun générateur de jeton CAPTCHA, donc aucun parcours existant n'est cassé. Le renvoi OTP reste limité par `maxResends` et le cooldown, désormais atomiquement. |
| Prochaine étape | Lot 5 (livré) : #B9 — permissions d'écriture des commentaires de tâches. |

### Lot 5 — Permissions d'écriture des commentaires de tâches (#B9) · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Correctif | `POST /tasks/:id/comments` et `DELETE /tasks/:id/comments/:commentId` passent de `@Permissions('tasks.read')` à `@Permissions('tasks.update')`. `GET /tasks/:id/comments` reste en `tasks.read`. |
| Choix du niveau | Vérification sur la matrice réelle (`permissions.ts`) : les 4 rôles disposant de `tasks.read` — SUPER_ADMIN (via `[...PERMISSIONS]`), DIRECTOR, PROJECT_MANAGER et SITE_MANAGER — disposent tous aussi de `tasks.update`. Aucun rôle de terrain ne perd la capacité de commenter ; CLIENT n'a ni l'un ni l'autre. |
| Alternative écartée | Comme au lot 2, aucune permission dédiée n'a été créée : le catalogue doit rester à 54 permissions et aucun identifiant ne doit changer. |
| Service inchangé | `addComment` conserve le contrôle d'accès au projet (`projects.assertProjectAccess`) ; `removeComment` conserve sa règle d'auteur/modération. Aucune modification fonctionnelle. |
| Fichiers concernés | `tasks.controller.ts` (2 gardes) et nouveau `tasks-comment-permissions.spec.ts` (6 tests). |
| Fonctionnalités conservées | 11 endpoints tâches, 189 endpoints au total, 7 rôles / 54 permissions, lecture des commentaires inchangée. |
| Tests exécutés | Spec dédié **6/6** ; chaîne backend complète **9 fichiers / 87 tests passés** ; lint **0 erreur** (warnings préexistants) ; `nest build` OK ; `git diff --check` propre. |
| Résultats réels | Couverture agrégée 27,95 % stmts (478/1710), 16,46 % branches (202/1227), 21,95 % funcs (74/337), 30,44 % lines (463/1521) — encore un artefact de dénominateur (le spec importe le contrôleur, la matrice de rôles et les décorateurs). Aucun test supprimé ni assoupli. |
| Problèmes restants | #B15 limites fichiers, E2E non commités/non exécutés. |
| Risques | Aucun changement de capacité pour les rôles actuels. Le garde-fou du spec échouera si une future matrice donne `tasks.read` sans `tasks.update` : il faudra alors réévaluer explicitement la permission d'écriture. |
| Prochaine étape | Lot 6 (livré) : suite de la revue #B6 — dashboard, fichiers publics et progression. |

### Lot 6 — Suite de l'isolation CLIENT (#B6) · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Périmètre réel | Revue de toutes les routes accessibles à `CLIENT` (`projects.read`, `reports.read`, `notifications.read`) : `projects`, `notifications`, `reports`, `files`, plus `auth/me`, `auth/sessions`, `settings/preferences`. **Il n'existe aucun module `documents` ni `milestones`** dans le dépôt (26 modules réels) : la mention antérieure était speculative et est corrigée ici. |
| (a) Dashboard | `clientDashboard()` passait `null` à `taskAggregation()` quand le CLIENT avait un `clientId` mais zéro projet → compteurs **globaux** de toutes les tâches. Il passe désormais toujours le tableau `projectIds` (éventuellement vide), ce qui produit `projectId: { $in: [] }` et des totaux à zéro. |
| (b) Fichiers publics | `assertAccess()` laissait `isPublic` court-circuiter l'anti-IDOR : un CLIENT pouvait lire par ID direct un fichier public d'un autre client. Décision utilisateur : le contrôle d'appartenance au projet est désormais **obligatoire pour tout CLIENT**, même sur un fichier public. Les rôles internes et l'auteur conservent l'accès ; `README.md:916-918` est mis à jour. |
| (c) Progression | `list()` et `stats()` écrasaient le scope `accessibleProjectIds()` avec `query.projectId` fourni par le client. Le filtre est désormais une **intersection** : un `projectId` arbitraire donne `$in: []` (fail closed), un projet autorisé reste `$in: [projet]`. Le comportement des rôles internes (non scopés) est inchangé. |
| Vérifiés sûrs | `projects.list/findAll/stats/findOne` (filtre `clientId` + `assertProjectAccess`), `notifications` (scope `recipientId`), `reports` 6 autres agrégations (`resolveProjectScope`), `files.list` (`accessibleProjectIds`). |
| Fichiers concernés | `reports.service.ts`, `files.service.ts`, `progress.service.ts`, `README.md`, nouveau `client-scope-regression.spec.ts` (11 tests). Aucune route, permission, simulation ni valeur de catalogue modifiée. |
| Fonctionnalités conservées | 189 endpoints, 7 rôles / 54 permissions, lecture des fichiers publics par les rôles internes, progression des rôles internes avec filtre projet. |
| Tests exécutés | Spec dédié **11/11** ; chaîne backend complète **10 fichiers / 98 tests passés** ; lint **0 erreur** (warnings préexistants) ; `nest build` OK ; `git diff --check` propre. |
| Résultats réels | Couverture agrégée 32,45 % stmts (578/1781), 22,20 % branches (284/1279), 25,93 % funcs (90/347), 35,20 % lines (559/1588) — dénominateur élargi (1710 → 1781) par les imports des trois services ; aucune régression fonctionnelle. |
| Problèmes restants | #B15 (limites fichiers 10/20 Mo, driver S3). E2E intégrés au lot 7. |
| Risques | Un CLIENT ne peut plus lire un fichier `isPublic` hors de ses projets : c'est un renforcement volontaire arbitré, documenté dans `README.md`. Les overrides de permissions stockés en MongoDB peuvent encore élargir les rôles ; les tests unitaires vérifient le code, pas l'état de la base de production. |
| Prochaine étape | Lot 7 (livré) : intégration et exécution de la suite E2E. |

### Lot 7 — Intégration et exécution de la suite E2E · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Fichiers intégrés | `backend/vitest.config.e2e.ts` (modifié : `globalSetup`, `setupFiles`, `fileParallelism: false`, timeouts 60 s/180 s), `backend/test/global-setup.ts`, `backend/test/setup-env.ts`, `backend/test/helpers/test-app.helper.ts`, `backend/test/{auth,rbac,business}.e2e-spec.ts`, `backend/test/phase1-smoke.e2e-spec.ts` (modifié), et `backend/src/common/utils/serialize.util.ts` (modifié). |
| Dépendance critique | `serialize.util.ts` est **nécessaire** aux E2E : il convertit les documents Mongoose hydratés en objet plat avant de parcourir leurs clés (`toObject()`, `WeakSet` anti-cycles, clés `$*` ignorées) au lieu de sérialiser les internals circulaires `$__`. Vérification réversible faite : avec la version commitée restaurée, E2E = `1 failed | 3 passed` fichiers et `3 failed | 48 passed | 6 skipped` tests (`TypeError: Cannot read properties of undefined (reading 'id')` dans `business.e2e-spec.ts:216`). Le fichier modifié a été restauré immédiatement après. |
| Architecture de test | Un seul `MongoMemoryServer` démarré par `globalSetup`, URI transmise aux workers via un fichier temporaire lu par `setupFiles` ; chaque `describe` utilise une base de données unique ; `fileParallelism: false` évite les conflits de port. Aucun serveur MongoDB externe requis. |
| Couverture E2E | Authentification (register/login, OTP, verrouillage, reset), RBAC (matrice 403/401, tentative d'élévation de privilèges), métier (projets, commandes/stock, incidents) et bootstrap de l'application. |
| Exclus du commit | `backend/.github/` (CI obsolète ; le workflow canonique est `.github/workflows/ci.yml` à la racine) et `backend/test/probe-mms.mjs` (script de diagnostic ponctuel, non nécessaire aux tests). |
| Tests exécutés | `npm run test:e2e` → **4 fichiers / 57 tests passés** en 20,65 s. `npm test` → **10 fichiers / 98 tests passés** ; `npm run test:cov` identique (32,45 % stmts / 22,20 % branches / 25,93 % funcs / 35,20 % lines) ; `npm run lint` **0 erreur** ; `npm run build` OK ; `git diff --check` propre. |
| Avertissements | Uniquement des dépréciations Mongoose : l'option `new` de `findOneAndUpdate`/`findOneAndReplace` devrait être remplacée par `returnDocument: 'after'`. Non bloquant, non corrigé dans ce lot pour ne pas élargir le périmètre. |
| Fonctionnalités conservées | Routes, permissions (7 rôles / 54), simulations IA et travail préexistant inchangés ; seul un utilitaire de sérialisation a été renforcé. |
| Problèmes restants | #B15 (limites fichiers 10/20 Mo et driver S3), CI distante non lue, FastAPI non authentifié (étape 4 — corrigé au lot 1). |
| Prochaine étape | Étape 2 — intégration auth frontend/backend : client HTTP centralisé, `.env.example`, et jetons reCAPTCHA v3 avec les actions exactes `register`, `login`, `forgot_password`. |

## 9-bis. Suivi de l'étape 2 — intégration auth

### Lot 1 — Client HTTP, configuration et reCAPTCHA v3 · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Périmètre | Uniquement l'infrastructure : aucun composant, aucun store, aucun service mock modifié. Le mode `demo` reste le défaut, donc les 44 tests existants et les identifiants `u1`/`p1`/`cl1` restent intacts. |
| Fichiers ajoutés | `frontend/.env.example` (`VITE_AUTH_MODE=demo`, `VITE_API_BASE_URL`, `VITE_RECAPTCHA_SITE_KEY` vide), `src/lib/auth-config.ts`, `src/lib/auth-token.ts`, `src/lib/api.ts`, `src/lib/recaptcha.ts`, `src/lib/api.test.ts` (10 tests), `src/lib/recaptcha.test.ts` (5 tests). |
| Fichier modifié | `frontend/.gitignore` : `.env` et `.env.*` ignorés, `.env.example` autorisé. Auparavant un `.env` local pouvait être commité par erreur. |
| Client HTTP | `fetch` natif (aucune dépendance ajoutée), `credentials: 'include'` pour le cookie HttpOnly, enveloppe `{success,message,data,meta}` déballée, `ApiError` avec `status`/`code`/`message`/`errors`/`requestId`. |
| Sécurité | Access token **en mémoire uniquement** (jamais dans `localStorage`) ; refresh cookie jamais lisible par JS ; **refresh single-flight** : N requêtes concurrentes en 401 partagent un seul `POST /auth/refresh`, ce qui évite la révocation de famille par détection de réutilisation côté backend. |
| reCAPTCHA | Chargement différé du script v3 uniquement si une clé publique est configurée ; actions exactes `register`, `login`, `forgot_password` (testées une par une) ; action inattendue rejetée côté client avant tout appel réseau. |
| Mode test | `isApiMode()` renvoie toujours `false` quand `import.meta.env.MODE === 'test'`, même si `VITE_AUTH_MODE=api` est présent dans l'environnement : la suite ne peut pas basculer accidentellement sur une API réelle. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npm test` **10 fichiers / 59 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK (3658 modules, 13,77 s). |
| Fonctionnalités conservées | 189 endpoints backend, 7 rôles / 54 permissions, modes démo, simulations IA étiquetées, routes et écrans inchangés. Aucun LLM ni appel réel câblé. |
| Problèmes restants | Le fournisseur d'API n'est pas encore branché au store : login reste en deux étapes côté backend (OTP) et l'UI ne gère pas encore `verify-login-otp`, reset ni logout HTTP. |
| Prochaine étape | Lot 2 : fournisseur `authApiService` implémentant `AuthProvider`, sélection par `VITE_AUTH_MODE`, état de challenge OTP dans le store et tests dédiés. |

### Lot 2 — Fournisseur API et état OTP du store · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Périmètre | Aucun composant React modifié. Le mode `demo` reste le défaut ; les 59 tests du lot 1 passent sans changement. Le fournisseur API est sélectionné par `isApiMode()` (faux sous Vitest), sans nouveau `VITE_*`. |
| Fichiers ajoutés | `src/services/api/auth.api-service.ts`, `src/services/api/auth.api-service.test.ts` (11 tests), `src/stores/auth-store.api.test.ts` (9 tests). |
| Fichiers modifiés | `src/stores/auth-store.ts`, `src/hooks/usePermission.ts`. |
| Routes couvertes | `POST /auth/login` (challenge OTP), `/auth/verify-login-otp`, `/auth/resend-otp`, `/auth/register`, `/auth/forgot-password`, `/auth/verify-reset-otp`, `/auth/reset-password`, `/auth/change-password`, `GET /auth/me`, `POST /auth/logout`. Le refresh reste géré par le client HTTP du lot 1. |
| Mapping d'identité | `PublicUser.id` (ObjectId) reste un identifiant **opaque** : il n'est jamais passé à `usersMockService`/`loginAsRole`, jamais traduit en `u1`/`e1`/`p1`. `mapPublicUser()` ignore volontairement `employeeId`, `emailVerified` et `mustChangePassword` pour éviter qu'un appelant ne les résolve dans l'annuaire démo. Statut inconnu → `inactive`, rôle inconnu → `CLIENT` (moindre privilège). |
| Source de vérité des permissions | Décision : **en mode API, seules les permissions renvoyées par le backend sont utilisées** (`permissionsFor()` et `useAccess()`), car le serveur applique déjà la matrice et un UI plus permissif afficherait des actions refusées avec 403. En mode démo, la matrice locale éditable reste inchangée (7 rôles / 54 permissions). Un test prouve qu'un `SUPER_ADMIN` avec `['projects.read']` ne peut pas appeler `projects.delete`. |
| Session | Access token conservé en mémoire ; `login()` ne connecte pas, `verifyLoginOtp()` connecte ; `register()` ne connecte jamais (le backend ne renvoie ni user ni tokens) ; `logout()` appelle HTTP puis efface l'état ; `restoreSession()` vérifie le cookie via `/auth/me` et `isRestoring` empêche une redirection prématurée (à brancher dans `App.tsx` au lot 3). |
| Sécurité | Raccourcis `loginAsRole` désactivés en API ; `updateUser()` refuse d'écrire un ObjectId dans le mock utilisateur et renvoie une erreur explicite renvoyant à l'étape 3 ; états OTP/reset **non persistés** ; mot de passe jamais journalisé ; les actions CAPTCHA restent `register`/`login`/`forgot_password`. |
| Écart backend confirmé (#F7) | `/auth/forgot-password` ne renvoie pas de `challengeId` et le mail ne contient que le code. Le store refuse d'en inventer un et `verifyResetOtp()` échoue proprement tant que le backend n'aura pas fourni une référence sûre. **Aucune modification backend faite dans ce lot.** |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npm test` **12 fichiers / 79 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK (3663 modules, 13,43 s). |
| Fonctionnalités conservées | 189 endpoints, 7 rôles / 54 permissions, simulations IA étiquetées, routes et écrans inchangés, aucun secret ni appel réel LLM. |
| Problèmes restants | #F7 (référence de challenge reset absente), #F8 (écrans et bootstrap non câblés), données métier toujours mockées (étape 3). |
| Prochaine étape | Lot 3 : écran de vérification OTP, register sans auto-login, `restoreSession()` au montage, garde `isRestoring`, masquage des raccourcis démo, et arbitrage #F7 pour le reset. |

### Lot 3 — Écrans auth, bootstrap et paramètres API · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Périmètre | Frontend uniquement. Aucun service mock, aucune simulation IA, aucune route ni permission supprimée. Le mode `demo` reste le défaut et tous ses parcours sont couverts par des tests de non-régression. |
| Fichiers modifiés | `src/pages/Login.tsx`, `src/pages/Register.tsx`, `src/App.tsx`, `src/pages/settings/Settings.tsx`. |
| Fichier ajouté | `src/test/api-auth-screens.test.tsx` (10 tests jsdom avec `isApiMode()` simulé et fournisseur API mocké, aucun réseau). |
| Login OTP | `otpRequired` remplace le formulaire par un écran de vérification : email **masqué** renvoyé par le backend, champ `data-testid="otp-code"`, compte à rebours basé sur `resendCooldown` (secondes), renvoi désactivé pendant le délai, nombre de renvois restant, annulation sans session. Le mot de passe n'est jamais réaffiché ni journalisé. |
| Raccourcis démo | Les 7 comptes rapides et le sésame `Demo@2026` sont rendus uniquement quand `!isApiMode()`. En API, `loginAsRole()` restait déjà inerte dans le store. |
| Register | Validation alignée sur `RegisterDto` en API : prénom/nom 2–80, email ≤ 160, téléphone `/^\+?[0-9\s().-]{8,25}$/`, mot de passe 10–128. Succès → `toast` avec le message backend puis `/login`, **aucune session ouverte**. Le mode démo garde ses règles (8 caractères) et son auto-connexion vers `/client/overview`. |
| Bootstrap | `SessionBootstrap` (exporté pour les tests) appelle `restoreSession()` au montage en API et affiche `PageSkeleton` derrière `role="status"` tant que `isRestoring` est vrai ; les gardes ne peuvent donc pas rediriger prématurément. En démo, aucun appel ni blocage. |
| Gardes de route | `ProtectedRoute` utilise désormais `permissionsFor(user)` : permissions backend en API, matrice locale éditable en démo (7 rôles / 54 permissions inchangés). |
| Paramètres | Bouton « Enregistrer » désactivé en API avec message explicite renvoyant à l'étape 3 : aucun ObjectId n'est transmis à `usersMockService`. `changePassword()` conserve son appel API (identité déduite du bearer) avec politique 10–128. Les textes « backend absent / tout en localStorage » sont remplacés en API par l'état réel. |
| Reset (#F7) | Parcours complet en API : confirmation générique, puis saisie explicite de la référence et du code reçus par email, puis nouveau mot de passe. La réponse API ne contient aucun `challengeId` et le frontend n'en fabrique pas. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npm test` **13 fichiers / 89 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK en 13,31 s · `git diff --check` propre. |
| Fonctionnalités conservées | 189 endpoints, 7 rôles / 54 permissions, simulations IA étiquetées, 40 routes, tests démo 44/44 inchangés, aucun secret ni appel LLM réel. |
| Problèmes restants | #F7 (référence de challenge reset absente), #F4 (écarts de tests RBAC), données métier mockées (étape 3), FastAPI non authentifié (étape 4 — corrigé au lot 1). |

---

## 9-ter. Suivi de l'étape 3 — intégration métier

### Lot 1 — Projets et référentiels de lecture · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | Le backend n'a **ni corbeille ni endpoint de restauration** pour les projets, alors que le mode démo expose `getDeleted()`/`restore()`. Les stats backend ne renvoient pas `planning`/`avgProgress`, l'historique projet n'a pas de route dédiée (il est dérivé de `GET /audit-logs?module=Projects`), et `POST /users` exige un `password` que le formulaire `Users.tsx` ne collecte pas. Ces écarts sont documentés ici avant toute action, sans modifier le backend. |
| Fichiers ajoutés | `src/services/api/pagination.ts`, `src/services/api/projects.api-service.ts`, `src/services/api/clients.api-service.ts`, `src/services/api/users.api-service.ts`, `src/services/api/employees.api-service.ts`, `src/services/{projects,clients,users,employees}.service.ts`, `src/test/api-business.test.ts` (9 tests). Aucun nouveau `VITE_*`. |
| Fichiers modifiés | `src/pages/projects/{Projects,ProjectForm,ProjectDetail}.tsx`, `src/pages/Dashboard.tsx`, `src/components/dashboard/CommandPalette.tsx`, `src/stores/auth-store.ts`, `src/stores/auth-store.api.test.ts`. |
| Endpoints réellement appelés | `GET /projects`, `/projects/all`, `/projects/:id`, `/projects/stats`, `POST /projects`, `PATCH /projects/:id`, `DELETE /projects/:id` ; `/clients` (liste/all/:id/create/update/delete) ; `/users` (liste/:id/create/update/toggle-status/delete) ; `/employees/all`, `/employees`, `/teams/all` ; `/audit-logs?module=Projects&search=<id>` pour l'historique. Aucun endpoint inventé. |
| DTO et IDs | Les adapters ne construisent que les champs acceptés par les DTO backend (`ValidationPipe` global avec `whitelist` + `forbidNonWhitelisted`) : `priority`, `deletedAt`, `updatedAt` et les champs de démo sont écartés. Les ObjectId restent opaques ; un ID `cl1`/`p1` n'est jamais envoyé à un paramètre validé `@IsMongoId()` ni résolu dans un catalogue démo. `meta.limit` et `meta.pageSize` sont tous deux normalisés vers `PaginatedResult.pageSize`. |
| Fonctionnalités non disponibles en API | Corbeille projet (liste vide), restauration (erreur explicite), écritures employés/équipes et historique local (erreur explicite « étape 3 »), `loginAsRole`, `peekAll`/`peekByEmail` sur les utilisateurs API, création d'utilisateur sans mot de passe (corrigée au lot 7). Le bouton « Corbeille » est masqué en API plutôt que de laisser croire à une action réelle. |
| Sécurité et portée | Aucun mock n'est écrit depuis un composant en mode API ; les identifiants backend ne sont jamais convertis en `u1`/`p1`/`cl1`/`e1` et aucun secret n'est ajouté au frontend. Le filtrage CLIENT des projets reste appliqué côté backend (`accessibleProjectIds`). |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npx vitest run src/test/api-business.test.ts` **9/9** · `npm test -- --run` **14 fichiers / 98 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK (3672 modules, 28,28 s) · `git diff --check` propre. |
| Fonctionnalités conservées | Mode démo intact (44 tests initiaux préservés), 40 routes, 7 rôles / 54 permissions, simulations IA étiquetées, travail backend non commité et `backend/.github/` non touchés. |
| Problèmes restants | Écritures employés/équipes non branchées ; création d'utilisateur corrigée au lot 7 ; planning, incidents, matériaux, achats, rapports, notifications et IA toujours mockés en API ; #F7, #F4, #B15, FastAPI non authentifié (étape 4 — corrigé au lot 1). |
| Prochaine étape | Lot 2 (livré) : terminer les écritures employés/équipes sans endpoint de bascule ni de conflit inventé. |

### Lot 2 — Écritures employés/équipes · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | Les contrôleurs backend exposent bien `POST/PATCH/DELETE /employees` et `/teams`, mais **aucune route de bascule de statut** et **aucun endpoint de conflit d'équipe**. Le mode démo, lui, expose `toggleStatus()`, `toggleTeamStatus()` et `getTeamConflicts()` (synchrones, `localStorage`). De plus, `CreateTeamDto.leadId`/`projectId` exigent des ObjectId : un responsable vide ne peut pas être envoyé tel quel. Ces écarts sont documentés avant action ; le backend n'est pas modifié. |
| Fichiers modifiés | `src/services/api/employees.api-service.ts` (lecture + écritures + historique), `src/services/employees.service.ts` (façade complète), `src/pages/employees/{Employees,EmployeeForm}.tsx` (passage aux façades), `src/test/api-business.test.ts` (19 tests au lieu de 9). |
| Fichier ajouté | `src/services/api/team-conflicts.ts` : dérivation pure des conflits à partir des employés/projets déjà chargés depuis l'API, sans `localStorage` et sans requête inventée. |
| Endpoints réellement appelés | `GET /employees/all`, `/employees`, `/employees/:id`, `POST /employees`, `PATCH /employees/:id`, `DELETE /employees/:id`, `/audit-logs?module=Employees&search=<id>` ; `GET /teams/all`, `/teams/:id`, `POST /teams`, `PATCH /teams/:id`, `DELETE /teams/:id`. Les bascules utilisent le `PATCH` existant avec le seul champ `status` ; aucun chemin HTTP supplémentaire n'est supposé. |
| DTO et IDs | Whitelist stricte alignée sur `CreateEmployeeDto`/`UpdateEmployeeDto` et `CreateTeamDto`/`UpdateTeamDto` : `priority`, `deletedAt`, `createdAt`, `id` et champs inconnus sont écartés. `projectIds`/`teamId`/`leadId`/`memberIds` sont filtrés sur le format ObjectId ; `e1`/`t1`/`p1` ne sont jamais envoyés. Un responsable d'équipe vide est refusé côté adaptateur avec un message explicite plutôt que de produire un 400 opaque. |
| Fonctionnalités sans endpoint réel | Conflits d'équipe : calcul local documenté sur les lignes API chargées, jamais présenté comme une règle serveur. Bascule employé : garde « retirer des projets avant désactivation » conservée côté UI (le backend ne l'impose pas) ; l'historique employé est dérivé des vraies entrées d'audit `module=Employees`, avec liste vide sur 403/404. Le backend ne permet pas de vider `leadId` : l'adaptateur refuse l'opération au lieu de la simuler. |
| Sécurité et portée | Aucune écriture `localStorage` en mode API : les mocks employés sont espionnés dans les tests et restent intacts. La portée CLIENT des équipes reste appliquée par le backend (`accessibleProjectIds` / `assertProjectAccess`) ; le frontend ne contourne pas RBAC. Aucun secret ni nouveau `VITE_*`. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npx vitest run src/test/api-business.test.ts` **19/19** · `npm test -- --run` **14 fichiers / 108 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK (3673 modules, 13,66 s) · `git diff --check` propre. |
| Fonctionnalités conservées | Mode démo inchangé, y compris conflits `localStorage`, garde de désactivation et cycle de vie des équipes (6 tests mock préservés) ; 40 routes, 7 rôles / 54 permissions, IA simulée étiquetée. |
| Problèmes restants | Corbeille projet absente, création d'utilisateur corrigée au lot 7, planning/incidents/matériaux/achats/rapports/notifications/IA toujours mockés en API ; #F7, #F4, #B15, FastAPI non authentifié (étape 4 — corrigé au lot 1). |
| Prochaine étape | Lot 3 (livré) : intégrer les tâches de planning via les endpoints `/tasks` existants, sans endpoint ni transition inventé. |

### Lot 3 — Planning & tâches · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | Le backend expose `GET /tasks`, `/tasks/stats`, `/tasks/:id`, `POST /tasks`, `PATCH /tasks/:id`, `PATCH /tasks/:id/status` et `DELETE /tasks/:id`, mais **aucun `/tasks/all`** et **aucun endpoint de réouverture**. Le service démo, lui, offre `getAll()` en un appel, `reopen()` qui repasse en `TODO`, un `getStats()` avec compteurs `todo/inProgress/done/blocked/overdue/late` et un `isLate` calculé localement. Les stats backend renvoient `{ total, overdue, byStatus }`. Enfin, `Progress.tsx` consomme uniquement des services mock (projets, tâches, relevés, matériaux) : il reste entièrement démo plutôt que de mélanger des IDs. Ces écarts sont documentés avant action ; le backend n'est pas modifié. |
| Fichiers créés | `src/services/api/tasks.api-service.ts` (lecture paginée, écritures, transitions, stats), `src/services/planning.service.ts` (façade démo/API des tâches uniquement). |
| Fichiers modifiés | `src/pages/planning/Planning.tsx` (CRUD, bascules, réouverture, suppression), `src/pages/projects/ProjectDetail.tsx` (tâches du projet), `src/pages/Dashboard.tsx` (stats tâches), `src/test/api-business.test.ts` (26 tests au lieu de 19). |
| Endpoints réellement appelés | `GET /tasks?page=N&pageSize=100` (boucle jusqu'à épuisement des pages, aucune route supposée), `GET /tasks/stats`, `GET /tasks/:id`, `POST /tasks`, `PATCH /tasks/:id`, `PATCH /tasks/:id/status`, `DELETE /tasks/:id`. Les commentaires de tâches ont des endpoints réels mais ne sont pas encore utilisés par l'UI. |
| DTO et IDs | Whitelist exacte de `CreateTaskDto`/`UpdateTaskDto` : `isLate`, `comments`, `id`, `createdAt`, `updatedAt` et champs inconnus écartés. `projectId`, `parentTaskId`, `teamId`, `assigneeIds`, `dependencies` filtrés sur le format ObjectId ; `p1`/`e1`/`tk1` ne sont jamais transmis. Les dates `YYYY-MM-DD` sont normalisées en ISO. |
| Règles métier | Les 13 transitions du backend (`TASK_TRANSITIONS`) font foi : les déplacements de colonne utilisent `PATCH /:id/status`. La réouverture API passe par `DONE → IN_PROGRESS` (seule transition autorisée) au lieu du `TODO` démo, documenté comme différence de mode. `isLate` est recalculé depuis le statut et l'échéance renvoyés par l'API, sans `localStorage`. Les stats `byStatus` sont mappées vers les compteurs attendus par le tableau de bord. |
| Portée et sécurité | Portée projet CLIENT appliquée par le backend (`accessibleProjectIds` / `assertProjectAccess`) ; le frontend n'escalade pas les droits. Aucune écriture `localStorage` en API, aucun mock appelé (espionné dans les tests), aucun secret ni nouveau `VITE_*`. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npx vitest run src/test/api-business.test.ts` **26/26** · `npm test -- --run` **14 fichiers / 115 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK (3675 modules, 24,38 s) · `git diff --check` propre. |
| Fonctionnalités conservées | Mode démo inchangé (44 tests initiaux, cycle de vie planning et relevés préservés) ; 40 routes, 7 rôles / 54 permissions, IA simulée étiquetée. |
| Problèmes restants | Relevés d'avancement et commentaires de tâches toujours démo ; création d'utilisateur corrigée au lot 7 ; matériaux/achats/incidents/rapports/notifications/IA mockés ; #F7, #F4, #B15, FastAPI non authentifié (étape 4 — corrigé au lot 1). |
| Prochaine étape | Lot 4 (livré) : brancher les relevés d'avancement via `/progress` (création, validation, suppression). |

### Lot 4 — Relevés d'avancement réels · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | `ProgressController` expose `GET /progress`, `/progress/stats`, `/progress/:id`, `POST /progress`, `POST /progress/:id/validate` et `DELETE /progress/:id`, mais **aucun endpoint d'historique ni de matériels par relevé**. `CreateProgressUpdateDto` accepte un seul `taskId` optionnel alors que la démo gère `taskIds[]` et `materialIds[]`. Le backend exige `tasks.update` à l'écriture (la démo utilise `projects.update`) et dérive le validateur du jeton : aucun `validatedById` ne doit être envoyé. Ces écarts sont documentés avant action ; le backend n'est pas modifié. |
| Fichiers créés | `src/services/api/progress.api-service.ts` (lecture paginée, écritures, stats, historique d'audit), `src/services/progress.service.ts` (façade démo/API des relevés). |
| Fichiers modifiés | `src/pages/progress/Progress.tsx` (façades, identité depuis `useAuthStore`, stats API, garde `tasks.update` en API), `src/test/api-business.test.ts` (36 tests au lieu de 26). |
| Endpoints réellement appelés | `GET /progress?page=N&pageSize=100` (boucle sans route supposée), `GET /progress/stats`, `GET /progress/:id`, `POST /progress`, `POST /progress/:id/validate`, `DELETE /progress/:id`, `GET /audit-logs?module=Progress&search=<id>&pageSize=100` (historique). Aucun endpoint matériels par relevé n'est inventé : `getMaterials()` renvoie `[]` en API. |
| DTO et IDs | Whitelist exacte de `CreateProgressUpdateDto` : `projectId`, `taskId`, `progressPercent`, `description`, `photos`, `reportDate`. Les champs démo (`taskIds`, `materialIds`, `reportedById`, `validated`, `id`, `createdAt`) sont écartés. `p1`/`pr1` sont refusés avant HTTP ; le pourcentage est un entier 0-100 et la date est normalisée en ISO. `taskIds[]` est réduit au premier `taskId` backend, documenté comme différence de mode. |
| Règles métier | Validation sans `validatedById` : le backend tire l'acteur du jeton. Verrouillage UI basé sur l'identité réelle du store auth. Le backend refuse la suppression d'un relevé validé (traçabilité) ; aucune contournement côté client. Les stats affichées viennent de `/progress/stats` en API, calculées localement en démo. |
| Portée et sécurité | Portée projet CLIENT appliquée par le backend ; le frontend n'escalade pas les droits. Historique vide sur 403/404 (`audit.read` absent) plutôt qu'une erreur bloquante. Aucun ObjectId envoyé au mock, aucune écriture `localStorage` en API, aucun secret ni nouveau `VITE_*`. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npx vitest run src/test/api-business.test.ts` **36/36** · `npm test -- --run` **14 fichiers / 125 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK (3677 modules, 14,93 s) · `git diff --check` propre. |
| Fonctionnalités conservées | Mode démo inchangé (cycle de vie relevés, matériaux et historique local préservés) ; 40 routes, 7 rôles / 54 permissions, IA simulée étiquetée. |
| Problèmes restants | Matériels par relevé, commentaires de tâches, matériaux/achats/incidents/rapports/notifications/IA mockés ; #F7, #F4, #B15, FastAPI non authentifié (étape 4 — corrigé au lot 1). |
| Prochaine étape | Lot 5 (livré) : brancher les notifications via les routes `/notifications` existantes. |

### Lot 5 — Notifications réelles · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | `NotificationsController` expose `GET /notifications`, `/count`, `/:id`, `PATCH /mark-read`, `/mark-all-read`, `/:id/mark-unread`, `DELETE /all`, `/:id` et un `POST /` **admin uniquement**, non exposé à l'UI. Le backend restreint toute lecture/écriture à `recipientId = user.id` alors que la démo transmet `userId` (`u1`, ...) à chaque appel. Le contrat frontend utilise `userId`, le schéma backend `recipientId` : un mapping est nécessaire. Il n'existe **aucune route de préférences utilisateur branchée côté frontend** : le store démo `user_preferences` ne doit pas être écrit avec un ObjectId en API. Aucun endpoint n'a été supposé et le backend n'est pas modifié. |
| Fichiers créés | `src/services/api/notifications.api-service.ts` (adaptateur des routes réelles, mapping `recipientId`→`userId`, pagination, filtres DTO, mutations), `src/services/notifications.service.ts` (façade démo/API). |
| Fichiers modifiés | `src/pages/notifications/Notifications.tsx` (liste, préférences, marquage et suppression via la façade), `src/components/dashboard/DashboardLayout.tsx` (liste déroulante et compteur), `src/pages/Dashboard.tsx` (notifications récentes), `src/test/api-business.test.ts` (43 tests au lieu de 36). |
| Endpoints réellement appelés | `GET /notifications?page=N&pageSize=100` (boucle sans `/notifications/all` supposée), `GET /notifications/count`, `GET /notifications/:id`, `PATCH /notifications/mark-read` (`{ ids: [id] }`), `PATCH /notifications/mark-all-read`, `PATCH /notifications/:id/mark-unread`, `DELETE /notifications/:id`, `DELETE /notifications/all`. `POST /notifications` reste hors UI (création admin). |
| DTO et IDs | Seuls les champs de `ListNotificationsQueryDto` sont envoyés (`page`, `pageSize`, `unreadOnly`, `category`, `priority`) ; les catégories/priorités sont validées localement. Un ID démo (`n1`) est refusé avant HTTP pour toute mutation ; `recipientId` est traduit en `userId` et aucun `u1` n'est envoyé à l'API. Un 404 sur le détail renvoie `null` (suppression concurrente). |
| Règles métier | Le paramètre `userId` des appels est conservé pour la compatibilité des écrans démo mais **ignoré en API** : le backend tire le destinataire du jeton. Les préférences renvoient `DEFAULT_PREFERENCES` en mémoire en API (aucun `localStorage`, aucune requête HTTP) ; le filtrage local par catégories mute/silence reste inchangé. La démo conserve exactement son service et son cycle de vie. |
| Portée et sécurité | Aucun ObjectId joint au catalogue démo, aucune écriture `localStorage` en API, aucun mock appelé (espionné dans les tests), aucun secret ni nouveau `VITE_*`. Le CLIENT ne peut lire que ses propres notifications puisque le scope est appliqué côté serveur. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npx vitest run src/test/api-business.test.ts` **43/43** · `npm test -- --run` **14 fichiers / 132 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** · `npm run build` OK (3679 modules, 14,56 s) · `git diff --check` propre. |
| Fonctionnalités conservées | Mode démo inchangé (centre de notifications, préférences, fils portail et pushes locaux préservés) ; 40 routes, 7 rôles / 54 permissions, IA simulée étiquetée. |
| Problèmes restants | Pushes temps réel non branchés ; matériels par relevé, commentaires de tâches, portail client/messagerie, incidents/matériaux/achats/rapports/IA mockés ; #F7, #F4, #B15, FastAPI non authentifié (étape 4 — corrigé au lot 1). Les préférences utilisateur sont branchées au lot 6. |
| Prochaine étape | Lot 6 (livré) : brancher les préférences utilisateur via les routes `/settings/preferences`, puis étape 4 (sécurité FastAPI). |

### Lot 6 — Préférences utilisateur réelles · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | Le lot 5 avait laissé les préférences en valeurs par défaut en mémoire faute de route branchée, alors que `Settings.tsx` continuait d'appeler directement `settingsMockService` (localStorage). `SettingsController` expose pourtant trois routes réelles : `GET /settings/preferences`, `PATCH /settings/preferences`, `POST /settings/preferences/reset`. L'acteur est toujours tiré du jeton ; `UpdateUserPreferencesDto` définit une whitelist stricte. Les routes plateforme `GET/PATCH /settings` sont un autre domaine et restent inchangées. Aucun endpoint n'a été supposé et le backend n'est pas modifié. |
| Fichiers créés | `src/services/api/settings.api-service.ts` (mapping, whitelist `UpdateUserPreferencesDto`, validation locale, reset), `src/services/settings.service.ts` (façade démo/API). |
| Fichiers modifiés | `src/pages/settings/Settings.tsx` (chargement, sauvegarde et reset via la façade, toast adapté à l'API), `src/services/notifications.service.ts` (préférences déléguées à la façade au lieu de valeurs par défaut), `src/test/api-business.test.ts` (48 tests au lieu de 43, dont 5 préférences), `src/test/api-auth-screens.test.tsx` (mock de `settingsApiService` pour garder les tests UI hors réseau). |
| Endpoints réellement appelés | `GET /settings/preferences` (aucun corps, aucun identifiant), `PATCH /settings/preferences` (corps whitelisté), `POST /settings/preferences/reset` (aucun corps). Aucune route plateforme `GET/PATCH /settings` n'est appelée par ce lot. |
| DTO et IDs | Seuls les huit booléens (`emailNotifs`, `pushNotifs`, `projectUpdates`, `materialAlerts`, `incidentAlerts`, `procurementAlerts`, `aiInsights`, `systemUpdates`), `quietHours`, `pageSize`, `language` et `theme` sont envoyés. `userId`, `updatedAt` et tout champ inconnu sont supprimés avant HTTP ; `pageSize` (10/20/50), `language` et `theme` sont validés localement. Le `userId` démo sert uniquement à étiqueter l'objet mappé, jamais à la requête : aucun `u1` n'est joint à un ObjectId. |
| Règles métier | En API, les préférences sont lues, écrites et réinitialisées côté serveur ; en démo, `localStorage` (`smartsite_user_preferences`) reste strictement inchangé. Les heures de silence, le filtrage local par catégories et le centre de notifications conservent leur comportement ; seule la source des préférences change. Les réponses malformées retombent sur des valeurs sûres (pages 20, langue `fr`, thème `dark`, heures `22:00`/`07:00`) sans casser l'écran. |
| Portée et sécurité | Aucun identifiant d'appelant envoyé, aucun ObjectId mêlé au catalogue démo, aucune écriture `localStorage` en API, aucun mock appelé (espionné dans les tests), aucun secret ni nouveau `VITE_*`. Le CLIENT ne peut lire/modifier que ses propres préférences puisque le backend dérive l'utilisateur du jeton. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npx vitest run src/test/api-business.test.ts` **48/48** · `npm test -- --run` **14 fichiers / 137 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** (`--quiet` sans erreur) · `npm run build` OK (3681 modules, 15,79 s) · `git diff --check` propre. |
| Fonctionnalités conservées | Mode démo inchangé (préférences localStorage, centre de notifications, paramètres, pushes locaux) ; 40 routes, 7 rôles / 54 permissions, IA simulée étiquetée. |
| Problèmes restants | Notifications temps réel, portail client/messagerie, matériels par relevé, commentaires de tâches, incidents/matériaux/achats/rapports/IA mockés ; #F7, #F4, #B15, FastAPI non authentifié (étape 4 — corrigé au lot 1), IA simulée (étape 5). |
| Prochaine étape | Lot 7 (livré) : activer la création d'utilisateur API dans `Users.tsx`, puis étape 4 (sécurité FastAPI). |

### Étape 3, lot 7 — Création d'utilisateur API · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | `POST /users` existe et son DTO exige `password` (10–128 caractères), mais `Users.tsx` appelait encore `usersMockService` pour la liste, la création, la modification, la bascule de statut et la suppression, et son formulaire ne collectait aucun mot de passe. `usersApiService.create()` refusait donc toute création sans mot de passe. Le bouton « Réinitialiser le mot de passe » ne fait qu'écrire `lastLogin` dans le mock : le backend n'a aucune route dédiée dans `/users`. Aucun endpoint n'a été supposé et le backend n'est pas modifié. |
| Fichiers modifiés | `src/pages/users/Users.tsx` (façade `usersService`, champ mot de passe **API uniquement**, regex téléphone backend en API, bouton reset masqué en API), `src/services/api/users.api-service.ts` (commentaire du contrat mis à jour), `src/test/api-business.test.ts` (50 tests au lieu de 48, dont 2 création). |
| Endpoints réellement appelés | `GET /users`, `POST /users`, `PATCH /users/:id`, `POST /users/:id/toggle-status` et `DELETE /users/:id` via la façade existante. Aucune route de réinitialisation n'est appelée en API. |
| DTO et IDs | Le corps `POST /users` ne contient que les champs autorisés par `CreateUserDto` : `firstName`, `lastName`, `email`, `phone`, `password`, `role`, `status`, `department`, `jobTitle`, `address`, `avatar`, `assignedProjects`, `clientId`, `employeeId`. Les champs démo (`userId`, `lastLogin`, champs inconnus) sont supprimés par l'adaptateur ; aucun `u1` n'est envoyé comme ObjectId. Le mot de passe est retiré avant l'appel à `usersMockService.create()` en démo. |
| Règles métier | En API, le formulaire exige un mot de passe initial de 10 à 128 caractères et accepte le format téléphone du backend (8–25 caractères) ; le backend dérive `createdBy` et force `mustChangePassword`. En démo, aucun champ mot de passe n'apparaît et le parcours localStorage reste identique. La validation de statut `suspended` est conservée (elle existe dans `USER_STATUSES`). |
| Portée et sécurité | Aucun mot de passe n'est journalisé, envoyé au mock ni stocké dans `localStorage` ; aucun ObjectId n'est joint au catalogue `u1`/`u2`, aucun secret ni nouveau `VITE_*`. Le bouton de reset démo est masqué en API pour ne pas faire croire à une action réelle ; la réinitialisation dépendra de #F7. |
| Tests exécutés | `npx tsc --noEmit -p tsconfig.app.json` OK · `npx vitest run src/test/api-business.test.ts` **50/50** · `npm test -- --run` **14 fichiers / 139 tests passés** · `npm run lint` **0 erreur / 35 warnings préexistants** (`--quiet` sans erreur) · `npm run build` OK (3681 modules, 14,12 s) · `git diff --check` propre. |
| Fonctionnalités conservées | Mode démo inchangé (création sans mot de passe, catalogue `u1`, reset local) ; 40 routes, 7 rôles / 54 permissions, IA simulée étiquetée. |
| Problèmes restants | Réinitialisation de mot de passe (#F7), notifications temps réel, portail client/messagerie, matériels par relevé, commentaires de tâches, incidents/matériaux/achats/rapports/IA mockés ; #F4, #B15, FastAPI non authentifié (étape 4 — corrigé au lot 1), IA simulée (étape 5). |
| Prochaine étape | Étape 4 (sécurité FastAPI), ou un dernier domaine Step 3 disposant de routes backend réelles. |

### Étape 4, lot 1 — JWT FastAPI et échec fermé · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | `app/main.py` exposait les 9 routes IA sans aucune authentification ; `app/config.py` parsait les entiers avec `int()` nu (crash à l'import sur une valeur invalide), ne connaissait aucun secret et autorisait `CORS_ORIGINS=*` même en production. Aucun secret n'était câblé, aucun test HTTP ne vérifiait 401. Le backend NestJS signe pourtant des access tokens HS256 avec `JWT_ACCESS_SECRET`, `JWT_ISSUER=smartsite-ai` et `JWT_AUDIENCE=smartsite-web`. |
| Fichiers modifiés | `app/config.py` (secret partagé, environnement, issuer/audience, validation des entiers, refus de `*` en production, secret éphémère **développement uniquement**), `app/security.py` **nouveau** (vérificateur HS256 stdlib + dépendance `require_access_token`), `app/main.py` (`create_app(settings_override=None)`, `/health` public, 9 routes protégées), `.gitignore` (ignore `.env`/`.env.*`, garde `.env.example`), `.env.example` **nouveau**, `tests/conftest.py` **nouveau**, `tests/test_security.py` **nouveau**, `tests/test_api.py` (4 tests HTTP passés aux fixtures avec `Authorization`). |
| Contrat JWT vérifié | `alg=HS256`, signature `hmac.compare_digest`, `exp` et `nbf`, `iss`, `aud` (chaîne ou liste), `sub` et `sid` non vides, `type=access`. Les jetons `refresh`, expirés, tamponnés, `alg=none`, de mauvais secret/issuer/audience sont rejetés en **401** avec `WWW-Authenticate: Bearer`. Le secret de refresh n'est jamais accepté ; aucun secret n'est journalisé. |
| Fichiers non modifiés | Aucun routeur IA, service de simulation, schéma Pydantic ni fichier `backend/` : les réponses restent `simulated: true` / `mode: simulation-lexicale`, les mêmes règles déterministes et simulations sont préservées. |
| Limite assumée | FastAPI n'a pas accès à MongoDB : la révocation de session (`sid` actif, vérifiée par `jwt.strategy.ts`) n'est pas reproduite. Un jeton volé reste valable jusqu'à `exp`. Un endpoint d'introspection NestJS sera nécessaire avant une mise en production réelle. |
| Tests exécutés | `cd backend-fastapi && python -m pytest -q` → **62 passed** (29 existants + 33 sécurité), 1 warning `pytest-asyncio` non bloquant, 0,55 s ; même résultat avec `JWT_ACCESS_SECRET` identique à celui du workflow CI. |
| Fonctionnalités conservées | 40 routes frontend, 7 rôles / 54 permissions, mode démo intact, IA simulée étiquetée, FastAPI toujours non appelé par le frontend. Le secret éphémère local ne permet pas d'accepter les jetons NestJS si `JWT_ACCESS_SECRET` n'est pas défini. |
| Problèmes restants | À l'issue du lot 1 : docs `/docs`/`/redoc`/`/openapi.json` publics, `allow_headers=["*"]`, absence de `TrustedHostMiddleware` (corrigés au lot 2) ; restent le rate limit, les bornes de listes `projects`/`materials`/`content`, l'enveloppe d'erreurs commune, #F7, #F4, #B15 et l'IA simulée (étape 5). |
| Prochaine étape | Lot 2 (livré) : durcir la surface d'attaque, puis lot 3 pour les limites et les erreurs. |

### Étape 4, lot 2 — Surface d'attaque réduite · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | Après le lot 1, `/docs`, `/redoc` et `/openapi.json` étaient encore publics, `CORSMiddleware` acceptait `allow_headers=["*"]` et aucun filtrage du `Host` n'était appliqué. La documentation du service annonçait pourtant `/docs` comme point d'entrée. |
| Fichiers modifiés | `app/config.py` (`allowed_hosts`, `enable_docs`, parsing CSV, docs forcément désactivés en production), `app/main.py` (`docs_url`/`redoc_url`/`openapi_url` conditionnels, `TrustedHostMiddleware`, en-têtes CORS réduits à `Authorization`/`Content-Type`), `.env.example` (nouvelles variables sans secret réel), `tests/test_security.py` (6 cas), `backend-fastapi/README.md`. |
| Comportement vérifié | `/docs`, `/redoc` et `/openapi.json` renvoient **404** par défaut ; `SMARTSITE_ENABLE_DOCS=true` les active uniquement en développement ; un `Host` inconnu est rejeté en **400** ; le preflight CORS n'accepte que les origines configurées et les en-têtes nécessaires (pas de `*`), un en-tête `x-debug` ou une origine inconnue est refusé. |
| Compatibilité | Aucun routeur IA, service de simulation ni schéma Pydantic modifié ; le JWT du lot 1 reste exigé sur les 9 routes et `/health` reste public. `testserver` est autorisé par défaut pour les tests locaux ; `SMARTSITE_ALLOWED_HOSTS` permet de remplacer la liste. |
| Tests exécutés | `cd backend-fastapi && python -m pytest -q` → **68 passed** (62 après le lot 1 + 6 nouveaux cas), 1 warning `pytest-asyncio` non bloquant, 0,69 s. |
| Problèmes restants | À l'issue du lot 2 : pas de borne sur `projects`/`materials`/`content` ni d'enveloppe d'erreurs commune (corrigé au lot 3 pour les bornes), pas de rate limit ni de limite brute du corps ; révocation de session non vérifiée, #F7, #F4, #B15, IA simulée (étape 5). |
| Prochaine étape | Lot 3 (livré) : Pydantic strict et bornes de payload ; lot 4 : rate limiting et erreurs normalisées. |

### Étape 4, lot 3 — Entrées strictes et bornées · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | Les modèles Pydantic acceptaient des champs inconnus et ne bornaient ni les listes `projects`/`materials`, ni la taille du contenu RAG, ni `sizeBytes` au-delà de la garde métier. `RagEngine` pouvait accumuler documents, chunks et historique sans limite. Le corps `POST /predictions/recompute` était déclaré en deux paramètres de liste, sans contrainte de longueur ni refus des clés inconnues. |
| Fichiers modifiés | `app/schemas.py` (`StrictModel` avec `extra="forbid"`, `PredictionInput`, bornes sur IDs/noms/listes/contenu/`topK`/`sizeBytes`/`contentType`), `app/config.py` (6 nouvelles limites configurables), `app/routers/predictions.py` (un seul corps typé `PredictionInput`), `app/services/rag.py` (plafonds documents/chunks/historique + compteur de recherches conservé, `settings_override` et `seed` pour les tests), `.env.example`, `backend-fastapi/README.md`, `tests/test_api.py`, `tests/test_services.py`, `tests/test_security.py`. |
| Comportement vérifié | Un champ inconnu, une liste de 201 projets/matériaux, un contenu RAG > 20 000 caractères, un `sizeBytes` > 5 Mo, un `topK` à 0 ou un type d'analyse inconnu renvoient **422**. La garde MIME du service renvoie toujours **400**. Le moteur RAG refuse un 5ᵉ document ou un document trop découpé et tronque son historique à `rag_max_history` tout en conservant `stats().searches` exact. |
| Compatibilité | JSON inchangé pour les appels valides : `{"projects":[…],"materials":[…]}` produit la même réponse. Aucune règle de prédiction, aucun chunking par défaut, aucune citation ni étiquette `simulated` modifiée. Le frontend n'appelle toujours pas FastAPI. |
| Tests exécutés | `cd backend-fastapi && python -m pytest -q` → **85 passed** (68 avant le lot + 17 nouveaux cas), 1 warning `pytest-asyncio` non bloquant, 0,78 s ; même résultat avec le `JWT_ACCESS_SECRET` du workflow CI. |
| Problèmes restants | Pas encore de rate limit, de limite brute du corps HTTP ni d'enveloppe d'erreurs commune ; révocation de session non vérifiée, #F7, #F4, #B15, IA simulée (étape 5). |
| Prochaine étape | Lot 4 (livré) : rate limiting puis normalisation des erreurs ; l'étape 5 n'intégrera une IA réelle que si elle est prouvée. |

### Étape 4, lot 4 — Rate limiting et erreurs normalisées · 20 novembre 2026

| Élément | Détail |
| --- | --- |
| Écart code ↔ documentation constaté | Après le lot 3, les réponses d'erreur utilisaient encore le `detail` brut de FastAPI (`str` ou dict hétérogène), divergent de l'enveloppe NestJS, et aucune limitation de débit n'existait sur les 9 routes protégées. `README.md` et `.env.example` n'annonçaient ni quota ni format d'erreur commun. |
| Fichiers modifiés | `app/rate_limit.py` **nouveau** (fenêtre fixe thread-safe, clé `sub:{sub}\|sid:{sid}`, en-têtes `X-RateLimit-*` et `Retry-After`), `app/errors.py` **nouveau** (enveloppe unique, handlers HTTPException/RequestValidationError/Exception), `app/main.py` (limiteur dans `app.state`, handlers installés, dépendance de limitation sur les 3 routeurs IA), `app/config.py` (3 réglages et parsing booléen), `app/security.py` (401 avec codes `auth.required`/`auth.invalid_token`), `app/routers/rag.py` et `app/routers/vision.py` (codes d'erreur métier), `.env.example`, `backend-fastapi/README.md`, `tests/test_rate_limit_errors.py` **nouveau** (11 cas). |
| Comportement vérifié | 60 requêtes par fenêtre de 60 s et par session sont acceptées ; la 61ᵉ renvoie **429** avec `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` et le code `rate_limit.exceeded`. Deux jetons avec `sub`/`sid` distincts ont des compteurs indépendants. `SMARTSITE_RATE_LIMIT_ENABLED=false` désactive la limite ; `/api/v1/health` reste public et illimité. Toutes les erreurs portent `success=false`, `statusCode`, `code`, `message`, `errors`, `requestId`, `path`, `timestamp` et `X-Request-Id`. Une 422 de validation ne contient ni `input`, ni `ctx`, ni la valeur secrète envoyée. |
| Compatibilité | Aucun endpoint, corps de requête valide, règle de prédiction, chunk RAG, citation ni marqueur `simulated` modifié. Le JWT reste exigé avant comptage ; `/docs`, `/redoc` et `/openapi.json` restent 404 par défaut. Le frontend n'appelle toujours pas FastAPI. |
| Limite assumée | Le limiteur est en mémoire et isolé par instance d'application : un déploiement multi-workers doit le remplacer par un store partagé. La révocation de session NestJS (`sid`) reste non vérifiée faute d'endpoint d'introspection. Aucune limite brute du corps HTTP n'a été ajoutée. |
| Tests exécutés | `cd backend-fastapi && python -m pytest -q` → **96 passed** (85 avant le lot + 11 nouveaux cas), 1 warning `pytest-asyncio` non bloquant, 1,10 s ; même résultat avec le `JWT_ACCESS_SECRET` du workflow CI, 1,04 s. |
| Problèmes restants | Limite brute du corps, concurrence `RagEngine`, RBAC FastAPI, introspection de session, store partagé, Python 3.11 en CI, #F7, #F4, #B15 et IA simulée (étape 5). |
| Prochaine étape | Étape 5 : n'intégrer une IA réelle que si elle est prouvée ; sinon conserver explicitement les simulations. |

### Addendum — clôture de `#F7` (21 novembre 2026)

| Élément | Détail |
| --- | --- |
| Écart résolu | Le reset par API s'arrêtait à une confirmation générique : la référence de challenge n'était transmise nulle part, donc le code ne pouvait pas être saisi. La réponse HTTP devait rester identique pour tous les emails (anti-énumération). |
| Correctif | `AuthService` transmet la vraie `challengeId` au template `reset-password` (et au resend de ce type), le template l'affiche avec le code en HTML échappé et en texte brut. Le frontend demande explicitement « référence + code » puis le nouveau mot de passe ; le store ne stocke aucune référence inventée. |
| Non-régression | Réponses `forgot-password` identiques pour deux emails inconnus et sans `challengeId` ; référence absente des réponses `verify-reset-otp` ; réutilisation du challenge et référence mal formée rejetées. Le parcours démo reste inchangé. |
| Tests | Backend **12 fichiers / 106 tests** unitaires, E2E **4 fichiers / 58 tests** ; frontend **16 fichiers / 150 tests**, typecheck/lint/build OK. Détails dans le rapport d'implémentation section 34. |
| Reste ouvert | Production hardening FastAPI (`sid`, RBAC serveur, store de rate limit partagé, concurrence RAG), adaptateurs métier API, IA réelle non prouvée, déploiement/staging et statut CI distant non lisible localement. |

### Addendum — limite brute du corps FastAPI (lot H1)

| Élément | Détail |
| --- | --- |
| Écart résolu | Aucune limite ne s'appliquait au corps HTTP brut avant validation Pydantic. |
| Correctif | Middleware ASGI avec rejet immédiat sur `Content-Length` excessif et comptage sans mise en mémoire des corps chunkés ; réponse 413 dans l'enveloppe commune, CORS conservé. |
| Configuration | `SMARTSITE_MAX_REQUEST_BODY_BYTES` (8 Mio par défaut) documenté dans `.env.example`. |
| Tests | `py -3.11 -m pytest -q tests/test_body_limit.py` → **3 passed** (section 35 du rapport). |

### Addendum — introspection du `sid` FastAPI (lot H2)

| Élément | Détail |
| --- | --- |
| Écart résolu | FastAPI acceptait un JWT valide dont la session NestJS avait été révoquée (le `sid` n'était pas vérifié). |
| Correctif | Endpoint interne `POST /auth/internal/session` protégé par `INTERNAL_SERVICE_TOKEN` (`timingSafeEqual`) ; introspecteur HTTP fail-closed côté FastAPI, appelé par `require_access_token()` avec le code `auth.session_inactive`. |
| Configuration | Activation automatique en production ; 4 variables documentées dans `.env.example`. Configuration incomplète en production → refus de démarrage. Désactivée par défaut en dev/tests pour préserver le parcours existant. |
| Non-régression | JWT invalides, routes protégées, `/health` public et limitation de débit inchangés. Aucun secret n'est exposé au frontend. |
| Tests | Backend **12 fichiers / 106 tests**, E2E **4 fichiers / 60 tests** (dont actif → révoqué et refus sans secret) ; FastAPI **114 passed** (dont 6 modes de défaillance fail-closed). Détails dans le rapport d'implémentation section 36. |
| Reste ouvert | Store de limitation partagé, concurrence `RagEngine`, adaptateurs métier API, IA réelle non prouvée, déploiement/staging et statut CI distant non lisible localement. |

### Addendum — RBAC serveur FastAPI (lot H3)

| Élément | Détail |
| --- | --- |
| Écart résolu | Toute session JWT valide pouvait appeler les 9 routes IA ; le seul filtre était frontend (`CLIENT` y avait accès). |
| Correctif | Catalogue serveur `app/permissions.py` (7 rôles / 54 permissions, miroir de NestJS) et `require_permission()` dérivé du `role` **signé**. GET → `ai.read`, POST/DELETE → `ai.use`. |
| Non-régression | `SUPER_ADMIN`/`DIRECTOR`/`PROJECT_MANAGER` conservent l'accès ; `QHSE_MANAGER` lit mais n'infère pas ; `CLIENT` et les rôles sans IA sont refusés en 403. Les champs `permissions`/`isAdmin` forgés dans un JWT valide sont ignorés. Un test de parité garantit l'égalité exacte avec `permissions.ts`. |
| Tests | FastAPI **191 passed** (dont 77 nouveaux). Détails dans le rapport d'implémentation section 37. |
| Reste ouvert | Store de limitation partagé, concurrence `RagEngine`, adaptateurs métier API, IA réelle non prouvée, déploiement/staging et statut CI distant non lisible localement. |

### Addendum — store de limitation partagé (lot H4)

| Élément | Détail |
| --- | --- |
| Écart résolu | Le compteur en mémoire était propre à chaque worker : la limite effective était multipliée derrière un reverse proxy. |
| Correctif | `SqliteRateLimitStore` avec transaction `BEGIN IMMEDIATE` sur un fichier partagé ; production force automatiquement `sqlite` et exige `SMARTSITE_RATE_LIMIT_SQLITE_PATH`. |
| Non-régression | Enveloppe 429, en-têtes `X-RateLimit-*`, portée par session et exclusion de `/health` inchangés. Dev/tests gardent le store mémoire. |
| Limite | Couvre les workers d'un **même hôte** ; Redis resterait nécessaire pour un déploiement multi-hôtes. |
| Tests | FastAPI **201 passed** (dont 10 nouveaux, dont 16 accès concurrents → 3 autorisés), y compris avec la configuration CI. Détails dans le rapport d'implémentation section 38. |
| Reste ouvert | Concurrence `RagEngine`, adaptateurs métier API, IA réelle non prouvée, déploiement/staging et statut CI distant non lisible localement. |

### Addendum — concurrence du moteur RAG (lot H5)

| Élément | Détail |
| --- | --- |
| Écart résolu | Les handlers FastAPI exécutés en threadpool modifiaient `documents`, `_chunks`, `history` et `_search_count` sans synchronisation (doublons, dépassement de capacité, `KeyError` possible pendant une suppression). |
| Correctif | `RLock` réentrant unique dans `RagEngine` ; chaque méthode publique est atomique, la logique métier et les réponses sont inchangées. |
| Non-régression | Les 4 documents initiaux et tous les tests RAG existants passent sans modification. |
| Tests | FastAPI **206 passed** (dont 5 nouveaux tests concurrents). Détails dans le rapport d'implémentation section 39. |
| Reste ouvert | Adaptateurs métier API, IA réelle non prouvée, déploiement/staging et statut CI distant non lisible localement. |

### Addendum — périmètre CLIENT sur les listes (sécurité)

| Élément | Détail |
| --- | --- |
| Écart résolu | Cinq `list()` (entrepôts ×2, bons de commande, livraisons, incidents) écrasaient le filtre de périmètre CLIENT avec le `projectId` de la requête : lecture inter-client possible. |
| Correctif | Intersection avec `accessibleProjectIds()` sur le modèle de `progress.service.ts`. Un `projectId` étranger donne `{ $in: [] }` ; les rôles internes gardent leur filtre libre. |
| Non-régression | Routes de détail déjà protégées par `assertProjectAccess()` inchangées ; aucun contrat d'API ni identifiant de permission modifié. |
| Tests | Backend **12 fichiers / 120 tests**, E2E **4 fichiers / 60 tests**, build OK, lint 0 erreur. Détails dans le rapport d'implémentation section 40. |
| Reste ouvert | Services globaux sans `projectId` de schéma (matériaux, fournisseurs, clients, audit) protégés par les permissions par défaut uniquement ; portail/messagerie sans API dédiée. |

### Addendum — commentaires de tâches (adaptateur API, étape 3)

| Élément | Détail |
| --- | --- |
| Écart résolu | Les routes NestJS de commentaires existaient mais aucun adaptateur frontend ne les appelait : la fonctionnalité était inaccessible en mode API. |
| Correctif | `tasksApiService` + façade `planningService` avec repli démo ; `userId` non transmis en mode API (auteur issu du JWT). |
| Non-régression | Aucune route/permission modifiée ; le mode démo garde son localStorage d'origine. |
| Tests | Frontend **16 fichiers / 154 tests**, typecheck OK, lint 0 erreur, build OK. Détails dans le rapport section 41. |
| Reste ouvert | Matériaux, achats, incidents, portail client et audit restent pilotés par le mock en mode API. |

### Addendum — marqueurs de simulation (étape 5)

| Élément | Détail |
| --- | --- |
| Écart résolu | Les réponses RAG n'exposaient que `mode` ; `simulated: true` ajouté à `RagSearchResponse` et `RagStats` comme pour les prédictions et la vision. |
| Documentation | README FastAPI aligné sur 206 tests, H2 (introspection) et H4 (store SQLite) livrés, et avertissement explicite : aucun modèle/provider réel prouvé. |
| Tests | FastAPI **206 passed**. Détails dans le rapport section 42. |
| Reste ouvert | IA simulée non branchée au frontend ; aucun embedding/LLM/vision/vector DB versionné. |

### Addendum — image FastAPI et gate CI (étape 8)

| Élément | Détail |
| --- | --- |
| Écart résolu | Aucune image FastAPI, aucun service compose, aucun smoke build CI ; le gate affichait « ready to deploy » sans déploiement configuré. |
| Correctif | `backend-fastapi/Dockerfile` + `.dockerignore`, service `ai` optionnel (profil `ai`) dans `backend/docker-compose.yml`, job `fastapi-docker` dans la CI canonique (13 jobs), message du gate explicitement « aucun déploiement ». |
| Non-régression | Le `docker compose up` standard ne démarre toujours que mongo + api ; aucun secret ajouté (`env_file: .env` réutilisé). |
| Validation | `docker compose --profile ai config --quiet` OK, YAML CI valide, FastAPI **206 passed**. |
| Limite locale | Daemon Docker arrêté : build non vérifié ici. Le job CI a réellement échoué (`requirements.txt` non copié) puis a été corrigé et renforcé d'un démarrage + sonde `/api/v1/health`. Aucun déploiement staging/prod configuré. |
| Reste ouvert | Déploiement réel, statut CI distant (`gh` indisponible), `#F3` (actions Matériaux en toasts). |

### Addendum — vérification Docker locale (daemon démarré)

| Élément | Détail |
| --- | --- |
| Généré et vérifié | Images NestJS et FastAPI construites ; conteneur FastAPI `healthy`, `/api/v1/health` → 200, route protégée sans jeton → 401 ; service compose `ai` démarré isolément et healthy. Détails dans le rapport section 44. |
| Écart constaté | `docker compose --profile ai up -d` complet échoue sur `api` : le `.env` local n'est pas une configuration NestJS production valide (reCAPTCHA, SMTP, refresh token). |
| Nature | Écart de configuration préexistant et local, non lié au service FastAPI. Aucun secret ni `.env` n'a été modifié. |
| Reste ouvert | Fournir un `.env` de production valide, un registry et un déploiement staging/prod ; statut CI distant ; `#F3`. |
