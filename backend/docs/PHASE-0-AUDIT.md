# SmartSite AI — Phase 0 : Audit backend & frontend

> Rapport produit avant toute modification de code.
> Périmètre : `backend/`, `frontend/src/types`, `frontend/src/constants`,
> `frontend/src/services/mock`, `frontend/src/mocks`, pages de formulaires.

---

## 1. Environnement constaté

| Élément | Constat | Impact |
|---|---|---|
| OS | Windows (PowerShell) | Scripts npm cross-platform requis |
| Node | v24.13.1 | Compatible NestJS 12 / Vitest 4 |
| npm | 11.8.0 | — |
| MongoDB local | **absent** (`mongod`/`mongosh` introuvables, aucun service) | Blocage Phase 1 : voir §11 |
| Docker | binaire présent, **daemon arrêté** | `docker compose up` impossible en l'état |
| SMTP | non configuré | OTP non délivrable sans transport de dev |
| reCAPTCHA | clés absentes | Mode dev explicite obligatoire |
| Dépôt Git | branche `main`, working tree propre | Base saine |
| `backend/.env` | absent | À créer depuis `.env.example` |

---

## 2. État réel du backend

Le dossier `backend/` contient **uniquement le squelette NestJS généré** :

```
backend/src/app.module.ts      -> ObserveModule (télémétrie) + AppController
backend/src/app.controller.ts  -> GET / -> "Hello World!"
backend/src/app.service.ts
backend/src/main.ts            -> NestFactory.create + listen(PORT ?? 3000)
backend/src/app.controller.spec.ts
backend/test/app.e2e-spec.ts
```

Caractéristiques importantes :

- **NestJS 12.0.1**, ESM natif (`"type": "module"`, imports relatifs en `.js`).
- Tests sur **Vitest 4** (`vi.fn()`, pas de Jest), config `vitest.config.ts` / `vitest.config.e2e.ts`.
- `tsconfig` en `nodenext`, `strict: true`, décorateurs activés.
- **Aucune** dépendance : pas de Mongoose, pas de Passport/JWT, pas de Config, pas de Swagger, pas de validation, pas de mail, pas de Throttler.
- **Aucun** `.env`, `.env.example`, Dockerfile, docker-compose, README utile.
- `ObserveModule` est câblé avec des clés factices `YOUR_APP_KEY`. Il doit devenir **optionnel** (sinon bruit/erreurs en dev).

**Conclusion : il n'existe aucun backend métier à préserver.** La structure NestJS et les conventions ESM/Vitest sont conservées ; le reste est à construire.

---

## 3. Audit du frontend (source de vérité du contrat)

### 3.1 Types (`frontend/src/types/index.ts`, 568 lignes)

Entités réellement consommées par l'UI :
`User`, `Project`, `Employee`, `Team`, `Client`, `Supplier`, `Material`,
`Warehouse`, `StockMovement`, `MaterialRequest`, `PurchaseOrder`, `Delivery`,
`Task`, `TaskComment`, `Incident`, `CorrectiveAction`, `Notification`,
`AuditLog`, `ProgressUpdate`, plus les types IA (hors périmètre backend actuel).

Identifiants : **tous des `string`**, majoritairement `u1`, `p1`, `m1`… dans les mocks.
→ En base : `ObjectId` réel, exposé en `id` (hex string). Aucun identifiant lisible inventé.

### 3.2 Services mock (20 fichiers)

Tous suivent le même schéma : `list()` paginé, `getAll()`, `getById()`,
`create()`, `update()`, `delete()`, `toggleStatus()`, `resetToDefaults()`,
persistance `localStorage` préfixée `smartsite_`, latence simulée.

Contrat de pagination réellement utilisé par les pages :

```ts
PaginatedResult<T> = { data: T[]; total: number; page: number; pageSize: number; totalPages: number }
```

Points de contrat à respecter impérativement :

- `pageSize` (et non `limit`) est le nom historiquement utilisé par les pages.
- Les filtres sont passés en query : `search`, `status`, `category`, `projectId`, `supplierId`, `assigneeId`, `priority`, `lowStock`, `role`, `department`, `from`, `to`…
- Les listes sont triées côté service (date desc ou dueDate asc) → à reproduire côté API.

### 3.3 Écarts entre le cahier des charges et le frontend réel

| Sujet | Cahier des charges | Frontend réel | Décision proposée |
|---|---|---|---|
| Nombre de permissions | « 57 permissions » | **54 permissions, 17 groupes** (vérifié par script) | Source de vérité = catalogue réel (54). Aucune clé inventée. |
| Projet | `reference`, `projectType`, `priority`, `estimatedBudget`, `actualBudget` | `code`, `budget`, `spent`, pas de type/priorité | `code` = référence, `budget` = estimé, `spent` = réel. Ajouts optionnels `projectType`/`priority` non bloquants. |
| Matériau | stock par entrepôt | 1 seul `warehouseId` + `currentStock`/`reservedStock` dénormalisés | Collection `inventory` par (matériau, entrepôt) + agrégats exposés pour compatibilité. |
| Mouvements | `RELEASE_RESERVATION`, `CONSUMPTION` | `RELEASE`, `OUT` seulement | Le backend accepte le sur-ensemble et normalise vers les codes frontend en sortie. |
| Demande matériaux | 7 statuts | 13 statuts (`QUALITY_INSPECTION`, `STOCK_UPDATE`, `ALLOCATED`, `CONSUMED`…) | Conserver les 13, transitions contrôlées. |
| Bon de commande | `REJECTED`, `CLOSED` | absents | Sur-ensemble backend (`+REJECTED`, `+CLOSED`), rétro-compatible. |
| Tâches | `assigneeIds` = employés | confirmé : `e1`, `e2` (employés) ; `comments.userId` = utilisateur | Employés pour les affectations, utilisateurs pour les commentaires. |
| Audit | `actorId`, `timestamp`, `action` | `userId`, `createdAt`, `description` | Stockage canonique + alias de compatibilité en réponse. |
| Auth | login + OTP obligatoire | login email/mot de passe, **aucun** OTP | Contrat backend prêt ; adaptation frontend = phase ultérieure (hors périmètre). |

### 3.4 Pages / formulaires inspectés

`Login`, `Register`, `Users`, `Projects` + `ProjectForm`, `Clients` + `ClientForm`,
`Employees` + `EmployeeForm`, `Suppliers` + `SupplierForm` + `SupplierDetail`,
`Materials` + `MaterialsEnhanced`, `Procurement`, `Planning`, `Progress`,
`Incidents` + `IncidentDetail`, `Reports`, `Settings`, `Notifications`,
`AuditLogs`, `admin/Permissions`, portail client.

Champs de formulaire confirmés (à reprendre tels quels dans les DTO) :

- **Register** : `firstName`, `lastName`, `email`, `phone`, `password`, `confirm` (le frontend valide déjà mot de passe ≥ 8 et téléphone 8–15).
- **User (admin)** : `firstName`, `lastName`, `email`, `phone`, `role`, `status`, `department`, `jobTitle`, `assignedProjects`.
- **Project** : `name`, `code`, `description`, `clientId`, `projectManagerId`, `siteManagerId`, `status`, `location`, `address`, `latitude`, `longitude`, `startDate`, `expectedEndDate`, `budget`, `spent`, `progress`, `teamIds`(= `employeeIds` dans le formulaire).

---

## 4. Modèle de permissions réel (vérifié)

- **17 groupes** : users, permissions, projects, employees, clients, suppliers,
  materials, inventory, orders, deliveries, tasks, incidents, reports, audit,
  settings, ai, notifications.
- **54 permissions** (aucune clé hors catalogue n'est utilisée).
- Matrice par rôle (nombre de droits) :

| Rôle | Droits | Particularités |
|---|---|---|
| `SUPER_ADMIN` | 54 | Tous, non réductibles |
| `DIRECTOR` | 24 | Lecture large + `orders.approve`, `reports.export` |
| `PROJECT_MANAGER` | 24 | Projets, tâches, demandes matériaux |
| `SITE_MANAGER` | 20 | Réception, transfert, ajustement stock, incidents |
| `PROCUREMENT_MANAGER` | 18 | Achats complets, pas d’accès projets/tâches |
| `QHSE_MANAGER` | 11 | Incidents complets, lecture projets/employés |
| `CLIENT` | 3 | `projects.read`, `reports.read`, `notifications.read` uniquement |

Deux mécanismes à reproduire côté serveur :

1. **Matrice de rôle éditable** (écran `admin/Permissions`).
2. **Dérogations par utilisateur** : `granted[]` / `revoked[]` (`UserPermissionOverride`),
   avec la règle : `effectif = (matrice[role] ∪ granted) − revoked`,
   et `SUPER_ADMIN` ne peut jamais être réduit.

→ Nécessite une collection supplémentaire `user_permission_overrides` (non listée dans le cahier des charges mais indispensable à la parité fonctionnelle).

---

## 5. Architecture cible (monolithe modulaire)

```
backend/src/
├── main.ts
├── app.module.ts
├── common/
│   ├── decorators/      @Public @CurrentUser @Roles @Permissions @RequireAnyPermissions
│   ├── guards/          JwtAuthGuard, RolesGuard, PermissionsGuard, ScopeGuard
│   ├── interceptors/    ResponseEnvelope, AuditContext, Logging
│   ├── filters/         AllExceptionsFilter (Mongo/duplicate/validation)
│   ├── pipes/           ParseObjectIdPipe
│   ├── middleware/      RequestId, Helmet-adjacent headers
│   ├── exceptions/      BusinessException + codes
│   ├── constants/       permissions catalog, role matrix, enums
│   └── utils/           sanitize, mask, pagination, reference generator
├── config/              configuration.ts + validation Joi/Zod des env
├── database/            DatabaseModule (Mongoose), seed référence, index sync
├── modules/
│   ├── auth/ users/ roles/ permissions/
│   ├── projects/ employees/ teams/ clients/ suppliers/
│   ├── materials/ warehouses/ inventory/ procurement/ purchase-orders/ deliveries/
│   ├── planning/ tasks/ progress/ incidents/
│   ├── notifications/ audit/ reports/ dashboard/ files/ settings/
│   └── health/
└── shared/              mail, captcha, storage, crypto, tokens
```

Conventions : controllers fins, services porteurs de la logique, DTO d’entrée
validés + DTO de réponse (jamais de document Mongoose brut), repositories
Mongoose encapsulés dans le service du module.

---

## 6. Modèles MongoDB proposés

> Tous les schémas : `timestamps: true`, `versionKey: false`, index explicites,
> `toJSON` transformant `_id → id` et supprimant `__v`/secrets.

| Collection | Champs clés | Index |
|---|---|---|
| `users` | firstName, lastName, email, phone, role, status, department, jobTitle, address, avatar, assignedProjects[], passwordHash, emailVerifiedAt, mustChangePassword, failedLoginCount, lockedUntil, lastLoginAt, createdBy, deletedAt | `email` unique (partiel si soft delete), `role+status` |
| `roles` | code, name, description, permissions[], isSystem, isActive | `code` unique |
| `permissions` | code, module, action, group, description, isSensitive | `code` unique, `group` |
| `user_permission_overrides` | userId, granted[], revoked[], updatedBy | `userId` unique |
| `refresh_tokens` | userId, sessionId, familyId, tokenHash, expiresAt, revokedAt, replacedBy, ip, userAgent | `tokenHash` unique, `userId+sessionId`, TTL `expiresAt` |
| `login_attempts` | emailHash, ip, success, reason, at | `emailHash+at`, `ip+at`, TTL 90 j |
| `otp_challenges` | userId, purpose, codeHash, expiresAt, attempts, maxAttempts, consumedAt, challengeId, sentCount, lastSentAt, ip | `challengeId` unique, `userId+purpose`, TTL `expiresAt` |
| `password_reset_tokens` | userId, ticketHash, expiresAt, usedAt | `ticketHash` unique, TTL |
| `projects` | code, name, description, clientId, projectManagerId, siteManagerId, status, location, address, latitude, longitude, dates, budget, spent, progress, teamIds[], employeeIds[], documents[], tags, createdBy | `code` unique, `status`, `clientId`, `projectManagerId`, `siteManagerId`, geo `2dsphere` (option) |
| `employees` | userId?, firstName, lastName, email, phone, position, department, skills[], certifications[], status, availability, projectIds[], teamId?, hireDate, salary, address, emergencyContact | `email` unique, `status`, `teamId`, `projectIds` |
| `teams` | name, leadId(employee), projectId, memberIds[], specialty, status | `projectId`, `name` |
| `clients` | companyName, contactPerson, email, phone, address, city, country, taxId, userId?, status, notes, deletedAt | `email` unique partiel, `taxId` unique partiel |
| `suppliers` | name, contactPerson, email, phone, address, city, country, taxId, category, categories[], rating, reliabilityScore, qualityScore, deliveryTime, paymentTerms, certifications[], status, notes, lat/lng | `name`, `categories`, `status` |
| `materials` | code, name, description, category, unit, unitPrice, minimumStock, maximumStock, supplierIds[], primarySupplierId, primaryWarehouseId, specifications, expirationDate, status, deletedAt | `code` unique partiel, `category`, `status`, texte `name` |
| `warehouses` | name, reference, location, address, lat/lng, capacity, currentUsage, projectId?, managerId?, status | `reference` unique, `projectId` |
| `inventory` | materialId, warehouseId, quantityOnHand, quantityReserved, minimumStock, maximumStock, updatedBy | `materialId+warehouseId` unique, `warehouseId` |
| `stock_movements` | materialId, movementType, quantity, previousStock, newStock, warehouseId, destinationWarehouseId?, projectId?, taskId?, userId, reason, reference?, batchId | `materialId+createdAt`, `warehouseId+createdAt`, `projectId` |
| `material_requests` | reference, projectId, requestedById, status, items[{materialId, quantity, notes}], requiredDate, justification, priority, approvedById, approvedAt, rejectionReason, purchaseOrderId, history[] | `reference` unique, `status`, `projectId`, `requestedById` |
| `purchase_orders` | reference, supplierId, materialRequestId?, projectId?, status, items[{materialId, quantity, unitPrice, totalPrice, deliveredQuantity, acceptedQuantity}], subtotal, taxRate, taxAmount, totalAmount, expectedDeliveryDate, actualDeliveryDate?, approvedById/At, createdBy, version | `reference` unique, `status`, `supplierId`, `projectId` |
| `deliveries` | reference, purchaseOrderId, supplierId, warehouseId, status, items[{materialId, orderedQuantity, deliveredQuantity, acceptedQuantity, rejectedQuantity, damagedQuantity}], plannedDate, deliveryDate, receivedById, inspectedById, notes, attachments[] | `reference` unique, `purchaseOrderId`, `status` |
| `tasks` | title, description, projectId, parentTaskId?, status, priority, assigneeIds[](employees), teamId?, startDate, dueDate, completedAt?, progress, dependencies[], tags[], comments[{userId, content, createdAt}], createdBy | `projectId+status`, `assigneeIds`, `dueDate`, `dependencies` |
| `progress_updates` | projectId, taskId?, reportedById, previousPercent, progressPercent, description, photos[], reportDate, validated, validatedById? | `projectId+reportDate`, `taskId` |
| `incidents` | reference, title, description, category, severity, status, projectId, location, lat/lng?, reportedById, reportedAt, injuryCount, damageEstimate?, correctiveActions[], photos[], transitions[] | `reference` unique, `projectId+status`, `severity`, `reportedAt` |
| `notifications` | userId, title, message, category, priority, read, readAt, link, resourceType, resourceId, deletedAt | `userId+read+createdAt`, TTL optionnel |
| `audit_logs` | actorId?, action, module, resourceType, resourceId, timestamp, ipAddress, userAgent, status, severity, before, after, metadata, requestId | `timestamp`, `actorId`, `module`, `action`, `severity`, `resourceId` |
| `files` | storageKey, originalName, mimeType, size, checksum, ownerId, projectId?, incidentId?, deliveryId?, reportId?, scanStatus, deletedAt | `ownerId`, `projectId`, `storageKey` unique |
| `settings` | scope (`PLATFORM`/`USER`), key, userId?, value (Mixed), isSensitive, updatedBy | `scope+key+userId` unique |
| `email_verifications` / `mail_outbox` (optionnel) | trace des envois, statut, tentatives | `createdAt` |

Règles transverses :

- Suppression logique (`deletedAt`/`deletedBy`) sur `users`, `clients`, `suppliers`, `materials`, `projects`, `files`, `notifications`, `employees`.
- **Jamais** de suppression sur `audit_logs`, `stock_movements`, `login_attempts`.
- `ObjectId` partout pour les relations ; aucun ID lisible en base.
- Numérotation métier (`PRJ-…`, `MR-…`, `PO-…`, `DEL-…`, `INC-…`) générée par compteur atomique en base, pas par `Math.random()`.

---

## 7. Contrat API proposé

Préfixe global `/api/v1`, Swagger sur `/api/docs` (désactivé/protégé en production).

### Enveloppe

```json
{ "success": true, "message": "...", "data": {}, "meta": null }
```

Pagination — **compromis de compatibilité** demandé :

```json
{
  "success": true,
  "data": [],
  "meta": { "page": 1, "limit": 10, "pageSize": 10, "total": 0, "totalPages": 0 }
}
```

`pageSize` est un **alias d'entrée** de `limit`, et `meta.pageSize` est émis pour que
le futur adaptateur frontend réutilise `PaginatedResult` sans transformation.

### Mapping entité

| Frontend | Réponse API |
|---|---|
| `id` | `id` (hex ObjectId) |
| `clientId`, `projectId`, `materialId`… | ObjectId string |
| `User.permissions` | calculé (matrice rôle ± dérogations), jamais stocké |
| `User.assignedProjects` | maintenu par le service Projects |
| `Material.currentStock` / `reservedStock` | **agrégats calculés** depuis `inventory` |
| `Material.warehouseId` | entrepôt principal (`primaryWarehouseId`) |
| `StockMovement.movementType` | sur-ensemble backend, normalisé en sortie |
| `AuditLog.userId/createdAt/description` | alias de `actorId/timestamp/message` |
| Dates | ISO 8601 UTC |

### Surface d'endpoints (extrait)

```
POST   /auth/register | login | verify-login-otp | resend-login-otp
POST   /auth/refresh | logout | logout-all
GET    /auth/me | /auth/sessions | /auth/login-history
POST   /auth/forgot-password | verify-reset-otp | reset-password
PATCH  /auth/change-password | /auth/verify-email | /auth/resend-verification

GET/POST/PATCH/DELETE  /users, /users/:id
PATCH  /users/:id/activate | deactivate | suspend | role
GET    /users/:id/sessions | /users/:id/audit
GET    /roles, PATCH /roles/:code/permissions
GET    /permissions, /permissions/matrix
GET/PUT /users/:id/permission-overrides

CRUD   /projects (+ /:id/archive, /:id/team, /:id/stats)
CRUD   /employees, /teams, /clients, /suppliers, /materials, /warehouses
GET    /inventory, /inventory/:materialId, /inventory/alerts
POST   /stock-movements (types contrôlés), GET /stock-movements
CRUD   /material-requests (+ submit/approve/reject/cancel/close)
CRUD   /procurement/orders (+ submit/approve/reject/send/cancel)
CRUD   /deliveries (+ receive/inspect)
CRUD   /tasks (+ /:id/comments, /:id/dependencies)
CRUD   /progress (+ /:id/validate)
CRUD   /incidents (+ /:id/status, /:id/corrective-actions)
GET/PATCH /notifications (+ /read, /read-all, /preferences)
GET    /audit-logs (lecture seule, filtres)
GET    /dashboard/director|project-manager|site-manager|procurement|qhse|client
GET    /reports/*, POST /reports/export
POST   /files, GET /files/:id, GET /files/:id/download, DELETE /files/:id
GET/PATCH /settings/platform, /settings/me
GET    /health, /health/ready
```

---

## 8. Risques de sécurité identifiés

### Dans le frontend actuel (à ne pas reproduire)

| # | Risque | Gravité |
|---|---|---|
| S1 | RBAC uniquement côté React (`hasPermission`) : contournable via DevTools/API | Critique |
| S2 | Mots de passe stockés en clair dans `localStorage` (`smartsite_passwords`) | Critique |
| S3 | `loginAsRole()` permet de devenir SUPER_ADMIN sans authentification | Critique |
| S4 | Aucun OTP, aucun refresh token, session falsifiable (`mock_token_*`) | Critique |
| S5 | Aucune vérification de propriété : `clientId`/`projectId` acceptés du client | Critique (IDOR) |
| S6 | Montants et statuts calculés/acceptés côté frontend (budget, PO totals, stock) | Élevé |
| S7 | Aucune validation serveur, aucun audit fiable, aucun rate limit | Élevé |
| S8 | `reset-demo.ts` réinitialise tout le stockage (à ne pas exposer en API) | Moyen |

### Propres au backend à construire

- **Mass assignment** : `whitelist + forbidNonWhitelisted` obligatoires ; les DTO n’exposent jamais `role`, `permissions`, `passwordHash`, `status` non contrôlés.
- **Injection NoSQL** : refuser tout objet/clé `$`/`__proto__`, `sanitizeFilter`, validation `ObjectId`.
- **Énumération de comptes** : réponses génériques sur login/forgot-password/register (409 géré sans révéler le statut du compte).
- **Brute force distribué** : compteur atomique par compte **et** par IP, verrouillage 30 s après 5 échecs, backoff progressif configurable.
- **Rejeu OTP / refresh token** : hash uniquement, usage unique, détection de réutilisation → révocation de toute la famille de tokens.
- **Élévation de privilèges** : un utilisateur ne peut modifier ni son rôle ni ses dérogations ; `SUPER_ADMIN` protégé (dernier admin non désactivable).
- **IDOR** : `ScopeGuard` + filtres de portée appliqués en requête Mongo (pas après chargement).
- **Upload** : MIME réel (magic bytes), extension allowlist, nom aléatoire, stockage hors webroot, contrôle de droits au download, jamais de chemin interne exposé.
- **Audit** : écriture best-effort mais **alerte** si échec sur action critique ; champs sensibles masqués.
- **Secrets** : uniquement env, `.env` gitignoré, aucun secret dans Swagger/logs.

---

## 9. Plan d'implémentation et portes de validation

| Phase | Contenu | Porte de sortie |
|---|---|---|
| 0 | Audit (ce document) | Validation utilisateur |
| 1 | Fondations : config validée, Mongoose, modules, filtres, enveloppe, Swagger, health, Docker, `.env.example` | `build` OK, `/health` OK, connexion Mongo réelle OK |
| 2 | Auth complet : bootstrap, register CLIENT, login + CAPTCHA + OTP, JWT, rotation refresh, logout, forgot/reset, sessions, lockout | Tests auth + sécurité verts |
| 3 | RBAC + users : rôles, permissions, matrice, dérogations, guards, CRUD users | Tests RBAC/IDOR verts |
| 4 | Clients, fournisseurs, employés, équipes, projets | CRUD + portées testés |
| 5 | Matériaux, entrepôts, inventaire, mouvements, demandes, achats, livraisons, réception | Workflow stock/achat de bout en bout |
| 6 | Planning, tâches, dépendances, progression, incidents/QHSE | Règles métier testées |
| 7 | Notifications, audit, dashboards, rapports, fichiers, paramètres | Agrégations réelles + Swagger complet |
| 8 | Validation globale : e2e, build prod, vérif dépendances, README, Docker | Rapport final |

Règle appliquée : aucune phase suivante tant que la porte précédente n’est pas verte.

---

## 10. Données de référence vs données fictives

Seront amorcés (indispensable au fonctionnement, **ce ne sont pas des données métier fictives**) :

- les **54 permissions** du catalogue ;
- les **7 rôles système** avec leur matrice initiale ;
- les **paramètres plateforme** par défaut.

Ne seront **jamais** créés automatiquement : utilisateurs (hors bootstrap admin),
projets, clients, matériaux, commandes, incidents, etc. Une base vide renvoie
des listes vides.

---

## 11. Dépendances externes / blocages

| Blocage | Contournement proposé |
|---|---|
| Aucun MongoDB local, daemon Docker arrêté | Phase 1 : `docker compose up -d mongo` si Docker démarre ; sinon fournir l’URI d’un MongoDB accessible. Tests : `mongodb-memory-server` (télécharge un binaire MongoDB). |
| SMTP non configuré | `MAIL_TRANSPORT=console` en dev : OTP écrit dans un fichier/console **hors logs applicatifs**, jamais renvoyé par l’API. Production : SMTP obligatoire, refus de démarrage si absent. |
| reCAPTCHA non configuré | `RECAPTCHA_ENABLED=false` autorisé **uniquement** hors production, et loggé comme tel ; en production, activation forcée sinon refus de démarrer. |
| Stockage fichiers | local en dev, S3/MinIO derrière une abstraction `StorageService`. |

---

## 12. Décisions à valider avant Phase 1

1. **Pagination** : enveloppe `{success, data, meta}` avec `meta.pageSize` + `limit` (double compatibilité) — recommandé.
2. **Stock** : collection `inventory` par entrepôt + agrégats `currentStock`/`reservedStock` exposés sur `Material` — recommandé.
3. **Supersets d’énumérations** : backend accepte/normalise les codes frontend et gère les statuts supplémentaires (`REJECTED`, `CLOSED`, `CONSUMPTION`) — recommandé.
4. **Auth 2FA obligatoire** : OTP systématique, même en dev, avec transport mail console ; CAPTCHA désactivable uniquement hors production — recommandé.
5. **Dérogations de permissions** : ajout de la collection `user_permission_overrides` pour la parité avec l’écran admin — recommandé.
