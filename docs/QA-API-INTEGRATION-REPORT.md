# Rapport QA — intégration API réelle (frontend / NestJS / FastAPI)

**Date :** 25 novembre 2026 (fin de campagne)

**État Git de départ :** `main` / `origin/main` sur `98156bd` (fusion de la PR #2, correctif CI `deploy-gate`). Les deux corrections de cette campagne sont livrées dans une branche dédiée puis fusionnées via une nouvelle PR.

**Base de test :** `mongodb://127.0.0.1:27017/smartsite_qa` exclusivement. La base `smartsite_ai` n’a ni été lue pour les scénarios applicatifs ni modifiée.

**Services :** backend NestJS `http://127.0.0.1:3000/api/v1`, service IA FastAPI `http://127.0.0.1:8001/api/v1`, frontend `http://localhost:5173`. Santé : **200 / 200 / 200**.

**Mode :** `VITE_AUTH_MODE=api`. Le comportement `demo` (localStorage) reste intact ; chaque façade applicative conserve `isApiMode() ? apiService : mockService`.

**Résumé :** toutes les suites automatisées et le balayage UI sont verts. Deux nouveaux défauts réels ont été trouvés, corrigés et couverts par des tests de régression : le compteur « 0 projets » sur `/clients`, et l’exclusion des enregistrements du dernier jour dans les rapports dont la borne `to` est une date seule.

---

## 1. Comptes réels utilisés

Les comptes ont été créés/vérifiés par `smartsite-qa-accounts.mjs` (**21/21 OK**) et `qa-final-accounts.mjs` (**18/18 OK** à la création, **5/5 OK** en revérification idempotente). Aucun compte ni jeu de données « demo » n’a été utilisé en mode API.

| Utilisateur | Rôle | E-mail | Mot de passe |
|---|---|---|---|
| Leila Benali | SUPER_ADMIN | `leila.benali@smartsite.tn` | `Chantier2026!Amar` |
| Amira Haddad | DIRECTOR | `amira.haddad@smartsite.tn` | `Direction2026!Amira` |
| Karim Ben Ammar | SITE_MANAGER | `karim.benammar@smartsite.tn` | `Chantier2026!Karim` |
| Chaima Triki | PROCUREMENT_MANAGER | `chaima.triki@smartsite.tn` | `Achats2026!Tn` |
| Mehdi Slimani | QHSE_MANAGER | `mehdi.slimani@smartsite.tn` | `QHSE2026!Tn` |
| Nadia Bensalem | CLIENT (Atlas) | `nadia.bensalem@groupe-atlas.tn` | `AtlasDefinitif2026!` |
| Nour Benhammar | CLIENT (Atlas) | `nour.benhammar@groupe-atlas.tn` | `Atlas2026!Nour` |
| Rania Mansouri | CLIENT (STI) | `rania.mansouri@sti-sfax.tn` | `StiClient2026!` |
| Salma Bouzid | PROCUREMENT_MANAGER | `salma.bouzid@smartsite.tn` | `Achats2026!Salma` |
| Fethi Boujmil | CLIENT (Atlas) | `fethi.boujmil@groupe-atlas.tn` | `Atlas2026!Fethi` |
| Karim Trabelsi | DIRECTOR | `karim.trabelsi@smartsite.tn` | `Direction2026!Tn` |
| Sofia Mansouri | PROJECT_MANAGER | `sofia.mansouri@smartsite.tn` | `Planning2026!Tn` |
| Yassine Gharbi | SITE_MANAGER | `yassine.gharbi@smartsite.tn` | `Chantier2026!Tn` |
| Amira Khelifi | PROCUREMENT_MANAGER | `amira.khelifi@smartsite.tn` | `Achats2026!Tn` |
| Hatem Bouhafs | QHSE_MANAGER | `hatem.bouhafs@smartsite.tn` | `Securite2026!Tn` |

Vérifications complémentaires :

- Salma Bouzid (`6b0751795639d6eb0d6a9e05`) : rôle `PROCUREMENT_MANAGER` cohérent entre API, `/auth/me` et Mongo ; permissions `orders.read` et `deliveries.read` **2/2**.
- Fethi Boujmil (`6b0751795639d6eb0d6a9e0c`) : rôle `CLIENT`, associé au client Atlas `6b072efb28adeb2e87ceaf78` ; profil API et document Mongo cohérents.
- **Auth / OTP :** connexions UI réelles de Leila et Fethi avec code OTP lu dans `backend/var/mail-outbox`. Le renvoi immédiat renvoie bien `429` (cooldown 60 s attendu). Les `401` bootstrap sur `/auth/me`, `/permissions/matrix` et `/permissions/overrides`, puis `/auth/refresh → 200`, sont le comportement attendu en mode API.
- Reset et changement de mot de passe réellement exercés sur Nadia ; mot de passe final confirmé par une nouvelle connexion OTP.
- La réutilisation d’un jeton de rafraîchissement est bien rejetée (`TOKEN_REUSED`) et les sessions de la famille sont révoquées.

---

## 2. Données réelles vérifiées en base

Snapshot final de `smartsite_qa` après le dernier rejeu des suites (`qa-final-db-snapshot.mjs`) :

| Collection | Documents |
|---|---:|
| `users` | 15 |
| `clients` | 2 |
| `projects` | 4 |
| `employees` | 2 |
| `teams` | 1 |
| `suppliers` | 1 |
| `warehouses` | 2 |
| `materials` | 2 |
| `tasks` | 7 |
| `incidents` | 7 |
| `material_requests` | 16 |
| `purchase_orders` | 12 |
| `deliveries` | 7 |
| `stock_movements` | 33 |
| `audit_logs` | 615 |
| `notifications` | 6 |

Les scripts QA étant idempotents pour les entités de base mais créant des enregistrements réels à chaque passe, ces compteurs sont supérieurs à ceux de la campagne précédente (tasks 5→7, incidents 5→7, demandes 10→16, commandes 8→12, livraisons 5→7, mouvements 21→33, audit 397→615).

Stocks finaux : `MAT-CIM-001` = **1 995** sacs (seuil 250), `MAT-ACI-012` = **0** tonne (seuil 10), total **1 995** unités. Le dashboard admin affiche `29 K DT`, cohérent avec ces stocks réels. La rupture d’acier est bien visible dans les alertes.

Avancement des 4 projets actifs au snapshot : Residence Jardins d’El Menzah **47 %**, Centre logistique Sfax **0 %**, Hotel Golden Tulip Hammamet **15 %**, Extension centre logistique Sfax – phase 2 **0 %**.

Identifiants stables vérifiés :

| Domaine | Référence / id | Résultat observé |
|---|---|---|
| Client Atlas | `6b072efb28adeb2e87ceaf78` | 2 projets dans le portail Fethi, tous deux rattachés par `projects.clientId` |
| Client STI | `6b072efb28adeb2e87ceaf7a` | 2 projets, achats et livraisons |
| Salma / Fethi | `6b0751795639d6eb0d6a9e05` / `6b0751795639d6eb0d6a9e0c` | rôles, permissions et `clientId` cohérents |
| Matériaux | `MAT-CIM-001`, `MAT-ACI-012` | 2 matériaux, rupture d’acier confirmée |
| Document RAG | `qa-rag-sfax-phase2.md` | fragment indexé par FastAPI, corpus 4 → 5 |

---

## 3. Scénarios exécutés et résultats

### 3.1 Balayage complet de l’interface admin

Après connexion OTP de Leila en mode API et attente de stabilisation des widgets, les 21 écrans suivants ont été ouverts avec des données réelles :

`/dashboard`, `/projects`, `/clients`, `/employees`, `/suppliers`, `/materials`, `/procurement`, `/planning`, `/progress`, `/incidents`, `/reports`, `/notifications`, `/permissions`, `/users`, `/audit`, `/settings`, `/rag`, `/ai-copilot`, `/ai-predictions`, `/computer-vision`, `/tool-calling`.

Observations notables : dashboard `4 projets / 28,1 M DT`, employés `2`, fournisseurs `1`, matériaux `2`, achats `12 commandes / 16 demandes / 7 livraisons`, incidents `7`, permissions `54`, utilisateurs `15`, audit `615`, RAG `9 documents`, prédictions `14`. Les seules erreurs réseau observées sont les `401` bootstrap attendus, suivis du refresh. Aucune autre erreur HTTP et aucune erreur console bloquante.

Le tableau de bord tolère désormais un `403 /audit-logs` sans vider les KPI ; planning, incidents et projets tolèrent aussi l’échec de widgets secondaires.

### 3.2 CRUD, workflows et scénarios négatifs

- CRUD complet exercé via les suites `smartsite-qa.mjs` (117 contrôles) et `smartsite-qa-extended.mjs` (398 contrôles) : projets, clients, utilisateurs, employés, équipes, fournisseurs, entrepôts, matériaux, tâches, incidents, demandes, commandes, livraisons, mouvements de stock, notifications, permissions, audit, rapports, pointages et fichiers.
- Règles métier confirmées : suppression d’incident seulement si `closed`, rapport validé non supprimable, suppression de commande seulement `DRAFT|REJECTED|CANCELLED`, transition interdite `closed → open`, rejet de demande sans motif, identifiant invalide → `400`, ressource inexistante → `404`.
- Permissions : un `CLIENT` ne peut ni créer de projet, ni lire `/users`, `/suppliers` ou `/audit-logs` ; il est redirigé vers `/unauthorized`. Un rôle sans `users.create` reçoit `403`. La parité `PROCUREMENT_MANAGER.projects.read` est respectée sur NestJS, FastAPI et le frontend.
- En mode API, la réception n’est proposée que pour `INSPECTION_PENDING` ; `PARTIALLY_DELIVERED` affiche « Réception terminée ». Le mode demo garde son comportement incrémental.

### 3.3 Portail client

- Les 7 pages `/client/overview`, `/client/progress`, `/client/milestones`, `/client/reports`, `/client/documents`, `/client/messages`, `/client/profile` chargent les données réelles du client de Fethi sans erreur.
- `/users` avec un compte `CLIENT` redirige vers `/unauthorized` : contrôle de permission vérifié.
- Un `CLIENT` peut lire sa propre fiche `/clients/:id` sans la permission globale `clients.read`; l’accès au client d’un autre tenant reste refusé.
- Après la correction de borne de date, `/client/progress` affiche une courbe `2026-11` (planned/actual) au lieu de « Aucun pointage sur la période », y compris avec le bouton `12 mois`.

### 3.4 Service IA / FastAPI

- Upload via l’UI RAG du document réel `qa-rag-sfax-phase2.md` : indexé par FastAPI (1 fragment, corpus 4 → 5).
- Recherche sémantique sur un incident réel : passage à **91 %** en 42 ms.
- Historique des recherches conservé après rechargement.
- `206` tests FastAPI verts ; pipeline de permissions identique à celui du backend.
- Absence confirmée, pas un bug : recherche globale backend, conversations/tool-calling FastAPI, endpoints météo/GPS/paiement/chat/suivi temps réel/ML/Smart Score dédiés. L’UI affiche des états explicites en mode API.

### 3.5 Throttling et upload

- `THROTTLE_AUTH_LIMIT`, `THROTTLE_LIMIT`, `THROTTLE_TTL_SECONDS` sont honorés ; `/auth/internal/session` utilise le preset global.
- `POST /files/upload` fusionne `@Body()` et `@Query()` et convertit `isPublic: 'false'` en booléen.

---

## 4. Nouveaux bugs trouvés et corrigés pendant cette campagne

### 4.1 `/clients` affichait « 0 projets »

**Cause :** les documents Mongo `clients` ont `projectIds: []`, alors que la source de vérité utilisée par le scope backend, les rapports et la garde de suppression est `projects.clientId`. La page `/clients` filtrait uniquement sur le champ dénormalisé obsolète.

**Correction :** nouveau helper `frontend/src/utils/client-projects.ts` qui dérive les projets de `projects.clientId` avec fallback sur `client.projectIds` pour les anciennes données. Il est utilisé pour le compteur total et le compteur de projets actifs. Le helper est dans un utilitaire dédié (et non exporté du composant) pour éviter une régression `react-refresh/only-export-components`.

**Vérification :** en UI, « Groupe Atlas Batiment » et « Societe Tunisienne d’Infrastructures » affichent désormais `2 projets · 2 actifs`. Test de régression `clients-project-count.test.ts` (2 cas : `clientId` et fallback `projectIds`).

### 4.2 Rapports et courbe du portail vides pour une période se terminant aujourd’hui

**Cause :** le frontend envoie `to=AAAA-MM-JJ`. `new Date('2026-11-25')` vaut minuit UTC, donc tous les projets créés plus tard dans la journée (18 h 54 ici) étaient exclus de `$lte`. Avec `to=2026-12-31`, la même donnée apparaissait, ce qui a isolé le défaut.

**Correction :** `ReportsService.dateRange()` convertit désormais une borne haute date-only en `23:59:59.999Z` ; un timestamp ISO complet fourni explicitement reste exact. Cette correction profite à `/reports/project-progress`, `/reports/incident-trend`, `/reports/procurement` et aux écrans qui les consomment.

**Vérification :** `GET /reports/project-progress?period=month&from=2025-11-25&to=2026-11-25&clientId=…` renvoie `[{"period":"2026-11","avgProgress":29,"count":2}]` après correction (table vide avant). Deux tests de régression ajoutés dans `reports-isolation.spec.ts` : borne date-only inclusive et timestamp ISO préservé. Backend reconstruit et redémarré avec le même environnement QA (`smartsite_qa`, throttles assouplis) pour valider le comportement réel.

---

## 5. Corrections livrées (campagnes précédentes et présente)

| Fichier | Correction |
|---|---|
| `frontend/src/utils/client-projects.ts`, `frontend/src/pages/clients/Clients.tsx` | source de vérité `projects.clientId` pour le nombre de projets d’un client |
| `backend/src/modules/reports/reports.service.ts` | borne haute date-only inclusive dans `dateRange()` |
| `frontend/src/pages/procurement/Procurement.tsx` | `<form onSubmit>` du dialogue de réception, garde de statut en mode API, quantités API vs demo |
| `frontend/src/services/api/procurement.api-service.ts` | dispatch/inspect avant `/receive`, `notes` au pluriel, guard des livraisons terminales, payload commande épuré |
| `frontend/src/pages/Dashboard.tsx` | KPI chargés indépendamment (un 403 `/audit-logs` ne vide plus le dashboard) |
| `frontend/src/pages/planning/Planning.tsx`, `frontend/src/pages/incidents/Incidents.tsx`, `frontend/src/pages/projects/Projects.tsx` | tolérance aux échecs de widgets et endpoints secondaires |
| `backend/src/common/constants/permissions.ts`, `backend-fastapi/app/permissions.py`, `frontend/src/constants/permissions.ts` | `PROCUREMENT_MANAGER.projects.read` (parité des 3 couches) |
| `backend/src/config/throttle.ts`, `backend/src/modules/auth/auth.controller.ts` | variables d’environnement de throttling respectées |
| `backend/src/modules/files/files.controller.ts`, `dto/files.dto.ts` | upload multipart : fusion body/query et `isPublic` booléen |
| `.github/workflows/ci.yml` | `working-directory: backend` déclaré sur les jobs backend uniquement ; gate informational à la racine (PR #2, `98156bd`) |
| `backend/.gitignore` | exclusion de `backend/var/` (outbox OTP local) |

Tests de régression ajoutés au fil des campagnes : `clients-project-count.test.ts`, `procurement-reception-submit.test.tsx`, `procurement.api-service.test.ts`, `dashboard-partial-failure.test.tsx`, `planning-partial-failure.test.tsx`, `incidents-partial-failure.test.tsx`, `projects-permission-tolerance.test.tsx`, `reports-isolation.spec.ts` (dates inclusives), `throttle.spec.ts`, `file-upload-metadata.spec.ts`.

---

## 6. Résultats des suites

| Suite | Résultat |
|---|---|
| Santé backend / FastAPI / frontend | **200 / 200 / 200** |
| Comptes réels (`smartsite-qa-accounts.mjs`) | **21/21 OK, 0 échec** |
| QA base (`smartsite-qa.mjs`) | **117/117 OK, 0 échec** (rejoué après la correction backend) |
| QA étendue (`smartsite-qa-extended.mjs`) | **398/398 OK, 0 échec** (rejoué après la correction backend) |
| Comptes finaux (`qa-final-accounts.mjs`) | **18/18 OK** puis **5/5 OK** en re-vérification idempotente |
| Balayage UI admin et portail client | **21 écrans admin + 7 pages client OK**, hors 401 bootstrap attendus |
| Snapshot Mongo (`qa-final-db-snapshot.mjs`) | **16 collections cohérentes avec l’UI** |
| Frontend (`npm test -- --run`) | **25 fichiers / 171 tests OK** |
| Frontend (`npm run lint`) | **0 erreur**, 36 warnings préexistants (aucun nouveau) |
| TypeScript (`npx tsc --noEmit -p tsconfig.app.json`) | **vert** |
| Backend NestJS (`npm test -- --run`) | **15 fichiers / 134 tests OK** |
| FastAPI (`python -m pytest -q`) | **206 passed**, 1 avertissement pytest-asyncio (sans échec) |
| CI `deploy-gate` | corrigé et fusionné via la PR #2 (`98156bd`) |

Les suites base et étendue réutilisent les entités existantes au lieu de recréer des doublons ; leurs compteurs reflètent les contrôles réussis, pas une base vide.

---

## 7. Conclusion

Le parcours complet frontend → NestJS → MongoDB et frontend → FastAPI a été exercé avec des comptes et des données réels de `smartsite_qa`. Les défauts identifiés ont été corrigés et couverts par des tests de régression. La campagne finale confirme **117/117**, **398/398**, **21/21**, **5/5**, un balayage UI complet sans erreur applicative, et toutes les suites de tests vertes. Le mode `demo` n’a pas été modifié fonctionnellement.
