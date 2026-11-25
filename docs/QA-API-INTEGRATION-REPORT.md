# Rapport QA — intégration API réelle (frontend / NestJS / FastAPI)

**Branches :** `main` et `qa/api-integration-fixes` (même commit `feabb02` avant la mise à jour de ce rapport)

**Date :** 25 novembre 2026

**Base de test :** `mongodb://127.0.0.1:27017/smartsite_qa` exclusivement. La base `smartsite_ai` n’a ni été lue pour les scénarios applicatifs ni modifiée.

**Services :** backend NestJS `http://127.0.0.1:3000/api/v1`, service IA FastAPI `http://127.0.0.1:8001/api/v1`, frontend `http://localhost:5173`.

**Mode :** `VITE_AUTH_MODE=api`. Le comportement `demo` (localStorage) reste intact ; chaque façade applicative conserve `isApiMode() ? apiService : mockService`.

**Dernière campagne :** vérification complète après `feabb02`. Aucun bug applicatif supplémentaire n’a été trouvé. Seuls les scripts QA temporaires ont été rendus idempotents ; aucune source applicative n’a été modifiée pendant cette dernière passe.

---

## 1. Comptes réels utilisés

Les comptes ont été créés/vérifiés par `smartsite-qa-accounts.mjs` (**21/21 OK**) et `qa-final-accounts.mjs` (**18/18 OK**) avec de vrais noms, e-mails et téléphones. Aucun compte ni jeu de données « demo » n’a été utilisé en mode API.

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
| Karim Trabelsi | DIRECTOR | `karim.trabelsi@smartsite.tn` | `Direction2026!Tn` |
| Sofia Mansouri | PROJECT_MANAGER | `sofia.mansouri@smartsite.tn` | `Planning2026!Tn` |
| Yassine Gharbi | SITE_MANAGER | `yassine.gharbi@smartsite.tn` | `Chantier2026!Tn` |
| Amira Khelifi | PROCUREMENT_MANAGER | `amira.khelifi@smartsite.tn` | `Achats2026!Tn` |
| Hatem Bouhafs | QHSE_MANAGER | `hatem.bouhafs@smartsite.tn` | `Securite2026!Tn` |
| Salma Bouzid | PROCUREMENT_MANAGER | `salma.bouzid@smartsite.tn` | `Achats2026!Salma` |
| Fethi Boujmil | CLIENT (Atlas) | `fethi.boujmil@groupe-atlas.tn` | `Atlas2026!Fethi` |

Vérifications complémentaires :

- Salma Bouzid (`6b0751795639d6eb0d6a9e05`) : rôle `PROCUREMENT_MANAGER` cohérent entre API, `/auth/me` et Mongo ; permissions `orders.read` et `deliveries.read` **2/2**.
- Fethi Boujmil (`6b0751795639d6eb0d6a9e0c`) : rôle `CLIENT`, associé au client Atlas `6b072efb28adeb2e87ceaf78` ; profil API et document Mongo cohérents.
- **Auth / OTP :** connexion réelle avec code OTP lu dans `backend/var/mail-outbox`. Le renvoi immédiat renvoie bien `429` (cooldown 60 s attendu). Les `401` bootstrap sur `/auth/me`, `/permissions/matrix` et `/permissions/overrides`, puis `/auth/refresh → 200`, sont le comportement attendu en mode API.
- Reset et changement de mot de passe réellement exercés sur Nadia ; mot de passe final confirmé par une nouvelle connexion OTP.

---

## 2. Données réelles vérifiées en base

Snapshot final de `smartsite_qa` (`qa-final-db-snapshot.mjs`) :

| Collection | Documents actifs |
|---|---:|
| `users` | 15 |
| `clients` | 2 |
| `projects` | 4 |
| `employees` | 2 |
| `teams` | 1 |
| `suppliers` | 1 |
| `warehouses` | 2 |
| `materials` | 2 |
| `tasks` | 5 |
| `incidents` | 5 |
| `material_requests` | 10 |
| `purchase_orders` | 8 |
| `deliveries` | 5 |
| `stock_movements` | 21 |
| `audit_logs` | 397 |
| `notifications` | 4 |

Stocks finaux : `MAT-CIM-001` = **1 875** sacs (seuil 250), `MAT-ACI-012` = **0** tonne (seuil 10), total **1 875** unités. Le dashboard admin affiche `29 K DT`, cohérent avec ces stocks réels.

Références métier vérifiées :

| Domaine | Référence / id | Résultat observé |
|---|---|---|
| Client Atlas | `6b072efb28adeb2e87ceaf78` | 2 projets dans le portail Fethi, avancement moyen 25 % |
| Client STI | `6b072efb28adeb2e87ceaf7a` | projet Sfax, commandes et livraisons |
| Projet créé via UI admin | `PRJ-2026-0005` / `6b0747895639d6eb0d6a9ba0` | budget 3 500 000 DT, client STI, PM Amira, chef de chantier Karim |
| Tâche créée via UI | `6b0747a55639d6eb0d6a9ba3` | « Préparer le quai de décharge phase 2 », assignée à Mohamed Ayachi |
| Incident créé via UI | `INC-2026-0004` / `6b0748d85639d6eb0d6a9ba8` | equipment / high / open, dommages 2 500 DT, action corrective assignée à Karim |
| Notifications API → UI | `6b07491c5639d6eb0d6a9bb3`, `6b07491c5639d6eb0d6a9bb4` | « Tout marquer comme lu » → `read: true` |
| Matériaux | `MAT-CIM-001` / `6b072efc28adeb2e87ceaf8d`, `MAT-ACI-012` / `6b072efc28adeb2e87ceaf8f` | 2 matériaux, rupture d’acier confirmée |
| Achats | `PO-2026-0001`, `PO-2026-0003`, `PO-2026-0004` | 8 commandes, 10 demandes, 5 livraisons au snapshot final |
| Demande approuvée via UI | `MR-2026-0003` / `6b072f0728adeb2e87ceb045` | `SUBMITTED → APPROVED`, vérifié dans `material_requests` |
| Livraison réceptionnée via UI | `DL-2026-0002` / `6b074d485639d6eb0d6a9bc9` | voir §4 |
| Document RAG réel | `qa-rag-sfax-phase2.md` | 1 fragment indexé, corpus FastAPI 4 → 5 |

Les notifications de Leila sont toutes `read: true` et `deletedAt` renseigné ; l’UI affiche donc `Notifications 0`, conformément à la base.

---

## 3. Scénarios exécutés et résultats

### 3.1 Balayage complet de l’interface admin

Après connexion OTP de Leila en mode API et attente de stabilisation des widgets, les 21 écrans suivants ont été ouverts et vérifiés avec des données réelles :

`/dashboard`, `/projects`, `/clients`, `/employees`, `/suppliers`, `/materials`, `/procurement`, `/planning`, `/progress`, `/incidents`, `/reports`, `/notifications`, `/permissions`, `/users`, `/audit`, `/settings`, `/rag`, `/ai-copilot`, `/ai-predictions`, `/computer-vision`, `/tool-calling`.

Observations notables : dashboard `4 projets / 28,1 M DT`, employés `2`, fournisseurs `1`, matériaux `2 / 1 875`, achats `8 commandes / 10 demandes / 5 livraisons`, incidents `5`, permissions `54`, utilisateurs `15`, audit `397`, RAG `9 documents`, prédictions `14`.

Les seules erreurs réseau observées sont les `401` bootstrap attendus (`/auth/me`, `/permissions/matrix`, `/permissions/overrides`) suivis du refresh. Aucune autre erreur HTTP et aucune erreur console bloquante.

### 3.2 Tableau de bord, planning, incidents

- **Leila (SUPER_ADMIN)** : agrégats globaux cohérents avec la base (4 projets, 28,1 M DT, 397 événements d’audit, 8 commandes).
- **Karim (SITE_MANAGER)** : `TÂCHES EN RETARD 1`, employés `2`, stock `26 K DT`. Les zéros projet ne sont pas un bug : ils correspondent à son périmètre.
- **Amira (DIRECTOR)** : `PROJETS ACTIFS 3`, `BUDGET TOTAL 24.6 M DT`, audit `156`.
- **Planning** : tâches et employés réels affichés.
- **Incidents** : `INC-2026-0001` (`Chute de palettes sur la zone B`) bien affiché après chargement. Le diagnostic initial « 0 incident » venait d’une lecture DOM trop précoce, pas d’un défaut applicatif. Le widget secondaire (`notifyOverdueAlerts`) et les stats ne remettent plus la liste à zéro en cas d’échec.

### 3.3 Portail client

- **Nour (Groupe Atlas)** : 2 projets, avancement 43 %, pages `/client/reports`, `/client/documents`, `/client/messages` accessibles avec les données réelles du client.
- **Fethi (Groupe Atlas)** : connexion OTP réelle (`685050` dans l’outbox) puis `/client/overview` avec `2 projets suivis`, `25 %` d’avancement moyen, `17,4 M DT` d’engagement ; `/client/progress`, `/client/milestones`, `/client/reports` (2 rapports approuvés), `/client/documents`, `/client/messages`, `/client/profile` tous chargés sans erreur.
- `/users` avec un compte `CLIENT` redirige vers `/unauthorized` : contrôle de permission vérifié.
- Un `CLIENT` peut lire sa propre fiche `/clients/:id` sans la permission globale `clients.read`; l’accès au client d’un autre tenant reste refusé.

### 3.4 Achats et réception

- 8 commandes, 10 demandes, 5 livraisons au snapshot final.
- `MR-2026-0003` approuvée via l’UI puis vérifiée en Mongo.
- Règles métier confirmées : suppression d’incident seulement si `closed`, rapport validé non supprimable, suppression de commande seulement `DRAFT|REJECTED|CANCELLED`.
- Nouvelle livraison réelle `DL-2026-0002` créée via l’API, puis réceptionnée via l’UI (détail §4).
- En mode API, la réception n’est proposée que pour `INSPECTION_PENDING`; `PARTIALLY_DELIVERED` affiche « Réception terminée ». Le mode demo garde son comportement incrémental.

### 3.5 Service IA / FastAPI

- Upload via l’UI RAG du document réel `qa-rag-sfax-phase2.md` : indexé par FastAPI (1 fragment, corpus 4 → 5).
- Recherche « treuil quai phase 2 incident INC-2026-0004 » : 1 passage à **91 %**, temps 42 ms.
- Historique des recherches : 2 entrées après rechargement.
- Parité des permissions vérifiée entre NestJS et FastAPI (`PROCUREMENT_MANAGER.projects.read` ajouté des deux côtés).
- Absence confirmée (pas un bug) : recherche globale backend, conversations/tool-calling FastAPI, endpoints météo/GPS/paiement/chat/suivi temps réel/ML/Smart Score dédiés.

### 3.6 Throttling et upload

- `THROTTLE_AUTH_LIMIT`, `THROTTLE_LIMIT`, `THROTTLE_TTL_SECONDS` sont honorés ; `/auth/internal/session` utilise le preset global.
- `POST /files/upload` fusionne désormais `@Body()` et `@Query()` et convertit `isPublic: 'false'` en booléen.

---

## 4. Réception de livraison : bug trouvé et corrections

Trois défauts en chaîne ont été identifiés sur le parcours « Réceptionner la livraison » :

1. **Bouton inerte.** `FormActions` rend un bouton `type="submit"` mais le dialogue n’était pas un `<form>`. Aucun appel réseau n’était émis. Le dialogue est maintenant wrappé dans `<form onSubmit={...}>` et `ReceiveDialog` est exporté pour test.
2. **Statut incompatible.** L’UI proposait « Réceptionner » pour une livraison `PARTIALLY_DELIVERED`, déjà clôturée côté backend (`/receive` n’accepte que `INSPECTION_PENDING`). En mode API, l’action est désormais masquée pour les livraisons terminales avec le libellé « Réception terminée » ; le comportement demo (réceptions incrémentales) est inchangé.
3. **Préconditions et payload.** L’adaptateur API enchaîne maintenant les vrais endpoints `dispatch` puis `inspect` avant `/receive`, et envoie `notes` (au pluriel) conformément à `ReceiveDeliveryDto`. Les quantités à réceptionner sont `deliveredQuantity` en mode API (quantité attendue sur la livraison) au lieu de `orderedQuantity - deliveredQuantity` (sémantique demo).

**Résultat réel après correction (`DL-2026-0002`) :**

- appels réseau : `GET /deliveries/:id` → `POST /dispatch` → `POST /inspect` → `POST /receive` (201), tous réels ;
- toast UI : « Réception partielle enregistrée pour DL-2026-0002. » ;
- Mongo `deliveries` : statut `PARTIALLY_DELIVERED`, `acceptedQuantity: 20`, notes « Réception QA du solde : 20 sacs conformes. », historique `SCHEDULED → IN_TRANSIT → INSPECTION_PENDING → PARTIALLY_DELIVERED` ;
- Mongo `purchase_orders` : `PO-2026-0001` livré `475 → 495` sacs ;
- Mongo `materials` : stock du ciment `1 735 → 1 755` lors du test, puis à nouveau cohérent avec le snapshot final (`1 875` après les passes QA suivantes) ;
- Mongo `stock_movements` : mouvement `IN` de 20, `previousStock: 1 735`, `newStock: 1 755`, clé d’idempotence `delivery:6b074d485639d6eb0d6a9bc9:6b072efc28adeb2e87ceaf8d`.

---

## 5. Corrections livrées

| Fichier | Correction |
|---|---|
| `frontend/src/pages/procurement/Procurement.tsx` | `<form onSubmit>` du dialogue de réception, garde de statut en mode API, quantités API vs demo |
| `frontend/src/services/api/procurement.api-service.ts` | dispatch/inspect avant `/receive`, `notes` au pluriel, guard des livraisons terminales |
| `frontend/src/pages/Dashboard.tsx` | KPI chargés indépendamment (un 403 `/audit-logs` ne vide plus le dashboard) |
| `frontend/src/pages/planning/Planning.tsx` | tolérance à l’échec de la liste employés |
| `frontend/src/pages/incidents/Incidents.tsx` | tolérance à l’échec des stats, de la liste secondaire et des alertes |
| `frontend/src/pages/projects/Projects.tsx` | `/clients/all` et `/projects/deleted` en `.catch(...)` sans masquer la liste |
| `frontend/src/services/api/procurement.api-service.ts` | payload commande : suppression de `items[].totalPrice` et `deliveredQuantity` |
| `backend/src/common/constants/permissions.ts`, `backend-fastapi/app/permissions.py`, `frontend/src/constants/permissions.ts` | `PROCUREMENT_MANAGER.projects.read` (parité des 3 couches) |
| `backend/src/config/throttle.ts`, `backend/src/modules/auth/auth.controller.ts` | variables d’environnement de throttling respectées |
| `backend/src/modules/files/files.controller.ts`, `dto/files.dto.ts` | upload multipart : fusion body/query et `isPublic` booléen |
| `backend/.gitignore` | exclusion de `backend/var/` (outbox OTP local) |

Tests de régression ajoutés : `procurement-reception-submit.test.tsx`, `procurement.api-service.test.ts`, `dashboard-partial-failure.test.tsx`, `planning-partial-failure.test.tsx`, `incidents-partial-failure.test.tsx`, `projects-permission-tolerance.test.tsx`, `throttle.spec.ts`, `file-upload-metadata.spec.ts`.

---

## 6. Résultats des suites

| Suite | Résultat |
|---|---|
| Santé backend / FastAPI / frontend | **200 / 200 / 200** |
| Comptes réels (`smartsite-qa-accounts.mjs`) | **21/21 OK** |
| QA base (`smartsite-qa.mjs`) | **117/117 OK, 0 échec** |
| QA étendue (`smartsite-qa-extended.mjs`) | **398/398 OK, 0 échec** |
| Comptes finaux (`qa-final-accounts.mjs`) | **18/18 OK** |
| Balayage UI admin et portail client | **21 écrans admin + 7 pages client OK**, hors 401 bootstrap attendus |
| Snapshot Mongo (`qa-final-db-snapshot.mjs`) | **16 collections cohérentes avec l’UI** |
| Backend NestJS (`npm test -- --run`) | **15 fichiers / 132 tests OK** |
| Frontend (`npm test -- --run`) | **24 fichiers / 169 tests OK** |
| FastAPI (`python -m pytest -q`) | **206 passed**, 1 avertissement pytest-asyncio (sans échec) |
| TypeScript (`npx tsc --noEmit -p tsconfig.app.json`) | **vert** |
| CI `deploy-gate` | **corrigé** : le `working-directory: backend` global a été supprimé et déclaré explicitement sur les 5 jobs backend ; le gate informational s’exécute désormais à la racine |

Les suites base et étendue ont été relancées sur une base déjà peuplée : elles réutilisent désormais les entités existantes au lieu de recréer des doublons, ce qui explique le passage de 109 à 117 contrôles réussis pour la suite base sans nouvelle modification applicative.

---

## 7. Conclusion

Le parcours complet frontend → NestJS → MongoDB et frontend → FastAPI a été exercé avec des comptes et des données réels de `smartsite_qa`. Les défauts d’intégration identifiés ont été corrigés et couverts par des tests de régression. La dernière campagne confirme **117/117**, **398/398**, **21/21**, **18/18**, un balayage UI complet sans erreur applicative, et toutes les suites de tests vertes. Le mode `demo` n’a pas été modifié fonctionnellement. Les correctifs sont livrés sur `main` / `qa/api-integration-fixes`, avec ce rapport comme seule mise à jour finale.
