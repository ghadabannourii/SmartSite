# SmartSite AI — Backend

API REST NestJS de la plateforme intelligente de gestion de chantiers **SmartSite AI**.

---

## Table des matières

1. [Présentation](#1-présentation)
2. [Architecture](#2-architecture)
3. [Stack technique](#3-stack-technique)
4. [Prérequis](#4-prérequis)
5. [Installation](#5-installation)
6. [Configuration MongoDB](#6-configuration-mongodb)
7. [Variables d'environnement](#7-variables-denvironnement)
8. [Bootstrap administrateur](#8-bootstrap-administrateur)
9. [Configuration email](#9-configuration-email)
10. [Configuration CAPTCHA](#10-configuration-captcha)
11. [Lancement local](#11-lancement-local)
12. [Docker](#12-docker)
13. [Tests](#13-tests)
14. [Swagger](#14-swagger)
15. [Structure des modules](#15-structure-des-modules)
16. [Sécurité](#16-sécurité)
17. [Endpoints principaux](#17-endpoints-principaux)
18. [Dépannage](#18-dépannage)

---

## 1. Présentation

SmartSite AI Backend est un **monolithe modulaire NestJS** qui expose une API REST complète pour :

- Gestion des projets de construction et chantiers
- RBAC à 7 rôles avec permissions granulaires
- Authentification sécurisée : JWT + OTP email (2FA obligatoire) + reCAPTCHA
- Gestion des employés, équipes, clients, fournisseurs
- Catalogue matériaux, stock, mouvements, demandes, achats, livraisons
- Planning et tâches avec dépendances
- Incidents QHSE et actions correctives
- Notifications, journal d'audit, rapports et analytics
- Upload de fichiers sécurisé

---

## 2. Architecture

```
backend/
├── src/
│   ├── main.ts                    # Point d'entrée ESM
│   ├── app.module.ts              # Module racine — registre de tous les modules
│   ├── configure-app.ts           # Pipeline HTTP (Helmet, CORS, Swagger, pipes)
│   │
│   ├── common/
│   │   ├── constants/             # enums.ts, permissions.ts
│   │   ├── decorators/            # @CurrentUser, @Public, @Permissions, @Roles
│   │   ├── dto/                   # PaginationQueryDto, paginate()
│   │   ├── exceptions/            # BusinessException avec ERROR_CODES
│   │   ├── filters/               # AllExceptionsFilter (global)
│   │   ├── guards/                # JwtAuthGuard, RolesGuard, PermissionsGuard
│   │   ├── interceptors/          # ResponseInterceptor (enveloppe standard)
│   │   ├── interfaces/            # AuthenticatedUser, JwtPayload
│   │   ├── middleware/            # RequestId, Sanitize, OriginCheck
│   │   ├── pipes/                 # ParseObjectIdPipe
│   │   ├── security/              # PasswordService (Argon2id)
│   │   └── utils/                 # crypto, mongo, password-policy, query, reference, serialize, time
│   │
│   ├── config/
│   │   └── configuration.ts       # AppConfiguration + validateEnvironment (fail-fast)
│   │
│   ├── database/
│   │   └── database.module.ts     # Connexion Mongoose configurable
│   │
│   ├── modules/
│   │   ├── auth/                  # Login + OTP + JWT + refresh token + forgot password
│   │   ├── users/                 # CRUD utilisateurs + gestion rôles/statuts
│   │   ├── roles/                 # Rôles système
│   │   ├── permissions/           # Matrice rôle→permissions + overrides par utilisateur
│   │   ├── audit/                 # Journal d'audit immuable
│   │   ├── mail/                  # MailService (smtp/console/memory)
│   │   ├── health/                # /health/live + /health/ready
│   │   ├── settings/              # Paramètres plateforme + préférences utilisateur
│   │   │
│   │   ├── projects/              # Projets et chantiers
│   │   ├── clients/               # Clients
│   │   ├── employees/             # Employés
│   │   ├── teams/                 # Équipes
│   │   ├── suppliers/             # Fournisseurs
│   │   │
│   │   ├── materials/             # Catalogue matériaux
│   │   ├── inventory/             # Stock par matériau × entrepôt
│   │   ├── warehouses/            # Entrepôts
│   │   ├── stock-movements/       # Mouvements de stock (IN/OUT/TRANSFER…)
│   │   ├── material-requests/     # Demandes de matériaux (workflow 12 statuts)
│   │   ├── purchase-orders/       # Bons de commande
│   │   ├── deliveries/            # Livraisons et réception
│   │   │
│   │   ├── tasks/                 # Tâches planning avec dépendances
│   │   ├── progress/              # Suivi d'avancement
│   │   ├── incidents/             # Incidents QHSE + actions correctives
│   │   │
│   │   ├── notifications/         # Notifications in-app avec TTL 90 jours
│   │   ├── reports/               # Dashboard KPIs + analytics MongoDB
│   │   └── files/                 # Upload/download sécurisé
│   │
│   └── scripts/
│       ├── bootstrap-admin.ts     # Création du premier SUPER_ADMIN
│       └── seed-reference.ts      # Seed données de référence (rôles)
│
├── test/
│   └── app.e2e-spec.ts
├── .env.example
├── Dockerfile
└── docker-compose.yml
```

---

## 3. Stack technique

| Élément | Version | Notes |
|---|---|---|
| NestJS | v12 | Monolithe modulaire |
| TypeScript | v6 | ESM strict, imports en `.js` |
| MongoDB | v7 | Via Mongoose v9 |
| Mongoose | v9 | ODM + agrégations |
| Authentification | Passport JWT | Access token + refresh cookie |
| Hash mots de passe | Argon2id | `argon2` v0.45 |
| Validation | class-validator + class-transformer | `whitelist: true` global |
| Swagger | @nestjs/swagger v12 | `/api/docs` hors production |
| Rate limiting | @nestjs/throttler v6 | Par IP, configurable |
| Email | Nodemailer | smtp / console / memory |
| CAPTCHA | Google reCAPTCHA v3 | Vérifié côté serveur |
| Tests | Vitest + mongodb-memory-server | `vi.fn()` pas `jest.fn()` |
| Upload | Multer (memory storage) | Validation MIME + extension |
| Conteneurisation | Docker + Compose | Multi-stage build |

---

## 4. Prérequis

- **Node.js** >= 22 (LTS)
- **npm** >= 10
- **MongoDB** >= 6 (locale ou Atlas)
- Optionnel : Docker + Docker Compose pour le déploiement conteneurisé

---

## 5. Installation

```bash
# Cloner le dépôt et entrer dans le backend
cd backend

# Installer les dépendances
npm install

# Copier le fichier d'environnement
cp .env.example .env
# Éditer .env et remplir tous les champs obligatoires
```

---

## 6. Configuration MongoDB

### Développement local

```bash
# Démarrer MongoDB avec Docker (recommandé)
docker run -d --name smartsite-mongo -p 27017:27017 mongo:7

# Ou utiliser une instance locale existante
# .env : MONGODB_URI=mongodb://localhost:27017/smartsite_ai
```

### Transactions

Les transactions MongoDB nécessitent un **replica set** (même à un seul nœud) :

```bash
# Démarrer un replica set à un nœud pour le développement
docker run -d --name smartsite-mongo \
  -p 27017:27017 \
  mongo:7 --replSet rs0

# Initialiser le replica set
docker exec smartsite-mongo mongosh --eval "rs.initiate()"

# Activer les transactions dans .env
MONGODB_TRANSACTIONS=true
```

### Production

Utiliser MongoDB Atlas ou un replica set auto-géré. Ne jamais exposer le port MongoDB publiquement.

---

## 7. Variables d'environnement

Toutes les variables sont documentées dans `.env.example`.

**Variables obligatoires au démarrage :**

```env
MONGODB_URI=mongodb://localhost:27017/smartsite_ai
JWT_ACCESS_SECRET=<min 32 caractères hexadécimaux>
JWT_REFRESH_SECRET=<min 32 caractères hexadécimaux — différent du précédent>
OTP_HASH_SECRET=<min 32 caractères hexadécimaux>
```

**Générer des secrets sécurisés :**

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

**Contraintes de production** (vérifiées au démarrage, refus de boot si non respectées) :

| Variable | Valeur requise |
|---|---|
| `CORS_ORIGINS` | URL(s) explicites du frontend |
| `RECAPTCHA_ENABLED` | `true` |
| `RECAPTCHA_SECRET_KEY` | Clé secrète Google |
| `MAIL_TRANSPORT` | `smtp` |
| `MAIL_HOST` | Serveur SMTP |
| `COOKIE_SECURE` | `true` |
| `AUTH_REFRESH_TOKEN_IN_BODY` | `false` |

---

## 8. Bootstrap administrateur

Le premier compte `SUPER_ADMIN` est créé via un script sécurisé, **jamais via l'inscription publique**.

**Étape 1 — remplir les variables bootstrap dans `.env` :**

```env
INITIAL_ADMIN_EMAIL=admin@votredomaine.com
INITIAL_ADMIN_PASSWORD=MonMotDePasse@2026!
INITIAL_ADMIN_FIRST_NAME=Admin
INITIAL_ADMIN_LAST_NAME=SmartSite
```

**Étape 2 — exécuter le script :**

```bash
npm run bootstrap:admin
```

Le script :
- Vérifie qu'aucun SUPER_ADMIN n'existe déjà (idempotent)
- Valide la robustesse du mot de passe
- Hash le mot de passe avec Argon2id
- N'affiche jamais le mot de passe dans les logs
- Supprime les variables bootstrap de la mémoire après utilisation

**Le script refuse de créer un second administrateur si un SUPER_ADMIN existe déjà.**

---

## 9. Configuration email

### Mode développement (console)

```env
MAIL_TRANSPORT=console
```

Les emails s'affichent dans les logs — aucun serveur SMTP requis.

### Mode fichier (outbox)

```env
MAIL_TRANSPORT=memory
MAIL_OUTBOX_DIR=var/mail-outbox
```

Les emails sont sauvegardés en JSON dans `var/mail-outbox/`.

### Mode SMTP (production)

```env
MAIL_TRANSPORT=smtp
MAIL_HOST=smtp.votrefournisseur.com
MAIL_PORT=587
MAIL_USER=votre@email.com
MAIL_PASSWORD=motdepasse_smtp
MAIL_FROM=SmartSite AI <no-reply@votredomaine.com>
MAIL_SECURE=false
```

**Templates d'emails disponibles :**

| Template | Déclencheur |
|---|---|
| `verify-email` | Inscription — vérification de l'adresse |
| `login-otp` | Connexion — code 2FA |
| `reset-password` | Mot de passe oublié |
| `welcome` | Première connexion validée |
| `change-password` | Confirmation changement de mot de passe |
| `invite` | Invitation d'un utilisateur interne |

---

## 10. Configuration CAPTCHA

### Développement (désactivé)

```env
RECAPTCHA_ENABLED=false
```

### Production (obligatoire)

1. Créer un site sur [Google reCAPTCHA](https://www.google.com/recaptcha/admin) (type v3)
2. Renseigner les clés :

```env
RECAPTCHA_ENABLED=true
RECAPTCHA_SITE_KEY=6L...     # Clé publique → frontend React
RECAPTCHA_SECRET_KEY=6L...   # Clé secrète → backend uniquement, ne jamais exposer
RECAPTCHA_MIN_SCORE=0.5
RECAPTCHA_EXPECTED_HOSTNAME=votredomaine.com
```

Le frontend doit envoyer un token `captchaToken` dans le body des routes protégées :
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/forgot-password`
- `POST /api/v1/auth/resend-otp`

---

## 11. Lancement local

```bash
# Développement avec hot-reload
npm run start:dev

# Build de production
npm run build

# Démarrer en production
npm run start:prod

# Linter
npm run lint
```

L'API est disponible sur `http://localhost:3000/api/v1`.

---

## 12. Docker

### Démarrage rapide

```bash
# Depuis le dossier backend/
cp .env.example .env
# Remplir les secrets dans .env

docker compose up -d
```

### Services

| Service | Port | Description |
|---|---|---|
| `api` | 3000 | Backend NestJS |
| `mongo` | 27017 (interne) | MongoDB 7 |

### Bootstrap admin avec Docker

```bash
docker compose run --rm api node dist/scripts/bootstrap-admin.js
```

### Volumes persistants

| Volume | Contenu |
|---|---|
| `mongo-data` | Données MongoDB |
| `uploads` | Fichiers uploadés |
| `mailoutbox` | Emails de développement |

### Arrêt et nettoyage

```bash
# Arrêter sans supprimer les volumes
docker compose down

# Arrêter ET supprimer les volumes (perte de données)
docker compose down -v
```

---

## 13. Tests

```bash
# Tests unitaires (vitest)
npm test

# Tests avec couverture
npm run test:cov

# Tests e2e (mongodb-memory-server)
npm run test:e2e

# Mode watch
npm run test:watch
```

**Configuration :**
- Framework : **Vitest** (pas Jest) — les mocks utilisent `vi.fn()`
- Base de test : `mongodb-memory-server` (isolée, nettoyée entre les suites)
- Les tests e2e exercent exactement le même pipeline HTTP que la production (`configureApplication`)

---

## 14. Swagger

Accessible en développement à : **`http://localhost:3000/api/docs`**

- Authentification Bearer JWT
- Cookie refresh token
- Tous les endpoints documentés avec leurs DTOs et codes de réponse
- Désactivé en production sauf si `SWAGGER_ENABLED=true` explicitement

---

## 15. Structure des modules

### Modules enregistrés (25 au total)

| Module | Routes | Permission requise |
|---|---|---|
| **auth** | `/auth/*` | Public (login, register) + authentifié |
| **users** | `/users` | `users.*` |
| **roles** | `/roles` | `permissions.read/update` |
| **permissions** | `/permissions` | `permissions.read/update` |
| **audit** | `/audit` | `audit.read` |
| **settings** | `/settings` | `settings.read/update` |
| **health** | `/health` | Public |
| **projects** | `/projects` | `projects.*` |
| **clients** | `/clients` | `clients.*` |
| **employees** | `/employees` | `employees.*` |
| **teams** | `/teams` | `employees.*` |
| **suppliers** | `/suppliers` | `suppliers.*` |
| **materials** | `/materials` | `materials.*` |
| **inventory** | `/inventory` | `inventory.*` |
| **warehouses** | `/warehouses` | `inventory.read` |
| **stock-movements** | `/stock-movements` | `inventory.*` |
| **material-requests** | `/material-requests` | `materials.*` |
| **purchase-orders** | `/purchase-orders` | `orders.*` |
| **deliveries** | `/deliveries` | `deliveries.*` |
| **tasks** | `/tasks` | `tasks.*` |
| **progress** | `/progress` | `projects.read` |
| **incidents** | `/incidents` | `incidents.*` |
| **notifications** | `/notifications` | `notifications.read` |
| **reports** | `/reports` | `reports.read` |
| **files** | `/files` | `projects.read` |

### Collections MongoDB (25)

```
users               roles               permissions
refresh_tokens      login_attempts      otp_challenges
password_reset_tickets  ip_throttles    audit_logs
projects            clients             employees
teams               suppliers           materials
inventory           warehouses          stock_movements
material_requests   purchase_orders     deliveries
tasks               progress_updates    incidents
notifications       files               counters (séquences)
settings            user_preferences
```

---

## 16. Sécurité

### Authentification

- **Argon2id** : hash des mots de passe (memoryCost=19456, timeCost=2)
- **JWT access token** : durée courte (10min), contient `sub`, `jti`, `sid`, `role`
- **Refresh token rotatif** : HttpOnly cookie, hashé en base, révocable
- **OTP email 2FA** : obligatoire à chaque connexion, code 6 chiffres, TTL 5min, usage unique
- **Anti-brute-force** : blocage après 5 échecs, minimum 30s, progressif configurable
- **reCAPTCHA** : vérifié côté serveur sur login/register/forgot-password
- **Anti-énumération** : réponses génériques sur login et forgot-password

### Autorisations

- **RBAC** : 7 rôles, 54 permissions granulaires
- **Resource-level auth** : un client ne peut pas accéder aux données d'un autre client
- **Anti-IDOR** : tous les endpoints vérifient l'ownership avant de retourner une ressource
- **Anti-élévation** : un utilisateur ne peut pas s'attribuer un rôle supérieur
- **Protection SUPER_ADMIN** : non modifiable par des routes ordinaires

### HTTP

- **Helmet** : headers de sécurité (CSP, HSTS, etc.)
- **CORS** : allowlist explicite, credentials: true
- **Global ValidationPipe** : `whitelist: true`, `forbidNonWhitelisted: true`
- **ParseObjectIdPipe** : validation stricte des MongoDB ObjectId
- **SanitizeMiddleware** : nettoyage des inputs avant traitement
- **Rate limiting** : @nestjs/throttler, configurable par route

### Données

- Mots de passe jamais retournés dans les réponses (`serialize()` filtre `passwordHash`)
- Logs d'audit jamais modifiables par les utilisateurs ordinaires
- Fichiers uploadés : validation MIME + extension, noms randomisés, protection path traversal

---

## 17. Endpoints principaux

### Authentification

```http
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/verify-login-otp
POST   /api/v1/auth/resend-otp
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
POST   /api/v1/auth/logout-all
GET    /api/v1/auth/me
GET    /api/v1/auth/sessions
DELETE /api/v1/auth/sessions/:sessionId
POST   /api/v1/auth/forgot-password
POST   /api/v1/auth/verify-reset-otp
POST   /api/v1/auth/reset-password
PATCH  /api/v1/auth/change-password
```

### Flux de connexion (2FA obligatoire)

```
POST /auth/login
  → { otpRequired: true, challengeId, expiresIn, email: "ad***@..." }

POST /auth/verify-login-otp  { challengeId, code }
  → { user: {...}, tokens: { accessToken, expiresIn } }
     + Set-Cookie: smartsite_rt=<token>; HttpOnly; Secure; SameSite=strict
```

### Gestion des ressources

```http
# Pagination standard
GET /api/v1/projects?page=1&limit=20&search=marina&status=active&sortBy=createdAt&sortOrder=desc

# Réponse standard
{
  "success": true,
  "data": [...],
  "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}

# Erreur standard
{
  "success": false,
  "code": "NOT_FOUND",
  "message": "Projet introuvable.",
  "statusCode": 404
}
```

### Dashboard (selon le rôle de l'utilisateur connecté)

```http
GET /api/v1/reports/dashboard
GET /api/v1/reports/project-progress?period=month
GET /api/v1/reports/incident-trend?period=quarter
GET /api/v1/reports/budget-consumption
GET /api/v1/reports/stock-alerts
GET /api/v1/reports/project-status-distribution
```

---

## 18. Dépannage

### Le backend ne démarre pas

```
Error: Invalid environment configuration:
- JWT_ACCESS_SECRET is required (min length 32)
```
→ Remplir toutes les variables obligatoires dans `.env`.

### Erreur de connexion MongoDB

```
MongoNetworkError: connect ECONNREFUSED
```
→ Vérifier que MongoDB est démarré et que `MONGODB_URI` est correct.

### OTP non reçu

1. Vérifier `MAIL_TRANSPORT` dans `.env`
2. En mode `console` : l'OTP s'affiche dans les logs du serveur
3. En mode `memory` : vérifier `var/mail-outbox/`
4. En mode `smtp` : vérifier les credentials SMTP et les logs d'erreur

### Blocage anti-brute-force

```json
{ "code": "ACCOUNT_LOCKED", "message": "Compte temporairement bloqué." }
```
→ Attendre `AUTH_LOCK_SECONDS` secondes (défaut : 30s) puis réessayer.
→ Un administrateur peut débloquer manuellement via `PATCH /api/v1/users/:id/toggle-status`.

### Build TypeScript en erreur

```bash
# Nettoyer le cache de compilation
rm -rf dist/
npm run build
```

### Tests e2e échouent

```bash
# mongodb-memory-server télécharge un binaire MongoDB au premier lancement
# Peut nécessiter une connexion internet et prendre ~1 minute
npm run test:e2e
```
