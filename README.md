# SmartSite AI — Documentation technique

> Plateforme web de pilotage d'entreprise BTP (chantiers, équipes, stocks, achats, QHSE, reporting) augmentée de modules d'aide à la décision par IA **simulée déterministe**.
> Ce document présente l'architecture, les modules développés, la sécurité, le modèle de données et les choix techniques du projet.

---

## Sommaire

- [Aperçu](#aperçu)
- [1. Présentation du projet](#1-présentation-du-projet)
- [2. Architecture globale](#2-architecture-globale)
- [3. Stack technique](#3-stack-technique)
- [4. Structure du dépôt](#4-structure-du-dépôt)
- [5. Modules fonctionnels](#5-modules-fonctionnels)
- [6. Gestion des rôles et permissions (RBAC)](#6-gestion-des-rôles-et-permissions-rbac)
- [7. Sécurité et authentification](#7-sécurité-et-authentification)
- [8. Modules IA (simulation déterministe)](#8-modules-ia-simulation-déterministe)
- [9. Modèle de données et API](#9-modèle-de-données-et-api)
- [10. Qualité, tests et CI](#10-qualité-tests-et-ci)
- [11. Lancement local](#11-lancement-local)
- [12. Résumé pour entretien](#12-résumé-pour-entretien)

---

## Aperçu

### Tableau de bord (KPI, graphiques, carte des chantiers)
![Dashboard SmartSite AI](docs/screenshots/dashboard.png)

### Gestion des projets
![Gestion des projets](docs/screenshots/projects.png)

### Gestion des matériaux et du stock
![Gestion des matériaux](docs/screenshots/materials.png)

### Achats et approvisionnement
![Achats et approvisionnement](docs/screenshots/procurement.png)

### Commande matériel (sélection fournisseur, distance et trajet sur carte)
![Commande matériel et carte trajet](docs/screenshots/procurement-order-map.png)

### Prédictions IA
![Prédictions IA](docs/screenshots/ai-predictions.png)

### Administration RBAC (rôles & permissions)
![Administration RBAC](docs/screenshots/permissions.png)

---

## 1. Présentation du projet

**SmartSite AI** est une application web de gestion et de suivi d'activités BTP. Elle centralise les opérations terrain et administratives dans une seule interface : pilotage des projets/chantiers, gestion des ressources humaines, suivi des matériaux et des achats, planification, remontée d'incidents QHSE, tableau de bord décisionnel et portail client.

Le projet a été conçu autour de trois objectifs techniques :

- **Centraliser le métier BTP** : un modèle de domaine cohérent (projet, client, employé, stock, demande matériau, commande, livraison, tâche, incident, notification, audit).
- **Sécuriser l'accès** : contrôle d'accès basé sur les rôles (RBAC) avec permissions granulaires, appliqué côté interface et côté API.
- **Aider à la décision** : modules IA intégrés (copilot, prédictions, vision, recherche documentaire RAG, tool calling) implémentés en mode **simulation déterministe** (règles explicables, sans dépendance à un service IA externe).

### Périmètre fonctionnel

| Domaine | Fonctionnalités |
|---|---|
| Pilotage | Projets/chantiers, budget, avancement, indicateurs, carte des sites |
| Référentiels | Clients, employés, équipes, fournisseurs, entrepôts |
| Stocks | Matériaux, mouvements de stock, réservations, alertes de seuil |
| Achats | Demandes matériaux, bons de commande, livraisons/réceptions |
| Exécution | Planning, tâches, dépendances, relevés d'avancement |
| QHSE | Incidents, actions correctives, suivi des statuts/sévérités |
| Gouvernance | Utilisateurs, rôles, permissions, dérogations, journal d'audit |
| Communication | Notifications, portail client dédié |
| IA | Copilot, prédictions, analyse d'image simulée, RAG lexical, appel d'outils |

---

## 2. Architecture globale

Le dépôt est organisé en **3 composants indépendants** qui partagent le même vocabulaire métier.

```mermaid
flowchart LR
    U[Utilisateur] --> FE[Frontend React SPA\nInterface métier + RBAC UI]

    FE -->|HTTP / JWT| BE[Backend NestJS\nAPI REST /api/v1]
    FE -.->|Intégration prévue| AIAPI[Service IA FastAPI\n/api/v1]

    BE --> DB[(MongoDB)]
    BE --> MAIL[Service email\nOTP / notifications]
    BE --> AUDIT[(Journal d'audit)]

    AIAPI --> ENG[Moteurs déterministes\nPrédictions / RAG lexical / Vision simulée]
```

### Rôle de chaque composant

| Composant | Dossier | Rôle |
|---|---|---|
| Frontend | `frontend/` | SPA React/TypeScript : écrans métier, dashboard, portail client, contrôle d'accès UI, consommation de l'API. |
| Backend | `backend/` | API REST NestJS + MongoDB : authentification, RBAC serveur, modules métier, audit, reporting, gestion des fichiers. |
| Service IA | `backend-fastapi/` | Micro-service Python/FastAPI exposant les moteurs IA simulés (prédictions, RAG, vision) via endpoints REST. |

### Principes de conception

- **Séparation des responsabilités** : UI / API métier / service IA.
- **Contrat de données cohérent** : mêmes entités métier côté frontend, NestJS et FastAPI.
- **Architecture modulaire** : modules NestJS indépendants par domaine, composants frontend organisés par fonctionnalité.
- **Sécurité côté serveur** : le backend NestJS constitue la frontière d'autorisation réelle (JWT, rôles, permissions, portée des données).

---

## 3. Stack technique

| Couche | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, React Router 6, TanStack Query 5 |
| UI | Tailwind CSS 3, Radix UI / shadcn/ui, lucide-react, thèmes clair/sombre, support RTL |
| Visualisation | Recharts (graphiques), Leaflet / react-leaflet (cartes), Three.js / @react-three/fiber (scène 3D) |
| Formulaires & validation | React Hook Form, Zod |
| État frontend | Zustand (stores : session, permissions, préférences UI) |
| Backend | NestJS 12, TypeScript (ESM), Node.js 22+ |
| Base de données | MongoDB 7, Mongoose 9 |
| Sécurité backend | Passport JWT, Argon2id, OTP email, reCAPTCHA v3, Helmet, Throttler, validation DTO |
| Documentation API | Swagger / OpenAPI (`/api/docs`) |
| Service IA | Python 3.11, FastAPI, Pydantic v2, Uvicorn |
| Tests | Vitest + Testing Library (frontend), Vitest + Supertest + mongodb-memory-server (backend), Pytest (FastAPI) |
| CI | GitHub Actions (jobs frontend, backend, FastAPI, gate de déploiement) |
| Conteneurisation | Docker multi-stage, Docker Compose (API + MongoDB) |

---

## 4. Structure du dépôt

```text
SmartSite/
├── frontend/                 # Application React (SPA)
│   ├── src/
│   │   ├── pages/            # Écrans métier (dashboard, projets, achats, IA, admin...)
│   │   ├── components/       # Composants UI réutilisables, layout, cartes, formulaires
│   │   ├── constants/        # Navigation, catalogue de permissions, registre d'outils IA
│   │   ├── services/         # Couche d'accès aux données / services métier
│   │   ├── stores/           # Zustand : auth, permissions, UI
│   │   ├── hooks/            # Hooks métier (permissions, commandes...)
│   │   ├── types/            # Modèle de domaine TypeScript
│   │   └── utils/            # Helpers (périmètre client, utilisateur courant, accès navigation)
│   └── package.json
├── backend/                  # API NestJS
│   ├── src/
│   │   ├── modules/          # Modules métier et sécurité
│   │   ├── common/           # Guards, decorators, DTO, filtres, intercepteurs, middleware
│   │   ├── config/           # Configuration applicative
│   │   ├── database/         # Connexion MongoDB
│   │   └── scripts/          # Scripts d'initialisation (admin / référence)
│   ├── test/                 # Tests e2e
│   └── package.json
├── backend-fastapi/          # Service IA simulé
│   ├── app/
│   │   ├── routers/          # health, predictions, rag, vision
│   │   ├── services/         # Moteurs déterministes
│   │   └── schemas.py        # Contrats Pydantic
│   ├── tests/
│   └── requirements.txt
├── docs/                     # Documents techniques internes
└── .github/workflows/ci.yml  # Pipeline CI
```

---

## 5. Modules fonctionnels

### 5.1 Tableau de bord & reporting

- **Dashboard** : KPI globaux (projets actifs, budget, incidents, stock, commandes, retards), graphiques d'avancement/budget, répartition des statuts, carte des chantiers géolocalisés, activité récente et alertes.
- **KPI contextualisés** : indicateurs adaptés aux permissions de l'utilisateur (tâches, audit, notifications).
- **Reporting** : agrégations métier, filtres, export CSV contrôlé par permission.
- **Backend reporting** : agrégations MongoDB pour dashboard par rôle, avancement, tendance incidents, consommation budgétaire, alertes stock, répartition des statuts.

### 5.2 Gestion des projets / chantiers

- Création, consultation, modification et suivi des projets.
- Fiche projet : informations générales, budget, progression, risque, localisation GPS, équipe, statut.
- Vue liste/carte des chantiers.
- Suivi d'avancement (progress updates) et indicateurs d'exécution.

### 5.3 Gestion des clients

- Référentiel clients (création, fiche, mise à jour).
- Association client ↔ projets.
- **Portail client** dédié (`/client/*`) : vue d'ensemble, avancement, jalons, rapports, documents, messagerie, profil.
- Isolation des données : un client ne voit que son périmètre.

### 5.4 Gestion des employés et équipes

- Gestion des employés (profil, rôle, compétences/certifications, statut).
- Gestion des équipes et affectations aux projets.
- Contrôle des accès aux écrans selon les permissions.

### 5.5 Gestion des matériaux, stocks et entrepôts

- Catalogue matériaux et suivi des quantités.
- Gestion des entrepôts et localisation.
- Mouvements de stock : entrée, sortie, transfert, réservation, libération, ajustement, retour, dommage.
- Alertes de stock faible / seuil minimum.
- Vue inventaire avec visualisation des entrepôts.

### 5.6 Gestion des achats (procurement)

Workflow complet de la chaîne d'achat :

```mermaid
flowchart LR
    D[Demande matériau\nDRAFT] --> S[SUBMITTED]
    S --> A[APPROVED / REJECTED]
    A --> P[Commande fournisseur\nPO]
    P --> L[Livraison / Réception]
    L --> Q[Contrôle qualité]
    Q --> ST[Mise à jour stock]
    ST --> AL[Allocation / Consommation]
    AL --> C[CLOSED]
    S --> X[CANCELLED]
```

- **Demandes matériaux** : création, soumission, approbation/rejet, historique de statut.
- **Bons de commande** : création depuis un besoin validé, suivi fournisseur/montant/statut.
- **Livraisons** : réception partielle ou complète, contrôle de conformité, impact sur le stock.
- **Fournisseurs** : référentiel, fiche, sélection selon le contexte chantier.

### 5.7 Planning et tâches

- Gestion des tâches par projet.
- Statuts, priorité, responsable, échéance.
- Dépendances entre tâches et détection de conflits.
- Vue planning pour le suivi opérationnel.

### 5.8 Incidents QHSE

- Déclaration et suivi des incidents (type, sévérité, statut, localisation).
- Actions correctives et traçabilité.
- Filtrage par projet/statut/sévérité.
- Indicateurs QHSE dans le dashboard/reporting.

### 5.9 Notifications

- Notifications métier liées aux événements (stock, achats, tâches, incidents, etc.).
- Consultation et suivi de lecture.
- Ciblage par utilisateur/périmètre.

### 5.10 Journal d'audit

- Traçabilité des actions sensibles (création, modification, suppression, changements de permissions).
- Consultation filtrable des événements d'audit.
- Côté backend : audit en écriture applicative, non modifiable via l'API.

### 5.11 Administration

- **Gestion des utilisateurs** : création, activation/désactivation, attribution de rôle.
- **Gestion des rôles/permissions** : matrice RBAC, dérogations par utilisateur.
- **Paramètres** : préférences utilisateur/application.
- **Fichiers** : gestion des ressources/documents associés au contexte métier.

---

## 6. Gestion des rôles et permissions (RBAC)

Le projet implémente un RBAC à deux niveaux : **UI** (expérience et contrôle d'accès visuel) et **API** (autorisation réelle).

### Rôles

| Rôle | Périmètre principal |
|---|---|
| `SUPER_ADMIN` | Administration complète, gestion de la matrice de permissions |
| `DIRECTOR` | Vision globale, audit, reporting, lecture transverse |
| `PROJECT_MANAGER` | Projets, planning, achats, clients |
| `SITE_MANAGER` | Exécution chantier, tâches, stock, incidents, avancement |
| `PROCUREMENT_MANAGER` | Fournisseurs, demandes matériaux, commandes, livraisons |
| `QHSE_MANAGER` | Incidents, qualité/sécurité, documents, vision IA |
| `CLIENT` | Portail client uniquement (accès limité à ses projets) |

### Modèle de permissions

- Catalogue de **54 permissions** regroupées par domaine métier (projets, matériaux, commandes, incidents, audit, IA, etc.).
- Matrice **rôle → permissions** administrable.
- **Dérogations utilisateur** : droits accordés (`granted`) / retirés (`revoked`).
- Calcul effectif :

```text
Permissions effectives = (permissions du rôle ∪ granted) − revoked
```

- Le rôle `SUPER_ADMIN` conserve les droits critiques de gouvernance.

### Application côté frontend

- Sidebar filtrée selon les permissions effectives.
- Routes protégées par rôle et/ou permission.
- Actions sensibles masquées ou désactivées via garde de permission.
- Vue administration pour piloter la matrice et visualiser l'impact sur la navigation.

### Application côté backend

- Guards NestJS : JWT + rôle + permission.
- Décorateurs d'accès (`@Public`, `@Roles`, `@Permissions`, `@CurrentUser`).
- Contrôle de portée des données (anti-IDOR) : un utilisateur client n'accède qu'aux ressources de son périmètre.
- Journalisation des opérations sensibles.

```mermaid
flowchart TD
    R[Requête API] --> J[JwtAuthGuard]
    J -->|Token valide| ROLE[RolesGuard]
    J -->|Absent/invalide| E401[401 Unauthorized]
    ROLE --> PERM[PermissionsGuard]
    ROLE -->|Rôle non autorisé| E403[403 Forbidden]
    PERM --> SCOPE[Filtrage périmètre métier]
    PERM -->|Permission manquante| E403B[403 Forbidden]
    SCOPE --> C[Contrôleur / Service]
    C --> DB[(MongoDB)]
```

---

## 7. Sécurité et authentification

La sécurité applicative est portée par le backend NestJS.

### Authentification

- Connexion par email/mot de passe avec **OTP email obligatoire** (2FA).
- Access token JWT courte durée.
- Refresh token rotatif, stocké en cookie HttpOnly.
- Sessions révocables (déconnexion, révocation de session).
- Flux mot de passe oublié / réinitialisation par challenge OTP.

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant FE as Frontend
    participant API as API NestJS
    participant M as Service email

    U->>FE: Email + mot de passe
    FE->>API: POST /auth/login
    API->>M: Envoi OTP
    API-->>FE: challengeId + otpRequired
    U->>FE: Saisie OTP
    FE->>API: POST /auth/verify-login-otp
    API-->>FE: access token + cookie refresh HttpOnly
    FE->>API: Requêtes protégées (Bearer JWT)
```

### Mesures de protection

- **Mots de passe** : hachage Argon2id.
- **OTP** : code temporaire, durée limitée, usage unique, hashé côté serveur.
- **Anti-abus** : limitation de débit, verrouillage après échecs, suivi par IP.
- **Protection API** : Helmet, CORS allowlist, validation DTO stricte (`whitelist`, rejet des champs inconnus), sanitization, Request ID.
- **Contrôle d'accès** : RBAC serveur + dérogations + filtrage de portée.
- **Traçabilité** : journal d'audit des actions sensibles.
- **Fichiers** : contrôle du type/taille, noms sécurisés, protection contre les chemins malveillants.

---

## 8. Modules IA (simulation déterministe)

Les fonctionnalités IA sont implémentées comme des **moteurs déterministes explicables**. Elles ne font appel à aucun LLM, aucun service d'IA externe, aucun embedding et aucun modèle de vision entraîné.

### Vue d'ensemble

```mermaid
flowchart TB
    DATA[Données métier\projets, stocks, incidents, planning] --> P[Prédictions]
    DATA --> C[Copilot]
    DOCS[Base documentaire locale] --> RAG[RAG lexical]
    IMG[Image / contexte chantier] --> VIS[Vision simulée]
    C --> TOOLS[Tool Calling]
    TOOLS --> SVC[Services métier]
    P --> UI[Dashboard / écran Prédictions]
    RAG --> UI2[Écran RAG]
    VIS --> UI3[Écran Vision]
    C --> UI4[Écran Copilot]
```

### 8.1 Copilot

- Assistant conversationnel orienté métier (projets, stocks, achats, incidents).
- Génère des réponses à partir des données disponibles et de règles de traitement.
- Propose des actions/outils selon l'intention détectée.

### 8.2 Prédictions

- Calcul d'indicateurs de risque (retard, dépassement budget, tension stock, alertes QHSE).
- Résultats recalculés à partir des données métier.
- Affichage des prédictions sur le dashboard et l'écran dédié avec niveau de confiance.

### 8.3 RAG documentaire (lexical)

- Recherche documentaire par scoring lexical (tokenisation, pondération, similarité).
- Corpus documentaire indexé et interrogé via une interface dédiée.
- Réponses sourcées à partir des extraits les plus pertinents.
- Le service FastAPI expose la même logique via API (`/api/v1/rag/query`, indexation, reset).

### 8.4 Vision simulée

- Analyse d'image basée sur des règles/scénarios de détection (EPI, zone de risque, situation chantier).
- Retour structuré (type, sévérité, confiance, recommandation).
- Comportement reproductible, adapté à la validation fonctionnelle et aux tests.

### 8.5 Tool Calling

- Registre d'outils IA exposant des actions de lecture et d'écriture contrôlées.
- Les actions d'écriture passent par une confirmation avant exécution.
- Permet de relier l'assistant aux services métier (consultation, création/mise à jour ciblée selon le registre).

---

## 9. Modèle de données et API

### 9.1 Entités principales

| Domaine | Entités |
|---|---|
| Identité & accès | User, Role, Permission, UserPermissionOverride, RefreshToken, OtpChallenge, LoginAttempt |
| Organisation | Client, Employee, Team, Supplier, Warehouse |
| Projets | Project, Task, ProgressUpdate |
| Stocks & achats | Material, Inventory, StockMovement, MaterialRequest, PurchaseOrder, Delivery |
| QHSE | Incident |
| Système | Notification, AuditLog, File, PlatformSetting, UserPreference |

### 9.2 Conventions backend

- API versionnée : préfixe `/api/v1`.
- DTO validés côté entrée.
- Réponses JSON cohérentes (données + métadonnées de pagination pour les listes).
- Pagination : `page`, `limit/pageSize`, recherche, tri.
- Identifiants exposés sous forme de chaînes.
- Suppression logique pour les ressources métier.
- Mouvements de stock et audit conservés comme traces non supprimables via flux standard.

### 9.3 Domaines API exposés

| Domaine API | Modules backend |
|---|---|
| Authentification | `auth`, `users`, `roles`, `permissions` |
| Référentiels | `clients`, `employees`, `teams`, `suppliers`, `warehouses` |
| Projets & exécution | `projects`, `tasks`, `progress` |
| Stocks & achats | `materials`, `inventory`, `stock-movements`, `material-requests`, `purchase-orders`, `deliveries` |
| QHSE & suivi | `incidents`, `notifications`, `audit`, `reports`, `files` |
| Configuration | `settings`, `health`, `mail` |

### 9.4 Documentation API

Le backend expose une documentation Swagger/OpenAPI (route `/api/docs`) permettant d'explorer les endpoints, les schémas DTO et les réponses.

---

## 10. Qualité, tests et CI

### Tests

| Composant | Couverture principale | Commande |
|---|---|---|
| Frontend | Permissions, navigation RBAC, rendu des écrans, workflows métier, achats/planning/incidents, IA/reporting | `cd frontend && npm test` |
| Backend | Services unitaires, règles métier critiques, e2e auth/RBAC/métier | `cd backend && npm test` |
| Backend (couverture) | Rapport de couverture Vitest | `cd backend && npm run test:cov` |
| FastAPI | Moteurs IA (prédictions, RAG, vision), endpoints, sécurité/quota/erreurs | `cd backend-fastapi && python -m pytest -q` |

### Vérifications complémentaires

```bash
# Frontend
cd frontend
npx tsc --noEmit -p tsconfig.app.json
npm run lint
npm run build

# Backend
cd ../backend
npm run lint
npm run build
```

### CI GitHub Actions

La pipeline CI exécute des jobs séparés pour :

- **Frontend** : type-check, tests, lint, build.
- **Backend** : lint, build, tests unitaires, e2e, contrôles sécurité, build Docker.
- **FastAPI** : installation des dépendances et tests Pytest.
- **Deploy gate** : validation finale des jobs requis.

---

## 11. Lancement local

### Prérequis

- Node.js 22+
- npm 10+
- Python 3.11+ (pour le service IA)
- MongoDB (pour l'API NestJS)

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Application disponible sur `http://localhost:8080`.

### Backend NestJS

```bash
cd backend
npm install
npm run start:dev
```

API disponible sur `http://localhost:3000/api/v1` (Swagger : `/api/docs`).

Initialisation d'un compte administrateur :

```bash
npm run bootstrap:admin
```

### Service IA FastAPI

```bash
cd backend-fastapi
python -m venv .venv
# Windows : .venv\Scripts\activate
# Linux/macOS : source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```

Service disponible sur `http://localhost:8001/api/v1`.

### Docker (backend + MongoDB)

```bash
cd backend
docker compose up -d
```

---

## 12. Résumé pour entretien

### Pitch court

> SmartSite AI est une plateforme web BTP structurée en trois couches : un frontend React pour les workflows métier, un backend NestJS/MongoDB pour l'API sécurisée, et un service FastAPI pour des modules d'IA simulée. Le projet couvre la gestion des chantiers, des équipes, du stock, des achats, du planning, des incidents QHSE, avec un RBAC granulaire et un portail client.

### Points techniques à mettre en avant

- **Architecture modulaire** : séparation frontend / backend métier / service IA, contrats de données cohérents.
- **RBAC complet** : 7 rôles, 54 permissions, dérogations par utilisateur, guards côté API, contrôle d'accès côté UI.
- **Sécurité backend** : JWT access/refresh, OTP 2FA, Argon2id, throttling, validation DTO, audit.
- **Workflow métier** : chaîne d'achat complète (demande → approbation → commande → livraison → stock), gestion des statuts et traçabilité.
- **Gestion de stock** : mouvements typés (entrée/sortie/transfert/réservation/ajustement), alertes seuil.
- **Data & dashboard** : KPI, graphiques, cartes Leaflet, reporting agrégé, exports contrôlés.
- **IA explicable** : prédictions, RAG lexical, vision simulée, copilot et tool calling sans dépendance à un modèle externe.
- **Qualité** : tests frontend/backend/FastAPI, CI GitHub Actions, documentation Swagger.

### Questions d'entretien anticipées

| Question | Réponse synthétique |
|---|---|
| Pourquoi une IA simulée ? | Pour produire un comportement déterministe, explicable et testable, sans coût ni dépendance à un service externe, tout en gardant une architecture prête à évoluer vers une IA réelle. |
| Comment la sécurité est gérée ? | Authentification JWT + refresh rotatif, OTP 2FA, RBAC permissions/rôles, filtrage par périmètre, validation stricte des entrées, audit des actions sensibles. |
| Comment le RBAC est appliqué ? | Matrice rôle-permissions + dérogations utilisateur. Côté UI : navigation/actions conditionnées. Côté API : guards JWT/rôle/permission et contrôle de portée des données. |
| Quel est le module le plus métier ? | Le workflow achats/stocks : demande matériau, validation, commande fournisseur, réception/livraison, mouvement de stock, traçabilité et impact sur les alertes. |
| Comment le projet est validé ? | Tests unitaires/e2e, type-check, lint, build, CI multi-jobs. Les règles sensibles (RBAC, auth, workflows) sont couvertes par des tests ciblés. |
