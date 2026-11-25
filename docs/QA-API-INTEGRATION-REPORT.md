# Rapport QA — intégration API réelle (frontend / NestJS / FastAPI)

**Branche :** `qa/api-integration-fixes` (depuis `feature/backend-fastapi`)  
**Date :** 25 novembre 2026  
**Base de test :** `mongodb://127.0.0.1:27017/smartsite_qa` exclusivement. La base `smartsite_ai` n’a pas été modifiée.  
**Services :** backend NestJS `http://127.0.0.1:3000/api/v1`, service IA FastAPI `http://127.0.0.1:8001/api/v1`, frontend `http://localhost:5173`.  
**Mode :** `VITE_AUTH_MODE=api`. Le comportement `demo` (localStorage) reste intact ; chaque façade applicative conserve `isApiMode() ? apiService : mockService`.

---

## 1. Comptes réels utilisés

Les comptes ont été créés/vérifiés par `smartsite-qa-accounts.mjs` (**21/21 OK**) avec de vrais noms, e-mails et téléphones. Aucun compte ni jeu de données « demo » n’a été utilisé en mode API.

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

**Auth / OTP :** connexion réelle avec code OTP lu dans `backend/var/mail-outbox`. Le renvoi immédiat renvoie bien `429` (cooldown 60 s attendu). Les `401` bootstrap sur `/auth/me`, `/permissions/matrix` et `/permissions/overrides`, puis `/auth/refresh → 200`, sont le comportement attendu en mode API.

---

## 2. Données réelles vérifiées en base

| Domaine | Référence / id | Résultat observé |
|---|---|---|
| Client Atlas | `6b072efb28adeb2e87ceaf78` | 2 projets, avancement 43 % dans le portail Nour |
| Client STI | `6b072efb28adeb2e87ceaf7a` | projet Sfax, commandes et livraisons |
| Projet créé via UI admin | `PRJ-2026-0005` / `6b0747895639d6eb0d6a9ba0` | budget 3 500 000 DT, client STI, PM Amira, chef de chantier Karim |
| Tâche créée via UI | `6b0747a55639d6eb0d6a9ba3` | « Préparer le quai de décharge phase 2 », assignée à Mohamed Ayachi |
| Incident créé via UI | `INC-2026-0004` / `6b0748d85639d6eb0d6a9ba8` | equipment / high / open, dommages 2 500 DT, action corrective assignée à Karim |
| Notifications API → UI | `6b07491c5639d6eb0d6a9bb3`, `6b07491c5639d6eb0d6a9bb4` | « Tout marquer comme lu » → `read: true`, `readAt: 2026-11-25T20:46:31.907Z` |
| Matériaux | `MAT-CIM-001` / `6b072efc28adeb2e87ceaf8d`, `MAT-ACI-012` / `6b072efc28adeb2e87ceaf8f` | 2 matériaux, 1 735 unités, 1 rupture de stock |
| Achats | `PO-2026-0001`, `PO-2026-0003`, `PO-2026-0004` | 3 commandes, 13 K DT, 1 livraison, 3 demandes |
| Demande approuvée via UI | `MR-2026-0003` / `6b072f0728adeb2e87ceb045` | `SUBMITTED → APPROVED`, vérifié dans `material_requests` |
| Livraison réceptionnée via UI | `DL-2026-0002` / `6b074d485639d6eb0d6a9bc9` | voir §4 |
| Document RAG réel | `qa-rag-sfax-phase2.md` | 1 fragment, corpus FastAPI 4 → 5 |

---

## 3. Scénarios exécutés et résultats

### 3.1 Tableau de bord, planning, incidents

- **Karim (SITE_MANAGER)** : `TÂCHES EN RETARD 1`, employés `2`, stock `26 K DT`. Les zéros projet ne sont pas un bug : ils correspondent à son périmètre.
- **Amira (DIRECTOR)** : `PROJETS ACTIFS 3`, `BUDGET TOTAL 24.6 M DT`, audit `156`.
- **Planning** : `1 tâches au total`, tâche et employé réels affichés.
- **Incidents** : `INC-2026-0001` (`Chute de palettes sur la zone B`) bien affiché après chargement. Le diagnostic initial « 0 incident » venait d’une lecture DOM trop précoce, pas d’un défaut applicatif. Le widget secondaire (`notifyOverdueAlerts`) et les stats ne remettent plus la liste à zéro en cas d’échec.

### 3.2 Portail client

Nour (`Groupe Atlas Batiment`) : 2 projets, avancement 43 %, pages `/client/reports`, `/client/documents`, `/client/messages` accessibles avec les données réelles du client. Un `CLIENT` peut lire sa propre fiche `/clients/:id` sans la permission globale `clients.read`.

### 3.3 Achats et réception

- 3 commandes, valeur totale 13 K DT, 1 livraison initiale, 3 demandes.
- `MR-2026-0003` approuvée via l’UI puis vérifiée en Mongo.
- Règles métier confirmées : suppression d’incident seulement si `closed`, rapport validé non supprimable, suppression de commande seulement `DRAFT|REJECTED|CANCELLED`.
- Nouvelle livraison réelle `DL-2026-0002` créée via l’API, puis réceptionnée via l’UI (détail §4).

### 3.4 Service IA / FastAPI

- Upload via l’UI RAG du document réel `qa-rag-sfax-phase2.md` : indexé par FastAPI (1 fragment, corpus 4 → 5).
- Recherche « treuil quai phase 2 incident INC-2026-0004 » : 1 passage à **91 %**, temps 42 ms.
- Historique des recherches : 2 entrées après rechargement.
- Parité des permissions vérifiée entre NestJS et FastAPI (`PROCUREMENT_MANAGER.projects.read` ajouté des deux côtés).
- Absence confirmée (pas un bug) : recherche globale backend, conversations/tool-calling FastAPI, endpoints météo/GPS/paiement/chat/suivi temps réel/ML/Smart Score dédiés.

### 3.5 Throttling et upload

- `THROTTLE_AUTH_LIMIT`, `THROTTLE_LIMIT`, `THROTTLE_TTL_SECONDS` sont honorés ; `/auth/internal/session` utilise le preset global.
- `POST /files/upload` fusionne désormais `@Body()` et `@Query()` et convertit `isPublic: 'false'` en booléen.

---

## 4. Réception de livraison : bug trouvé et corrections

Trois défauts en chaîne ont été identifiés sur le parcours « Réceptionner la livraison » :

1. **Bouton inerte.** `FormActions` rend un bouton `type="submit"` mais le dialogue n’était pas un `<form>`. Aucun appel réseau n’était émis. Le dialogue est maintenant wraps dans `<form onSubmit={...}>` et `ReceiveDialog` est exporté pour test.
2. **Statut incompatible.** L’UI proposait « Réceptionner » pour une livraison `PARTIALLY_DELIVERED`, déjà clôturée côté backend (`/receive` n’accepte que `INSPECTION_PENDING`). En mode API, l’action est désormais masquée pour les livraisons terminales avec le libellé « Réception terminée » ; le comportement demo (réceptions incrémentales) est inchangé.
3. **Préconditions et payload.** L’adaptateur API enchaîne maintenant les vrais endpoints `dispatch` puis `inspect` avant `/receive`, et envoie `notes` (au pluriel) conformément à `ReceiveDeliveryDto`. Les quantités à réceptionner sont `deliveredQuantity` en mode API (quantité attendue sur la livraison) au lieu de `orderedQuantity - deliveredQuantity` (sémantique demo).

**Résultat réel après correction (`DL-2026-0002`) :**

- appels réseau : `GET /deliveries/:id` → `POST /dispatch` → `POST /inspect` → `POST /receive` (201), tous réels ;
- toast UI : « Réception partielle enregistrée pour DL-2026-0002. » ;
- Mongo `deliveries` : statut `PARTIALLY_DELIVERED`, `acceptedQuantity: 20`, notes « Réception QA du solde : 20 sacs conformes. », historique `SCHEDULED → IN_TRANSIT → INSPECTION_PENDING → PARTIALLY_DELIVERED` ;
- Mongo `purchase_orders` : `PO-2026-0001` livré `475 → 495` sacs ;
- Mongo `materials` : `Ciment Portland CEM I 42.5 R` stock `1735 → 1755` ;
- Mongo `stock_movements` : mouvement `IN` de 20, `previousStock: 1735`, `newStock: 1755`, clé d’idempotence `delivery:6b074d485639d6eb0d6a9bc9:6b072efc28adeb2e87ceaf8d`.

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
| QA base (`smartsite-qa.mjs`) | **109/109 OK** |
| QA étendue (`smartsite-qa-extended.mjs`) | **398/398 OK** |
| Backend NestJS (`npm test -- --run`) | **15 fichiers / 132 tests OK** |
| Frontend (`npm test -- --run`) | **24 fichiers / 169 tests OK** |
| FastAPI (`python -m pytest -q`) | **206 passed, 1 warning** (avertissement pytest-asyncio, sans échec) |
| TypeScript (`npx tsc --noEmit -p tsconfig.app.json`) | **vert** |

---

## 7. Conclusion

Le parcours complet frontend → NestJS → MongoDB et frontend → FastAPI a été exercé avec des comptes et des données réels de `smartsite_qa`. Les défauts d’intégration identifiés ont été corrigés et couverts par des tests de régression. Le mode `demo` n’a pas été modifié fonctionnellement. La branche `qa/api-integration-fixes` contient l’ensemble des correctifs et ce rapport.
