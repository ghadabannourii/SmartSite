# SmartSite AI — Phase 7 : préparation de l'intégration HTTP

> Date : 20 novembre 2026 · Branche : `feature/backend-fastapi` · Périmètre : documentation uniquement.
>
> **Ce document ne câble aucun appel HTTP.** Le frontend reste autonome, le backend NestJS et le
> service FastAPI restent trois composants séparés. Il décrit uniquement la matrice de
> correspondance, les écarts réels relevés dans le code et le plan à suivre lors d'une phase
> d'intégration explicite.

---

## 1. Périmètre et principes conservés

1. Le frontend continue de lire/écrire via `src/services/mock/*` et `smartsite_` dans `localStorage`.
2. Aucun service mock n'est supprimé dans cette phase : les futurs adaptateurs HTTP les remplaceront
   derrière la même signature asynchrone (`list`, `getById`, `create`, `update`, `delete`).
3. `frontend/`, `backend/` et `backend-fastapi/` restent trois projets distincts ; aucun client HTTP
   partagé n'est introduit maintenant.
4. Les modules IA restent **simulés** : templates déterministes, scoring lexical, règles explicites,
   détections scriptées. FastAPI est un service de simulation autonome, sans modèle chargé.
5. La sécurité réelle (`JWT`, `RBAC`, isolation `CLIENT`, audit) doit être portée côté NestJS avant
   toute mise en production ; les gardes frontend ne sont qu'une protection d'interface.

---

## 2. Matrice de correspondance

| Frontend | Service mock actuel | Endpoint NestJS/FastAPI correspondant | Écart |
| --- | --- | --- | --- |
| Login, register, session, déconnexion (`AuthProvider`) | `services/mock/auth.mock-service.ts`, `stores/auth-store.ts`, `password.service.ts` | NestJS `POST /api/v1/auth/register`, `/login`, `/verify-login-otp`, `/resend-otp`, `/refresh`, `/logout`, `/logout-all`, `GET /auth/me` | Le frontend n'a ni challenge OTP, ni access token, ni rotation de refresh, ni cookie HttpOnly. Le hachage navigateur (sel + SHA-256) doit disparaître au profit d'Argon2id serveur. `loginAsRole` et `Demo@2026` restent des raccourcis de démo à retirer. |
| Mot de passe oublié / changement | `auth.mock-service.ts` | NestJS `POST /auth/forgot-password`, `/verify-reset-otp`, `/reset-password`, `/change-password` | Parcours OTP/ticket à usage unique absent du frontend ; mapping des codes `OTP_*`, `TOKEN_*` à prévoir. |
| Utilisateurs, rôles, permissions | `users.mock-service.ts`, `permissions.mock-service.ts`, `constants/permission-catalog.ts` | NestJS `GET/POST/PATCH/DELETE /users`, `/roles`, `/permissions`, `/permissions/me`, `/permissions/overrides` | Les 54 identifiants sont alignés par un test de parité backend, mais aucun contrôleur n'utilise `@Roles()` : les permissions calculées côté navigateur devront être remplacées par `/auth/me` + gardes serveur. |
| Acteur courant / périmètre CLIENT | `current-user.ts`, `client-scope.ts` | NestJS `/auth/me` + dérivation serveur du `clientId` depuis l'utilisateur authentifié | Huit services backend acceptent encore un `clientId` fourni par le client et peuvent écraser le périmètre calculé. À corriger avant branchement (anti-IDOR). |
| Projets | `projects.mock-service.ts`, `pages/projects/*` | NestJS `GET/POST/PATCH/DELETE /projects`, `/projects/stats`, `/projects/all` | Snapshot d'audit corrigé côté démo; le backend devra journaliser serveur. Suppression logique/historique à mapper explicitement. |
| Employés, équipes, affectations | `employees.mock-service.ts`, `pages/employees/Employees.tsx` | NestJS `/employees`, `/teams` (le module `teams` réutilise les permissions `employees.*`) | CRUD équipes finalisé dans l'UI existante ; validation des conflits et unicité des membres restent côté démo. Ne pas créer de seconde entité `Team`. |
| Clients / portail client | `clients.mock-service.ts`, `pages/client/*` | NestJS `/clients`, `/clients/stats`, `/clients/all` | Isolation frontend respectée ; doit être reproduite côté serveur. Pas de contrats, factures ou paiements réels à brancher. |
| Fournisseurs | `suppliers.mock-service.ts` | NestJS `/suppliers`, `/suppliers/stats`, `/suppliers/nearby` | Statuts `active/inactive/suspended/blacklisted` alignés ; recommandation/éligibilité calculées localement. |
| Matériaux, stocks, mouvements | `materials.mock-service.ts`, `pages/materials/MaterialsEnhanced.tsx` | NestJS `/materials`, `/warehouses`, `/inventory`, `/stock-movements` | Règles (`disponible = actuel − réservé`, gardes négatif/transfert) uniquement frontend. `GET /stock-movements/:id` manque de contrôle de ressource. `availableStock` doit être calculé serveur. |
| Demandes matériaux | `materials.mock-service.ts` | NestJS `/material-requests`, `/material-requests/:id/transition`, `/submit`, `/approve`, `/reject`, `/cancel` | Machine à états dupliquée ; mapper `REJECTED`/`CANCELLED` et motifs. Permissions backend : `materials.update` **ou** `materials.approve` selon la transition. |
| Commandes d'achat | `procurement.mock-service.ts` | NestJS `/purchase-orders`, `/purchase-orders/:id/transition`, `/submit`, `/approve`, `/send`, `/close`, `/cancel` | PATCH/DELETE backend référencent `orders.update`, absent du catalogue (utiliser `orders.approve`/`orders.cancel`). Le frontend accepte désormais un `DRAFT` initial. |
| Livraisons / suivi | `procurement.mock-service.ts`, `delivery-tracking.service.ts` | NestJS `/deliveries`, `/deliveries/:id/transition`, `/receive`, `/dispatch`, `/inspect`, `/reject` | ETA/retard recalculés côté démo ; aucun endpoint de jalons de suivi n'existe côté backend. Stock à créditer uniquement sur quantité acceptée, côté serveur. |
| Planning / tâches | `planning.mock-service.ts`, `pages/planning/Planning.tsx` | NestJS `/tasks`, `/tasks/:id/status`, `/tasks/:id/comments` | Détection de cycles et dépendances uniquement frontend. Les routes POST/DELETE de commentaires utilisent `tasks.read` au lieu de `tasks.update`/`tasks.delete`. |
| Avancement | `planning.mock-service.ts` (`createProgress`), `pages/progress/Progress.tsx` | NestJS `/progress`, `/progress/:id/validate` | Tri de tendance corrigé côté démo. Vérifier la liste complète des `taskIds` et le verrouillage après validation côté serveur. |
| Incidents / QHSE | `incidents.mock-service.ts`, `pages/incidents/*` | NestJS `/incidents`, `/incidents/:id/transition`, `/corrective-actions` | Transitions et obligation d'actions correctives implémentées en démo ; à reporter dans les guards serveur. Notification QHSE à déplacer côté backend. |
| Reporting | `reports.mock-service.ts`, `pages/reports/*` | NestJS `/reports/dashboard`, `/project-progress`, `/incident-trend`, `/budget-consumption`, `/procurement`, `/stock-alerts`, `/project-status-distribution` | Séries statiques supprimées côté démo ; export CSV généré dans le navigateur. La permission `reports.export` existe mais n'est utilisée par aucun contrôleur backend. Export PDF non livré. |
| Audit | `audit.mock-service.ts`, `pages/audit/AuditLogs.tsx` | NestJS `/audit-logs`, `/audit-logs/modules`, `/audit-logs/:id` | Auteur/IP fabriqués corrigés côté démo. Prévoir un intercepteur serveur : acteur issu du JWT, IP réelle, horizon conservé, pagination `page`/`limit`. |
| Notifications | `notifications.mock-service.ts`, header, badge | NestJS `/notifications`, `/notifications/count`, `mark-read`, `mark-all-read`, `DELETE /notifications/all` | Aucun temps réel : le frontend repose sur le stockage local. Prévoir WebSocket/SSE + préférences appliquées côté serveur. |
| Paramètres / préférences | `settings.mock-service.ts`, store UI (langue/thème) | NestJS `/settings`, `/settings/preferences`, `/settings/preferences/reset` | Préférences actuellement persistées dans le navigateur ; mapping à prévoir, sans déplacer le thème/RTL. |
| Pièces jointes / upload | `FileReader` local dans `ComputerVision.tsx`, stockage `smartsite_` | NestJS `POST /files/upload`, `GET /files/:id`, `/files/:id/download`, `DELETE /files/:id` | Multipart backend lu avec `@Query()` au lieu de `@UploadedFile()`/`@Body()`, limite Multer 20 Mo vs 10 Mo dans `FilesService`, driver S3 qui lève une erreur, permission unique `projects.read`. À corriger avant tout transfert réel. |
| Copilot conversationnel | `ai.mock-service.ts`, `pages/ai/AICopilot.tsx` | Aucun endpoint NestJS ; FastAPI : route `/api/v1/copilot/*` à créer, ou maintien de la simulation locale | Pas de LLM. Toute future route devra rester explicitement « simulation » ou être remplacée par un vrai service validé ; ne pas présenter les templates comme de l'IA entraînée. |
| Prédictions | `ai.mock-service.ts` (`getPredictions`), dashboard | FastAPI `POST /api/v1/predictions/recompute` | Corps FastAPI = listes nues sans bornes : ajouter des schémas Pydantic limités et des tests 400. Aucun JWT FastAPI aujourd'hui. |
| RAG | `rag.mock.ts`, `pages/ai/RAG.tsx` | FastAPI `GET/POST /api/v1/rag/documents`, `DELETE /rag/documents/{id}`, `POST /rag/search`, `GET /rag/history`, `/rag/stats` | Moteur lexical des deux côtés, mais schémas divergents et aucun embedding. Définir un contrat commun ou un adaptateur avant brancher l'écran. |
| Computer Vision | `ai.mock-service.ts` (`analyzeImage`), `pages/ai/ComputerVision.tsx` | FastAPI `POST /api/v1/vision/analyze`, `GET /vision/analysis-types` | Types de détections divergents (`ppe|site_safety|progress|defect` côté FastAPI vs `helmet|safety_vest|ppe_check|hazard|defect|progress_comparison` côté frontend). Aucune image n'est analysée : libellé « simulation » obligatoire. |
| Tool Calling | `tool-calling.mock-service.ts`, `pages/ai/ToolCalling.tsx` | Aucun endpoint dédié ; chaque outil d'écriture doit cibler un endpoint NestJS métier existant (`/tasks`, `/material-requests`, `/incidents`, `/progress`) | Confirmation UI conservée, mais ajouter idempotence, permissions serveur et audit serveur par appel. Les 6 outils de lecture restent simulés ou à mapper. |
| Persistance de démo / reset | `storage.service.ts`, `reset-demo.ts` | Aucun endpoint correspondant (volontaire) | `resetAllDemoData()` est une fonctionnalité de démonstration : à neutraliser en production ou à garder derrière un flag explicite, jamais à exposer comme API. |

---

## 3. Contrat d'intégration cible

### 3.1 Client HTTP et configuration

- Créer un seul client frontend (axios ou `fetch` natif) injecté dans les adaptateurs HTTP, avec
  `baseURL = ${VITE_API_URL}/api/v1`, timeout, `AbortController` et intercepteurs.
- Conserver les signatures mock : un adaptateur `projectsHttpService` doit pouvoir remplacer
  `projectsMockService` sans modifier les pages.
- Ne pas créer de doubles services : un seul adaptateur par domaine métier.
- Variables à documenter : `VITE_API_URL`, `VITE_FASTAPI_URL`, `VITE_UPLOAD_MAX_MB`,
  `VITE_ENABLE_DEMO_RESET`.

### 3.2 HTTP, enveloppe et erreurs

Succès (NestJS) :

```json
{ "success": true, "data": [], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
```

Erreur (NestJS) :

```json
{ "success": false, "code": "NOT_FOUND", "message": "Projet introuvable.", "statusCode": 404, "errors": [] }
```

Plan :

- Mapper `code` vers un message i18n (FR/EN existants) et un `toast` d'erreur ; jamais d'erreur silencieuse.
- Distinguer `VALIDATION_ERROR` (champs inline via React Hook Form/Zod), `FORBIDDEN` (page
  `Unauthorized`), `UNAUTHORIZED` (refresh puis redirection login), `CONFLICT` (message de conflit métier),
  `TOKEN_REUSED` (déconnexion globale immédiate).
- Ajouter retry exponentiel uniquement sur `GET` idempotents et erreurs réseau/5xx ; aucun retry sur
  `POST` d'écriture sans clé d'idempotence.
- FastAPI devra adopter la même enveloppe ou un adaptateur explicite : ses réponses Pydantic actuelles
  sont des objets nus (`PredictionBatch`, `RagSearchResponse`, `VisionResponse`).

### 3.3 JWT, refresh, OTP et cookies

1. `POST /auth/login` renvoie uniquement `{ otpRequired, challengeId, expiresIn, resendCooldown,
   email }` : afficher un écran OTP, pas de token.
2. `POST /auth/verify-login-otp` renvoie `{ user, tokens.accessToken }` et pose le cookie
   `smartsite_rt` (HttpOnly, Secure, SameSite=strict) pour le refresh.
3. Stocker l'access token en mémoire (Zustand non persisté pour ce champ) ; ne jamais le mettre dans
   `localStorage`. Le refresh se fait via `POST /auth/refresh` avec `credentials: 'include'`.
4. File d'attente de refresh : une seule requête de rotation à la fois, rejeu des requêtes en attente,
   déconnexion sur `TOKEN_REUSED`.
5. `login`, `forgot-password`, `register` nécessitent un CAPTCHA serveur (désactivable hors prod) :
   prévoir le widget côté frontend.
6. Supprimer `password.service.ts` du chemin de production : le mot de passe transite en HTTPS vers
   NestJS, hachage Argon2id côté serveur uniquement.
7. `GET /auth/me` fournit les permissions effectives : remplacer le calcul local par cette source,
   garder le catalogue local pour l'affichage des libellés seulement.

### 3.4 Pagination, recherche, filtres et tri

- Frontend `page`/`pageSize` ↔ backend `page`/`limit` (`limit` max **100**, défaut 20).
- Envoyer `search`, `status`, `projectId`, `sortBy`, `sortDir` comme query params ; utiliser `meta.total`
  pour `PaginatedResult.totalPages`.
- Le tri côté navigateur reste en place pour les petites listes déjà chargées, mais doit être désactivé
  dès qu'une liste est paginée serveur pour éviter un tri partiel.
- Normaliser les statuts (ex. incidents backend en minuscules `open|investigating|resolved|closed`) via
  un mapping unique dans l'adaptateur, pas dans chaque page.

### 3.5 Upload

- Utiliser `FormData` avec le champ `file`, `POST /files/upload`, `credentials: 'include'`.
- Corriger le backend avant branchement : `@UploadedFile('file')` + `@Body()`, limite Multer alignée sur
  `MAX_UPLOAD_MB = 10`, implémentation de stockage locale ou S3 fonctionnelle, permissions liées au
  projet et au rôle.
- Le frontend doit afficher progression, erreur de taille/type, annulation (`AbortController`) et
  suppression ; conserver l'aperçu `FileReader` local.
- Ne pas confondre upload de pièce jointe métier et image envoyée à `/vision/analyze` : ce dernier
  reste une simulation tant qu'aucun modèle n'est chargé.

### 3.6 Audit

- Remplacer `auditMockService.logSync` par un intercepteur NestJS qui écrit : acteur (`sub` du JWT),
  action, module, type/id de ressource, horodatage, IP et user-agent réels, sévérité.
- Le frontend ne doit plus envoyer `userId` ni `ipAddress` : toute valeur fournie par le client est
  ignorée côté serveur.
- Conserver l'export CSV frontend jusqu'à ce qu'un endpoint d'export serveur (protégé par
  `audit.read`, puis éventuellement `reports.export`) soit disponible.

### 3.7 Temps réel

- Remplacer le sondage local par un gateway WebSocket ou SSE NestJS (`@nestjs/websockets` / SSE natif),
  abonné par `userId` et filtré par `projectId`.
- Événements MVP : `notification.created`, `notification.read`, `incident.status_changed`,
  `task.status_changed`, `stock.alert`.
- Appliquer les préférences de notification côté serveur ; le badge du header ne fait que refléter
  `GET /notifications/count`.
- Prévoir reconnexion avec backoff et rejeu de `count` à la reconnexion ; garder l'état vide/erreur
  existant si le flux est indisponible.

### 3.8 FastAPI : JWT et RBAC

- Ajouter un middleware de validation du JWT NestJS : signature HS256, `iss = smartsite-ai`,
  `aud = smartsite-web`, `type = access`, expiration, `sid` actif. Ne pas faire confiance au champ
  `role` du token : recharger les permissions depuis NestJS (`GET /auth/me`) ou un cache court signé.
- Protéger toutes les routes `/rag/*`, `/vision/*`, `/predictions/*` (sauf `/health` public).
- Ajouter rate limiting par utilisateur et tailles maximales de payload (notamment
  `/predictions/recompute`, aujourd'hui sans borne).
- Harmoniser les schémas Pydantic avec les types frontend ou fournir un adaptateur unique ; documenter
  que `simulated: true` reste opposé à toute réponse.
- RBAC : vérifier au minimum `reports.read` ou une permission IA dédiée avant `/rag/search`,
  `/vision/analyze` et `/predictions/recompute`. Cette permission doit être ajoutée au catalogue
  frontend **et** backend par un changement explicite, jamais en modifiant silencieusement un ID existant.

---

## 4. Écarts bloquants à traiter avant le branchement HTTP

| Écart | Localisation | Priorité | Action |
| --- | --- | --- | --- |
| RBAC déclaratif absent des contrôleurs NestJS | `backend/src/modules/**/*.controller.ts` | Haute | Appliquer les guards/permissions par route et vérifier avec des tests e2e. |
| Périmètre `CLIENT` écrasable par paramètre | 8 services backend (`teams`, `warehouses`, `progress`, `purchase-orders`, `material-requests`, `incidents`, `deliveries`, `tasks`) | Haute | Dériver le périmètre uniquement de l'utilisateur authentifié. |
| Upload multipart mal typé et sur-limite | `backend/src/modules/files/*` | Haute | `@UploadedFile`, limite 10 Mo cohérente, stockage opérationnel, permissions renforcées. |
| Permissions de commentaires de tâches incorrectes | `backend/src/modules/tasks/*` | Haute | `tasks.update` / `tasks.delete` au lieu de `tasks.read`. |
| `orders.update` inexistant | `backend/src/modules/purchase-orders/*` | Haute | Utiliser les permissions du catalogue ou ajouter l'ID de manière contrôlée. |
| `reports.export` non utilisé | `backend/src/modules/reports/*` | Moyenne | Appliquer la garde avant tout export serveur. |
| FastAPI non authentifié, sans limite de payload | `backend-fastapi/app/*` | Haute | Middleware JWT + schémas bornés + rate limit. |
| Contrats RAG/vision divergents | `backend-fastapi/app/schemas.py` vs `frontend/src/types` | Moyenne | Adaptateur ou contrat commun. |

---

## 5. Ordre de migration recommandé

1. **Sécurité backend d'abord** : RBAC déclaratif, périmètre client, upload, permissions tâches/commandes.
2. **Contrat HTTP** : client frontend, enveloppe succès/erreur, pagination, codes d'erreur, gestion OTP/JWT/refresh/cookie.
3. **Identité** : remplacer `authMockService` et `permissionsMockService` par les adaptateurs `/auth/me`, `/auth/*` ; retirer le hachage navigateur.
4. **Domaines métier** : projets → clients → employés/teams → planning → matériaux/achats/livraisons → incidents → reporting/audit/notifications, un domaine à la fois avec ses tests.
5. **Fichiers** : corriger l'upload backend puis brancher l'adaptateur `files`.
6. **IA** : définir le contrat FastAPI commun, ajouter JWT/RBAC, puis brancher prédictions/RAG/vision ; copilot et tool calling restent simulés tant qu'aucun service validé n'existe.
7. **Temps réel** : gateway WebSocket/SSE et préférences serveur en dernier.
8. **Nettoyage démo** : feature flag pour reset, comptes seed et raccourcis de rôle.

---

## 6. Tests à ajouter lors de la phase d'intégration

- Contrat : validation des enveloppes succès/erreur, pagination `page`/`limit`, tri, filtres.
- Auth : challenge OTP, refresh rotation, révocation sur réutilisation, cookie HttpOnly, 401 → refresh → rejeu.
- RBAC : impossibilité d'accéder à une ressource hors périmètre même si `clientId` est fourni dans la query.
- Upload : refus > 10 Mo, double extension, MIME non autorisé, succès, suppression, permissions.
- Audit : acteur issu du JWT, absence d'IP forgée_client, tri/pagination serveur.
- Temps réel : réception d'un événement, reconnexion, filtrage par utilisateur/projet.
- FastAPI : 401 sans JWT, 403 sans permission, 422 sur payload non borné, réponses `simulated: true`.
- Non-régression frontend : exécuter la chaîne exacte `tsc && npm test && npm run lint && npm run build` après chaque adaptateur.

---

## 7. Décisions conservées

- Aucune requête HTTP n'est ajoutée dans cette itération.
- Aucun mock n'est supprimé, aucune stack ou route frontend n'est changée.
- Aucun identifiant de permission existant n'est modifié.
- Toute évolution IA future reste explicitement documentée comme simulation ou comme service réel
  validé ; aucune affirmation de LLM, d'embedding ou de vision entraînée n'est autorisée sur l'état actuel.
