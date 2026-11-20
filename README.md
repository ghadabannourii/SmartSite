# SmartSite AI — Documentation technique complète

> **README unique** : ce fichier regroupe toute la documentation générée pour le projet SmartSite AI —
> synthèse d'architecture, frontend, backend et modules d'intelligence artificielle.
> Le contenu décrit l'**état réel du code** du dépôt : le code fait foi lorsque les README divergent.

## Sommaire

- [Partie I — Vue d'ensemble et architecture](#partie-i)
- [Partie II — Frontend : pages, routes, composants, données simulées](#partie-ii)
- [Partie III — Backend : modules, API, sécurité, MongoDB, déploiement](#partie-iii)
- [Partie IV — Intelligence artificielle : fonctionnalités et moteurs simulés](#partie-iv)

---

<a id="partie-i"></a>

## Partie I — Vue d'ensemble et architecture

> Document de synthèse du projet généré : **frontend React**, **backend NestJS** et **modules IA**.
> Ce **README unique** décrit l'état réel du code présent dans ce dépôt (et non uniquement les
> intentions des README). Il regroupe, dans un seul fichier, la synthèse d'architecture et le détail
> du frontend, du backend et des modules d'intelligence artificielle.

---

### 1. Nature du projet

**SmartSite AI** est une plateforme de pilotage d'entreprise de BTP (chantiers, équipes, matériaux,
achats, planning, QHSE, analytique) augmentée de modules d'intelligence artificielle.

Le dépôt contient **deux applications indépendantes** :

| Application | Dossier | Rôle | État de branchement |
| --- | --- | --- | --- |
| Frontend | `frontend/` | SPA React/TypeScript, interface complète, données simulées dans le navigateur | **Autonome** : aucun appel HTTP/API. Tout passe par `localStorage`. |
| Backend | `backend/` | API REST NestJS + MongoDB, sécurité réelle (JWT/OTP/RBAC) | **Implémenté mais non consommé** par le frontend actuel. |

Point important : le frontend n'envoie **aucune requête** au backend (`fetch`, `axios`, `XMLHttpRequest`
ou URL `api/v1` absents de `frontend/src`). Le backend est donc une API prête à être branchée,
pas une couche déjà intégrée. Les deux couches partagent le même vocabulaire métier (entités,
rôles, permissions, statuts) pour faciliter ce branchement futur.

La partie **IA est entièrement simulée côté frontend** : aucun modèle de langage, aucun appel à un
service d'IA, aucune image distante. Les résultats sont produits par des moteurs déterministes
locaux (scoring lexical, agrégations, détections scriptées). Certains écrans affichent même des
résultats entièrement figés, et le moteur RAG lexical implémenté dans le service n'est pas branché
sur l'écran RAG. Il n'existe **aucun module IA dans le backend** (ni `@nestjs/ai`, ni endpoint
d'inférence).

---

### 2. Architecture globale

```mermaid
flowchart LR
    U[Utilisateur] --> F[Frontend React SPA\nlocalhost:8080]
    F --> LS[(localStorage\npréfixe smartsite_)]
    F -. "aucun appel aujourd'hui" .-> B[Backend NestJS\nlocalhost:3000/api/v1]
    B --> M[(MongoDB)]
    B --> OTP[SMTP / console / outbox email]
    B --> A[(audit_logs)]
    F --> AI[Moteurs IA déterministes\nCopilot / Prédictions / Vision / RAG / Tool calling]
    AI --> LS
```

#### Couches du frontend

1. **Présentation** : pages React par domaine (`src/pages/<module>/`), layout `DashboardLayout`,
   composants partagés `src/components/common`, bibliothèque UI `src/components/ui` (Radix + shadcn).
2. **État** : stores Zustand persistés (`auth-store`, `permissions-store`, `ui-store`).
3. **Accès aux données** : services `src/services/mock/*.mock-service.ts` avec API uniforme
   `getAll / list / getById / create / update / delete / resetToDefaults`, latence simulée de 350 ms.
4. **Données initiales** : jeux `src/mocks/*.mock.ts` réinjectés au premier chargement ou sur reset.
5. **Persistance** : clés `smartsite_*` dans `localStorage` (`storage.service.ts`), reset global via
   `reset-demo.ts`.

#### Couches du backend

1. **HTTP** : `main.ts` → `configure-app.ts` (Helmet, CORS, cookie-parser, validation globale,
   Swagger, intercepteur de réponse, filtre d'exceptions, throttler, middlewares RequestId/Sanitize/OriginCheck).
2. **Sécurité** : guards JWT / rôles / permissions + décorateurs (`@Public`, `@CurrentUser`,
   `@Roles`, `@Permissions`).
3. **Domaine** : 26 modules NestJS (contrôleurs fins, services portant la logique, DTO validés,
   schémas Mongoose).
4. **Données** : MongoDB, collections métier + collections de sécurité (tokens, OTP, audit, compteurs).

---

### 3. Stack technique

| Couche | Technologie | Détails |
| --- | --- | --- |
| Frontend | React 18, TypeScript 5.8, Vite 5 | Router v6, TanStack Query 5 (dépendance présente) |
| UI | Tailwind CSS 3, Radix UI, shadcn/ui, lucide-react | Thèmes clair/sombre, palette `smartsite-*` |
| Visualisation | Recharts, Leaflet/react-leaflet, Three.js + @react-three/fiber | Graphiques, cartes, scène 3D de connexion |
| Formulaires | react-hook-form, zod, @hookform/resolvers | Validation côté client |
| État | Zustand 5 + `persist` | `smartsite_auth`, `smartsite_permissions`, `smartsite_ui` |
| Tests frontend | Vitest 3 + Testing Library + jsdom | Tests RBAC, navigation, rendu d'écrans |
| Backend | NestJS 12, TypeScript 6 (ESM), Node ≥ 22 | Monolithe modulaire, imports relatifs en `.js` |
| Base | MongoDB 7 / Mongoose 9 | 28 schémas (+ `counters`) ; helper de transaction présent mais non utilisé par les modules |
| Sécurité backend | Passport JWT, Argon2id, OTP email, reCAPTCHA v3, Helmet, Throttler | 2FA obligatoire à la connexion |
| API docs | @nestjs/swagger | `/api/docs` (hors production par défaut) |
| Emails | Nodemailer | transports `console`, `memory`, `smtp` |
| Tests backend | Vitest 4 + mongodb-memory-server | Unitaires, e2e, couverture |
| Déploiement | Docker multi-stage + docker-compose | API + MongoDB + volumes persistants |
| CI | GitHub Actions | lint, build, tests, audit npm, build Docker, gate de déploiement |

---

### 4. Démarrage rapide

#### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:8080 (port configuré dans vite.config.ts)
npm run build
npm test
npm run lint
```

#### Backend

```bash
cd backend
cp .env.example .env
# renseigner MONGODB_URI, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, OTP_HASH_SECRET
npm install
npm run start:dev     # http://localhost:3000/api/v1  — Swagger: /api/docs
npm run bootstrap:admin  # crée le premier SUPER_ADMIN (idempotent)
npm test
npm run test:e2e
```

#### Docker (backend + MongoDB)

```bash
cd backend
docker compose up -d
docker compose run --rm api node dist/scripts/bootstrap-admin.js
```

---

### 5. Structure du dépôt (résumé)

```text
SmartSite/
├── README.md                        # ce document : documentation complète
├── frontend/
│   ├── src/
│   │   ├── App.tsx                  # routes + gardes + shell
│   │   ├── pages/                   # Dashboard, Login, Register, modules métier, AI, admin…
│   │   ├── components/
│   │   │   ├── common/              # DataTable, FormFields, MapView, PermissionGate…
│   │   │   ├── dashboard/           # DashboardLayout, CommandPalette
│   │   │   ├── 3d/                  # LoginScene, ConstructionScene
│   │   │   ├── shared/              # GlassCard, KPICard, StatusBadge
│   │   │   └── ui/                  # ~50 primitives shadcn/Radix
│   │   ├── constants/               # navigation, catalogue de permissions, outils IA
│   │   ├── mocks/                   # jeux de données initiaux
│   │   ├── services/mock/           # couche d'accès + moteurs IA simulés
│   │   ├── stores/                  # auth, permissions, UI (Zustand persist)
│   │   ├── hooks/ utils/ types/ test/
│   │   └── index.css, tailwind.config.ts
│   └── README.md
└── backend/
    ├── src/
    │   ├── main.ts, app.module.ts, configure-app.ts
    │   ├── common/                  # constants, guards, filters, middlewares, utils…
    │   ├── config/, database/
    │   ├── modules/                 # 26 modules métier + sécurité
    │   └── scripts/                 # bootstrap-admin, seed-reference
    ├── test/                        # e2e (auth, RBAC, métier, smoke)
    ├── docs/PHASE-0-AUDIT.md        # audit de conception initial
    ├── .env.example, Dockerfile, docker-compose.yml
    └── README.md
```

---

### 6. Modèle de domaine

Les entités partagées sont définies dans `frontend/src/types/index.ts` et reprises par les schémas
Mongoose du backend.

| Domaine | Entités principales |
| --- | --- |
| Identité & accès | `User` (7 rôles), `Role`, `Permission`, dérogations utilisateur, sessions/tokens |
| Pilotage | `Project` (code, budget, spent, progress, risk score, GPS), `Client`, `ProgressUpdate` |
| Ressources humaines | `Employee`, `Team`, compétences/certifications, affects projets |
| Achats & stocks | `Supplier`, `Material`, `Warehouse`, `StockMovement`, `MaterialRequest` (13 statuts), `PurchaseOrder`, `Delivery` |
| Exécution | `Task` (dépendances, commentaires), `Incident` (actions correctives), `Notification` |
| Traçabilité | `AuditLog` (sévérité info/warning/critical) |
| IA (frontend) | `Conversation`/`Message`/`ToolCall`, `RagDocument`, `AIPrediction`, `CVAnalysis` |

Règles transverses côté backend : identifiants `ObjectId` exposés en `id` (string), dates ISO 8601,
numérotation métier par compteurs atomiques (`PRJ-…`, `MR-…`, `PO-…`, `DEL-…`, `INC-…`),
suppression logique sur les ressources métier, journal d'audit et mouvements de stock non supprimables.

---

### 7. Utilisateurs, rôles et permissions (RBAC)

#### 7.1 Rôles

| Rôle | Usage principal |
| --- | --- |
| `SUPER_ADMIN` | Accès total, matrice éditable, aucun droit retirable |
| `DIRECTOR` | Vision direction, audit, lecture large, export |
| `PROJECT_MANAGER` | Projets, planning, achats, clients |
| `SITE_MANAGER` | Chantier, stock, tâches, incidents, avancement |
| `PROCUREMENT_MANAGER` | Fournisseurs, commandes, livraisons |
| `QHSE_MANAGER` | Incidents, qualité/sécurité, vision IA, documents |
| `CLIENT` | Portail client uniquement (`/client/*`) |

#### 7.2 Modèle de permissions

- **Catalogue** : 17 groupes et **54 permissions** dans `frontend/src/constants/permission-catalog.ts`
  (le chiffre « 57 » annoncé dans `frontend/README.md` est obsolète par rapport au code).
- **Matrice éditable** par rôle depuis « Administration → Permissions » (état tri-state par groupe,
  colonne SUPER_ADMIN verrouillée, aperçu de l'impact sur la navigation).
- **Dérogations par utilisateur** : `granted[]` et `revoked[]`, avec la règle
  `effectif = (matrice[rôle] ∪ granted) − revoked`.
- **Application frontend** : visibilité de la sidebar, gardes de routes, boutons (`<Can>` / hooks),
  journal d'audit des changements de permissions (sévérité `critical`).
- **Application backend** : mêmes clés de permissions, évaluées côté serveur par `PermissionsGuard`
  avec `RolesGuard`, dérogations stockées dans `user_permission_overrides`, protection de
  `SUPER_ADMIN`, filtrage de portée anti-IDOR (un client ne voit que ses données).

> ⚠️ Côté frontend, le RBAC structure l'interface mais ne protège aucune donnée : il est contournable
> via les outils de développement. La protection réelle est celle du backend, une fois branché.

---

### 8. Tableau de bord et reporting

- **Frontend** : `src/pages/Dashboard.tsx` (KPIs, graphiques Recharts, carte Leaflet des chantiers,
  alertes/activité) et `src/pages/reports/Reports.tsx` (analyses et exports simulés). La barre latérale
  est générée depuis `src/constants/navigation.ts` et filtrée par les permissions effectives.
- **Backend** : module `reports` avec agrégations MongoDB : dashboard par rôle, avancement des projets,
  tendance des incidents, consommation budgétaire, alertes de stock, répartition des statuts de projets.
- Les modules IA alimentent également le tableau de bord (score de risque, prédictions, recommandations).
  Les cartes « Prédictions IA » du dashboard affichent toutefois trois exemples statiques et non le
  recalcul des moteurs de la page « Prédictions ML ».

---

### 9. Qualité, tests et CI

| Domaine | Commandes | Portée |
| --- | --- | --- |
| Frontend | `npm test`, `npm run lint`, `npm run build` | Moteur RBAC (`computeEffective`), visibilité de navigation, rendu de 8 écrans métier |
| Backend | `npm test`, `npm run test:cov`, `npm run test:e2e`, `npm run lint`, `npm run build` | Vitest + `mongodb-memory-server`, suites auth, RBAC, métier, smoke |
| CI | `.github/workflows/ci.yml` | 7 jobs : lint, build, tests unitaires, e2e, audit de dépendances, build Docker, gate de déploiement |

---

### 10. Limites et points d'attention

1. **Découplage total** : le frontend fonctionne sans le backend ; brancher les deux nécessite un adaptateur
   (remplacer les services mock par un client HTTP, gérer OTP/JWT, mapper `pageSize` ↔ `limit`).
2. **Sécurité de démonstration** : mots de passe en clair dans `localStorage`, connexion « un clic » en tant
   que n'importe quel rôle, `reset-demo` accessible : réservé à la démo, jamais à la production.
3. **IA simulée** : résultats déterministes, jeux de données figés, aucune inférence réelle ni apprentissage.
4. **Divergences documentaires** : `frontend/README.md` annonce 57 permissions (code : 54), un thème
   uniquement sombre (le store UI gère aussi clair, anglais et arabe/RTL) et le port 5173
   (`vite.config.ts` configure le port **8080**). Le code fait foi.
5. **Environnement** : MongoDB local/Docker et SMTP nécessaires pour exercer réellement le backend ;
   en développement, `MAIL_TRANSPORT=console` écrit les emails (`.html`/`.json`) dans
   `var/mail-outbox/` (OTP lisibles dans les fichiers, jamais dans les logs).

---

### 11. Annexes

- Comptes de démonstration frontend : voir **Partie II — Frontend**, section 4.2.
- Flux d'authentification backend, variables d'environnement et endpoints : voir **Partie III — Backend**.
- Détail des algorithmes IA (scoring, seuils, corpus RAG, outils) : voir **Partie IV — Intelligence artificielle**.

---

<a id="partie-ii"></a>

## Partie II — Frontend SmartSite AI — Documentation détaillée

> Application React 18 + TypeScript 5.8 construite avec Vite 5, shadcn/ui (Radix), Tailwind CSS 3.
> Dossier : `frontend/`. Aucune communication réseau : toutes les données sont simulées et persistées
> dans `localStorage` sous le préfixe `smartsite_`.

---

### 1. Démarrage et configuration

| Commande | Effet |
| --- | --- |
| `npm install` | Installation des dépendances |
| `npm run dev` | Serveur Vite (alias `@` → `src`), **port 8080**, host `::`, HMR sans overlay |
| `npm run build` / `build:dev` | Build de production / développement dans `dist/` |
| `npm run preview` | Prévisualisation du build |
| `npm run lint` | ESLint 9 (config `eslint.config.js`) |
| `npm test` / `test:watch` | Vitest 3 + Testing Library (jsdom) |

Fichiers de configuration : `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`,
`tailwind.config.ts`, `postcss.config.js`, `components.json` (shadcn), `eslint.config.js`.
Assets publics : `smartsite.png` (favicon/og:image), `favicon.ico`, `placeholder.svg`, `robots.txt`.

---

### 2. Architecture des dossiers

```text
src/
├── App.tsx                     # Routeur, gardes, shell applicatif
├── main.tsx                    # Point d'entrée React
├── index.css / App.css         # Variables HSL du thème, animations, utilitaires glass
├── pages/                      # 39 fichiers .tsx (écrans et sous-composants)
│   ├── Dashboard.tsx           # Tableau de bord principal
│   ├── Index.tsx, Login.tsx, Register.tsx, NotFound.tsx, Unauthorized.tsx
│   ├── admin/Permissions.tsx   # Matrice RBAC éditable
│   ├── ai/                     # AICopilot, AIPredictions, ComputerVision, RAG, ToolCalling
│   ├── audit/AuditLogs.tsx
│   ├── clients/                # Clients, ClientDetail, ClientForm
│   ├── employees/              # Employees, EmployeeForm
│   ├── incidents/              # Incidents, IncidentDetail
│   ├── materials/              # Materials, MaterialsEnhanced, components/ (livraisons, commandes)
│   ├── notifications/          # Notifications
│   ├── planning/Planning.tsx
│   ├── portal/ClientPortal.tsx # Portail client dédié
│   ├── procurement/Procurement.tsx
│   ├── progress/Progress.tsx
│   ├── projects/               # Projects, ProjectDetail, ProjectForm
│   ├── reports/Reports.tsx
│   ├── settings/Settings.tsx
│   ├── suppliers/              # Suppliers, SupplierDetail, SupplierForm
│   └── users/Users.tsx
├── components/
│   ├── common/                 # Briques métier réutilisables
│   ├── dashboard/              # DashboardLayout, CommandPalette
│   ├── 3d/                     # LoginScene, ConstructionScene (Three.js)
│   ├── shared/                 # GlassCard, KPICard, StatusBadge
│   └── ui/                     # ~50 primitives shadcn/Radix
├── constants/                  # navigation, permission-catalog, permissions, ai-tools
├── mocks/                      # Jeux de données initiaux (21 fichiers)
├── services/mock/              # 21 services d'accès + moteurs IA simulés
├── stores/                     # auth-store, permissions-store, ui-store (Zustand)
├── hooks/                      # usePermission, useCommandHotkey, use-mobile, use-toast
├── types/index.ts              # Toutes les entités et énumérations
├── utils/nav-access.ts         # Visibilité de navigation dérivée des permissions
└── test/                       # tests Vitest
```

---

### 3. Couche de données simulée

#### 3.1 Persistance (`src/services/mock/storage.service.ts`)

- Préfixe unique `smartsite_` pour toutes les clés.
- `storageGet<T>(key, fallback)`, `storageSet`, `storageRemove`, `storageClear` (ne supprime que les clés du préfixe).
- `sleep(ms = 350)` simule la latence réseau ; `generateId(prefix)` génère des identifiants `p_…`, `u_…`, etc.

#### 3.2 Contrat des services mock

Chaque service (`projects`, `users`, `employees`, `clients`, `suppliers`, `materials`, `procurement`,
`planning`, `incidents`, `notifications`, `audit`, `permissions`, `settings`, `ai`, …) expose une API
homogène :

```ts
list({ page, pageSize, search, status, ... }) -> Promise<PaginatedResult<T>>
getAll()                 -> Promise<T[]>
getById(id)              -> Promise<T | null>
create(payload)          -> Promise<T>
update(id, partial)      -> Promise<T>
delete(id)               -> Promise<void>
resetToDefaults()        -> void
```

`PaginatedResult<T> = { data, total, page, pageSize, totalPages }`. Le tri, le filtrage et la
pagination sont effectués **côté navigateur**. Les données initiales proviennent de `src/mocks/*.mock.ts`.

`reset-demo.ts` (`resetAllDemoData`) efface le stockage `smartsite_*`, réinitialise 14 services puis
recharge le store de permissions ; l'action est exposée dans le menu utilisateur.

#### 3.3 Jeux de données

`ai-data`, `audit-logs`, `clients`, `deliveries`, `employees`, `incidents`, `material-requests`,
`materials-extended`, `materials`, `notifications`, `permissions`, `progress`, `projects`,
`purchase-orders`, `stock-movements`, `suppliers`, `tasks`, `users`, `warehouses` : 19 jeux couvrant
l'ensemble du domaine (projets GPS, employés, stocks, commandes, incidents, conversations IA, etc.).

---

### 4. État global (Zustand persist)

| Store | Clé localStorage | Contenu |
| --- | --- | --- |
| `auth-store` | `smartsite_auth` | `user`, `isAuthenticated`, `login`, `register`, `changePassword`, `loginAsRole`, `logout`, `updateUser`, `refreshUser`, `hasPermission`, `hasAnyPermission`, `hasRole` |
| `permissions-store` | `smartsite_permissions` | matrice rôle→permissions, dérogations, mutations optimistes, `effectivePermissions`, `reload` |
| `ui-store` | `smartsite_ui` | thème `dark`/`light`, langue `fr`/`en`/`ar`, `useTranslation()` |

#### 4.1 Authentification de démonstration

- Mot de passe partagé des comptes initiaux : `Demo@2026` (`DEMO_PASSWORD`).
- Les comptes créés via « S'inscrire » ou l'admin ont leur propre mot de passe stocké dans
  `smartsite_passwords` (clair — **démo uniquement**).
- `login()` : vérifie l'annuaire persisté, le mot de passe et le statut `active`, puis hydrate l'utilisateur
  avec ses permissions effectives (600 ms de latence simulée).
- `register()` : crée systématiquement un compte `CLIENT` actif et connecte l'utilisateur.
- `loginAsRole(role)` : connexion en un clic à un compte du rôle demandé (démo).
- `changePassword()` : vérifie l'ancien mot de passe, longueur ≥ 8 et différence, puis persiste le nouveau.

#### 4.2 Comptes de démonstration

| Email | Rôle | Périmètre |
| --- | --- | --- |
| `admin@smartsite.tn` | SUPER_ADMIN | Tout, matrice éditable |
| `director@smartsite.tn` | DIRECTOR | Vision direction, audit, permissions en lecture |
| `project.manager@smartsite.tn` | PROJECT_MANAGER | Chantiers, planning, achats, clients |
| `site.manager@smartsite.tn` | SITE_MANAGER | Chantier, stock, tâches, incidents, avancement |
| `procurement@smartsite.tn` | PROCUREMENT_MANAGER | Fournisseurs, commandes, livraisons |
| `qhse@smartsite.tn` | QHSE_MANAGER | Incidents, vision IA, documents |
| `client@smartsite.tn` | CLIENT | Portail client (`/client/*`) |

Trois comptes supplémentaires existent dans `mocks/users.mock.ts` sans figurer dans
`DEMO_CREDENTIALS` (donc sans accès « un clic ») : `ines.belhadj@smartsite.tn`
(PROJECT_MANAGER, actif), `walid.jebali@smartsite.tn` (SITE_MANAGER, actif) et
`leila.khelifi@smartsite.tn` (QHSE_MANAGER, **inactif** — connexion refusée par `login()`).

---

### 5. RBAC côté frontend

1. **Catalogue** (`constants/permission-catalog.ts`) : **17 groupes / 54 permissions**, libellés
   français, actions (`read`, `create`, `update`, `delete`, `approve`, `receive`, `transfer`, `adjust`,
   `cancel`, `export`, `manage`, `use`, `read_only`) et 9 permissions « sensibles » (argent, stock, sécurité).
2. **Matrice** (`mocks/permissions.mock.ts`) : droits initiaux par rôle ; SUPER_ADMIN = catalogue complet.
3. **Moteur** (`services/mock/permissions.mock-service.ts`) :
   `computeEffective(matrix, overrides, role, userId)` = `(mat[rôle] ∪ granted) − revoked`,
   avec `revoked` ignoré pour SUPER_ADMIN. Les lectures sont synchrones pour résoudre l'accès pendant le rendu.
4. **Écran admin** (`pages/admin/Permissions.tsx`) : matrice tri-state par groupe, cases par rôle et par
   droit, colonne SUPER_ADMIN verrouillée, dérogations par utilisateur, aperçu de l'impact sur la navigation,
   journalisation de chaque changement en sévérité `critical`. Les écritures sont optimistes puis persistées.
5. **Application** :
   - `utils/nav-access.ts` → visibilité de la sidebar (`isNavItemAllowed`, modes `any`/`all`) ;
   - `App.tsx` → gardes de routes, redirection `/unauthorized` ;
   - `components/common/PermissionGate.tsx` → `<Can permission="…" mode="any|all" disabledHint=…>` et `<IfPermission>` ;
   - `hooks/usePermission.ts` → `usePermission`, `useAnyPermission`, `useModulePermissions`.

> Le RBAC frontend n'est qu'une couche d'ergonomie : il peut être contourné. La frontière d'autorisation
> réelle est le backend (voir **Partie III — Backend**).

---

### 5bis. Routes et gardes (`src/App.tsx`)

`App.tsx` enveloppe l'application dans `QueryClientProvider` (retry 1, `staleTime` 30 s) et
`TooltipProvider`, mais les écrans lisent leurs données via les services mock et non via React Query.
Toutes les pages sont chargées en `lazy()` avec un `Suspense` + skeleton. Les routes publiques sont
`/`, `/login`, `/register` ; `/unauthorized` et `*` (404) sont libres. `ProtectedRoute` vérifie dans
l'ordre : authentification → zone client fermée (`CLIENT_ZONES = /client`, `/notifications`, `/settings`)
→ rôles autorisés → permissions effectives (modes `all` par défaut ou `any`), avec redirection vers
`/unauthorized`. `PublicRoute` redirige les utilisateurs connectés selon leur rôle :
SUPER_ADMIN/DIRECTOR/PROJECT_MANAGER/SITE_MANAGER → `/dashboard`, PROCUREMENT_MANAGER → `/procurement`,
QHSE_MANAGER → `/incidents`, CLIENT → `/client/overview`.

| Route | Écran | Condition |
| --- | --- | --- |
| `/dashboard` | `pages/Dashboard` | rôles non-CLIENT |
| `/projects`, `/projects/:id` | Projects, ProjectDetail | `projects.read` |
| `/projects/new` | ProjectForm | `projects.create` |
| `/projects/:id/edit` | ProjectForm | `projects.update` |
| `/employees` | Employees | `employees.read` |
| `/clients`, `/clients/:id` | Clients, ClientDetail | `clients.read` |
| `/suppliers`, `/suppliers/:id` | Suppliers, SupplierDetail | `suppliers.read` |
| `/materials` | `MaterialsEnhanced` | `materials.read` |
| `/procurement` | Procurement | `orders.read` **ou** `deliveries.read` |
| `/planning` | Planning | `tasks.read` |
| `/progress` | Progress | `projects.read` |
| `/incidents`, `/incidents/:id` | Incidents, IncidentDetail | `incidents.read` |
| `/ai-copilot`, `/ai-predictions`, `/rag`, `/computer-vision`, `/tool-calling` | Pages IA | rôles non-CLIENT |
| `/reports` | Reports | `reports.read` |
| `/users` | Users | `users.create` **ou** `users.update` **ou** `users.delete` |
| `/permissions` | admin/Permissions | `permissions.read` |
| `/notifications` | Notifications | `notifications.read` |
| `/audit` | AuditLogs | `audit.read` |
| `/settings` | Settings | `settings.read` |
| `/client/*` | ClientPortal | rôle CLIENT uniquement |

Le portail client n'est pas un routeur imbriqué : `ClientPortal.tsx` discrimine le chemin courant
(`useLocation().pathname`) pour afficher sept sections — vue d'ensemble, avancement, jalons,
rapports, documents, messagerie et profil — toutes filtrées par `user.assignedProjects`/`clientId`.

La sidebar est construite depuis `constants/navigation.ts` (5 groupes internes : OVERVIEW, MANAGEMENT,
OPERATIONS, INTELLIGENCE, ADMINISTRATION ; 1 groupe CLIENT : MON PORTAIL avec 7 entrées). Chaque
`NavItem` porte des rôles **et** une permission ; la visibilité effective privilégie la permission et
conserve les rôles en repli (`permissionMode: 'any'|'all'`). Le portail client est un espace étanche :
aucun écran interne n'est atteignable depuis `/client/*`.

Routes historiques redirigées : `/sites` → `/projects`, `/teams` → `/employees`, `/safety` →
`/incidents`, `/ai-insights` → `/ai-predictions`, `/finance` → `/reports`, `/alerts` →
`/notifications`, `/portal/*` → `/dashboard`.

---

### 6. Composants partagés et design system

| Composant | Rôle |
| --- | --- |
| `DataTable<T>` | Tableau générique : colonnes avec renderer, skeleton de chargement, état vide, pagination (5 pages max affichées), clic sur ligne |
| `FormFields` | `Field`, `TextInput`, `SelectInput`, `TextArea`, `FieldGrid`, `FormActions` : langage visuel unique, erreurs inline |
| `StatCard`, `shared/KPICard` | Cartes de KPI (valeur, tendance, icône, couleur) |
| `StatusBadge` (common + shared) | Badges colorés par statut projet/tâche/commande/incident… |
| `ConfirmDialog`, `EmptyState`, `LoadingSkeleton`, `PageHeader`, `SearchFilter` | Briques d'interface usuelles |
| `MapView` | Encapsulation react-leaflet : tuiles sombres CARTO, marqueurs SVG `L.divIcon`, fitBounds, popups, cercles de rayon, **mode édition `pickPosition`** au clic |
| `SupplierProximitySelector` | Sélection d'un fournisseur selon la distance GPS au chantier |
| `NavIcon` | Mapping icônes lucide ↔ noms utilisés dans la navigation |
| `CommandPalette` | `Ctrl/Cmd+K` ou `/` : navigation filtrée par permissions, actions rapides selon droits, recherche transverse (projets, matériaux, clients, fournisseurs, employés, incidents) |
| `DashboardLayout` | Shell : sidebar par groupes, header, notifications, palette de commandes, menu utilisateur (thème/langue/reset) |
| `ui/*` | ~50 primitives shadcn/Radix (dialog, select, tabs, calendar, command, sidebar, chart, toast, etc.) |
| `3d/LoginScene`, `3d/ConstructionScene` | Scènes Three.js décoratives (chantier animé, particules, grue) |

Thème : variables HSL dans `index.css`, palette `smartsite-green/blue/warning/critical/success`,
classes `dark`/`light` et attributs `lang`/`dir` appliqués par `ui-store` (arabe = RTL). Animations
Tailwind personnalisées (`fade-in`, `slide-up`, `float`, `pulse-glow`, `counter-up`, …).

---

### 7. Cartes et géolocalisation

`MapView` est utilisée dans :

- la vue **Liste / Carte** des projets et la fiche projet ;
- le formulaire de création/édition d'un chantier (clic pour choisir la position) ;
- l'inventaire par entrepôt (cercles dont le rayon dépend de la capacité) ;
- la déclaration d'incident (positionnement du lieu) ;
- la carte des chantiers géolocalisés du tableau de bord.

---

### 7bis. Tableau de bord principal (`pages/Dashboard.tsx`)

Le tableau de bord charge six sources en parallèle (`reportsMockService.getDashboardStats`,
`getMonthlyProgressData`, `getMonthlyCostData`, `getProjectStatusDistribution`,
`projectsMockService.getAll`, `notificationsMockService.list(user.id)`) et affiche :

- **8 KPI** : projets actifs, employés (dont assignés), budget total (DT), incidents ouverts (dont
  critiques), valeur du stock (dont alertes), commandes en cours, projets terminés et retardés ;
- **Graphiques Recharts** : aire « Avancement global des projets » (planifié vs réel, 6 derniers mois),
  camembert de répartition des statuts de projets, graphique mensuel budget/réel ;
- **Carte Leaflet** des chantiers géolocalisés (popup avec budget, % dépensé, statut ; clic → fiche projet) ;
- **Listes** : 5 projets récents, 3 prédictions IA (avec niveau de confiance), 3 alertes non lues.

---

### 8. Tests frontend

| Fichier | Couverture |
| --- | --- |
| `test/permissions.test.ts` | `computeEffective` (SUPER_ADMIN irréversible, héritage matrice, granted/revoked, isolation d'utilisateur) et `isNavItemAllowed` (permissions live, fallback rôle, modes any/all, refus sans rôle) |
| `test/nav-rbac.test.tsx` | Sidebar : admin voit Permissions/Audit, SITE_MANAGER ne les voit pas, CLIENT limité à son portail |
| `test/screens.test.tsx` | Rendu métier de 8 écrans : Chantiers, Matériaux, Permissions, ToolCalling IA, Planning, Achats, Incidents, Audit |
| `test/example.test.ts`, `test/setup.ts` | Sanity check et setup jsdom |

---

### 9. Limites du frontend

- Aucun appel réseau : brancher le backend implique de remplacer 21 services mock par un client HTTP.
- RBAC contournable, mots de passe en clair, connexion « devenir un autre rôle », reset global :
  fonctionnalités de démonstration.
- Persistance par navigateur : pas de synchronisation multi-utilisateurs.
- Le catalogue annonce 54 permissions alors que le README parle de 57 ; le port réel est 8080.

---

<a id="partie-iii"></a>

## Partie III — Backend SmartSite AI — Documentation détaillée

> API REST NestJS 12 (monolithe modulaire, ESM strict) exposant la plateforme de gestion de chantiers.
> Dossier : `backend/`. Préfixe global `/api/v1`, documentation Swagger sur `/api/docs` (désactivée en
> production sauf `SWAGGER_ENABLED=true`). Base MongoDB via Mongoose 9.

---

### 1. Démarrage

```bash
cd backend
npm install
cp .env.example .env
# secrets obligatoires : MONGODB_URI, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, OTP_HASH_SECRET
npm run start:dev        # hot-reload, http://localhost:3000/api/v1
npm run build && npm run start:prod
npm run bootstrap:admin  # premier SUPER_ADMIN (idempotent)
npm run seed:reference   # données de référence
npm test / npm run test:cov / npm run test:e2e
npm run lint             # oxlint
docker compose up -d     # API + MongoDB 7
```

Node ≥ 22 et npm ≥ 10 requis. MongoDB ≥ 6 (replica set pour activer les transactions via
`MONGODB_TRANSACTIONS=true`, mais le helper n'est encore appelé par aucun module — voir §6bis).
En développement, le transport `console` écrit les emails (`.html`/`.json`) dans `var/mail-outbox/`
où l'OTP peut être lu ; `memory` les capture en mémoire pour les tests ; la production exige `smtp`.
Les codes OTP ne sont **jamais** journalisés, quel que soit le transport.

---

### 2. Structure

```text
src/
├── main.ts, app.module.ts, configure-app.ts
├── common/
│   ├── constants/      enums, permissions (rôles, catalogue)
│   ├── decorators/     @CurrentUser, @Public, @Permissions, @Roles, …
│   ├── dto/            PaginationQueryDto, paginate()
│   ├── exceptions/     BusinessException + ERROR_CODES
│   ├── filters/        AllExceptionsFilter (global)
│   ├── guards/         JwtAuthGuard, RolesGuard, PermissionsGuard
│   ├── interceptors/   ResponseInterceptor (enveloppe standard)
│   ├── interfaces/     AuthenticatedUser, JwtPayload
│   ├── middleware/     RequestId, Sanitize, OriginCheck
│   ├── pipes/          ParseObjectIdPipe
│   ├── security/       PasswordService (Argon2id)
│   └── utils/          crypto, mongo, password-policy, query, reference, serialize, time
├── config/configuration.ts      # validation fail-fast de l'environnement
├── database/                    # connexion Mongoose, diagnostic
├── modules/                     # 26 modules (25 contrôleurs ; mail = service seul)
└── scripts/                     # bootstrap-admin, seed-reference
test/                            # e2e Vitest + mongodb-memory-server
docs/PHASE-0-AUDIT.md            # audit de conception initial (historique)
```

---

### 3. Modules enregistrés

| Domaine | Modules |
| --- | --- |
| Sécurité & admin | `auth`, `users`, `roles`, `permissions`, `audit`, `settings`, `health`, `mail` |
| Pilotage | `projects`, `clients`, `employees`, `teams`, `suppliers` |
| Achats & stocks | `materials`, `inventory`, `warehouses`, `stock-movements`, `material-requests`, `purchase-orders`, `deliveries` |
| Exécution & QHSE | `tasks`, `progress`, `incidents` |
| Reporting & fichiers | `notifications`, `reports`, `files` |

Chaque module suit le patron : `*.module.ts` (déclarations), `*.controller.ts` (routes fines),
`*.service.ts` (logique métier et accès Mongoose), `dto/` (validation), `schemas/` (modèles).

---

### 4. Sécurité

- **Argon2id** (memoryCost 19456, timeCost 2) pour les mots de passe.
- **JWT access token** courte durée (10 min) avec `sub`, `jti`, `sid`, `role`.
- **Refresh token rotatif** dans un cookie HttpOnly, hashé en base, révocable, lié à une session.
- **OTP email obligatoire** à chaque connexion (6 chiffres, TTL 5 min, usage unique).
- **Anti-brute-force** : verrouillage après 5 échecs, durée configurable (30 s par défaut), suivi par IP.
- **reCAPTCHA v3** vérifié côté serveur sur les routes sensibles (désactivable hors production).
- **Anti-énumération** : réponses génériques sur login et mot de passe oublié.
- **RBAC** : 7 rôles, permissions granulaires, dérogations par utilisateur, protection SUPER_ADMIN.
- **Anti-IDOR** : filtres de portée appliqués en requête (un CLIENT ne voit que ses données).
- **HTTP** : Helmet, CORS allowlist, cookie-parser, ValidationPipe globale (`whitelist`,
  `forbidNonWhitelisted`), `ParseObjectIdPipe`, middlewares RequestId / Sanitize / OriginCheck,
  throttler, intercepteur d'enveloppe et filtre d'exceptions global.
- **Fichiers** : validation MIME + extension, noms randomisés, protection contre le path traversal.

#### Flux de connexion (2FA)

```text
POST /auth/login  → { otpRequired: true, challengeId, expiresIn, email masqué }
POST /auth/verify-login-otp { challengeId, code }
   → { user, tokens: { accessToken, expiresIn } } + cookie smartsite_rt (HttpOnly/Secure/SameSite=strict)
POST /auth/refresh | /auth/logout | /auth/logout-all
GET  /auth/me | /auth/sessions ; DELETE /auth/sessions/:sessionId
POST /auth/forgot-password | /auth/verify-reset-otp | /auth/reset-password
POST /auth/change-password
```

---

### 4bis. Dashboards par rôle (`modules/reports`)

`ReportsService.dashboard(query, user)` calcule un tableau de bord **adapté au rôle connecté** à partir
d'agrégations MongoDB, avec une portée de projets résolue depuis l'utilisateur (et filtrable par
`query.projectId`) :

| Rôle | Contenu du dashboard |
| --- | --- |
| SUPER_ADMIN / DIRECTOR | statistiques projets, tâches, incidents, achats (dont demandes en attente), nombre d'alertes stock |
| PROJECT_MANAGER | projets qu'il gère (PROJECT_MANAGER ou SITE_MANAGER), tâches, incidents, demandes matériaux |
| SITE_MANAGER | projets dont il est responsable, tâches, incidents, alertes stock, demandes |
| PROCUREMENT_MANAGER | commandes, demandes matériaux, alertes stock |
| QHSE_MANAGER | incidents (statuts/sévérités, blessés, dégâts) et actions correctives |
| CLIENT | uniquement ses projets et tâches (via `clientId`) |

Indicateurs calculés : répartition par statut, budget/actualBudget (estimé/réel), `burnRate`, avancement
moyen, tâches en retard (`dueDate < now` et statut hors `DONE`/`CANCELLED`), incidents ouverts
(`open` + `investigating`), blessures et coût des dégâts, commandes par statut, demandes par statut,
stock faible (`currentStock <= minimumStock`).

Autres endpoints analytiques : avancement moyen par mois (`avgProgress`), tendance des incidents par
mois et sévérité, consommation budgétaire par projet, achats par mois, alertes stock, répartition des
statuts de projets.

---

### 5. Contrat API

```jsonc
// Succès (liste paginée)
{ "success": true, "data": [], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }

// Erreur
{ "success": false, "code": "NOT_FOUND", "message": "Projet introuvable.", "statusCode": 404 }
```

---

### 6. Données

**28 schémas Mongoose** auxquels s'ajoute la collection `counters` (accès direct, sans schéma) :
`users`, `roles`, `user_permission_overrides`, `refresh_tokens`, `login_attempts`, `otp_challenges`,
`password_reset_tickets`, `ip_throttles`, `audit_logs`, `projects`, `clients`, `employees`, `teams`,
`suppliers`, `materials`, `inventory`, `warehouses`, `stock_movements`, `material_requests`,
`purchase_orders`, `deliveries`, `tasks`, `progress_updates`, `incidents`, `notifications`, `files`,
`platform_settings`, `user_preferences`, `counters`.

Règles : `timestamps: true` (sauf `audit_logs`, `ip_throttles`, `login_attempts` et
`password_reset_tickets` partiellement), `versionKey: false`, `_id → id` à la sérialisation,
suppression logique (`deletedAt`) sur les ressources métier, références métier par compteurs
atomiques. Les `notifications` sont purgées par un index TTL de **90 jours**, les collections de
sécurité par un TTL sur `expiresAt`. L'audit est en append-only (aucune route d'écriture, pas de
`updatedAt`/`deletedAt` ni de TTL) ; les mouvements de stock ne peuvent pas non plus être supprimés
via l'API.

---

### 6bis. Règles métier et cohérence

#### Pagination et tri

La query commune accepte `page` (défaut 1), `limit`/`pageSize` (défaut 20, **max 100**), `search`,
`sortBy` et `sortOrder`. Les réponses paginées suivent `{ data, meta }`.

#### Workflows implémentés dans les services

- **Demandes matériaux** : 13 statuts, `DRAFT → SUBMITTED → APPROVED → PROCUREMENT → PURCHASE_ORDER
  → DELIVERY → QUALITY_INSPECTION → STOCK_UPDATE → ALLOCATED → CONSUMED → CLOSED`, avec branches
  `REJECTED` (retour à `DRAFT`) et `CANCELLED` (terminal). Modification limitée à `DRAFT`/`REJECTED`,
  suppression logique limitée à `DRAFT`/`REJECTED`/`CANCELLED`, motif obligatoire pour un rejet, et
  `statusHistory` horodaté à chaque transition. La création d'une commande refuse une demande
  annulée/close/rejetée ou déjà rattachée.
- **Mouvements de stock** : `IN`/`RETURN` créditent, `OUT`/`DAMAGE` débitent, `RESERVE`/`RELEASE`
  n'agissent que sur le stock réservé, `ADJUSTMENT` applique un delta signé et `TRANSFER` débite la
  source puis crédite la destination (avec annulation compensatoire si le crédit échoue). Les alias
  `CONSUMPTION → OUT` et `RELEASE_RESERVATION → RELEASE` sont normalisés. Une clé
  `idempotencyKey` optionnelle est protégée par un index unique partiel : un doublon renvoie le
  mouvement existant sans réappliquer l'effet. Chaque mouvement est répercuté sur
  `Material.currentStock`/`reservedStock` et audité en sévérité `warning`.
- **Commandes d'achat** : `DRAFT → PENDING_APPROVAL → APPROVED → SENT → (PARTIALLY_DELIVERED) →
  DELIVERED → CLOSED`, `REJECTED` et `CANCELLED` terminaux. Les statuts `PARTIALLY_DELIVERED` et
  `DELIVERED` ne peuvent pas être forcés manuellement : ils résultent de la réception. Édition
  seulement en `DRAFT`, fournisseur `blacklisted` refusé, totaux reconstruits côté serveur
  (`subtotal`, `taxAmount`, `totalAmount`).
- **Réception des livraisons** : vérification des quantités, verrou atomique `receiptInProgress`
  contre les doubles réceptions, incrément du `deliveredQuantity` de la commande, création d'un
  mouvement `IN` par article accepté avec clé d'idempotence déterministe, puis mise à jour des statuts.
  Tout échec déclenche une **annulation compensatoire manuelle** (retour des incréments, libération du
  verrou, suppression des mouvements créés).
- **Tâches** : pas d'auto-dépendance, dépendances uniques et du même projet, détection de cycles par
  DFS, passage à `DONE` impossible tant que toutes les dépendances ne sont pas `DONE`, et
  `progress` synchronisé (100 % à la complétion ; avancement projet = moyenne des tâches non
  annulées). Les commentaires sont des sous-documents et utilisent la permission `tasks.read`.
- **Incidents** : `open → investigating|resolved`, `investigating → resolved|open`,
  `resolved → closed|investigating`, `closed` terminal ; le passage à `resolved` exige que **toutes**
  les actions correctives soient `completed`. L'archivage n'est possible que pour un incident `closed`.
- **Avancements** : avec `taskId`, la mise à jour est conditionnelle/idempotente, synchronise la
  tâche (et la marque `DONE` à ≥ 100 %) puis recalcule le projet ; sans `taskId`, elle fixe directement
  l'avancement du projet. Un rapport validé ne peut plus être supprimé.

#### Transactions

`DatabaseService.withTransaction()` existe, mais **aucun service de module ne l'appelle** : la
cohérence repose sur des mises à jour atomiques conditionnelles (`$inc`, prédicats de statut,
garde-fous contre les stocks négatifs), des index uniques/partiels et les annulations compensatoires
décrites ci-dessus. Les opérations multi-collections ne sont donc **pas atomiques** au niveau base.
Les effets annexes (audit, notifications) sont *best-effort* : leurs échecs sont absorbés pour ne pas
faire échouer l'opération métier.

#### Fichiers

`POST /files/upload` utilise `FileInterceptor('file')` avec stockage en mémoire et une limite multer
de **20 Mo**, tandis que `FilesService` applique sa propre limite de **10 Mo** (`MAX_UPLOAD_MB`).
Le MIME **et** l'extension doivent figurer dans les listes blanches, les doubles extensions sont
rejetées, le nom est randomisé en UUID et un contrôle de path traversal est effectué avant
téléchargement. `storagePath` est retiré des réponses. Peuvent lire un fichier : son auteur, tout
rôle non-CLIENT, ou un CLIENT propriétaire du projet lié (les fichiers `isPublic` sont lisibles par
tout utilisateur authentifié).

---

### 7. Tests et CI

- Vitest 4 (mocks `vi.fn()`), `mongodb-memory-server` pour les e2e (`auth`, `rbac`, `business`, `phase1-smoke`).
- CI GitHub Actions (`.github/workflows/ci.yml`) : lint oxlint, build TypeScript, tests unitaires avec
  couverture, e2e avec cache du binaire MongoDB, `npm audit --audit-level=high`, build Docker, gate de
  déploiement sur `main`/`backend`.

---

### 8. Intégration avec le frontend

Le backend n'est pas encore consommé. Le branchement nécessite : client HTTP (JWT + cookie refresh),
adaptation du flux OTP (absent du frontend), mapping `meta.limit`/`meta.pageSize` ↔ `pageSize`, et
remplacement des services mock. Voir les limites dans **Partie I — Vue d'ensemble**.

---

### 9. Amorçage et pipeline HTTP

`src/main.ts` crée l'application avec `bodyParser: false` et `bufferLogs: true`, appelle
`configureApplication(app)` **avant** `listen`, puis écoute sur `0.0.0.0:${PORT}` (3000 par défaut).
`ConfigModule` est global, charge `.env.local` puis `.env`, et valide l'environnement avec
`validateEnvironment()`. Le throttler global `default` est configuré à
`THROTTLE_TTL_SECONDS × 1000` ms (60 s) et `THROTTLE_LIMIT` requêtes (120).

Ordre exact des fournisseurs globaux dans `app.module.ts` : `ThrottlerGuard`, `JwtAuthGuard`,
`RolesGuard`, `PermissionsGuard`, puis `ResponseInterceptor` et `AllExceptionsFilter`.

`configureApplication()` est la source unique du pipeline HTTP (également utilisée par les tests e2e) :

| Ordre | Étape | Détail |
| --- | --- | --- |
| 1 | `disable('x-powered-by')` | Retrait de l'empreinte Express |
| 2 | `trust proxy` | Uniquement si `TRUST_PROXY=true` (nécessaire pour `@Ip()` derrière un proxy) |
| 3-4 | `express.json` / `urlencoded` | Limite `BODY_LIMIT` (1 Mo par défaut) |
| 5 | `cookieParser()` | Lecture du cookie de refresh |
| 6 | `RequestIdMiddleware` | Reprend `x-request-id` (1–128 caractères) ou génère un UUID ; renvoie l'en-tête |
| 7 | `SanitizeMiddleware` | Supprime récursivement les clés `$`, `__proto__`, `constructor`, `.` dans le corps et `$`, `__proto__`, `.` dans la query (anti-injection NoSQL) |
| 8 | `OriginCheckMiddleware` | Sur POST/PUT/PATCH/DELETE : `Origin` doit correspondre exactement à `CORS_ORIGINS`, sinon 403 |
| 9 | Helmet | CSP stricte sauf si Swagger est activé ; `crossOriginEmbedderPolicy: false`, `referrerPolicy: no-referrer`, HSTS 1 an uniquement en production |
| 10 | CORS | Allowlist exacte, `credentials: true`, méthodes GET/POST/PUT/PATCH/DELETE/OPTIONS, en-têtes exposés `X-Request-Id`, `Content-Disposition` |
| 11 | Préfixe global | `${API_PREFIX}` = `api/v1` |
| 12 | `ValidationPipe` | `whitelist`, `forbidNonWhitelisted`, `transform`, erreurs sans `target`/`value` |
| 13 | `enableShutdownHooks()` | Arrêt propre |
| 14 | Swagger conditionnel | `/api/docs`, désactivé en production sauf `SWAGGER_ENABLED=true` |

`ParseObjectIdPipe` valide les `:id`/`:userId` déclarés (`Types.ObjectId.isValid`, sinon 400
« Identifiant invalide. »). Les décorateurs disponibles sont `@Public`, `@Roles`, `@Permissions`,
`@RequireAnyPermissions`, `@ResponseMessage` et `@CurrentUser`.

`RolesGuard` lit `@Roles(...)` mais **aucun contrôleur n'utilise actuellement ce décorateur** : la
logique de rôle est portée par les permissions et des vérifications dans les services.
`PermissionsGuard` applique `@Permissions(...)` (toutes requises) et `@RequireAnyPermissions(...)` (au
moins une), avec liste des droits manquants en cas d'échec.

`ResponseInterceptor` enveloppe les succès : `{ success: true, message, data, meta }` (messages par
défaut : retrieved/created/updated/deleted). `StreamableFile` et `Buffer` passent tels quels.
`AllExceptionsFilter` normalise `BusinessException`, erreurs HTTP, doublons Mongo (11000 → 409),
`ValidationError`/`CastError` (400) et erreurs de transaction (409) ; les autres deviennent
`INTERNAL_ERROR` 500. La réponse d'erreur contient `{ success: false, message, code, errors,
requestId }`, plus `timestamp` et `path` hors production.

---

### 10. Authentification — détails d'implémentation

#### 10.1 Endpoints d'authentification

| Endpoint | Accès | Limite | Rôle |
| --- | --- | --- | --- |
| `POST /auth/register` | public | 5/min | Inscription (toujours `CLIENT`) |
| `POST /auth/login` | public | 10/min | Mot de passe → challenge OTP |
| `POST /auth/verify-login-otp` | public | 10/min | OTP → tokens + cookie |
| `POST /auth/resend-otp` | public | 10/min | Renvoi de code login/reset/vérification |
| `POST /auth/refresh` | public | 30/min | Rotation du refresh token |
| `POST /auth/logout` / `/auth/logout-all` | Bearer | globale | Révocation session(s) |
| `GET /auth/me` | Bearer | globale | Profil, permissions, nombre de sessions |
| `GET /auth/sessions` / `/auth/sessions/history` | Bearer | globale | Liste des sessions / historique |
| `DELETE /auth/sessions/:sessionId` | Bearer | globale | Révoquer une propre session |
| `POST /auth/forgot-password` | public | 5/min | Envoi OTP de réinitialisation |
| `POST /auth/verify-reset-otp` | public | 10/min | OTP → ticket à usage unique |
| `POST /auth/reset-password` | public | 10/min | Ticket + nouveau mot de passe |
| `POST /auth/change-password` | Bearer | 10/min | Changement authentifié |

Contraintes DTO : email ≤ 160, noms 2–80, téléphone `+?[0-9\s().-]{8,25}`, mot de passe 10–128,
OTP `^[0-9]{4,8}$`, `challengeId` doit être un MongoId, jetons 20–500 caractères. `confirm` est accepté mais ignoré
côté serveur.

#### 10.2 Connexion et OTP

1. CAPTCHA puis `LoginThrottleService.assertIpNotLocked(ip)`.
2. Recherche de l'utilisateur avec `+passwordHash` ; les comptes inconnus déclenchent une vérification
   Argon2 factice et la même réponse générique `401 INVALID_CREDENTIALS`.
3. Verrouillage du compte : `423 ACCOUNT_LOCKED` avec `retryAfterSeconds` ; verrou progressif
   `30 s × min(2^(échecs/seuil - 1), 8)` jusqu'à 4 min.
4. Succès mot de passe → challenge OTP `login` (6 chiffres par défaut, TTL 300 s) envoyé par email,
   réponse `{ otpRequired, challengeId, expiresIn, resendCooldown, email: masqué }` ; **aucun JWT n'est
   émis à ce stade**.
5. `verifyLoginOtp` vérifie le code, marque la connexion (`lastLogin`, `emailVerified`), crée une
   session et retourne `{ user, tokens }` ; le cookie `smartsite_rt` est posé en HttpOnly/Secure/
   SameSite=strict (configurable).

Les codes OTP ne sont jamais stockés en clair : seul `HMAC-SHA256(code, OTP_HASH_SECRET)` est
persisté, comparé en temps constant. Un seul challenge actif par `(userId, purpose)` ; tentatives
incrémentées atomiquement (5 max), renvois limités à 3 avec cooldown de 60 s. Les collections de
sécurité ont des index TTL sur `expiresAt`.

#### 10.3 JWT, refresh et sessions

Le token d'accès contient `{ sub, jti, sid, role, type: 'access' }` plus `iat`/`exp`, signé en HS256
avec `JWT_ACCESS_SECRET`, émetteur `smartsite-ai`, audience `smartsite-web`, durée 10 min par défaut.
`JwtStrategy` **relit l'utilisateur et ses permissions depuis MongoDB à chaque requête** : le `role`
du JWT n'est pas cru, les changements de rôles/dérogations prennent effet immédiatement, et une session
doit posséder un refresh token non révoqué et non expiré (`sid`).

Le refresh token est **opaque** (`randomToken(48)`, base64url) : seul son hash SHA-256 est stocké. La
rotation conserve `sessionId` et `familyId`, marque l'ancien jeton révoqué (`replacedByJti`) ; une
réutilisation déclenche `TOKEN_REUSED` et la révocation de toute la famille. `JWT_REFRESH_SECRET` est
exigé par la validation mais n'est pas utilisé pour signer ces jetons.

`logout` révoque la session courante, `logout-all` toutes les sessions, et `change-password` conserve
uniquement la session courante. Les utilisateurs supprimés voient tous leurs tokens révoqués.

#### 10.4 Politique de mot de passe et anti-abus

- Argon2id : `ARGON2_MEMORY_COST=19456` KiB, `ARGON2_TIME_COST=2`, `ARGON2_PARALLELISM=1`.
- Règles : 10–128 caractères, pas d'espaces, au moins 3 classes sur 4, pas de mot de passe courant
  (liste de 15), pas du local part de l'email, pas 4 caractères identiques consécutifs.
- Verrouillage par compte (5 échecs) **et** par IP (20 échecs / 15 min), compteurs persistés dans
  MongoDB ; tentatives enregistrées 30 jours dans `login_attempts`.
- reCAPTCHA (v2/v3) vérifié serveur sur `register`, `login`, `forgot-password` : score ≥ 0,5 et
  hostname optionnel ; désactivable hors production.
- Réinitialisation : OTP `password_reset` → ticket aléatoire hashé (TTL 600 s) → nouveau mot de passe,
  révocation de toutes les sessions, email et audit `critical`. Le ticket est consommé avant la
  validation de la politique.

---

### 11. RBAC backend — compléments

Les 7 rôles et 54 permissions sont définis dans `src/common/constants/permissions.ts`. Les rôles par
défaut portent 54 / 24 / 24 / 20 / 18 / 11 / 3 permissions (SUPER_ADMIN → CLIENT). Neuf permissions
sont sensibles : `users.delete`, `permissions.update`, `settings.update`, `materials.delete`,
`inventory.adjust`, `orders.approve`, `orders.cancel`, `deliveries.receive`, `incidents.delete`.

`RolesService.seedReferenceRoles()` (`OnApplicationBootstrap`) insère les rôles de façon idempotente
sans écraser une matrice personnalisée. `PermissionsService.resolve()` calcule à chaque requête
`((inherited(role) ∪ granted) \ revoked)`, avec court-circuit pour SUPER_ADMIN. Les dérogations sont
validées, dédupliquées et stockées dans `user_permission_overrides`.

Protections SUPER_ADMIN : matrice non modifiable, création/modification d'un autre SUPER_ADMIN
réservée à un SUPER_ADMIN, impossibilité de modifier son propre rôle ou de se désactiver, et le
**dernier SUPER_ADMIN actif** ne peut être dégradé, désactivé ni supprimé. L'inscription publique ne
peut jamais créer un compte privilégié (rôle codé en dur `CLIENT`, champs surnuméraires rejetés par le
`ValidationPipe`). Les transitions de workflow (approbation, réception, ajustement) ajoutent des
contrôles de service ; `SUPER_ADMIN` peut les contourner.

Portée des ressources : `ProjectsService.accessibleProjectIds(user)` limite les CLIENT aux projets
dont `clientId` correspond au leur, et `assertProjectAccess()` bloque tout accès à un projet tiers.
Cette portée est réutilisée par les modules projects, teams, warehouses, demandes matériaux,
mouvements de stock, commandes, livraisons, tâches, avancements, incidents, fichiers et reports.
Le tableau de bord PROJECT_MANAGER est restreint aux projets où il est `projectManagerId` **ou**
`siteManagerId`, celui du SITE_MANAGER aux projets où il est `siteManagerId`. `tasks/my` filtre sur `assigneeIds`, les
notifications sur `recipientId` et les sessions sur l'utilisateur connecté. À noter : les routes
`files` n'exigent que `projects.read` (donc accessibles à un CLIENT), mais `FilesService` applique le
contrôle de propriété du projet.

---

### 12. Configuration (variables d'environnement)

`validateEnvironment()` échoue avec une erreur agrégée si une règle n'est pas respectée.

#### Toujours requis

`MONGODB_URI`, `JWT_ACCESS_SECRET` ≥ 32 caractères, `JWT_REFRESH_SECRET` ≥ 32 caractères distinct du
précédent, `OTP_HASH_SECRET` ≥ 32 caractères, `MAIL_TRANSPORT ∈ {smtp,console,memory}`,
`AUTH_MAX_FAILED_ATTEMPTS ≥ 5`, `AUTH_LOCK_SECONDS ≥ 30`.

#### Production uniquement

`CORS_ORIGINS`, `RECAPTCHA_ENABLED=true`, `RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY`,
`MAIL_TRANSPORT=smtp`, `MAIL_HOST`, `MAIL_FROM`, `COOKIE_SECURE=true`, et interdiction de
`AUTH_REFRESH_TOKEN_IN_BODY=true`.

| Groupe | Variables principales (défauts) |
| --- | --- |
| HTTP | `PORT=3000`, `API_PREFIX=api/v1`, `CORS_ORIGINS=http://localhost:5173,http://localhost:8080`, `TRUST_PROXY=false`, `BODY_LIMIT=1mb`, `SWAGGER_PATH=api/docs` |
| MongoDB | `MONGODB_URI=mongodb://localhost:27017/smartsite_ai`, `MONGODB_DB_NAME`, `MONGODB_TRANSACTIONS=false` (pool 20, timeout 10 s, `autoIndex` hors production) |
| JWT/cookies | `JWT_ACCESS_EXPIRES_IN=10m`, `JWT_REFRESH_EXPIRES_IN=7d`, `JWT_ISSUER=smartsite-ai`, `JWT_AUDIENCE=smartsite-web`, `COOKIE_REFRESH_NAME=smartsite_rt`, `COOKIE_SAME_SITE=strict`, `COOKIE_DOMAIN` |
| OTP | `OTP_LENGTH=6`, `OTP_TTL_SECONDS=300`, `OTP_MAX_ATTEMPTS=5`, `OTP_RESEND_COOLDOWN_SECONDS=60`, `OTP_MAX_RESENDS=3` |
| Auth | `AUTH_PROGRESSIVE_LOCK=true`, `AUTH_FAILURE_WINDOW_SECONDS=900`, `PASSWORD_RESET_TTL_SECONDS=600` |
| CAPTCHA | `RECAPTCHA_MIN_SCORE=0.5`, `RECAPTCHA_EXPECTED_HOSTNAME`, `RECAPTCHA_VERIFY_URL=https://www.google.com/recaptcha/api/siteverify` |
| Mail | `MAIL_PORT=587`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_SECURE=false`, `MAIL_OUTBOX_DIR=var/mail-outbox` |
| Limitation | `THROTTLE_TTL_SECONDS=60`, `THROTTLE_LIMIT=120` |
| Stockage | `STORAGE_DRIVER=local`, `STORAGE_LOCAL_DIR=var/uploads`, `MAX_UPLOAD_MB=10` |
| Admin CLI | `ADMIN_EMAIL`, `ADMIN_PASSWORD` (≥ 12 caractères), `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, `ADMIN_PHONE` |

`APP_URL` (puis `FRONTEND_APP_URL`) est utilisé pour les liens des emails, avec repli
`http://localhost:5173`. En développement, `MAIL_TRANSPORT=console` écrit les fichiers `.html` et
`.json` dans `var/mail-outbox/` (l'OTP se lit dans le contenu du mail) ; `memory` est réservé aux
tests (boîte non exposée par HTTP). Aucun code OTP n'est journalisé.

---

### 13. Infrastructure, santé et écarts

- `GET /api/v1/health` (public) : liveness, toujours `status: ok`, état MongoDB `up`/`down`.
  `GET /api/v1/health/ready` (public) : readiness via `ping()`, HTTP 503 et `status: degraded` si
  MongoDB est injoignable. Les deux restent soumis au throttler.
- Swagger : titre `SmartSite AI API`, version `1.0.0`, auth Bearer + cookie, `deepScanRoutes`, UI sur
  `/api/docs`, CSP désactivée quand Swagger est actif.
- Docker : build multi-stage `node:24-bookworm-slim`, utilisateur non-root, `node dist/main.js` ;
  `docker-compose.yml` lance MongoDB 7 (volume `mongo-data`) et l'API en production, volumes
  `uploads`/`mailoutbox`, healthchecks respectifs `/health` et `/health/ready`.
- Tests : Vitest 4, `globalSetup` démarre un `MongoMemoryServer` partagé, `setup-env` force
  `NODE_ENV=test`, `MAIL_TRANSPORT=memory`, `RECAPTCHA_ENABLED=false` et secrets de test. `createTestApp()`
  utilise le même `configureApplication`. Suites : `auth`, `rbac`, `business`, `phase1-smoke`.
- CI (`.github/workflows/ci.yml`) : Node 22, six jobs parallèles (lint, build, unit-tests, e2e, audit
  npm, build Docker) puis `deploy-gate` sur `main`/`backend`.

Écarts constatés entre documentation et code : `.env.example` cite `INITIAL_ADMIN_*` alors que
`bootstrap-admin.ts` lit `ADMIN_*` ; `AGENTS.md` mentionne un `ObserveModule`/`OBSERVE_*` absent du
code ; le README cite `/health/live` alors que la route est `/health` ;
`AUTH_REQUIRE_EMAIL_VERIFICATION`, `INVITATION_TTL_SECONDS`, `THROTTLE_AUTH_LIMIT`, `STORAGE_*`,
`AUDIT_RETENTION_DAYS`, `APP_NAME` et `FRONTEND_URL` sont déclarés mais non consommés ; l'OTP
`email_verification` envoyé à l'inscription n'a pas d'endpoint dédié (la vérification effective a lieu
lors du login OTP) ; `mustChangePassword` est exposé mais aucune garde ne l'impose.

---

### 14. Inventaire des endpoints

Toutes les routes ci-dessous sont préfixées par `/api/v1` et protégées par défaut (JWT + guards), sauf
celles marquées « public ». Les permissions indiquées sont celles des décorateurs de contrôleur.

#### Identité et administration

| Contrôleur | Routes | Permissions |
| --- | --- | --- |
| `auth` | Voir section 10.1 | Public pour register/login/OTP/refresh/forgot/reset ; Bearer pour le reste |
| `users` | `GET /users/stats`, `GET /users`, `GET /users/:id`, `GET /users/:id/permissions`, `POST /users`, `PATCH /users/:id`, `POST /users/:id/toggle-status`, `DELETE /users/:id` | `users.read`, `permissions.read` pour `:id/permissions`, `users.create`, `users.update`, `users.delete` |
| `roles` | `GET /roles`, `GET /roles/:code`, `PUT /roles/:code/permissions`, `POST /roles/:code/permissions/toggle`, `POST /roles/:code/permissions/group` | `permissions.read` / `permissions.update` |
| `permissions` | `GET /permissions`, `/catalog`, `/matrix`, `/roles-with/:permission`, `/overrides`, `/overrides/:userId`, `GET /permissions/me`, `PUT /permissions/overrides/:userId`, `DELETE /permissions/overrides/:userId` | `permissions.read` (sauf `/me` : authentifié), `permissions.update` pour les écritures |
| `audit` | `GET /audit-logs`, `GET /audit-logs/modules`, `GET /audit-logs/:id` | `audit.read` |
| `settings` | `GET /settings`, `PATCH /settings`, `GET /settings/preferences`, `PATCH /settings/preferences`, `POST /settings/preferences/reset` | `settings.read`, `settings.update` ; les préférences sont accessibles à tout utilisateur authentifié |
| `health` | `GET /health`, `GET /health/ready` | Public (mais soumis au throttler) |

#### Pilotage, RH et exécution

| Contrôleur | Routes | Permissions |
| --- | --- | --- |
| `projects` | `GET /projects/stats`, `GET /projects/all`, `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `DELETE /projects/:id` | `projects.read/create/update/delete` |
| `clients` | `GET /clients/stats`, `GET /clients/all`, `GET /clients`, `POST /clients`, `GET /clients/:id`, `PATCH /clients/:id`, `DELETE /clients/:id` | `clients.read/create/update/delete` |
| `employees` | `GET /employees/stats`, `GET /employees/all`, `GET /employees`, `POST /employees`, `GET /employees/:id`, `PATCH /employees/:id`, `DELETE /employees/:id` | `employees.read/create/update/delete` |
| `teams` | `GET /teams/stats`, `GET /teams/all`, `GET /teams`, `POST /teams`, `GET /teams/:id`, `PATCH /teams/:id`, `DELETE /teams/:id` | `employees.read/create/update/delete` |
| `tasks` | `GET /tasks/stats`, `GET /tasks/my`, `GET /tasks`, `POST /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `PATCH /tasks/:id/status`, `GET /tasks/:id/comments`, `POST /tasks/:id/comments`, `DELETE /tasks/:id/comments/:commentId`, `DELETE /tasks/:id` | `tasks.read` (y compris commentaires), `tasks.create`, `tasks.update`, `tasks.delete` |
| `progress` | `GET /progress/stats`, `GET /progress`, `POST /progress`, `GET /progress/:id`, `POST /progress/:id/validate`, `DELETE /progress/:id` | `tasks.read` / `tasks.update` |
| `incidents` | `GET /incidents/stats`, `GET /incidents`, `POST /incidents`, `GET /incidents/:id`, `PATCH /incidents/:id`, `PATCH /incidents/:id/transition`, `POST /incidents/:id/corrective-actions`, `PATCH /incidents/:id/corrective-actions/:actionId`, `DELETE /incidents/:id` | `incidents.read/create/update/delete` |

#### Achats, stocks et livraisons

| Contrôleur | Routes | Permissions |
| --- | --- | --- |
| `suppliers` | `GET /suppliers/stats`, `GET /suppliers/all`, `GET /suppliers/nearby`, `GET /suppliers`, `POST /suppliers`, `GET /suppliers/:id`, `PATCH /suppliers/:id`, `DELETE /suppliers/:id` | `suppliers.read/create/update/delete` |
| `materials` | `GET /materials/stats`, `GET /materials/all`, `GET /materials/low-stock`, `GET /materials`, `POST /materials`, `GET /materials/:id`, `PATCH /materials/:id`, `DELETE /materials/:id` | `materials.read/create/update/delete` |
| `warehouses` | `GET /warehouses/stats`, `GET /warehouses/all`, `GET /warehouses`, `POST /warehouses`, `GET /warehouses/:id`, `PATCH /warehouses/:id`, `DELETE /warehouses/:id` | `inventory.read` / `inventory.adjust` |
| `inventory` | `GET /inventory/stats`, `GET /inventory/low-stock`, `GET /inventory/materials/:materialId`, `GET /inventory/warehouses/:warehouseId`, `GET /inventory`, `GET /inventory/:id` | `inventory.read` |
| `stock-movements` | `GET /stock-movements/stats`, `GET /stock-movements`, `POST /stock-movements`, `GET /stock-movements/:id` | lecture : `materials.read` **ou** `inventory.read` ; écriture : l'une de `materials.receive`, `materials.transfer`, `materials.update`, `inventory.adjust` |
| `material-requests` | `GET /material-requests/stats`, `GET /material-requests`, `POST /material-requests`, `GET /material-requests/:id`, `PATCH /material-requests/:id`, `PATCH /material-requests/:id/transition`, `POST /material-requests/:id/{submit,approve,reject,cancel}`, `DELETE /material-requests/:id` | `materials.read/create/update/delete`, transition : `materials.update` **ou** `materials.approve`, approbation/rejet : `materials.approve` |
| `purchase-orders` | `GET /purchase-orders/stats`, `GET /purchase-orders`, `POST /purchase-orders`, `GET /purchase-orders/:id`, `PATCH /purchase-orders/:id`, `PATCH /purchase-orders/:id/transition`, `POST /purchase-orders/:id/{submit,approve,reject,send,close,cancel}`, `DELETE /purchase-orders/:id` | `orders.read/create/approve/cancel`, transition : `orders.create` **ou** `orders.approve` **ou** `orders.cancel` |
| `deliveries` | `GET /deliveries/stats`, `GET /deliveries`, `POST /deliveries`, `GET /deliveries/:id`, `PATCH /deliveries/:id/transition`, `POST /deliveries/:id/{receive,dispatch,inspect,reject}`, `DELETE /deliveries/:id` | `deliveries.read` / `deliveries.receive` |

#### Reporting, fichiers et notifications

| Contrôleur | Routes | Permissions |
| --- | --- | --- |
| `reports` | `GET /reports/dashboard`, `/project-progress`, `/incident-trend`, `/budget-consumption`, `/procurement`, `/stock-alerts`, `/project-status-distribution` | `reports.read` |
| `notifications` | `GET /notifications/count`, `GET /notifications`, `POST /notifications`, `GET /notifications/:id`, `PATCH /notifications/mark-read`, `PATCH /notifications/mark-all-read`, `PATCH /notifications/:id/mark-unread`, `DELETE /notifications/all`, `DELETE /notifications/:id` | `notifications.read`, `notifications.manage` pour la création |
| `files` | `GET /files`, `POST /files/upload` (multipart), `GET /files/:id`, `GET /files/:id/download`, `DELETE /files/:id` | `projects.read` |

---

<a id="partie-iv"></a>

## Partie IV — Intelligence artificielle — Documentation détaillée

> Tous les modules IA sont **côté frontend** et **simulés localement** : aucun modèle de langage, aucun
> service d'inférence, aucun appel HTTP. Les résultats sont produits par des moteurs déterministes qui
> lisent les jeux de données `src/mocks/*.mock.ts` via les services `src/services/mock/*` et persistent
> dans `localStorage`. **Le backend ne contient aucun module IA.**

---

### 1. Périmètre

| Module (page) | Fichier principal | Nature de la simulation |
| --- | --- | --- |
| Copilot IA | `src/pages/ai/AICopilot.tsx`, `src/services/mock/ai.mock-service.ts` | Dialogue avec réponses par templates et mots-clés |
| Prédictions | `src/pages/ai/AIPredictions.tsx`, `ai.mock-service.ts` | Règles arithmétiques sur les données de démo (retards, budget, stock, incidents, fournisseurs, anomalies) |
| Vision par ordinateur | `src/pages/ai/ComputerVision.tsx`, `ai.mock-service.ts` | Détections scriptées, scores et relecture humaine ; pas d'inférence d'image |
| RAG / base de connaissances (écran) | `src/pages/ai/RAG.tsx` | Résultats de recherche **codés en dur** et pipeline d'indexation simulé |
| Moteur RAG lexical (exposé, non utilisé par l'écran) | `src/services/mock/rag.mock.ts`, `ai.mock-service.ts` | Corpus local de 26 passages, scoring TF-IDF + couverture + fraîcheur, réponse extractive |
| Exécution d'outils | `src/pages/ai/ToolCalling.tsx`, `src/constants/ai-tools.ts` | 10 outils formulaires qui interrogent les services mock |
| Analyse & rapports | `src/services/mock/reports.mock-service.ts`, `src/pages/reports/Reports.tsx` | Agrégations, tendances, recommandations |
| Notifications intelligentes | `src/services/mock/notifications.mock-service.ts` | Alertes métier + réponse automatique de manager scriptée |
| Cartes IA du tableau de bord | `src/pages/Dashboard.tsx` | Affichage statique de `MOCK_PREDICTIONS.slice(0, 3)` |
| Recommandation fournisseurs | `src/pages/suppliers/Suppliers.tsx`, `suppliers.mock-service.ts` | Score déterministe pondéré coût/délai/qualité |
| Comparatif achats | `src/pages/procurement/Procurement.tsx` | Agrégation déterministe des commandes par fournisseur |
| Onglets « AI/ML » matériaux | `src/pages/materials/MaterialsEnhanced.tsx` | Seuils, graphiques synthétiques et score statique (pas de modèle) |
| Proximité fournisseur / suivi livraison | `SupplierProximitySelector.tsx`, `DeliveryTrackingView.tsx` | Distance Haversine et progression scriptée |

Types associés dans `src/types/index.ts` : `Conversation`, `Message`, `ToolCall`, `RagDocument`,
`DocumentStatus`, `AIPrediction`, `PredictionType`, `CVAnalysis`, `CVDetection`, `CVAnalysisStatus`.

Clés `localStorage` utilisées (préfixe `smartsite_`) : `ai_conversations`, `rag_documents`,
`cv_analyses`, `cv_reviews`, `rag_history`, `prediction_actions`.

---

### 2. Principe général

- **Local et sans réseau** : aucun `fetch`/`axios`, aucun embedding, aucun LLM, aucune image distante.
- **Données vivantes de démo** : les prédictions sont recalculées à partir des projets, tâches,
  matériaux, mouvements de stock, incidents et commandes actuellement présents dans le navigateur.
- **Scoring lexical** pour le copilot et le RAG : minuscules, suppression des accents, tokens,
  pondération TF-IDF, couverture de requête, bonus de fraîcheur.
- **Effets métier réels dans la démo** : une prédiction peut créer une tâche préventive, une détection
  vision peut créer une fiche incident. Ces écritures passent par les services mock habituels.
- **Déterminisme nuancé** : la plupart des calculs sont déterministes ; quelques effets de la vision et
  de l'indexation de documents utilisent `Math.random()` (échecs simulés, nombre de chunks/tokens).

---

### 3. Copilot conversationnel

`ai.mock-service.ts` expose :

- `getSuggestedPrompts()` : 8 invites suggérées (projets, stock, fournisseurs, retards, budget,
  rapport hebdomadaire, incidents, approvisionnement).
- `listConversations(userId)` (200 ms), `getConversation(id)` (350 ms), `createConversation(userId, title)`
  (200 ms), `deleteConversation(id)` (300 ms), `sendMessage(...)` (200 ms).
- Les conversations sont filtrées par `userId`, triées par `updatedAt` décroissant, et le titre prend
  les 50 premiers caractères du premier message.

`generateMockResponse()` est un routeur par mots-clés sur le message en minuscules :

| Condition sur le message | Réponse |
| --- | --- |
| contient `projet`, `analyse` ou `état` | Template `analyse_projets` (tableau de statuts, deux projets critiques, recommandations) |
| contient `stock`, `rupture` ou `matér` | Template `rupture_stock` (acier et ciment, dates estimées, quantités) |
| sinon | Template `default` (présentation des capacités du copilot) |

Dans `sendMessage`, si le message contient `stock` ou `projet`, un `ToolCall` simulé est joint :
`get_material_stock` ou `get_project_progress`, paramètres `{ all: true }`, statut `success`, résultat
`{ success: true }`, temps d'exécution aléatoire entre 80 et 380 ms. La date du message assistant est
décalée de 1,5 s pour simuler une réponse. **Aucun appel à un outil réel n'est effectué ici** : ce sont
les appels de la page « Exécution d'outils » qui exécutent réellement les 10 outils locaux.

---

### 4. Moteur de prédictions

#### 4.1 Jeu de données et conventions

`getPredictions(type?)` (450 ms) charge en parallèle :

```text
projects (projectsMockService) + tasks (planning) + materials + movements (materials)
+ incidents (liste pageSize 500) + purchase orders (procurement)
```

Version du modèle affichée : `SmartSite-Rules v2.4 (démo)`. Les anciennes données
`MOCK_PREDICTIONS` (`SmartSite-ML v2.3.1`, 7 exemples figés) restent dans `ai-data.mock.ts` mais ne
sont pas la source des prédictions recalculées. Le tableau de bord principal affiche d'ailleurs
`MOCK_PREDICTIONS.slice(0, 3)` directement : ses cartes « Prédictions IA » ne sont pas recalculées.

Helpers communs :

- `DAY = 86_400_000` ms ; `clampPct(v) = max(0, min(100, round(v)))`.
- `expectedProgressAt(project, now) = clamp(((now - start) / (expectedEnd - start)) * 100)` ; 100 si
  dates invalides ou fin ≤ début.
- `isTrackProject(p)` : exclut `completed`, `archived`, `planning`.

#### 4.2 Retards de projet (`delay`)

1. Écart `gap = expectedProgressAt(project, now) - project.progress` ; un projet n'est évalué que si
   `gap > 2`.
2. Rythme réalisé `realisedRate = progress / max(1, daysElapsed)` ; rythme planifié
   `plannedRate = 100 / max(1, contractDurationDays)`.
3. Projection : `projectedDays = (100 - progress) / max(0.0001, realisedRate)` ;
   `delayDays = max(1, round(projectedDays - max(0, (end - now)/DAY)))`.
4. Facteurs : tâches en retard (`dueDate < now`, hors `DONE`/`CANCELLED`), tâches `BLOCKED`, incidents
   non clôturés, comparaison des rythmes.
5. Confiance : `clamp(58 + 4×retardées + 3×bloquées + 2×incidentsOuverts)`.
6. Tri par confiance décroissante, **4 prédictions max**.

#### 4.3 Dépassement budgétaire (`budget_overrun`)

- Commandes prises en compte : statuts `PENDING_APPROVAL`, `APPROVED`, `SENT`, `PARTIALLY_DELIVERED`.
- `engaged = project.spent + Σ totalAmount(commandes)` ; `burnPct = engaged / budget × 100`.
- Projet ignoré si `progress < 3`.
- Projection à l'achèvement : `forecastFinal = engaged / (progress/100)` ; signalement si
  `overrunPct = (forecastFinal / budget - 1) × 100 ≥ 2`.
- Confiance : `clamp(55 + min(30, overrunPct) + min(10, nombreDeCommandesDuProjet))`.
- Facteurs : consommation vs avancement attendu, engagements, dommages d'incidents, reste contractuel.
- Tri décroissant, **3 prédictions max**.

#### 4.4 Rupture de stock (`stockout`)

- Consommation sur 60 jours : mouvements `OUT`, `DAMAGE`, `TRANSFER` entre `now - 60j` et `now`.
- `dailyRate = consommation / 60` ; `available = currentStock - reservedStock`.
- Si aucune sortie : alerte uniquement si `available ≤ minimumStock`, confiance fixe 62.
- Sinon : `daysToMin = (available - minimumStock) / dailyRate`, `daysToZero = available / dailyRate`.
  Alerte si `daysToMin ≤ 45`.
- Quantité recommandée : `max(minimumStock × 2, ceil(dailyRate × 7 × 4))` (4 semaines).
- Confiance : `clamp(60 + min(25, 45 - daysToMin) + min(10, nombreDeMouvementsDuMatériau))`.
- Tri décroissant, **4 prédictions max**.

#### 4.5 Risque incident (`risk_score`)

Par projet suivi, sur les incidents liés :

```text
probability = clamp(8 + 11×incidents90j + 9×ouverts/investigating
                      + 7×gravité high/critical + 4×blessures + aiRiskScore/5)
```

- Signalement si `probability ≥ 35`.
- Confiance : `clamp(50 + 6×incidents90j + 4×ouverts)`.
- Tendance `up` si probabilité > 60, sinon `stable`.
- Tri décroissant, **3 prédictions max**.

#### 4.6 Performance fournisseur (`supplier_performance`)

- Regroupement des commandes par `supplierId` ; ignoré si moins de 2 commandes ou aucune livraison.
- `onTimeRate = (livrées - enRetard) / livrées` ; `avgDelayDays` moyenne des retards.
- Fiabilité : `clamp(35 + 60×onTimeRate - 2×avgDelayDays)` ; signalement si `≤ 78`.
- Confiance : `clamp(50 + 6×nombreDeCommandes)`.
- Tri **croissant** par confiance, **2 prédictions max**.

#### 4.7 Prévision de consommation matériaux (`material_forecast`)

- Top 4 des matériaux par consommation sur 30 jours ; comparaison avec les 30 jours précédents.
- `growth = (recent30 - previous30) / previous30 × 100` (0 si historique insuffisant).
- Projection 60 jours : `totalRecent × 2 × (growth > 0 ? 1.1 : 1)`.
- Confiance : `clamp(58 + min(20, 5×matériaux) + min(15, mouvements/4))`.
- Une seule prédiction, tendance `up` si growth > 5, `down` si < -5, sinon `stable`.

#### 4.8 Anomalies (`anomaly`)

- Ratio `recent30 / previous30` ; anomalie si `ratio ≥ 1,8` (seuil 180 %).
- Confiance : `clamp(55 + min(30, (ratio - 1)×20))`.
- Si aucune anomalie, une prédiction informative `pred_anomaly_none` est renvoyée avec
  `clamp(45 + min(45, mouvements/2))`.
- Tri décroissant, **2 prédictions max**.

#### 4.9 Action préventive

`createPreventiveTask(prediction, userId)` (500 ms) est **idempotente** par `predictionId`. Elle crée
une vraie tâche via `planningMockService.create` :

- titre `[Préventif IA] …` tronqué à 90 caractères ;
- description contenant la projection, les facteurs et la recommandation ;
- `status: TODO`, `progress: 0`, échéance `now + 7 jours`, tags `['preventif-ia', type]` ;
- priorité `HIGH` si confiance ≥ 85, sinon `MEDIUM` ;
- affectation au chef de projet du projet résolu ;
- rattachement du projet : projet cible direct, dernier mouvement de stock pour un matériau, dernière
  commande pour un fournisseur, ou premier projet disponible en repli.

---

### 5. RAG — base de connaissances locale

#### 5.1 Corpus

`src/services/mock/rag.mock.ts` définit `RAG_CORPUS` : **26 passages** (`pg1`…`pg26`, le commentaire
source mentionne 24 mais le tableau en contient 26), répartis en 7 catégories :

`qhse`, `materiaux`, `contrat`, `note_chantier`, `norme`, `approvisionnement`, `planning`.

Types de sources : `Procédure QHSE`, `Spécification matériau`, `Clause contractuelle`,
`Note de chantier`, `Norme`, `Rapport`. Chaque passage porte `id`, `titre`, `docName`, `page`, `date`,
`content`, et optionnellement `projectId` (`p1`…`p5`). `ragStats()` calcule nombre de passages,
documents distincts, mots, répartition par catégorie, types de sources et projets.

#### 5.2 Pipeline lexical

1. `normalizeText()` : minuscules, NFD, retrait des diacritiques, remplacement des non-alphanumériques
   par des espaces.
2. `tokenize()` : tokens de longueur > 1.
3. `queryTerms()` : retrait d'une liste de ~60 mots vides (français/anglais), déduplication ; repli sur
   les tokens bruts si aucun terme significatif.
4. Index construit une fois au chargement du module : pour chaque passage,
   `haystack = titre + titre + contenu` (le titre est volontairement pondéré 2×), `tf` par terme,
   texte normalisé.
5. `idf(term) = log(1 + (N - df + 0.5) / (df + 0.5))` (lissage Robertson–Sparck Jones).
6. Score brut d'un passage :

```text
tfidfSum   = Σ (1 + log(tf(terme))) × idf(terme)
coverage   = termesTrouves / termesDeLaRequête
phraseBoost = 3 si la requête normalisée apparaît exactement dans le passage et contient > 1 terme
freshness  = 0.5 ^ (âgeEnJours / 730)      // demi-vie 2 ans
score      = 6 × coverage + tfidfSum + phraseBoost + 1.5 × freshness
```

7. `ragSearch()` : filtres optionnels (`categories`, `sourceTypes`, `projectIds`, `from`, `to`), `topK`
   borné entre 1 et 10 (défaut 5), tri par score décroissant puis date décroissante, `relevance =
   round(score / maxScore × 100)/100`, `excerpt` = meilleure fenêtre de 2 phrases (320 caractères max).
   Retourne aussi `terms`, `corpusSize`, `indexedSize`, `filteredOut`, `tookMs`, `maxRaw`.

`searchKnowledge()` dans `ai.mock-service.ts` ajoute 600 ms de latence, appelle `ragSearch` puis
`synthesizeAnswer`, et retourne `meta.engine = "scoring lexical local (TF-IDF + couverture + fraîcheur)"`.
L'historique par utilisateur est persisté (requête, nombre de résultats, meilleur score, 3 meilleurs
passages, filtres, date) et plafonné à 40 entrées.

#### 5.3 Synthèse de la réponse

`synthesizeAnswer()` est **extractive** : aucune génération. Elle assemble les excerpts des 3 premiers
résultats avec des marqueurs `[1]`, `[2]`, `[3]`, puis une section « Éléments transverses » :

- termes communs à toutes les sources retenues ;
- couverture globale `union(termesTroués) / termesRequête × 100` ;
- fraîcheur (date la plus ancienne et la plus récente) ;
- alerte si couverture < 60 %.

Si aucun passage ne correspond, la réponse indique les termes cherchés, la taille de la base
interrogée et des pistes de reformulation.

#### 5.4 Écran `RAG.tsx` : moteur non branché

Point important : **la page `Document Intelligence (RAG)` n'appelle pas le moteur ci-dessus**. Elle
n'utilise ni `aiMockService.searchKnowledge()`, ni `ragSearch()`, ni `synthesizeAnswer()`, ni
`ragStats()`/`ragPassages()` ou l'historique `rag_history`. Son comportement est :

1. afficher la bibliothèque de documents et faire évoluer les statuts avec les timers décrits plus bas ;
2. attendre 800 ms lors d'une recherche ;
3. filtrer 3 résultats **codés en dur** (`MOCK_SEARCH_RESULTS`) sur `excerpt`/`title` ;
4. renvoyer les 3 résultats si un terme correspond, sinon les 2 premiers par défaut ;
5. afficher des scores de pertinence statiques `0,94`, `0,87`, `0,81`.

Le moteur lexical réel est donc une API de démonstration exposée par le service mais non consommée
par l'interface actuelle.

#### 5.5 Documents et pipeline d'indexation simulé

`MOCK_RAG_DOCUMENTS` contient 10 documents (PDF/DOCX) avec statuts `INDEXED`, `PROCESSING` ou `FAILED`
(avec message d'erreur). `uploadDocument()` crée un document `UPLOADED` puis enchaîne, via `setTimeout`
: `PROCESSING` (2 s), `CHUNKING` (5 s), `EMBEDDING` (8 s), `INDEXED` (12 s) avec `chunks` aléatoires
entre 20 et 119 et `tokens` entre 5 000 et 44 999. Aucun fichier n'est réellement lu ni vectorisé.

---

### 6. Vision par ordinateur

`analyzeImage()` (1 200 ms) n'inspecte pas le fichier : elle choisit un jeu de détections selon
`analysisType`. Les boîtes `bbox` sont `[x, y, largeur, hauteur]` en pourcentage de la scène SVG.

| Type | Détections scriptées |
| --- | --- |
| `ppe` | Casque de sécurité 0,92 ; Gilet haute visibilité 0,88 ; Chaussures de sécurité 0,85 ; **Sans casque détecté** 0,79 |
| `site_safety` | Zone de travail délimitée 0,90 ; Signalétique 0,93 ; Zone de levage active 0,81 |
| `progress` | Structure béton 0,95 ; Coffrage en place 0,87 ; Avancement estimé 45 % 0,75 (sans bbox) |
| `defect` | Fissure surfacique 0,86 ; Zone de délaminage 0,72 ; Surface analysée 0,98 (sans bbox) |

- Statut `completed` avec probabilité 88 % (`Math.random() > 0,12`), sinon `failed` ; score de
  sécurité aléatoire entre 70 et 99 si succès, 0 sinon.
- Notes explicites : « détections simulées … aucune inférence réelle sur le fichier image ».
- `reanalyze()` (900 ms) repasse une analyse en `completed`, conserve ou tire un score, et injecte deux
  détections génériques si la liste était vide.
- `MOCK_CV_ANALYSES` fournit 8 analyses de démonstration (`demo://scene/...`) couvrant EPI, grue,
  avancement, dalle non conforme, maçonnerie, coffrage, une analyse en attente et une en échec.

Côté écran, une image téléversée est redimensionnée à 480 pixels sur le grand côté et réencodée en
JPEG (qualité 0,65) avant affichage ; les scènes `demo://scene/...` sont générées en SVG. Les boîtes
sont superposées en pourcentage. L'UI marque comme « à risque » les détections dont le libellé contient
un des mots : `sans`, `absence`, `risque`, `non conforme`, `anomalie`, `fissure`, `délaminage`,
`encombr`, `obstruct`, `défaut`, `danger`, `expos`.

#### Relecture humaine et incident

- `setDetectionReview()` enregistre `accepted`/`rejected` par `(analysisId, detectionIndex)` avec
  auteur, date et note facultative ; une revue existante conserve son `incidentId`/`incidentReference`.
- `createIncidentFromDetection()` (600 ms) crée un **vrai incident** via `incidentsMockService.create`
  après validation humaine : référence `INC-<année>-<total+1 pad 4>`, catégorie `safety`, statut `open`,
  sévérité choisie par l'utilisateur, description incluant la confiance de la détection, et une action
  corrective à 3 jours. La revue est mise à jour avec le rattachement à l'incident.

---

### 7. Exécution d'outils (`ToolCalling`)

`src/constants/ai-tools.ts` définit une registry de **10 outils**, chacun avec `name`, `label`,
`description`, `icône`, `risk` (`read`/`write`), `catégorie`, champs de formulaire typés
(`text`/`number`/`select`/`boolean`) et une fonction `run(params) -> ToolRunResult` :
`{ summary, rowCount, columns, rows, highlights }`. Tous les outils sont enveloppés par
`toGuardedTool` : une exception devient un résultat vide avec message d'erreur explicite. Les champs
sont tolérants aux valeurs manquantes (`text`, `optional`, `num`, `flag`).

| Outil | Catégorie | Risque | Comportement |
| --- | --- | --- | --- |
| `search_projects` | Chantiers | lecture | Filtre texte/statut/client, jointure clients, KPI à risque/retard/avancement moyen |
| `get_project_status` | Chantiers | lecture | Synthèse client, dates, avancement réel vs théorique, tâches, incidents, score IA, indicateurs financiers optionnels |
| `check_material_stock` | Stock | lecture | Matériaux par recherche/catégorie/entrepôt, niveaux `Rupture`, `Critique`, `Faible`, `Correct`, valeur immobilisée |
| `list_open_incidents` | QHSE | lecture | Incidents `open`/`investigating`, gravité, blessures, dommages estimés |
| `project_delay_risk` | Planning | lecture | Écart ≥ seuil (défaut 5 pts), score IA ≥ seuil, tâches en retard, budget exposé |
| `list_tasks_by_status` | Planning | lecture | Tâches filtrées par statut (défaut `IN_PROGRESS`), chantier, priorité ; détection des retards |
| `purchase_order_summary` | Achats | lecture | Agrégation par statut/fournisseur/chantier, montants, en attente, livrées, annulées |
| `budget_consumption` | Analytique | lecture | `spent/budget` vs avancement, alertes si écart > 10 pts ou ≥ 100 %, reste disponible |
| `warehouse_occupancy` | Stock | lecture | Taux `usage/capacity`, états `Saturé` (≥ 90 %), `Élevé` (≥ 75 %), `Normal`, matériaux stockés |
| `generate_risk_report` | Analytique | **écriture** | Rapport horodaté planning/stock/QHSE/budget, niveau global, notification simulée ; `write` car il modélise une action de production |

Catégories affichées : `Chantiers`, `Stock`, `Planning`, `QHSE`, `Achats`, `Analytique`. `getTool(name)` permet de récupérer un outil par son nom. Aucun de ces outils n'appelle le backend.

L'historique est géré par `src/services/mock/tool-calling.mock-service.ts` : clé `ai_tool_calls`,
maximum 200 enregistrements, 11 exemples initiaux, recherche texte, statistiques (taux de réussite,
durée moyenne hors durées nulles, top 3 des outils les plus appelés). La page vérifie aussi les
permissions frontend `ai.read`/`ai.use` et demande une confirmation pour l'outil `generate_risk_report`
seul classé `write`.

---

### 8. Fonctionnalités « AI-like » supplémentaires

Ces écrans portent parfois un vocabulaire IA mais reposent sur des règles déterministes simples.

| Fonctionnalité | Emplacement | Logique exacte |
| --- | --- | --- |
| Cartes IA du dashboard | `pages/Dashboard.tsx` | `MOCK_PREDICTIONS.slice(0, 3)`, données statiques |
| Recommandation fournisseurs | `pages/suppliers/Suppliers.tsx`, `suppliers.mock-service.ts` | Poids par défaut coût 40 / délai 30 / qualité 30 ; `costScore` et `delayScore` normalisés « plus bas = meilleur » sur `[min,max]`, `qualityScore = (qualityScore + conformité)/2`, score pondéré ; l'UI précise « aucun appel IA réel » |
| Comparatif achats | `pages/procurement/Procurement.tsx` | Commandes non annulées regroupées par fournisseur, coût cumulé trié croissant, barres normalisées par le coût maximal |
| Seuils de stock | `Materials.tsx`, `MaterialsEnhanced.tsx` | `0 → Rupture`, `≤ minimum → Critique`, `≤ 1,2 × minimum → Faible`, sinon `Normal` ; `daysLeft = stock / (minimum/7)` |
| Anomalies matériaux | `AnomaliesTab` | `stock > maximum`, `reserved > stock` ou entrée `MOCK_FLOW_LOG` de type `ANOMALY` |
| Prévisions matériaux | `ForecastTab` | Séries synthétiques Jan–Jun basées sur `Math.sin` ; « AI Stock Predictions » = 6 premiers matériaux hors statut `ok` |
| Smart Score | `SmartScoreTab` | Scores statiques `MOCK_SMART_SCORES` ; radar `Stock = 100 - wasteRate×5`, `Rotation = stockRotation×16` |
| « ML Training (TensorFlow.js) / Modèle LSTM » | `MaterialsEnhanced.tsx` | Aucun TensorFlow.js : `predicted = lastStock - avgRate×24`, alerte si `≤ minimum`, bouton de repli à 2,8 unités/jour, badge `DÉMO` |
| Quantité recommandée | `Materials.tsx` et `components/NewOrderDialog.tsx` | Formules proches mais non identiques : `Materials` borne basse `minimum/2`, `NewOrderDialog` borne basse `minimum`; toutes deux visent `max(minimum×2, maximum×0,5)` |
| Proximité fournisseur | `SupplierProximitySelector.tsx` | Haversine (R = 6 371 km), temps estimé à 80 km/h, fournisseurs blacklistés exclus, tri par distance |
| Suivi de livraison | `DeliveryTrackingView.tsx` | 80 étapes toutes les 400 ms, messages automatiques à 25 % et 50 %, réponse fournisseur différée de 1,5 à 3 s |
| Réponse manager | `notifications.mock-service.ts` | `scheduleManagerReply()` avec texte fixe |
| Palette de commandes | `CommandPalette.tsx` | Recherche locale `localStorage`, 2 caractères minimum, debounce 250 ms, `pageSize: 4` sur 6 services ; action « Interroger l'IA » = lien vers `/ai-copilot` |
| Arguments marketing | `pages/Index.tsx` | « 94 % de précision », « 47 % d'incidents en moins » : textes commerciaux sans modèle correspondant |

---

### 9. Limites de la partie IA

- Aucun entraînement, aucune inférence, aucun LLM, aucun embedding réel : tout est calculé en JavaScript
  dans le navigateur à partir de données de démonstration.
- Les réponses du copilot sont des **templates** sélectionnés par mots-clés, pas du texte généré.
- Le RAG est un moteur lexical : il ne comprend pas les synonymes sémantiques et dépend du vocabulaire
  des 26 passages.
- La vision n'analyse pas les pixels ; les `bbox` et scores sont des constantes, avec une part de hasard
  pour le statut/score et la taille des chunks.
- Les effets « métier » (tâche préventive, incident) restent dans `localStorage` et disparaissent lors
  du `resetAllDemoData()` ou d'un changement de navigateur.
- Le backend ne proposant aucun endpoint IA, un branchement futur devra remplacer ces services mock par
  de véritables appels d'inférence côté serveur.

---

## Partie V — Points de raccordement futurs avec NestJS et comptes de démonstration

### 1. Séparation déjà en place

- `src/services/mock/` contient **tous** les accès aux données de démonstration. Les pages n'écrivent
  jamais directement dans `localStorage` ; elles passent par ces services asynchrones.
- `src/services/mock/storage.service.ts` est le seul helper de persistance (préfixe `smartsite_`,
  validation de forme et journalisation des erreurs de quota).
- `src/services/mock/auth.mock-service.ts` implante l'interface `AuthProvider`
  (`login`, `loginAsRole`, `register`, `changePassword`, `startSession`, `getSession`, `logout`).
  Un futur provider HTTP implantera la même interface ; `auth-store.ts` ne changera pas.
- `src/types/index.ts` est le contrat de données partagé (entités, statuts, permissions). Il constitue
  la frontière de mapping avec les DTO NestJS.
- `App.tsx` et `constants/permission-catalog.ts` lisent les droits effectifs calculés par
  `permissions.mock-service.ts` : le backend devra renvoyer la même liste de clés (54 permissions).

### 2. Ordre de branchement recommandé

1. Remplacer `authMockService` par un client JWT (access + refresh) derrière `AuthProvider`.
2. Remplacer chaque `*MockService` par un adaptateur HTTP respectant la même signature async
   (`list/getById/create/update/delete`) ; garder les mocks pour les tests.
3. Remplacer les événements `auditMockService.logSync` par un intercepteur d'audit serveur.
4. Remplacer `notificationsMockService.push/pushForRoles` par un flux WebSocket/SSE.
5. Remplacer `rag.mock.ts` et les moteurs de prédiction par des endpoints d'inférence, derrière
   les fonctions façade déjà utilisées par les pages.
6. Conserver le RBAC frontend comme protection d'interface ; la sécurité réelle reste côté serveur.

### 3. Comptes de démonstration

Sésame partagé **uniquement pour les comptes pré-alimentés** : `Demo@2026`.
Les comptes créés via `/register` ont un mot de passe propre, stocké sous forme d'empreinte sel + SHA-256
dans `smartsite_credentials` ; le sésame partagé n'est pas accepté pour eux.

| Rôle | Email | Parcours à vérifier |
| --- | --- | --- |
| SUPER_ADMIN | `admin@smartsite.tn` | Administration, utilisateurs, permissions, journal d'audit |
| DIRECTOR | `director@smartsite.tn` | Dashboard global, reporting |
| PROJECT_MANAGER | `project.manager@smartsite.tn` | Projets, planning, budgets, avancement |
| SITE_MANAGER | `site.manager@smartsite.tn` | Demandes matériaux, réservations, consommation, incidents |
| PROCUREMENT_MANAGER | `procurement@smartsite.tn` | Commandes, fournisseurs, livraisons partielles |
| QHSE_MANAGER | `qhse@smartsite.tn` | Incidents, actions correctives, risques |
| CLIENT | `client@smartsite.tn` | Portail `/client/overview`, isolation des projets `cl1` |

Le bouton « Réinitialiser les données de démonstration » (Paramètres) restaure toutes les collections
et conserve uniquement la session courante ainsi que les préférences d'interface (langue/thème).
