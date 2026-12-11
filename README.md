# SmartSite AI — Documentation Technique

> **SmartSite AI** est une plateforme web de pilotage d'entreprise BTP qui centralise la gestion des chantiers, des ressources, des achats, du planning, de la qualité/sécurité (QHSE) et du reporting, avec des modules d'aide à la décision basés sur une IA simulée déterministe.
>
> Ce document constitue la documentation technique de référence du projet (architecture, modules réalisés, sécurité, données, API, tests et déploiement).

---

## Table des matières

- [1. Contexte et objectifs](#1-contexte-et-objectifs)
- [2. Aperçu de l'application](#2-aperçu-de-lapplication)
- [3. Architecture globale](#3-architecture-globale)
- [4. Stack technique](#4-stack-technique)
- [5. Structure du projet](#5-structure-du-projet)
- [6. Modules et fonctionnalités réalisés](#6-modules-et-fonctionnalités-réalisés)
- [7. Gestion des rôles et permissions (RBAC)](#7-gestion-des-rôles-et-permissions-rbac)
- [8. Sécurité et authentification](#8-sécurité-et-authentification)
- [9. Modèle de données](#9-modèle-de-données)
- [10. API backend (conventions)](#10-api-backend-conventions)
- [11. Modules IA (simulation déterministe)](#11-modules-ia-simulation-déterministe)
- [12. Qualité, tests et CI/CD](#12-qualité-tests-et-cicd)
- [13. Installation et exécution](#13-installation-et-exécution)
- [14. Conclusion technique](#14-conclusion-technique)

---

## 1. Contexte et objectifs

### Contexte
Les entreprises BTP gèrent simultanément plusieurs chantiers, équipes, stocks, achats et contraintes QHSE. Les informations sont souvent dispersées, ce qui rend le suivi opérationnel et la prise de décision difficiles.

### Objectif du projet
Fournir une plateforme unique permettant de :
- centraliser les données métier (projets, clients, employés, matériaux, achats, incidents) ;
- assurer un suivi opérationnel en temps réel (tableau de bord, planning, avancement, alertes) ;
- sécuriser l'accès aux fonctionnalités selon le rôle de l'utilisateur (RBAC) ;
- tracer les actions sensibles (audit) ;
- assister la décision via des modules IA explicables (prédictions, copilot, RAG, vision, tool calling).

### Périmètre réalisé

| Domaine | Gestion réalisée |
|---|---|
| Projets / chantiers | Création, suivi, budget, progression, risque, géolocalisation, carte |
| Clients | Référentiel client, association aux projets, portail client dédié |
| Ressources humaines | Employés, équipes, affectations, compétences/certifications |
| Stocks & entrepôts | Matériaux, entrepôts, mouvements de stock, réservations, alertes seuil |
| Achats / procurement | Demandes matériaux, bons de commande, livraisons/réceptions, fournisseurs |
| Planning & tâches | Tâches, statuts, priorités, dépendances, suivi d'exécution |
| Avancement | Relevés d'avancement projet/chantier |
| QHSE | Incidents, sévérité, actions correctives, suivi |
| Notifications | Alertes métier et suivi de lecture |
| Audit | Journalisation des actions sensibles |
| Administration | Utilisateurs, rôles, permissions, dérogations, paramètres |
| IA | Copilot, prédictions, RAG lexical, vision simulée, tool calling |

---

## 2. Aperçu de l'application

### Vue générale
![SmartSite AI](docs/screenshots/smartsite.png)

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

## 3. Architecture globale

Le système est organisé en **3 composants** séparés, partageant le même modèle métier.

```mermaid
flowchart LR
    U[Utilisateur\nNavigateur] --> FE[Frontend\nReact + TypeScript\nSPA]

    FE -->|REST API / JWT| BE[Backend\nNestJS\nAPI /api/v1]
    FE -.->|Intégration prévue| AI[Service IA\nFastAPI\n/api/v1]

    BE --> DB[(MongoDB)]
    BE --> MAIL[Service Email\nOTP / notifications]
    BE --> AUD[(Audit Logs)]

    AI --> PRED[Moteur Prédictions]
    AI --> RAG[Moteur RAG lexical]
    AI --> VIS[Moteur Vision simulée]
```

### Rôle des composants

| Composant | Technologie | Responsabilité |
|---|---|---|
| Frontend | React 18, TypeScript, Vite | Interface utilisateur, navigation, formulaires, tableaux de bord, cartes, contrôle d'accès UI |
| Backend | NestJS 12, MongoDB, Mongoose | API REST, logique métier, authentification, RBAC, validation, audit, reporting |
| Service IA | FastAPI, Python, Pydantic | Endpoints IA simulée (prédictions, RAG, vision), contrats de données, validation |

### Diagramme des modules (vue logique)

```mermaid
flowchart TB
    subgraph Frontend[Frontend React]
      UI[Pages / Components]
      STORE[Stores Zustand\nAuth / Permissions / UI]
      SVC[Services d'accès API]
      UI --> STORE
      UI --> SVC
    end

    subgraph Backend[Backend NestJS]
      AUTH[Auth / Users / Roles / Permissions]
      CORE[Projects / Clients / Employees / Teams]
      OPS[Materials / Inventory / Warehouses / Stock Movements]
      PROC[Material Requests / Purchase Orders / Deliveries / Suppliers]
      EXEC[Tasks / Progress / Incidents / Notifications]
      REP[Reports / Audit / Files / Settings]
    end

    subgraph AIService[Service FastAPI]
      A1[/predictions]
      A2[/rag]
      A3[/vision]
    end

    SVC -->|HTTP JWT| AUTH
    SVC --> CORE
    SVC --> OPS
    SVC --> PROC
    SVC --> EXEC
    SVC --> REP
    SVC -.-> A1
    SVC -.-> A2
    SVC -.-> A3
```

---

## 4. Stack technique

| Couche | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, React Router 6, TanStack Query 5 |
| UI / Design | Tailwind CSS 3, Radix UI, shadcn/ui, Lucide Icons, thème clair/sombre, RTL |
| Graphiques & cartes | Recharts, Leaflet / React-Leaflet, Three.js / React Three Fiber |
| Formulaires | React Hook Form, Zod |
| État client | Zustand (auth, permissions, UI) |
| Backend | NestJS 12, TypeScript (ESM), Node.js 22+ |
| Base de données | MongoDB 7, Mongoose 9 |
| Sécurité | Passport JWT, Argon2id, OTP email, reCAPTCHA v3, Helmet, Throttler, class-validator |
| API Docs | Swagger / OpenAPI |
| Service IA | Python 3.11, FastAPI, Pydantic v2, Uvicorn |
| Tests | Vitest, Testing Library, Supertest, mongodb-memory-server, Pytest |
| CI/CD | GitHub Actions |
| Conteneurisation | Docker, Docker Compose |

---

## 5. Structure du projet

```text
SmartSite/
├── frontend/                         # Application web React
│   ├── src/
│   │   ├── pages/                    # Écrans métier
│   │   │   ├── Dashboard.tsx
│   │   │   ├── projects/             # Projets (liste, détail, formulaire)
│   │   │   ├── clients/              # Clients
│   │   │   ├── employees/            # Employés
│   │   │   ├── materials/            # Matériaux / stock
│   │   │   ├── procurement/          # Achats / commandes / livraisons
│   │   │   ├── planning/             # Planning / tâches
│   │   │   ├── progress/             # Avancement
│   │   │   ├── incidents/            # Incidents QHSE
│   │   │   ├── notifications/         # Notifications
│   │   │   ├── audit/                # Journal d'audit
│   │   │   ├── reports/              # Rapports
│   │   │   ├── users/                # Utilisateurs
│   │   │   ├── admin/                # Permissions / administration
│   │   │   ├── portal/               # Portail client
│   │   │   └── ai/                   # Copilot, prédictions, RAG, vision, tool calling
│   │   ├── components/               # Composants réutilisables (tables, formulaires, cartes, layout)
│   │   ├── services/                 # Couche d'accès API / services métier
│   │   ├── stores/                   # Zustand (auth, permissions, UI)
│   │   ├── constants/                # Navigation, catalogue permissions, registre outils IA
│   │   ├── types/                    # Types/entités TypeScript
│   │   └── utils/                    # Helpers (périmètre, accès, utilitaires)
│   └── package.json
│
├── backend/                          # API NestJS
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/                 # Authentification / OTP / sessions
│   │   │   ├── users/                # Utilisateurs
│   │   │   ├── roles/                # Rôles
│   │   │   ├── permissions/          # Permissions / dérogations
│   │   │   ├── projects/             # Projets
│   │   │   ├── clients/              # Clients
│   │   │   ├── employees/            # Employés
│   │   │   ├── teams/                # Équipes
│   │   │   ├── suppliers/            # Fournisseurs
│   │   │   ├── materials/            # Matériaux
│   │   │   ├── warehouses/           # Entrepôts
│   │   │   ├── inventory/            # Inventaire
│   │   │   ├── stock-movements/      # Mouvements de stock
│   │   │   ├── material-requests/    # Demandes matériaux
│   │   │   ├── purchase-orders/      # Bons de commande
│   │   │   ├── deliveries/           # Livraisons / réceptions
│   │   │   ├── tasks/                # Tâches / planning
│   │   │   ├── progress/             # Avancement
│   │   │   ├── incidents/            # Incidents QHSE
│   │   │   ├── notifications/        # Notifications
│   │   │   ├── audit/                # Journal d'audit
│   │   │   ├── reports/              # Reporting / dashboard
│   │   │   ├── files/                # Fichiers
│   │   │   ├── settings/             # Paramètres
│   │   │   ├── health/               # Health check
│   │   │   └── mail/                 # Service mail
│   │   ├── common/                   # Guards, decorators, DTO, filtres, middleware
│   │   ├── config/                   # Configuration
│   │   └── database/                 # Connexion MongoDB
│   └── test/                         # Tests e2e
│
├── backend-fastapi/                  # Service IA simulée
│   ├── app/
│   │   ├── routers/                  # health, predictions, rag, vision
│   │   ├── services/                 # logique de calcul déterministe
│   │   └── schemas.py                # contrats Pydantic
│   └── tests/
│
├── docs/                             # Documentation et captures
└── .github/workflows/ci.yml          # Pipeline CI
```

---

## 6. Modules et fonctionnalités réalisés

### 6.1 Tableau de bord & reporting

**Fonctionnalités :**
- KPI globaux : projets actifs, budget, incidents, stock, commandes, retards.
- KPI contextualisés selon les permissions (tâches, audit, notifications).
- Graphiques : avancement planifié/réel, répartition des statuts, suivi budgétaire.
- Carte des chantiers géolocalisés.
- Alertes et activités récentes.
- Exports / reporting avec contrôle d'accès.

**Valeur ajoutée :** vision centralisée et décisionnelle de l'activité BTP.

### 6.2 Gestion des projets / chantiers

**Fonctionnalités :**
- CRUD projet (création, consultation, modification).
- Attributs métier : code, client, budget, dépense, progression, statut, dates, risque.
- Localisation GPS du chantier et affichage sur carte.
- Association des équipes/employés et suivi de l'état d'avancement.
- Vue liste + vue carte.

### 6.3 Gestion des clients et portail client

**Fonctionnalités :**
- Gestion du référentiel client.
- Lien client ↔ projets.
- Portail client dédié (`/client/*`) avec accès limité : vue d'ensemble, avancement, jalons, rapports, documents, messagerie, profil.
- Filtrage des données par périmètre client.

**Valeur ajoutée :** transparence vis-à-vis du client avec séparation stricte des accès.

### 6.4 Gestion des employés et des équipes

**Fonctionnalités :**
- Gestion des employés (identité, poste, contact, compétences/certifications, statut).
- Gestion des équipes.
- Affectation aux projets/chantiers.
- Intégration avec le contrôle d'accès (rôle, permissions).

### 6.5 Gestion des matériaux, stocks et entrepôts

**Fonctionnalités :**
- Catalogue matériaux (références, catégories, unités, seuils).
- Gestion des entrepôts et localisation.
- Suivi des quantités disponibles / réservées.
- Mouvements de stock : entrée, sortie, transfert, réservation, libération, ajustement, retour, dommage.
- Alertes sur stock faible / seuil minimum.

```mermaid
flowchart LR
    IN[Entrée / Réception] --> STOCK[(Stock)]
    RET[Retour] --> STOCK
    STOCK --> OUT[Sortie / Consommation]
    STOCK --> RES[Réservation]
    RES --> REL[Libération]
    STOCK --> TR[Transfert entrepôt]
    STOCK --> ADJ[Ajustement / Dommage]
```

### 6.6 Gestion des achats (Procurement)

**Fonctionnalités :**
- Création et suivi des demandes matériaux.
- Approbation / rejet avec historique de statut.
- Création de bons de commande (fournisseur, projet, lignes, montants).
- Sélection fournisseur avec aide à la décision (proximité/distance par rapport au chantier, carte/trajet).
- Gestion des livraisons et réceptions (partielle/complète, conformité).
- Mise à jour du stock après réception.

```mermaid
flowchart LR
    D[Demande matériau\nDRAFT] --> S[SUBMITTED]
    S --> A[APPROVED]
    S --> R[REJECTED]
    A --> PO[Bon de commande]
    PO --> DL[Livraison / Réception]
    DL --> QC[Contrôle qualité]
    QC --> ST[Mise à jour stock]
    ST --> CL[CLOSED]
    S --> C[CANCELLED]
```

**Valeur ajoutée :** traçabilité complète du besoin terrain jusqu'à l'entrée en stock.

### 6.7 Planning et tâches

**Fonctionnalités :**
- Création et affectation des tâches.
- Priorité, statut, échéance, responsable.
- Dépendances entre tâches.
- Visualisation planning.
- Suivi de l'avancement opérationnel.

### 6.8 Suivi d'avancement

**Fonctionnalités :**
- Saisie des relevés d'avancement.
- Association au projet/tâche.
- Mise à jour des indicateurs de progression.
- Historique des mises à jour.

### 6.9 Incidents QHSE

**Fonctionnalités :**
- Déclaration d'incident (type, sévérité, localisation, description).
- Suivi du statut (ouvert, en cours, résolu, etc.).
- Actions correctives.
- Filtrage par projet/sévérité/statut.
- Indicateurs QHSE intégrés au reporting.

### 6.10 Notifications

**Fonctionnalités :**
- Génération de notifications liées aux événements métier.
- Ciblage par utilisateur/périmètre.
- Consultation et gestion de l'état de lecture.

### 6.11 Journal d'audit

**Fonctionnalités :**
- Traçabilité des actions sensibles (création/modification/suppression, permissions, opérations critiques).
- Consultation filtrée (utilisateur, action, entité, date).
- Journal côté backend non modifiable via API.

### 6.12 Administration

**Fonctionnalités :**
- Gestion des utilisateurs (création, activation, rôle).
- Gestion des rôles et permissions.
- Dérogations par utilisateur.
- Paramètres applicatifs/utilisateur.
- Gestion des fichiers/documents.

---

## 7. Gestion des rôles et permissions (RBAC)

Le contrôle d'accès est implémenté sur deux niveaux : **interface (UI)** et **API (backend)**.

### Rôles

| Rôle | Périmètre |
|---|---|
| `SUPER_ADMIN` | Administration complète de la plateforme |
| `DIRECTOR` | Vision globale, audit, reporting |
| `PROJECT_MANAGER` | Gestion projets, planning, achats, clients |
| `SITE_MANAGER` | Suivi chantier, tâches, stock, incidents, avancement |
| `PROCUREMENT_MANAGER` | Achats, fournisseurs, commandes, livraisons |
| `QHSE_MANAGER` | Incidents, qualité/sécurité, documents |
| `CLIENT` | Accès portail client uniquement (périmètre projet/client) |

### Modèle de permission

- **54 permissions** regroupées par domaine métier.
- Matrice **rôle → permissions** configurable.
- Dérogations utilisateur : `granted` / `revoked`.
- Calcul des droits effectifs :

```text
Droits effectifs = (permissions du rôle ∪ permissions accordées) − permissions révoquées
```

### Flux d'autorisation

```mermaid
flowchart TD
    REQ[Requête utilisateur] --> AUTH[JWT Auth Guard]
    AUTH -->|valide| ROLE[Role Guard]
    AUTH -->|invalide| U401[401 Non autorisé]
    ROLE -->|autorisé| PERM[Permission Guard]
    ROLE -->|refusé| U403[403 Accès refusé]
    PERM -->|permission OK| SCOPE[Contrôle de périmètre / données]
    PERM -->|permission manquante| U403B[403 Accès refusé]
    SCOPE --> CTRL[Contrôleur / Service]
    CTRL --> RES[Réponse API]
```

### Application concrète
- **Frontend** : menu filtré, routes protégées, actions sensibles conditionnées par permission.
- **Backend** : guards NestJS (`JWT`, `Roles`, `Permissions`), décorateurs d'accès, filtrage des données par périmètre.

---

## 8. Sécurité et authentification

### Authentification

- Connexion par email + mot de passe.
- Vérification OTP par email (2FA).
- Access token JWT à durée courte.
- Refresh token rotatif en cookie `HttpOnly`.
- Révocation de session / déconnexion.
- Réinitialisation de mot de passe par OTP.

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant FE as Frontend
    participant API as API NestJS
    participant DB as MongoDB
    participant MAIL as Service Email

    U->>FE: Saisie email + mot de passe
    FE->>API: POST /auth/login
    API->>DB: Vérification utilisateur + mot de passe (Argon2id)
    API->>MAIL: Envoi OTP
    API-->>FE: challengeId (OTP requis)
    U->>FE: Saisie OTP
    FE->>API: POST /auth/verify-login-otp
    API->>DB: Validation OTP + création session
    API-->>FE: Access Token + Refresh Cookie
    FE->>API: Requêtes protégées (Bearer JWT)
```

### Mesures de sécurité

| Mesure | Implémentation |
|---|---|
| Hash mot de passe | Argon2id |
| Authentification forte | OTP email obligatoire à la connexion |
| Gestion session | JWT access + refresh token rotatif |
| Protection brute force | Rate limiting / throttling / suivi tentatives |
| Contrôle d'accès | RBAC rôles + permissions + dérogations |
| Isolation des données | Filtrage par périmètre (ex. client) |
| Validation entrées | DTO + class-validator (`whitelist`, rejet champs inconnus) |
| Sécurité HTTP | Helmet, CORS, cookies sécurisés |
| Traçabilité | Audit log des actions sensibles |
| Fichiers | Contrôle type/taille/nom de fichier |

---

## 9. Modèle de données

### Vue simplifiée (ERD)

```mermaid
erDiagram
    USER ||--o{ USER_PERMISSION_OVERRIDE : has
    ROLE ||--o{ USER : assigns
    USER ||--o{ REFRESH_TOKEN : owns
    USER ||--o{ AUDIT_LOG : produces
    USER ||--o{ NOTIFICATION : receives

    CLIENT ||--o{ PROJECT : owns
    PROJECT ||--o{ TASK : contains
    PROJECT ||--o{ PROGRESS_UPDATE : tracks
    PROJECT ||--o{ INCIDENT : has
    PROJECT ||--o{ MATERIAL_REQUEST : requests

    EMPLOYEE ||--o{ TASK : assigned
    TEAM ||--o{ EMPLOYEE : groups
    PROJECT ||--o{ TEAM : involves

    SUPPLIER ||--o{ PURCHASE_ORDER : supplies
    MATERIAL_REQUEST ||--o{ PURCHASE_ORDER : generates
    PURCHASE_ORDER ||--o{ DELIVERY : delivers
    DELIVERY ||--o{ STOCK_MOVEMENT : updates
    MATERIAL ||--o{ STOCK_MOVEMENT : concerns
    WAREHOUSE ||--o{ STOCK_MOVEMENT : stores
    MATERIAL ||--o{ INVENTORY : stocked
```

### Entités principales

| Domaine | Entités |
|---|---|
| Identité / sécurité | `User`, `Role`, `Permission`, `UserPermissionOverride`, `RefreshToken`, `OtpChallenge`, `LoginAttempt` |
| Référentiels | `Client`, `Employee`, `Team`, `Supplier`, `Warehouse` |
| Gestion projet | `Project`, `Task`, `ProgressUpdate` |
| Stock / achats | `Material`, `Inventory`, `StockMovement`, `MaterialRequest`, `PurchaseOrder`, `Delivery` |
| QHSE / système | `Incident`, `Notification`, `AuditLog`, `File`, `PlatformSetting`, `UserPreference` |

---

## 10. API backend (conventions)

### Conventions générales
- Préfixe API : `/api/v1`
- Format d'échange : JSON
- Authentification : Bearer JWT pour les routes protégées
- Validation : DTO côté backend
- Pagination : `page`, `limit` / `pageSize`, tri, recherche
- Documentation : Swagger/OpenAPI (`/api/docs`)

### Exemple de réponse paginée

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

### Modules API

| Domaine | Endpoints / modules |
|---|---|
| Auth & accès | auth, users, roles, permissions |
| Référentiels | clients, employees, teams, suppliers, warehouses |
| Projets & exécution | projects, tasks, progress |
| Stock & achats | materials, inventory, stock-movements, material-requests, purchase-orders, deliveries |
| QHSE & pilotage | incidents, notifications, audit, reports, files |
| Système | settings, health, mail |

---

## 11. Modules IA (simulation déterministe)

Les modules IA sont implémentés avec des **règles déterministes et explicables** (sans LLM externe, sans modèle de vision entraîné, sans embedding externe). Cette approche garantit un comportement testable et reproductible.

```mermaid
flowchart TB
    DATA[Données métier\nProjets / Stocks / Incidents / Planning] --> COP[Copilot]
    DATA --> PRED[Prédictions]
    DOCS[Corpus documentaire] --> RAG[RAG lexical]
    IMG[Image chantier] --> VIS[Vision simulée]

    COP --> TOOLS[Tool Calling\nactions contrôlées]
    TOOLS --> SERVICES[Services métier]

    PRED --> OUT1[Score risque / confiance / recommandation]
    RAG --> OUT2[Réponse sourcée]
    VIS --> OUT3[Constats QHSE / EPI / anomalies]
    COP --> OUT4[Réponse assistée]
```

### Fonctions IA réalisées

| Module | Description | Valeur |
|---|---|---|
| Copilot | Assistant conversationnel métier (projets, stocks, achats, incidents) | Aide rapide à l'exploitation |
| Prédictions | Calcul de risques (retard, budget, stock, QHSE) avec score/confiance | Aide à la décision |
| RAG lexical | Recherche documentaire par scoring lexical et réponse sourcée | Accès rapide à la connaissance |
| Vision simulée | Analyse d'image par règles (EPI, anomalies, risques) | Détection préventive QHSE |
| Tool Calling | Exécution d'actions/outils contrôlés (lecture/écriture avec confirmation) | Automatisation assistée |

---

## 12. Qualité, tests et CI/CD

### Tests

| Composant | Type de tests | Commande |
|---|---|---|
| Frontend | Tests unitaires/composants (permissions, RBAC UI, workflows, écrans) | `cd frontend && npm test` |
| Backend | Tests unitaires + e2e (auth, RBAC, règles métier) | `cd backend && npm test` |
| Backend | Couverture | `cd backend && npm run test:cov` |
| FastAPI | Tests API + services IA | `cd backend-fastapi && python -m pytest -q` |

### Contrôles qualité

```bash
# Frontend
cd frontend
npx tsc --noEmit -p tsconfig.app.json
npm run lint
npm run build

# Backend
cd backend
npm run lint
npm run build
```

### Pipeline CI (GitHub Actions)
La CI exécute des jobs séparés :
- Frontend : type-check, tests, lint, build ;
- Backend : lint, build, tests unitaires, e2e, contrôles sécurité, build Docker ;
- FastAPI : tests Pytest ;
- Job final de validation (deploy gate).

---

## 13. Installation et exécution

### Prérequis
- Node.js 22+
- npm 10+
- Python 3.11+
- MongoDB

### Frontend

```bash
cd frontend
npm install
npm run dev
```
Application : `http://localhost:8080`

### Backend

```bash
cd backend
npm install
npm run start:dev
```
API : `http://localhost:3000/api/v1`  
Swagger : `http://localhost:3000/api/docs`

Création du compte administrateur :
```bash
npm run bootstrap:admin
```

### Service IA FastAPI

```bash
cd backend-fastapi
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```
Service IA : `http://localhost:8001/api/v1`

### Docker (backend + MongoDB)

```bash
cd backend
docker compose up -d
```

---

## 14. Conclusion technique

SmartSite AI met en œuvre une architecture modulaire complète couvrant les principaux processus de gestion BTP : pilotage projet, stock, achats, planning, QHSE, reporting et administration.  
Le projet intègre également une couche de sécurité robuste (JWT, OTP, RBAC, audit) et des modules d'aide à la décision (IA simulée déterministe) conçus pour être explicables, testables et extensibles.

Cette base technique permet une évolution progressive vers une intégration API complète côté frontend et l'enrichissement des services IA.
