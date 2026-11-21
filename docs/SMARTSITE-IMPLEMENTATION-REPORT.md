# SmartSite AI — Rapport d'implémentation et de validation finale

> Date : 20 novembre 2026 · Branche : `feature/backend-fastapi`
>
> Périmètre : audit réel du dépôt, finalisation des parcours frontend, tests ciblés frontend/backend,
> CI racine, documentation de clôture et préparation Phase 7. **Aucun appel HTTP n'a été branché** et
> **aucun module IA n'est devenu un vrai modèle**.

---

## 1. État initial

L'audit a été réalisé **avant toute modification**, séparément des fichiers backend préexistants non
suivis. La matrice complète est conservée dans
[`docs/SMARTSITE-FINAL-AUDIT.md`](SMARTSITE-FINAL-AUDIT.md).

| Domaine | État observé avant corrections |
| --- | --- |
| Architecture | Trois composants autonomes (`frontend/`, `backend/`, `backend-fastapi/`), aucun appel HTTP frontal. À conserver. |
| Frontend | 5 fichiers de tests / 28 tests, type-check et build OK, 34 warnings lint. Parcours métier riches mais plusieurs bugs réels et permissions UI hétérogènes. |
| Backend NestJS | 21 tests unitaires (`utils.spec.ts`) ; `test:cov` fonctionnait mais ne couvrait que les utilitaires. RBAC déclaratif, périmètre client, upload et quelques permissions à corriger. |
| FastAPI | 29 tests pytest ; service de simulation autonome, sans auth, DB, persistance ni upload réel. |
| CI racine | 8 jobs backend/FastAPI seulement ; `frontend/**` absent des `paths`, aucun job frontend, artifact `backend/test-results` sans producteur. |
| Documentation | README unique déjà riche mais chiffres et statuts à réconcilier ; aucune matrice Phase 7 consolidée. |

**Priorités relevées** : sécurité backend (RBAC, IDOR, upload), cohérence des données (audit, KPI, stocks,
équipes), qualité de démonstration (permissions, erreurs, CRUD équipes), couverture de tests, CI frontend.

---

## 2. Fonctionnalités conservées

- Stack frontend inchangée : React 18, TypeScript 5.8, Vite 5, React Router 6, Tailwind 3, shadcn/ui,
  Radix, Zustand 5, TanStack Query 5, React Hook Form, Zod, Recharts, Leaflet, Vitest/Testing Library.
- Routes, templates, palette, thèmes clair/sombre, identité visuelle et composants partagés inchangés.
- Aucune bibliothèque ajoutée, aucun mock supprimé, aucun service dupliqué.
- `localStorage` reste derrière `storage.service.ts` avec le préfixe `smartsite_`.
- Les 7 rôles, 54 permissions et 17 groupes gardent les mêmes identifiants ; l'alignement est désormais
  vérifié par un test backend.
-Les trois projets restent séparés ; `backend/.github/`, `backend/test/*` et les autres travaux locaux
  préexistants n'ont pas été écrasés.
- IA explicitement simulée : Copilot (templates), RAG (scoring lexical), prédictions (règles), Computer
  Vision (détections scriptées), Tool Calling (outils démonstratifs), FastAPI (`simulated: true`).

---

## 3. Éléments terminés

| Domaine | Résultat livré |
| --- | --- |
| Audit réel | Matrice `Module / Fonctionnalité / État réel / Problème identifié / Action nécessaire / Priorité` livrée avant correction. |
| Parcours frontend | Achats, stocks, planning, incidents, reporting, audit, dashboard et équipes finalisés ; états de chargement, vide, erreur, messages de succès/échec, confirmations, permissions et pagination conservés/ajoutés. |
| Équipes | CRUD complet dans l'onglet existant de `/employees` : création, modification, suppression logique, consultation, activation/désactivation, recherche, filtres, tri, pagination, validation Zod, permissions, conflits. Aucune seconde entité `Team`. |
| Tests frontend | 3 fichiers ciblés ajoutés (16 tests) : workflows mock, achats/planning/incidents, IA/reporting. Total : **8 fichiers / 44 tests**. |
| Tests backend | 3 specs pures ajoutées (21 tests) : parité des permissions, transitions de statuts, crypto/politique de mot de passe. Total : **4 fichiers / 42 tests**. |
| CI | `.github/workflows/ci.yml` reste la source canonique : `frontend/**` ajouté aux `paths`, 4 jobs frontend, artifact `frontend-dist`, `if-no-files-found: ignore`, gate de déploiement dépendant des 11 jobs amont. **12 jobs** validés par parsing YAML. |
| Documentation | README réconcilié, addendum du rapport frontend, matrix et plan Phase 7, présent rapport. |
| Validation | Chaînes exactes frontend, backend et FastAPI exécutées avec succès (section 6). |

---

## 4. Bugs corrigés

| Fichier | Cause | Correction | Test / preuve |
| --- | --- | --- | --- |
| `frontend/src/services/mock/projects.mock-service.ts` | L'audit de restauration lisait l'état **après** mutation (`before = after`). | Capture du snapshot avant restauration. | Relecture du code + suite frontend complète ; pas de test dédié à la restauration. |
| `frontend/src/pages/projects/ProjectForm.tsx` | `!latitude` / `!longitude` rejetaient la coordonnée `0` ; le texte annonçait un code auto-généré alors que Zod l'exigeait. | Contrôles `Number.isFinite`, `code` optionnel à la création. | `tsc` + lint + build (aucun test unitaire de formulaire dédié). |
| `frontend/src/services/mock/client-scope.ts` | Comparaison invalide entre `teamIds` et les IDs **utilisateur** au lieu des IDs employé. | Comparaison supprimée ; périmètre résolu uniquement depuis `clientId` / `assignedProjects`. | `mock-workflows.test.ts` : périmètre CLIENT ambigu refusé, jamais de repli sur un autre client. |
| `frontend/src/services/mock/rag.mock.ts` | Priorité de `||` sur le ternaire dans le comparateur de tri. | Comparateur parenthesé, tri score/date correct. | `ai-reports.test.ts` : recherche lexicale, scores > 0, historique enregistré, requête vide rejetée. |
| `frontend/src/services/mock/delivery-tracking.service.ts` | `delayed` toujours à `0`. | Calcul réel depuis `estimatedArrival` / `deliveredAt`. | `procurement-planning-incidents.test.ts` : ETA/réception partielle cohérents. |
| `frontend/src/pages/materials/MaterialsEnhanced.tsx` | Les matériaux étendus supprimés étaient réinjectés depuis `extras`. | Le service redevient l'unique source de vérité. | Suite frontend complète ; cohérence vérifiée via les tests stocks/services. |
| `frontend/src/pages/progress/Progress.tsx` | Tri de la tendance sur une date formatée `dd/MM`. | Tri sur la date ISO puis formatage. | `procurement-planning-incidents.test.ts` + revue du composant. |
| `frontend/src/pages/incidents/IncidentDetail.tsx` | « Incident introuvable » s'affichait avant le bloc d'erreur et masquait le bouton « Réessayer ». | Bloc d'erreur déplacé avant l'état introuvable. | Suite frontend complète + garde de chargement. |
| `frontend/src/pages/audit/AuditLogs.tsx` | Export CSV inventait `userId = u1` et une IP fixe. | `currentUserId()` utilisé, IP fabriquée supprimée. | `mock-workflows.test.ts` : CSV avec utilisateur connecté, échappement des guillemets, en-tête français. |
| `frontend/src/services/mock/reports.mock-service.ts` | KPI/statuts/périmètre faux, séries statiques et fallback figé. | Recalcul depuis projets/tâches/incidents/commandes filtrés, suppression du fallback statique. | `ai-reports.test.ts` : KPIs, `projectsInScope = 1` avec filtre `p1`, CSV/JSON cohérents. |
| `frontend/src/pages/Dashboard.tsx` | KPI/panneaux pouvaient être exposés hors périmètre de droits. | Filtrage par permissions et périmètre CLIENT appliqué aux cartes. | Suite frontend complète ; revue RBAC. |
| `frontend/src/pages/ai/AICopilot.tsx`, `ComputerVision.tsx`, `Planning.tsx`, `MaterialsEnhanced.tsx`, `ToolCalling.tsx` | Actions sensibles pas toutes protégées par `Can` / confirmation / libellé « simulation ». | Gardes de permissions, confirmations et mentions de simulation ajoutées. | Suites frontend complètes ; `ai-reports.test.ts` vérifie l'étiquetage IA. |
| `frontend/src/pages/ai/ToolCalling.tsx` | Les callbacks async pouvaient mettre à jour l'état après démontage (`ReferenceError: window is not defined` en fin de test). | `mountedRef` respecté par `loadStats`, `loadHistory` et les exécutions d'outils. | 3 exécutions consécutives de `npm test` : aucune erreur post-teardown. |
| `frontend/src/services/mock/current-user.ts` | Un acteur explicite pouvait être écrasé par l'utilisateur courant. | L'acteur fourni conserve la priorité. | Tests des transitions (approbation `u2`, correcteur `u6`). |
| `frontend/src/services/mock/procurement.mock-service.ts` | `createPO` refusait un statut initial `DRAFT` pourtant valide. | `DRAFT` accepté. | `procurement-planning-incidents.test.ts` : cycle `DRAFT → PENDING_APPROVAL → APPROVED → SENT`. |
| `frontend/src/services/mock/employees.mock-service.ts` | Doublons de membres acceptés avant déduplication ; responsable hors membres possible. | Rejet explicite des doublons et du responsable externe. | `mock-workflows.test.ts` : 3 cas de création invalide rejetés. |
| `frontend/src/pages/employees/Employees.tsx` | CRUD équipes incomplet, pas de vue dédiée ni de recherche/tri/pagination/permissions. | Finalisation dans l'écran existant et le service existant. | `mock-workflows.test.ts` : création → renaming → toggle → suppression sans lien projet résiduel. |
| `.github/workflows/ci.yml` | Frontend jamais validé par la CI, paths filter incomplet, artifact sans producteur. | 4 jobs frontend, `frontend/**` dans push/PR, `frontend-dist`, `if-no-files-found: ignore`, gate mis à jour. | Parsing YAML : 12 jobs listés. |

---

## 5. Fichiers créés et modifiés

### Créés

**Documentation**

- `docs/SMARTSITE-FINAL-AUDIT.md`
- `docs/SMARTSITE-PHASE7-INTEGRATION.md`
- `docs/SMARTSITE-IMPLEMENTATION-REPORT.md` (ce fichier)

**Tests frontend**

- `frontend/src/test/mock-workflows.test.ts` — 6 tests (équipes, client scope, stocks, demandes, audit CSV).
- `frontend/src/test/procurement-planning-incidents.test.ts` — 5 tests (PO, réception, planning, avancement, incidents).
- `frontend/src/test/ai-reports.test.ts` — 5 tests (copilot, RAG, vision, KPI, exports).

**Tests backend**

- `backend/src/common/constants/permissions.spec.ts` — 7 tests (parité frontend/backend des 54 permissions, groupes, actions, matrice de rôles, invariants).
- `backend/src/common/constants/workflow-status.spec.ts` — 5 tests (graphes de transitions clos et vocabulaires uniques).
- `backend/src/common/utils/security-crypto.spec.ts` — 9 tests (HMAC OTP, SHA-256, jetons, Argon2id mocké, politique de mot de passe).

### Modifiés

**CI / documentation**

- `.github/workflows/ci.yml`
- `README.md`
- `docs/FRONTEND-REMAINING-WORK.md` (addendum final)

**Pages frontend**

- `frontend/src/pages/Dashboard.tsx`
- `frontend/src/pages/ai/AICopilot.tsx`
- `frontend/src/pages/ai/ComputerVision.tsx`
- `frontend/src/pages/ai/ToolCalling.tsx`
- `frontend/src/pages/audit/AuditLogs.tsx`
- `frontend/src/pages/employees/Employees.tsx`
- `frontend/src/pages/incidents/IncidentDetail.tsx`
- `frontend/src/pages/materials/MaterialsEnhanced.tsx`
- `frontend/src/pages/planning/Planning.tsx`
- `frontend/src/pages/progress/Progress.tsx`
- `frontend/src/pages/projects/ProjectForm.tsx`

**Services frontend**

- `frontend/src/services/mock/client-scope.ts`
- `frontend/src/services/mock/current-user.ts`
- `frontend/src/services/mock/delivery-tracking.service.ts`
- `frontend/src/services/mock/employees.mock-service.ts`
- `frontend/src/services/mock/procurement.mock-service.ts`
- `frontend/src/services/mock/projects.mock-service.ts`
- `frontend/src/services/mock/rag.mock.ts`
- `frontend/src/services/mock/reports.mock-service.ts`

### Non inclus volontairement

Travaux backend préexistants dans l'arbre de travail, **laissés tels quels à cette étape** :
`backend/src/common/utils/serialize.util.ts`, `backend/test/phase1-smoke.e2e-spec.ts`,
`backend/vitest.config.e2e.ts`, `backend/.github/`, `backend/test/auth.e2e-spec.ts`,
`backend/test/business.e2e-spec.ts`, `backend/test/global-setup.ts`, `backend/test/helpers/`,
`backend/test/probe-mms.mjs`, `backend/test/rbac.e2e-spec.ts`, `backend/test/setup-env.ts`.

> **Mise à jour (lot 7)** : tous ces chemins E2E sauf `backend/.github/` et
> `backend/test/probe-mms.mjs` ont depuis été intégrés, exécutés et poussés. Voir §17.

---

## 6. Tests réellement exécutés

Les trois chaînes obligatoires ont été exécutées à l'identique, dans cet ordre.

### Frontend

```text
cd frontend && npx tsc --noEmit -p tsconfig.app.json && npm test && npm run lint && npm run build
```

- `tsc` : **pass** (exit 0, aucune erreur).
- `npm test` : **Test Files 8 passed (8)**, **Tests 44 passed (44)**.
  - 5 fichiers historiques (28 tests) + 3 fichiers ajoutés (16 tests).
  - Warnings non bloquants : `punycode` déprécié, Browserslist ancien, React Router future flags.
  - Aucune erreur post-démontage après le correctif `ToolCalling.tsx`.
- `npm run lint` : **✖ 35 problems (0 errors, 35 warnings)**.
- `npm run build` : **✓ 3658 modules transformed.** / **✓ built in 14.08s**.

### Backend NestJS

```text
cd backend && npm test && npm run test:cov && npm run lint && npm run build
```

- `npm test` : **Test Files 4 passed (4)**, **Tests 42 passed (42)** (21 existants + 21 ajoutés).
- `npm run test:cov` : 42 tests passés, couverture v8 :

| Mesure | Résultat |
| --- | --- |
| Statements | **100 %** (116/116) |
| Branches | **94,93 %** (75/79) |
| Functions | **100 %** (25/25) |
| Lines | **100 %** (109/109) |

- `npm run lint` : **0 erreur**, warnings uniquement (imports inutilisés, spreads de classes,
  templates mail, etc.), exit 0.
- `npm run build` : **pass** (`nest build`, aucune sortie d'erreur).

### FastAPI

```text
cd backend-fastapi && python -m pytest -q
```

- **29 passed, 1 warning in 0.74s**.
- Warnings non bloquants : configuration `asyncio_default_fixture_loop_scope` non définie et
  `asyncio.get_event_loop_policy` déprécié (pytest-asyncio).

### CI

- Validation YAML réelle : `python -c "import yaml; ..."` → **12 jobs** :
  `frontend-typecheck`, `frontend-tests`, `frontend-lint`, `frontend-build`, `lint`, `build`,
  `unit-tests`, `e2e-tests`, `security`, `docker`, `fastapi-tests`, `deploy-gate`.
- Le résultat du runner GitHub distant n'a **pas** été lu : seules les exécutions locales font foi.

---

## 7. Ce qui reste

### Volontairement hors périmètre

| Élément | État |
| --- | --- |
| Branchement HTTP frontend → NestJS/FastAPI | **Non implémenté** par consigne ; préparé dans `docs/SMARTSITE-PHASE7-INTEGRATION.md`. |
| Vrais LLM, embeddings, modèles de vision | **Non implémentés** ; simulation déterministe conservée et étiquetée. |
| Export PDF | **Non implémenté** ; aucun ajout de bibliothèque non nécessaire. |
| Contrats/factures/paiements clients, pièces jointes réelles | **Non implémentés** (simulation volontaire). |
| Reset de démonstration en production | À neutraliser par un flag lors de l'intégration. |

### Lacunes connues à traiter ensuite

| Élément | Priorité | Suite proposée |
| --- | --- | --- |
| `@Roles()` absents des contrôleurs NestJS | Haute | Appliquer les permissions par route + tests e2e. |
| `clientId` fourni par le client dans 8 services backend | Haute | Dériver le périmètre du JWT uniquement. |
| Upload multipart (`@Query()`, 20 Mo vs 10 Mo, S3) | Haute | Corriger avant tout transfert réel. |
| Commentaires tâches (`tasks.read`) et `orders.update` inexistant | Haute | Corriger les permissions/IDs après vérification des usages. |
| `reports.export` déclaré mais inutilisé | Moyenne | Appliquer la garde sur l'export serveur. |
| FastAPI sans JWT, DB, rate limit, payload borné | Haute | Middleware JWT + schémas Pydantic limités + tests 401/403/422. |
| Schémas RAG/vision divergents | Moyenne | Contrat commun ou adaptateur unique. |
| i18n arabe/RTL et audit responsive/accessibilité exhaustif | Moyenne | Audit écran par écran, sans toucher au store existant. |
| CI distante complète | Information | À lire sur le runner GitHub après push. |

---

## 8. Intégration (préparation uniquement)

La matrice obligatoire est livrée dans
[`docs/SMARTSITE-PHASE7-INTEGRATION.md`](SMARTSITE-PHASE7-INTEGRATION.md) avec les colonnes :
`Frontend | Service mock actuel | Endpoint NestJS/FastAPI correspondant | Écart`.

Elle couvre : authentification, OTP, JWT/refresh/cookie, RBAC, périmètre client, domaines métier,
upload, audit, notifications temps réel, reporting, IA (Copilot, prédictions, RAG, Vision, Tool
Calling) et reset de démo. Le plan associé détaille : enveloppe HTTP et erreurs, pagination/filtres/tri,
multipart, intercepteur d'audit, WebSocket/SSE, validation du JWT NestJS côté FastAPI et RBAC IA.

**Aucun de ces éléments n'a été câblé** : le frontend continue de fonctionner exclusivement avec ses
services mock.

---

## 9. Commandes de référence

```bash
# Frontend (chaîne exacte validée)
cd frontend
npx tsc --noEmit -p tsconfig.app.json && npm test && npm run lint && npm run build

# Backend NestJS (chaîne exacte validée)
cd backend
npm test && npm run test:cov && npm run lint && npm run build

# Service FastAPI (chaîne exacte validée)
cd backend-fastapi
python -m pytest -q
```

Sous PowerShell, utiliser `cmd /c "cd <dossier> && ..."` car `&&` n'est pas un opérateur PowerShell
natif dans cette version.

---

## 10. Recommandations

1. **Avant tout branchement HTTP**, corriger les quatre écarts backend de priorité haute : RBAC
   déclaratif, périmètre `CLIENT`, upload, permissions tâches/commandes.
2. **Ne pas exposer FastAPI publiquement** tant que le JWT NestJS n'est pas validé et les payloads
   bornés ; conserver `simulated: true` dans les réponses.
3. **Migrer un domaine à la fois** derrière les signatures mock existantes, en exécutant à chaque étape
   la chaîne frontend exacte et les tests backend.
4. **Conserver le test de parité des permissions** comme garde-fou : tout nouvel identifiant doit être
   ajouté des deux côtés et vérifié par `permissions.spec.ts`.
5. **Remplacer l'audit navigateur par un intercepteur serveur** avant de permettre des écritures réelles ;
   ne jamais faire confiance à un `userId` ou une IP envoyés par le client.
6. **Garder les mocks pour les tests** même après migration : ils servent de référence de comportement et
   de filet de sécurité pour les parcours de démonstration.
7. **Lire le résultat de la CI distante** après le prochain push, puis archiver la preuve dans ce rapport.
8. **Commit/push effectués après confirmation** : les changements de cette passe ont été commités dans
   `3e33ef2` et poussés sur `origin/feature/backend-fastapi` ; les travaux backend préexistants restent
   exclus.

---

## 11. Suivi post-audit — Étape 1, lot 1 (20 novembre 2026)

Suite à la PHASE 0 (`docs/SMARTSITE-CURRENT-STATE-AUDIT.md`) et à l'accord pour lancer l'Étape 1,
le premier lot traite le risque **#B6 — fuite d'agrégats de rapports pour le rôle `CLIENT`**.

### Modifications

| Fichier | Changement |
| --- | --- |
| `backend/src/modules/reports/reports.service.ts` | `procurementByMonth(query, user)` résout désormais le périmètre via `resolveProjectScope(user, query.projectId)` et ajoute `projectId: { $in: scope }` au `$match`. Les commandes sans `projectId` sont exclues (données internes, fail closed). `stockAlerts(user)` retourne `[]` pour `CLIENT` : `Material` n'ayant pas de `projectId` (seulement un `warehouseId` optionnel), aucun sous-ensemble client fiable ne peut être dérivé. |
| `backend/src/modules/reports/reports-isolation.spec.ts` | **Nouveau** — 7 tests : 1 projet, 0 projet, tentative d'ID étranger, rôle interne sans filtre, rôle interne avec filtre, refus des alertes stock au CLIENT, conservation des alertes pour un rôle interne. |

### Fonctionnalités conservées

Aucune route, aucun identifiant de permission, aucun workflow, aucun mock ni aucun test existant n'a été
modifié. Les 189 endpoints, les 7 rôles / 54 permissions et le comportement des rôles internes restent
identiques. Le travail backend préexistant non commité n'a pas été touché.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx vitest run src/modules/reports/reports-isolation.spec.ts` | **1 fichier / 7 tests passés**. |
| `npm test` | **5 fichiers / 49 tests passés** (contre 4 / 42 avant le lot). |
| `npm run test:cov` | 5 fichiers / 49 tests passés. Couverture agrégée : **35,53 % statements (199/560)**, **21,98 % branches (91/414)**, **27,67 % functions (31/112)**, **40,12 % lines (187/466)**. |
| `npm run lint` | **0 erreur**, warnings uniquement. |
| `npm run build` | **`nest build` OK**. |
| `git diff --check` | **Aucune erreur**. |

**Explication de la baisse de couverture** : elle est un artefact de mesure, pas une régression.
Avant le lot, seuls 4 specs purement utilitaires étaient chargés (116 statements au dénominateur).
Le nouveau spec importe `reports.service.ts`, ce qui ajoute au dénominateur 9 modules de dépendances
(`projects.service.ts`, `pagination.dto.ts`, `business.exception.ts`, `mongo.util.ts`,
`serialize.util.ts`, schémas, etc.) : 560 statements. Les fichiers déjà couverts restent à 100 %
(`security/jwt.service.ts`, `utils/password-policy.util.ts`, `utils/time.util.ts`). Aucun test n'a été
supprimé ou affaibli pour masquer ce changement. Une couverture ciblée du service de rapports sera
ajoutée dans un lot ultérieur si elle est jugée nécessaire.

### Problèmes restants et risques

- #B6 reste à vérifier sur les autres modules (projets, notifications, documents, avancement, jalons).
- #B7 upload/delete de fichiers avec `projects.read`, #B8 13 DTO de transition, #B1-#B5 auth,
  #B9 commentaires de tâches, E2E non commités.
- Décision métier à confirmer : les commandes sans `projectId` n'apparaissent plus dans les rapports
  `CLIENT`, et les alertes de stock leur sont entièrement masquées. Si le portail client doit afficher
  des stocks, il faudra d'abord rendre `Material` ou `Warehouse` project-scoped, puis lever le fail closed.

### Prochain lot

#B7 — permissions d'upload, de métadonnées, de téléchargement et de suppression de fichiers.

---

## 12. Étape 1, lot 2 — Permissions d'écriture des fichiers (#B7)

### Écart détecté avant correction

L'option initialement recommandée (« passer upload/delete en `projects.update` ») a été écartée après
relecture de `backend/src/common/constants/permissions.ts:211-265` : `SITE_MANAGER`,
`PROCUREMENT_MANAGER` et `QHSE_MANAGER` ne détiennent pas `projects.update`. L'appliquer aurait
supprimé des capacités existantes (photos de chantier, pièces QHSE, documents d'achat), en violation
de la règle « ne jamais remplacer une implémentation fonctionnelle par une version simplifiée ».

### Modifications

| Fichier | Changement |
| --- | --- |
| `backend/src/modules/files/files.controller.ts` | `@Roles(...INTERNAL_ROLES)` sur `POST /upload` et `DELETE /:id`, en plus de `@Permissions('projects.read')` conservé. Les routes de lecture restent inchangées. |
| `backend/src/modules/files/files.service.ts` | `assertWritableActor()` rejette `CLIENT` avant toute validation, écriture disque ou accès DB dans `upload()` et `remove()` — défense en profondeur, y compris contre un override de permissions en base. |
| `backend/src/modules/files/files-write-isolation.spec.ts` | **Nouveau** — 7 tests : métadonnées des guards sur 5 routes, refus CLIENT avant effets de bord, conservation des capacités des rôles internes. |

### Résultat

- Catalogue des 54 permissions et 7 rôles **inchangé** ; 189 endpoints conservés.
- Lecture des fichiers toujours disponible pour `CLIENT` (portail client).
- Tous les rôles internes gardent exactement leurs droits d'upload/delete d'origine.
- Spec dédié **7/7** ; suite backend **6 fichiers / 56 tests passés** ; lint **0 erreur**, aucun nouveau
  warning ; `nest build` OK ; `git diff --check` propre.
- Couverture agrégée 34,08 % stmts / 19,43 % branches / 26,53 % funcs / 37,87 % lines : même artefact
  de dénominateur qu'au lot 1 (751 statements, contrôleur + service + audit désormais chargés).

### Reste ouvert

#B15 (limite Multer 20 Mo contre 10 Mo validés, driver S3 non configuré), #B6 sur les autres modules,
#B8 (13 DTO), #B1-#B5 (auth), #B9 (commentaires), E2E non commités. Si le portail client doit
permettre l'ajout de documents, une permission dédiée sera nécessaire avec migration documentée.

---

## 13. Étape 1, lot 3 — Validation des 13 transitions (#B8)

| Fichier | Changement |
| --- | --- |
| `material-requests/dto/material-requests.dto.ts` | Ajout de `MaterialRequestActionDto`, `MaterialRequestRejectActionDto` (`rejectionReason` obligatoire) et `MaterialRequestCancelActionDto`. |
| `purchase-orders/dto/purchase-orders.dto.ts` | Ajout de `PurchaseOrderActionDto` (note optionnelle). |
| `deliveries/dto/deliveries.dto.ts` | Ajout de `DeliveryActionDto` (note optionnelle). |
| Les 3 contrôleurs correspondants | Remplacement des 13 `@Body() body: { ... }` inline par ces classes DTO. Routes, statuts, permissions et audit inchangés. |
| `transition-dto-validation.spec.ts` | **Nouveau** — 9 tests : validation runtime (note, longueur, champs inconnus), motif de rejet requis, absence de corps inline résiduel. |

Résultat : spec dédié **9/9**, suite backend **7 fichiers / 65 tests passés**, lint **0 erreur** sans
nouveau warning, `nest build` OK. Couverture agrégée 33,55 % stmts / 19,43 % branches /
24,52 % funcs / 37,17 % lines (dénominateur 763 statements).
Risque assumé : les champs inconnus sont désormais rejetés par le `ValidationPipe` global ; un client
qui transmettait `status` dans le corps d'une action à statut fixe obtient désormais un 400.

Reste : #B1-#B5 (auth), #B9 (commentaires tâches), revue #B6 des autres modules, #B15, E2E.

---

## 14. Étape 1, lot 4 — Corrections d'authentification (#B1-#B5)

### Modifications réelles

| Fichier | Correctif |
| --- | --- |
| `auth.service.ts` | **#B1** : `registrationResponse(email)` unique pour les 3 issues (créé / doublon / conflit) — même message, même forme, email masqué issu de la valeur soumise (l'E2E existant l'attend). **#B3** : le ticket reset est revendiqué après la validation du mot de passe et avant l'écriture, avec `expiresAt` dans le filtre atomique. **#B5** : passe l'action CAPTCHA attendue à `assertValid`. |
| `otp.service.ts` | **#B2** : `attempts: { $lt: maxAttempts }` dans le `$inc` atomique de `verify()` ; échec → 400 « déjà utilisé » ou 429 « trop de tentatives » selon l'état relu. `resend()` applique la même logique à `resends < max` et à la fenêtre `lastSentAt <= cutoff`. |
| `token.service.ts` | **#B4** : lecture de `role`/`status`/`deletedAt` avant la rotation. Compte inactif ou supprimé → révocation de toute la famille avec motif `user_inactive`, 401, **aucun** nouveau jeton persisté et aucun JWT signé. Suppression du repli `?? 'CLIENT'` sur le rôle. |
| `captcha.service.ts` | **#B5** : `CAPTCHA_ACTIONS` exporté (`register`, `login`, `forgot_password`) ; `assertValid(token, ip, expectedAction)` vérifie l'action des jetons v3. Les jetons v2 (sans `score` ni `action`) restent acceptés pour ne pas casser la compatibilité. |
| `auth-security-regression.spec.ts` | **Nouveau** — 16 tests : non-énumération (3 cas), action CAPTCHA (4 cas), ticket reset (4 cas), courses OTP (3 cas), rotation inactive/deleted/active (3 cas). |

### Contraintes vérifiées

- Aucune route, aucun DTO de requête, aucune permission, aucun rôle ni aucune simulation modifié : 15 endpoints auth, 189 endpoints, 7 rôles / 54 permissions conservés.
- Le format de réponse `POST /auth/register` reste compatible avec l'E2E non commité (`registered: true`, `email` masqué) ; le message est désormais le même dans tous les cas.
- `TokenService.rotate()` révoque toute la famille pour un compte inactif (plus fort que l'ancienne révocation d'une seule session) ; c'est un renforcement volontaire documenté.
- Aucun secret, log ou configuration ajouté.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx vitest run src/modules/auth/auth-security-regression.spec.ts` | **1 fichier / 16 tests passés**. |
| `npm test` | **8 fichiers / 81 tests passés** (65 avant le lot). |
| `npm run test:cov` | 8 fichiers / 81 tests passés ; couverture **31,64 % statements (469/1482)**, **18,93 % branches (202/1067)**, **25,17 % functions (74/294)**, **34,18 % lines (454/1328)**. |
| `npm run lint` | **0 erreur** ; warnings uniquement, tous préexistants (dont `Types`, `durationToMs`, `PublicUser` dans `auth.service.ts`). |
| `npm run build` | **`nest build` OK**. |
| `git diff --check` | **Aucune erreur**. |

La baisse de couverture agrégée est encore un artefact de dénominateur (763 → 1482 statements) : le nouveau spec importe quatre services auth et leurs dépendances. Aucun test existant n'a été supprimé ou affaibli.

### Reste ouvert

#B9 (commentaires de tâches en `tasks.read`), revue #B6 sur les autres modules, #B15 (limites fichiers), E2E non commités. En Étape 2, le frontend devra générer ses jetons reCAPTCHA v3 avec les actions exactes `register`, `login`, `forgot_password` ; aucun générateur n'existe aujourd'hui, donc rien n'est cassé immédiatement. (Note : #B9 est traité au lot 5 ci-dessous.)

---

## 15. Étape 1, lot 5 — Permissions d'écriture des commentaires de tâches (#B9)

### Modifications réelles

| Fichier | Correctif |
| --- | --- |
| `tasks.controller.ts` | `POST /tasks/:id/comments` et `DELETE /tasks/:id/comments/:commentId` passent de `@Permissions('tasks.read')` à `@Permissions('tasks.update')`. `GET /tasks/:id/comments` reste en `tasks.read`. |
| `tasks-comment-permissions.spec.ts` | **Nouveau** — 6 tests : gardes des 3 routes, conservation de la capacité pour chaque rôle ayant `tasks.read`, refus persistant du CLIENT, invariant 7 rôles / 54 permissions. |

### Contraintes vérifiées

- Décision code-driven : la matrice réelle de `permissions.ts` donne `tasks.read` à SUPER_ADMIN, DIRECTOR, PROJECT_MANAGER et SITE_MANAGER. Les quatre ont aussi `tasks.update` : **aucun rôle ne perd la capacité de commenter**. PROCUREMENT_MANAGER, QHSE_MANAGER et CLIENT n'ont ni l'un ni l'autre.
- Aucune permission dédiée n'a été créée : le catalogue reste à 54 permissions et aucun identifiant n'a changé. C'est le même raisonnement que pour le lot 2.
- Le service n'a pas été touché : `addComment` garde `projects.assertProjectAccess`, `removeComment` garde sa règle auteur/modération. Seul le garde déclaratif du contrôleur a changé.
- Les 11 endpoints tâches et les 189 endpoints au total sont inchangés ; aucune simulation ni aucune donnée frontend n'est modifiée.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx vitest run src/modules/tasks/tasks-comment-permissions.spec.ts` | **1 fichier / 6 tests passés**. |
| `npm test` | **9 fichiers / 87 tests passés** (81 avant le lot). |
| `npm run test:cov` | 9 fichiers / 87 tests passés ; couverture **27,95 % statements (478/1710)**, **16,46 % branches (202/1227)**, **21,95 % functions (74/337)**, **30,44 % lines (463/1521)**. |
| `npm run lint` | **0 erreur** ; uniquement des warnings préexistants. |
| `npm run build` | **`nest build` OK**. |
| `git diff --check` | **Aucune erreur**. |

Comme pour les lots précédents, la variation de couverture agrégée est un artefact de dénominateur (1482 → 1710 statements) : le nouveau spec importe le contrôleur, la matrice `ROLE_PERMISSIONS` et les métadonnées des décorateurs. Aucun test existant n'a été supprimé ou affaibli.

### Reste ouvert

Revue #B6 terminée au lot 6 ci-dessous (les modules `documents` et `milestones` n'existent pas dans le dépôt : 26 modules réels). Restent #B15 (limites fichiers 10/20 Mo et driver S3), E2E non commités/non exécutés. Le point d'attention de l'étape 2 reste le câblage des jetons reCAPTCHA v3 (`register`, `login`, `forgot_password`) côté frontend.

---

## 16. Étape 1, lot 6 — Suite de l'isolation CLIENT (#B6)

### Périmètre de la revue

Toutes les routes accessibles à `CLIENT` d'après la matrice réelle (`projects.read`, `reports.read`, `notifications.read`) ont été examinées dans le code : `projects`, `notifications`, `reports`, `files`, ainsi que `auth/me`, `auth/sessions` et `settings/preferences` (sans garde de permission mais scopés sur l'utilisateur courant). Le dépôt contient 26 modules : **aucun module `documents` ni `milestones` n'existe** ; la liste anticipée dans les lots précédents était erronée et est corrigée.

### Modifications réelles

| Fichier | Correctif |
| --- | --- |
| `reports.service.ts` | `clientDashboard()` transmet désormais toujours le tableau `projectIds` (éventuellement vide) à `taskAggregation()`, au lieu de `null` quand le CLIENT n'a aucun projet. Le filtre `projectId: { $in: [] }` renvoie des totaux nuls au lieu des totaux **de tous les clients**. |
| `files.service.ts` | `assertAccess()` ne court-circuite plus sur `isPublic` pour un CLIENT. Auteur et rôles internes gardent l'accès ; un CLIENT doit posséder le projet lié. Fichier public sans projet → refus (fail closed). Décision utilisateur explicite. |
| `progress.service.ts` | `list()` et `stats()` calculent l'intersection entre `accessibleProjectIds()` et le `projectId` demandé, au lieu d'écraser le scope. Un ID arbitraire produit `$in: []` ; le comportement des rôles internes reste inchangé. |
| `README.md` | Documentation des fichiers mise à jour : `isPublic` autorise la lecture aux rôles internes mais ne dispense pas un CLIENT de la possession du projet. |
| `client-scope-regression.spec.ts` | **Nouveau** — 11 tests : dashboard 0/1 projet et sans `clientId`, fichiers publics (projet étranger / propre / sans projet / rôle interne), progression (ID arbitraire / projet autorisé / rôle interne). |

### Vérifiés sûrs, non modifiés

`projects.list/findAll/stats` (filtre `clientId`, retour vide sans `clientId`), `projects.findOne` (`assertProjectAccess`), `notifications` (scope `recipientId` sur count/list/detail), `reports.projectProgressTimeSeries`, `incidentTrend`, `budgetConsumption`, `procurementByMonth`, `stockAlerts`, `projectStatusDistribution`, `files.list` (`accessibleProjectIds`).

### Contraintes vérifiées

- Aucune route, permission, rôle, simulation ni valeur du catalogue modifié : 189 endpoints, 7 rôles / 54 permissions conservés.
- Le comportement des rôles internes est préservé : lecture des fichiers publics, progression filtrée par projet, agrégations non scopées.
- L'invariant « un CLIENT ne lit jamais les données d'un autre client » est désormais respecté sur les trois chemins identifiés.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx vitest run src/modules/client-scope-regression.spec.ts` | **1 fichier / 11 tests passés**. |
| `npm test` | **10 fichiers / 98 tests passés** (87 avant le lot). |
| `npm run test:cov` | 10 fichiers / 98 tests passés ; couverture **32,45 % statements (578/1781)**, **22,20 % branches (284/1279)**, **25,93 % functions (90/347)**, **35,20 % lines (559/1588)**. |
| `npm run lint` | **0 erreur** ; warnings préexistants uniquement. |
| `npm run build` | **`nest build` OK**. |
| `git diff --check` | **Aucune erreur**. |

La variation de couverture agrégée (1710 → 1781 statements) est encore un artefact de dénominateur : le nouveau spec importe trois services et leurs dépendances. Aucun test existant n'a été supprimé ou affaibli.

### Reste ouvert

#B15 (limite Multer 20 Mo vs service 10 Mo, driver S3 non configuré). L'intégration/exécution E2E est traitée au §17 ci-dessous. Les overrides de permissions stockés en MongoDB peuvent encore modifier les droits effectifs des rôles ; les tests unitaires prouvent le code, pas l'état d'une base de production.

---

## 17. Étape 1, lot 7 — Intégration et exécution de la suite E2E

### Contexte

L'audit de phase 0 avait relevé 11 chemins backend non suivis/modifiés, dont l'essentiel de la suite E2E (57 tests). Le lot 7 les intègre au dépôt, les exécute réellement et documente la dépendance fonctionnelle qui avait été découverte au préalable.

### Modifications réelles

| Fichier | Nature | Contenu |
| --- | --- | --- |
| `backend/vitest.config.e2e.ts` | Modifié | `globalSetup` + `setupFiles`, `fileParallelism: false`, `testTimeout` 60 s, `hookTimeout` 180 s. |
| `backend/test/global-setup.ts` | Nouveau | Démarre **un seul** `MongoMemoryServer` pour toute la suite et écrit son URI dans un fichier temporaire. |
| `backend/test/setup-env.ts` | Nouveau | Lit cette URI dans chaque worker, injecte `GLOBAL_MONGODB_URI`/`MONGODB_URI` et les variables de test (CAPTCHA désactivé, transport mail mémoire, transactions MongoDB désactivées, secrets de test). |
| `backend/test/helpers/test-app.helper.ts` | Nouveau | Fabrique l'application NestJS complète avec une base unique par `describe`, et fournit `seedAndMintToken()` pour créer un utilisateur et mint un access token JWT. |
| `backend/test/auth.e2e-spec.ts` | Nouveau | Inscription/connexion, email masqué, OTP, verrouillage, réinitialisation. |
| `backend/test/rbac.e2e-spec.ts` | Nouveau | Matrice 401/403, tentative d'élévation de privilèges par un CLIENT. |
| `backend/test/business.e2e-spec.ts` | Nouveau | Projets, commandes/stock, incidents et contrôle d'accès au niveau ressource. |
| `backend/test/phase1-smoke.e2e-spec.ts` | Modifié | Réutilise le serveur MongoDB global au lieu d'en créer un par fichier. |
| `backend/src/common/utils/serialize.util.ts` | Modifié | **Dépendance requise par les E2E** : les documents Mongoose hydratés sont convertis avec `toObject()` avant le parcours des clés, un `WeakSet` coupe les cycles, les clés `$*` (dont `$__`) sont ignorées. Sans ce correctif, la sérialisation échoue sur les réponses projet. |

### Dépendance `serialize.util.ts` — vérification réversible

Pour éviter d'intégrer un fichier sans preuve, la version commitée a été restaurée temporairement, la suite relancée, puis la version modifiée immédiatement remise en place :

- Avec la version commitée : **1 fichier échoué / 3 réussis**, **3 tests échoués / 48 passés / 6 ignorés**, dont `TypeError: Cannot read properties of undefined (reading 'id')` à `test/business.e2e-spec.ts:216`.
- Avec la version modifiée : **4 fichiers / 57 tests passés**.

Le fichier est donc inclus dans le commit E2E avec cette justification.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npm run test:e2e` | **4 fichiers / 57 tests passés** en 20,65 s. Avertissements Mongoose uniquement (`new` déprécié dans `findOneAndUpdate`/`findOneAndReplace`). |
| `npm test` | **10 fichiers / 98 tests passés**. |
| `npm run test:cov` | 10 fichiers / 98 tests passés ; couverture **32,45 % statements (578/1781)**, **22,20 % branches (284/1279)**, **25,93 % functions (90/347)**, **35,20 % lines (559/1588)**. |
| `npm run lint` | **0 erreur** ; warnings préexistants uniquement. |
| `npm run build` | **`nest build` OK**. |
| `git diff --check` | **Aucune erreur**. |

### Contraintes vérifiées

- Aucun secret ajouté : les secrets JWT/Mail utilisés sont des valeurs de test explicites, aucun `.env` n'est commité, aucun `VITE_*` n'est introduit.
- Aucune route, permission, rôle, simulation ni valeur du catalogue modifiée : 189 endpoints, 7 rôles / 54 permissions conservés.
- `backend/.github/` reste non suivi : le workflow racine `.github/workflows/ci.yml` reste la source canonique.
- `backend/test/probe-mms.mjs` reste non suivi : script de diagnostic ponctuel, sans rôle dans `test:e2e`.

### Reste ouvert

Étape 1 terminée. Restent hors de ce lot : #B15, résultat du CI GitHub distant non lu, exécution Python 3.11 en CI, et la sécurité FastAPI (étape 4). L'étape 2 doit câbler le client HTTP frontend et générer les jetons reCAPTCHA v3 avec les actions exactes `register`, `login`, `forgot_password`.

---

## 18. Étape 2, lot 1 — Client HTTP, configuration et reCAPTCHA v3

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/.env.example` | **Nouveau** — `VITE_AUTH_MODE=demo` (défaut), `VITE_API_BASE_URL=http://localhost:3000/api/v1`, `VITE_RECAPTCHA_SITE_KEY` vide. Uniquement des valeurs publiques. |
| `frontend/.gitignore` | **Modifié** — ignore `.env` et `.env.*`, autorise `.env.example`. Aucun `.env` n'est commité. |
| `src/lib/auth-config.ts` | **Nouveau** — `authMode()`, `isApiMode()` (toujours `false` sous Vitest), `apiBaseUrl()` (normalise le slash final), `recaptchaSiteKey()`. |
| `src/lib/auth-token.ts` | **Nouveau** — access token en mémoire uniquement ; `get/set/clearAccessToken`. |
| `src/lib/api.ts` | **Nouveau** — `fetch` avec `credentials: 'include'`, enveloppe déballée, `ApiError` typée, bearer en mémoire, refresh 401 **single-flight** et retry unique. |
| `src/lib/recaptcha.ts` | **Nouveau** — chargement différé du script v3, actions exactes `CAPTCHA_ACTIONS = { register, login, forgotPassword: 'forgot_password' }`, rejet d'une action inattendue. |
| `src/lib/api.test.ts` | **Nouveau** — 10 tests : config, enveloppe, erreurs, bearer, absence de token dans `localStorage`, non-refresh sur endpoint public, refresh concurrent unique, échec de refresh. |
| `src/lib/recaptcha.test.ts` | **Nouveau** — 5 tests : une action par endpoint, action invalide rejetée, aucun script chargé si la clé est vide. |

### Contraintes vérifiées

- Aucun secret : `VITE_*` est public par conception, les clés sont soit vides soit des valeurs de développement ; aucun `.env` n'est versionné et le `.gitignore` empêche un ajout accidentel.
- Aucun composant, store ou service mock modifié : les 44 tests initiaux passent toujours et l'identifiant frontend `u1` n'est pas mélangé à un `ObjectId`.
- Le mode test est verrouillé sur `demo` : une variable d'environnement ambiante ne peut pas faire appeler une API réelle par la suite Vitest.
- Le cookie de refresh reste HttpOnly côté navigateur ; le JavaScript ne lit ni n'écrit de refresh token.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npm test` | **10 fichiers / 59 tests passés** (8 fichiers / 44 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants (aucun nouveau). |
| `npm run build` | **OK** — 3658 modules transformés, 13,77 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Le client HTTP n'est pas encore utilisé par l'UI : le fournisseur `AuthProvider` d'API, l'état de challenge OTP dans le store et les écrans login/register/reset sont les lots 2 et 3. Aucune donnée métier n'est encore chargée depuis le backend (étape 3).

---

## 19. Étape 2, lot 2 — Fournisseur auth API et état OTP

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/auth.api-service.ts` | **Nouveau** — implémente `AuthProvider` et ajoute verify/resend OTP, forgot/reset, `me()`, `logoutAsync()`. `mapPublicUser()` convertit `PublicUser` en `User` sans jamais résoudre l'ObjectId dans un mock. |
| `frontend/src/services/api/auth.api-service.test.ts` | **Nouveau** — 11 tests : challenge de login, erreur 401 sans refresh, stockage du token, mapping du profil, actions CAPTCHA exactes, register sans session, reset, change-password, `me`, logout, membres demo inertes. |
| `frontend/src/stores/auth-store.ts` | **Modifié** — `loginChallenge`, `resetChallenge`, `isRestoring`, `verifyLoginOtp`, `resendLoginOtp`, `cancelLoginOtp`, `restoreSession`, `requestPasswordReset`, `verifyResetOtp`, `resetPassword`, `cancelPasswordReset` ; branchements API pour `register`, `changePassword`, `loginAsRole`, `logout`, `updateUser` ; `permissionsFor()` remplace l'écrasement systématique des permissions serveur. |
| `frontend/src/hooks/usePermission.ts` | **Modifié** — en mode API les hooks lisent `user.permissions` (serveur), en mode démo la matrice locale éditable reste utilisée. |
| `frontend/src/stores/auth-store.api.test.ts` | **Nouveau** — 9 tests avec `isApiMode()` simulé : OTP, permissions serveur, absence d'écriture dans les mocks, restauration, logout, reset. |

### Décisions documentées

1. **Permissions** : le backend est la source de vérité en mode API. `hydrate()` n'écrase plus les permissions reçues ; `hasPermission()` et `usePermission()` les lisent directement. Le mode démo garde la matrice éditable locale et ses 54 permissions, sans changement de comportement.
2. **Identifiants** : aucun `ObjectId` n'est converti en `u1`/`e1`/`p1` et inversement. `user.id` reste opaque, les raccourcis `loginAsRole` sont désactivés en API, et `updateUser()` refuse d'appeler le mock utilisateur avec un ObjectId.
3. **Reset** : le backend ne renvoie ni `challengeId` ni référence équivalente (mail = code seul). Le store conserve ce fait au lieu d'inventer une valeur ; l'écran de reset ne sera activé qu'après arbitrage (#F7).
4. **Persistance** : les challenges OTP/reset et `isRestoring` ne sont pas persistés. Le drapeau `isAuthenticated` persisté est explicitement ignoré en API tant que `restoreSession()` n'a pas validé le cookie de refresh.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npm test` | **12 fichiers / 79 tests passés** (59 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants. |
| `npm run build` | **OK** — 3663 modules transformés, 13,43 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Les écrans ne consomment pas encore ce fournisseur (#F8) : `Login.tsx` traite `otpRequired` comme une réussite, `Register.tsx` attend un auto-login supprimé côté API, et `App.tsx` n'appelle pas `restoreSession()`. Le lot 3 corrige ces points et arbitre #F7. Aucune donnée métier n'est chargée depuis le backend (étape 3).

---

## 20. Étape 2, lot 3 — Écrans auth, bootstrap et paramètres

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/pages/Login.tsx` | Écran OTP complet (email masqué, code, compte à rebours, renvoi, annulation), masquage des 7 raccourcis démo en API, demande de reset générique sans `challengeId`. |
| `frontend/src/pages/Register.tsx` | Validation alignée sur `RegisterDto` en API, succès → message backend + `/login` sans session ; parcours démo préservé. |
| `frontend/src/App.tsx` | `SessionBootstrap` exporté : `restoreSession()` au montage en API, garde `isRestoring` avant les routes, `ProtectedRoute` utilise `permissionsFor(user)`. |
| `frontend/src/pages/settings/Settings.tsx` | Profil verrouillé en API (aucun ObjectId envoyé au mock), changement de mot de passe via API avec politique 10–128, textes système conformes au mode réel. |
| `frontend/src/test/api-auth-screens.test.tsx` | **Nouveau** — 10 tests jsdom : OTP, renvoi/annulation, raccourcis démo, register API/démo, bootstrap, reset générique, paramètres. |

### Décisions documentées

1. **Aucun faux succès** : `otpRequired` n'authentifie jamais ; seule la vérification du code crée la session. `register()` en API redirige vers `/login` et n'ouvre aucune session.
2. **Aucun identifiant croisé** : les raccourcis démo et `updateUser()` restent inactifs en API ; aucun ObjectId n'atteint `usersMockService` ni `loginAsRole`.
3. **Permissions** : les gardes lisent `permissionsFor(user)` — backend en API, matrice locale en démo. Les 7 rôles et 54 permissions n'ont pas changé.
4. **Reset** : #F7 reste ouvert. L'UI API se limite à la confirmation générique ; aucun champ de code n'est activé tant que le backend ne fournit pas de référence sûre.
5. **Précision documentaire** : les mentions « backend absent » et « toutes les données en localStorage » présentes dans les paramètres sont désormais conditionnées au mode démo.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npm test` | **13 fichiers / 89 tests passés** (79 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants. |
| `npm run build` | **OK** — 13,31 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Le challenge de reset n'a toujours pas de référence exploitable côté backend (#F7). Les données métier restent mockées (étape 3), FastAPI reste non authentifié (étape 4) et les simulations IA restent étiquetées comme telles (étape 5).

---

## 21. Étape 3, lot 1 — Projets et référentiels réels

### Périmètre et écarts relevés dans le code

Le backend expose réellement `GET /projects`, `/projects/all`, `/projects/:id`, `/projects/stats`, `POST /projects`, `PATCH /projects/:id`, `DELETE /projects/:id`, ainsi que les routes `/clients`, `/users`, `/employees`, `/teams` et `/audit-logs`. Il n'existe **aucune** route de corbeille/restauration projet, aucune route d'historique projet dédiée et aucun champ `password` collecté par `Users.tsx` alors que `CreateUserDto` l'exige (corrigé au lot 7). Ces différences sont documentées dans la matrice d'état avant intégration ; aucun endpoint n'a été supposé ni le backend modifié.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/pagination.ts` | Normalisation commune `meta.limit`/`meta.pageSize` → `PaginatedResult.pageSize`. |
| `frontend/src/services/api/projects.api-service.ts` | Mapping `toApi()` backend vers `Project`, whitelist des champs DTO, stats réelles, histoire dérivée d'`audit-logs`, `getDeleted()` → `[]` et `restore()` → erreur explicite. |
| `frontend/src/services/api/clients.api-service.ts` | CRUD `/clients` et mapping sans repli vers `MOCK_CLIENTS`. |
| `frontend/src/services/api/users.api-service.ts` | `/users` via `mapPublicUser()`, `peekAll`/`peekByEmail` inertes, création refusée sans mot de passe. |
| `frontend/src/services/api/employees.api-service.ts` | Lecture `/employees/all`, `/employees`, `/teams/all` ; aucune écriture simulée. |
| `frontend/src/services/{projects,clients,users,employees}.service.ts` | Façades `isApiMode() ? adapter : mock` ; le mode démo garde toutes ses opérations. |
| `frontend/src/pages/projects/{Projects,ProjectForm,ProjectDetail}.tsx` | Passage aux façades ; bouton « Corbeille » masqué en API ; managers et référentiels chargés par ID opaque. |
| `frontend/src/pages/Dashboard.tsx`, `src/components/dashboard/CommandPalette.tsx` | Liste projets et recherche cross-entity via les façades. |
| `frontend/src/stores/auth-store.ts` | `updateUser()` appelle `usersService.update()` → `PATCH /users/:id` en API, plus d'erreur « étape 3 » pour ce parcours. |
| `frontend/src/stores/auth-store.api.test.ts` | Test adapté : `/users` est appelé et `usersMockService.update` reste intact. |
| `frontend/src/test/api-business.test.ts` | **Nouveau** — 9 tests de l'API boundary (whitelist, pagination, IDs, corbeille, stats, référentiels, refus d'écriture). |

### Décisions documentées

1. **Aucune écriture simulée en API** : les opérations sans endpoint réel échouent avec un message explicite plutôt que d'écrire `localStorage` ou de renvoyer un faux succès.
2. **IDs opaques** : aucun ObjectId n'est converti en `u1`/`p1`/`cl1`/`e1` et aucun ID démo n'est envoyé à un `@IsMongoId()`. Un projet API référence des employés et équipes lus depuis la même base.
3. **Stats et historique** : les compteurs indisponibles côté backend sont à zéro (jamais inventés) et l'historique projet est dérivé des vraies entrées d'audit ; un 403/404 renvoie une liste vide pour ne pas casser la fiche projet.
4. **Profil** : `updateUser()` utilise désormais la façade utilisateur ; la création d'utilisateur restait bloquée tant que le formulaire ne collectait pas le mot de passe requis par `POST /users` (corrigé au lot 7).
5. **Aucune dégradation démo** : aucune simulation, route, permission ni donnée `u1`/`p1` n'a été supprimée ; 7 rôles / 54 permissions inchangés.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npx vitest run src/test/api-business.test.ts` | **9/9** (après correction de `apiUnsupported<T>()` en promesse rejetée). |
| `npm test -- --run` | **14 fichiers / 98 tests passés** (89 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants. |
| `npm run build` | **OK** — 3672 modules, 28,28 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

À l'issue du lot 1, restaient à brancher : écritures employés/équipes, création d'utilisateur (mot de passe non collecté, corrigé au lot 7), planning, matériaux, achats, incidents, rapports, notifications et IA. #F7 et #F4 demeurent ouverts, FastAPI reste non authentifié (étape 4) et toute l'IA reste simulée et étiquetée (étape 5).

---

## 22. Étape 3, lot 2 — Écritures employés/équipes réelles

### Périmètre et écarts relevés dans le code

Les contrôleurs backend exposent bien `POST/PATCH/DELETE /employees` et `/teams`, mais **aucune route de bascule de statut** et **aucun endpoint de conflit d'équipe** n'existent. Le mode démo, lui, expose `toggleStatus()`, `toggleTeamStatus()` et `getTeamConflicts()` (calcul synchrone sur `localStorage`). Par ailleurs, `CreateTeamDto.leadId`/`projectId` exigent des ObjectId : un responsable vide produirait un 400 opaque. Ces différences sont documentées dans la matrice d'état avant action ; le backend n'a pas été modifié.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/employees.api-service.ts` | Écritures `POST/PATCH/DELETE /employees` et `/teams`, `GET/:id`, historique via `/audit-logs?module=Employees&search=<id>` ; whitelist stricte alignée sur les DTO, filtrage ObjectId de `projectIds`/`teamId`/`leadId`/`memberIds`, refus explicite d'un responsable vide. |
| `frontend/src/services/api/team-conflicts.ts` | **Nouveau** — dérivation pure des conflits d'équipe à partir des employés/projets déjà chargés depuis l'API ; aucun `localStorage`, aucun endpoint inventé. |
| `frontend/src/services/employees.service.ts` | Façade complétée : toutes les opérations démo/API délèguent au bon fournisseur ; `getTeamConflicts()` passe les lignes chargées en mode API. |
| `frontend/src/pages/employees/{Employees,EmployeeForm}.tsx` | Passage aux façades `employeesService`/`projectsService` ; les identifiants d'affectation viennent de la source de données active. |
| `frontend/src/test/api-business.test.ts` | Étendu de 9 à **19 tests** : écritures employés/équipes, whitelist, bascules par `PATCH`, conflits dérivés, historique d'audit. |

### Décisions documentées

1. **Aucun endpoint supposé** : les bascules utilisent le `PATCH /:id` existant avec le seul champ `status` ; les conflits sont calculés côté client sur les lignes chargées depuis l'API, jamais présentés comme une règle serveur.
2. **Garde UI conservée** : « Retirez l'employé de ses projets avant de le désactiver » reste vérifié côté adaptateur, avec mention explicite que le backend ne l'impose pas.
3. **Historique réel** : la fiche employé dérive des entrées d'audit `module=Employees` ; un 403/404 renvoie une liste vide pour ne pas casser l'écran, sans repli `localStorage`.
4. **IDs opaques et DTO** : aucun `e1`/`t1`/`p1` n'est envoyé à un `@IsMongoId()` ; le backend ne permettant pas de vider `leadId`, l'adaptateur refuse l'opération au lieu de la simuler.
5. **Aucune dégradation démo** : les 6 tests de cycle de vie équipe et les 44 tests initiaux restent inchangés ; 7 rôles / 54 permissions et simulations IA préservés.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npx vitest run src/test/api-business.test.ts` | **19/19**. |
| `npm test -- --run` | **14 fichiers / 108 tests passés** (98 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants. |
| `npm run build` | **OK** — 3673 modules, 13,66 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Planning, matériaux, achats, incidents, rapports, notifications et IA restent simulés en mode API ; la création d'utilisateur restait bloquée par le formulaire (mot de passe non collecté, corrigé au lot 7). #F7 et #F4 demeurent ouverts, FastAPI reste non authentifié (étape 4) et l'IA simulée (étape 5).

---

## 23. Étape 3, lot 3 — Tâches de planning réelles

### Périmètre et écarts relevés dans le code

`TasksController` expose le CRUD, les stats et une route de transition `PATCH /tasks/:id/status`, mais **pas de `/tasks/all` ni de route de réouverture**. La façade démo charge toutes les tâches en un appel, rouvre une tâche `DONE` en `TODO`, calcule `isLate` et renvoie des stats `todo/inProgress/done/blocked/overdue/late` ; le backend renvoie `{ total, overdue, byStatus }` et n'autorise que `DONE → IN_PROGRESS`. `Progress.tsx` dépend entièrement des mocks : il est laissé en démo pour éviter de mélanger des identifiants. Aucun endpoint n'a été supposé et le backend n'a pas été modifié.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/tasks.api-service.ts` | **Nouveau** — mapping des tâches API, `getAll()` par pagination de `GET /tasks` (100/page), `getStats()` depuis `byStatus`, whitelist DTO, filtrage ObjectId, `isLate` dérivé des dates. |
| `frontend/src/services/planning.service.ts` | **Nouveau** — façade démo/API des tâches ; les relevés d'avancement ne sont pas exposés comme réels. |
| `frontend/src/pages/planning/Planning.tsx` | CRUD, déplacements de colonne (`PATCH /:id/status`), réouverture et suppression via la façade ; projets/employés via leurs façades. |
| `frontend/src/pages/projects/ProjectDetail.tsx` | Tâches du projet chargées et créées via la façade. |
| `frontend/src/pages/Dashboard.tsx` | Compteurs tâches lus depuis `/tasks/stats` en mode API. |
| `frontend/src/test/api-business.test.ts` | Étendu de 19 à **26 tests** (pagination sans `/tasks/all`, `isLate`, stats, whitelist, transitions, IDs démo, suppression). |

### Décisions documentées

1. **Pas de faux `/tasks/all`** : `getAll()` parcourt les pages réelles de `GET /tasks` (limite 100, garde de 100 pages) ; aucun endpoint inaugural n'a été ajouté côté backend.
2. **Transitions authority** : la liste des 13 transitions du service NestJS fait foi ; les déplacements passent par le endpoint dédié et la réouverture API mène à `IN_PROGRESS` (le backend interdit `DONE → TODO`), différence explicitement documentée avec le mode démo.
3. **Stats mappées, pas inventées** : `byStatus` alimente `todo/inProgress/done/blocked`, `overdue` alimente aussi `late` ; aucun compteur inventé.
4. **IDs opaques** : seuls des ObjectId sont envoyés pour `projectId`/`assigneeIds`/`teamId`/`parentTaskId`/`dependencies` ; les champs démo (`isLate`, `comments` à l'écriture) sont écartés.
5. **Périmètre délimité** : les relevés d'avancement, les commentaires de tâches et les modules IA continuent d'utiliser les mocks ; le mode démo et ses tests restent inchangés.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npx vitest run src/test/api-business.test.ts` | **26/26**. |
| `npm test -- --run` | **14 fichiers / 115 tests passés** (108 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants. |
| `npm run build` | **OK** — 3675 modules, 24,38 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Relevés d'avancement (`/progress`) et commentaires de tâches, matériaux, achats, incidents, rapports, notifications et IA restent à brancher ; la création d'utilisateur restait bloquée (corrigé au lot 7). #F7 et #F4 demeurent ouverts, FastAPI reste non authentifié (étape 4) et l'IA simulée (étape 5).

---

## 24. Étape 3, lot 4 — Relevés d'avancement réels

### Périmètre et écarts relevés dans le code

`ProgressController` expose six routes réelles : `GET /progress`, `/progress/stats`, `/progress/:id`, `POST /progress`, `POST /progress/:id/validate`, `DELETE /progress/:id`. Il n'existe **ni endpoint d'historique ni endpoint de matériels par relevé** ; l'historique est donc dérivé de `GET /audit-logs?module=Progress`, comme pour les projets et employés. `CreateProgressUpdateDto` n'accepte qu'un `taskId` optionnel, alors que la démo stocke `taskIds[]` et `materialIds[]` ; le frontend réduit la sélection au premier taskId et ne prétend pas enregistrer les autres. Le backend exige `tasks.update` (et non `projects.update`) pour écrire un relevé et tire le validateur du jeton : `validatedById` n'est jamais transmis. Aucun endpoint n'a été supposé et le backend n'a pas été modifié.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/progress.api-service.ts` | **Nouveau** — mapping des relevés API, `getAll()` paginé via `GET /progress` (aucune route supposée), `getStats()`, `create/validate/delete`, whitelist `CreateProgressUpdateDto`, filtrage ObjectId, historique d'audit mappé (`CREATE`/`APPROVE`/`VALIDATE`/`DELETE`/`UPDATE`). |
| `frontend/src/services/progress.service.ts` | **Nouveau** — façade démo/API des relevés ; conserve l'intégralité du workflow localStorage en démo, délègue à l'API sinon. |
| `frontend/src/pages/progress/Progress.tsx` | Consomme les façades, lit l'identité depuis `useAuthStore` (plus de `currentUser()` de la démo), affiche les stats backend et adopte la garde `tasks.update` en API. |
| `frontend/src/test/api-business.test.ts` | Étendu de 26 à **36 tests** (pagination sans endpoint inventé, whitelist et premier taskId, refus des IDs démo/pourcentages hors bornes, validation sans `validatedById`, suppression, stats, historique d'audit, 403 → `[]`, absence d'endpoint matériels). |

### Décisions documentées

1. **Pas de faux endpoint** : la liste est parcourue page par page via `GET /progress?page=N&pageSize=100` ; aucune route `/progress/all`, d'historique ou de matériels n'est appelée.
2. **Un seul taskId** : la sélection démo `taskIds[]` est réduite au premier élément pour correspondre à `CreateProgressUpdateDto` ; les autres IDs ne sont pas envoyés et restent visibles dans le mode démo uniquement.
3. **Acteur serveur** : `validateProgress(id)` n'envoie aucun `validatedById` ; le backend attribue la validation au utilisateur authentifié via le jeton. Le verrouillage UI utilise l'identité réelle du store auth.
4. **Matériels vides en API** : faute d'endpoint par relevé, `getProgressMaterials()` renvoie `[]` plutôt que des IDs de la démo ; l'écran n'affiche donc pas de matériels fictifs.
5. **Historique tolérant** : un 403/404 sur `/audit-logs` (permission `audit.read` absente) donne un historique vide, sans casser l'écran de détail.
6. **Garde alignée** : en API, saisie et validation exigent `tasks.update`, comme le contrôleur ; la démo garde son garde-fou historique `projects.update`.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npx vitest run src/test/api-business.test.ts` | **36/36**. |
| `npm test -- --run` | **14 fichiers / 125 tests passés** (115 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants. |
| `npm run build` | **OK** — 3677 modules, 14,93 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Matériels par relevé et commentaires de tâches, ainsi que matériaux, achats, incidents, rapports, notifications et IA, restent à brancher ; la création d'utilisateur restait bloquée (corrigé au lot 7). #F7 et #F4 demeurent ouverts, FastAPI reste non authentifié (étape 4) et l'IA simulée (étape 5).

---

## 25. Étape 3, lot 5 — Notifications réelles

### Périmètre et écarts relevés dans le code

`NotificationsController` expose huit routes utilisables par l'UI (liste paginée, compteur, détail, marquage lu/non lu, suppression unitaire et totale) plus `POST /notifications`, réservé aux administrateurs et non exposé. Le service backend applique un filtre `recipientId = user.id` sur chaque lecture et écriture : contrairement à la démo, aucun `userId` ne doit être envoyé. Le frontend nomme ce champ `userId` et la démo le passe à chaque appel ; un mapping `recipientId → userId` est donc fait une seule fois dans l'adaptateur. Enfin, les préférences de notification vivent dans `localStorage` (`user_preferences`) et aucune route backend n'est branchée côté frontend : en API, la façade renvoie les valeurs par défaut en mémoire plutôt que d'écrire une clé avec un ObjectId. Le backend n'est pas modifié ; ce constat est corrigé au lot 6.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/notifications.api-service.ts` | **Nouveau** — mapping des notifications API, `list()` et `getAll()` par pagination de `GET /notifications` (aucune route supposée), `getUnreadCount()`, `getById()` (404 → `null`), marquage lu/non lu, suppressions, whitelist des filtres `ListNotificationsQueryDto`, validation des IDs avant HTTP. |
| `frontend/src/services/notifications.service.ts` | **Nouveau** — façade démo/API : délègue les lectures/écritures réelles, **ignore `userId` en API**, renvoie `DEFAULT_PREFERENCES` en mémoire et laisse la démo inchangée. |
| `frontend/src/pages/notifications/Notifications.tsx` | Liste, préférences, marquage lu/tout lu et suppression passent par la façade ; le filtrage local par catégories et les heures de silence restent identiques. |
| `frontend/src/components/dashboard/DashboardLayout.tsx` | Liste déroulante et compteur non lus passent par la façade. |
| `frontend/src/pages/Dashboard.tsx` | Notifications récentes du tableau de bord passent par la façade. |
| `frontend/src/test/api-business.test.ts` | Étendu de 36 à **43 tests** : pagination sans endpoint inventé, mapping `recipientId`, filtres DTO, compteur, mutations et leurs verbes, IDs démo refusés, préférences sans `localStorage`, 404 → `null`. |

### Décisions documentées

1. **Aucun faux endpoint** : la liste est parcourue avec `GET /notifications?page=N&pageSize=100` ; `POST /notifications` (admin) n'apparaît pas dans l'UI.
2. **Destinataire serveur** : `userId` est accepté pour la compatibilité des appels démo mais jamais transmis en API ; l'acteur est tiré du jeton par le backend. Un `u1` ne peut donc pas être assimilé à un ObjectId.
3. **Contrapartie de contrat** : `recipientId` est mappé vers `userId` dans l'adaptateur ; les catégories et priorités inconnues retombent sur `system`/`medium` plutôt que de faire échouer l'écran.
4. **Préférences non persistées en API** : faute de route branchée, la façade renvoie les valeurs par défaut en mémoire et n'écrit pas le catalogue démo avec un ObjectId ; l'écran de paramètres n'a pas été modifié. **Décision temporaire remplacée au lot 6**, qui branche les trois routes réelles `/settings/preferences`.
5. **Suppressions concurrentes** : un 404 sur `GET /notifications/:id` donne `null`, sans casser l'affichage.
6. **Mode démo préservé** : service localStorage, fils du portail, pushes locaux, catégories mute et heures de silence restent strictement inchangés (espions dans les tests).

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npx vitest run src/test/api-business.test.ts` | **43/43**. |
| `npm test -- --run` | **14 fichiers / 132 tests passés** (125 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants. |
| `npm run build` | **OK** — 3679 modules, 14,56 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Les préférences utilisateur sont désormais branchées au lot 6. Notifications temps réel, portail client/messagerie, matériels par relevé, commentaires de tâches, incidents, matériaux, achats, rapports et IA restent à brancher ; la création d'utilisateur restait bloquée (corrigé au lot 7). #F7 et #F4 demeurent ouverts, FastAPI reste non authentifié (étape 4) et l'IA simulée (étape 5).

---

## 26. Étape 3, lot 6 — Préférences utilisateur réelles

### Périmètre et écarts relevés dans le code

Le lot 5 avait documenté un repli temporaire : en API, les préférences étaient des valeurs par défaut en mémoire et `Settings.tsx` continuait d'appeler directement `settingsMockService` (localStorage). Or `SettingsController` expose déjà trois routes réelles : `GET /settings/preferences`, `PATCH /settings/preferences` et `POST /settings/preferences/reset`. L'acteur est dérivé du jeton, jamais du corps de requête, et `UpdateUserPreferencesDto` définit une whitelist stricte. Les routes plateforme `GET/PATCH /settings` forment un autre domaine et n'ont pas été touchées. Aucun endpoint n'a été supposé et le backend n'est pas modifié.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/settings.api-service.ts` | **Nouveau** — mapping du document backend vers `UserPreferences`, `getPreferences()`, `savePreferences()` (whitelist `UpdateUserPreferencesDto`) et `resetPreferences()` ; validation locale de `pageSize`, `language`, `theme` et `quietHours`, valeurs sûres sur réponse malformée. |
| `frontend/src/services/settings.service.ts` | **Nouveau** — façade démo/API : `settingsApiService` en API, `settingsMockService` inchangé en démo. Le `userId` est conservé pour la compatibilité des appels mais n'est jamais envoyé. |
| `frontend/src/pages/settings/Settings.tsx` | Chargement, sauvegarde et réinitialisation passent par la façade ; le message de sauvegarde distingue l'API du stockage local démo. |
| `frontend/src/services/notifications.service.ts` | Le centre de notifications délègue désormais ses préférences à `settingsService` au lieu de renvoyer des valeurs par défaut en mémoire. |
| `frontend/src/test/api-business.test.ts` | Étendu de 43 à **48 tests** : mapping du document API, aucune requête sans identifiant, whitelist du PATCH (`userId`/`updatedAt`/inconnus supprimés), rejet local des valeurs invalides, route de reset, valeurs sûres sur réponse malformée. |
| `frontend/src/test/api-auth-screens.test.tsx` | `settingsApiService` est mocké pour que les tests d'écrans API restent hors réseau après le branchement de `Settings.tsx`. |

### Décisions documentées

1. **Routes exactes** : seules les trois routes utilisateur de `SettingsController` sont appelées ; la configuration plateforme n'est pas concernée.
2. **Acteur serveur** : le `userId` démo est accepté pour la signature des appels mais jamais transmis ; un `u1` ne peut pas être assimilé à un ObjectId.
3. **Whitelist stricte** : huit booléens plus `quietHours`, `pageSize`, `language` et `theme` ; `userId`, `updatedAt` et tout champ inconnu sont supprimés avant HTTP.
4. **Façade unique** : la page de paramètres et le centre de notifications partagent `settingsService`, ce qui évite deux sources de vérité en API.
5. **Résilience d'affichage** : une réponse malformée retombe sur `pageSize: 20`, `language: 'fr'`, `theme: 'dark'` et des heures de silence `22:00`/`07:00` sans casser l'écran.
6. **Mode démo préservé** : `localStorage` (`smartsite_user_preferences`), les pushes locaux, les catégories mute et les heures de silence restent strictement inchangés (espions dans les tests).

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npx vitest run src/test/api-business.test.ts` | **48/48**. |
| `npm test -- --run` | **14 fichiers / 137 tests passés** (132 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants (`--quiet` sans erreur). |
| `npm run build` | **OK** — 3681 modules, 15,79 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Notifications temps réel, portail client/messagerie, matériels par relevé, commentaires de tâches, incidents, matériaux, achats, rapports et IA restent à brancher ; la création d'utilisateur est branchée au lot 7. #F7 et #F4 demeurent ouverts, FastAPI reste non authentifié (étape 4) et l'IA simulée (étape 5).

---

## 27. Étape 3, lot 7 — Création d'utilisateur API

### Périmètre et écarts relevés dans le code

`CreateUserDto` exige `password` (10–128 caractères) et `POST /users` applique une whitelist stricte, mais `Users.tsx` appelait encore `usersMockService` pour la liste, la création, la modification, la bascule de statut et la suppression. Son formulaire ne collectait aucun mot de passe : `usersApiService.create()` refusait donc toute création en mode API. Le bouton « Réinitialiser le mot de passe » n'écrivait que `lastLogin` dans le mock et le backend n'expose aucune route dédiée dans `/users`. Le backend n'a pas été modifié et aucun endpoint n'a été supposé.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/pages/users/Users.tsx` | Passage aux façades `usersService` et `isApiMode()` ; schéma Zod conditionnel (téléphone backend en API, mot de passe initial obligatoire **uniquement à la création API**), champ masqué en démo, mot de passe retiré avant l'appel au mock, bouton de reset masqué en API. |
| `frontend/src/services/api/users.api-service.ts` | Commentaire du contrat `POST /users` mis à jour : le mot de passe est désormais collecté par le formulaire en API. Aucun changement de whitelist ni de mapping. |
| `frontend/src/test/api-business.test.ts` | Étendu de 48 à **50 tests** : création API avec mot de passe et champs whitelistés (`userId`, `lastLogin`, champs inconnus supprimés), refus de création sans mot de passe avant tout HTTP, absence d'appel à `usersMockService.create()`. |

### Décisions documentées

1. **Routes exactes** : `Users.tsx` utilise la façade existante — `GET /users`, `POST /users`, `PATCH /users/:id`, `POST /users/:id/toggle-status` et `DELETE /users/:id`. Aucune route de réinitialisation n'est appelée en API.
2. **Mot de passe serveur** : en API, le formulaire exige 10 à 128 caractères, conformément à `CreateUserDto`. En démo, aucun champ n'apparaît et le mot de passe n'est jamais envoyé au mock ni persisté dans `localStorage`.
3. **Whitelist et IDs** : le corps `POST /users` ne contient que les champs autorisés par le DTO ; les identifiants démo (`u1`) et les champs inconnus sont supprimés par l'adaptateur, aucun ObjectId n'entre dans le catalogue `u1`/`u2`.
4. **Réinitialisation non simulée** : faute de route backend dans `/users`, le bouton démo est masqué en API plutôt que de laisser croire à un envoi d'email réel. Le parcours `/auth/forgot-password` reste générique (#F7).
5. **Aucune dégradation démo** : le formulaire sans mot de passe, le catalogue `u1`, le reset local et les simulations restent inchangés ; 40 routes, 7 rôles / 54 permissions préservés.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | OK, aucune erreur. |
| `npx vitest run src/test/api-business.test.ts` | **50/50**. |
| `npm test -- --run` | **14 fichiers / 139 tests passés** (137 avant le lot). |
| `npm run lint` | **0 erreur / 35 warnings**, tous préexistants (`--quiet` sans erreur). |
| `npm run build` | **OK** — 3681 modules, 14,12 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

La réinitialisation de mot de passe (#F7), les notifications temps réel, le portail client/messagerie, les matériels par relevé, les commentaires de tâches, les incidents, matériaux, achats, rapports et l'IA restent à brancher. #F4 demeure ouvert, #B15 reste non bloquant, FastAPI est désormais authentifié (étape 4, lot 1) et l'IA simulée (étape 5).

---

## 28. Étape 4, lot 1 — JWT FastAPI et échec fermé

### Périmètre et écarts relevés dans le code

Les 9 routes IA de `backend-fastapi` étaient publiques : aucun `Depends`, aucun `Bearer`, aucun secret et aucun test 401. `app/config.py` parsait les entiers avec `int()` nu (crash à l'import sur une valeur invalide), ne connaissait ni `JWT_ACCESS_SECRET` ni environnement de production et autorisait `CORS_ORIGINS=*`. Le backend NestJS signe pourtant ses access tokens en HS256 avec `JWT_ACCESS_SECRET`, `iss=smartsite-ai`, `aud=smartsite-web`, `sub`, `sid`, `jti`, `role` et `type=access`. La différence de langage interdit d'importer le code TypeScript : le contrat est donc réimplémenté avec la bibliothèque standard Python (`hmac`, `hashlib`, `base64`, `json`). Aucun routeur ni service de simulation n'a été modifié.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/config.py` | Ajout de `environment`, `jwt_access_secret`, `jwt_issuer`, `jwt_audience`, `ephemeral_secret` ; validation des entiers via `_positive_int()` ; refus de `CORS_ORIGINS=*` et de secret absent/court en production ; secret aléatoire éphémère uniquement en développement. |
| `backend-fastapi/app/security.py` | **Nouveau** — `verify_access_token()` : HS256, `hmac.compare_digest`, `exp`/`nbf`, `iss`, `aud` (chaîne ou liste), `sub`/`sid` non vides, `type=access` ; `require_access_token()` renvoie 401 avec `WWW-Authenticate: Bearer`. |
| `backend-fastapi/app/main.py` | `create_app(settings_override=None)` injecte les settings dans `app.state` ; `health` inclus sans dépendance, les 3 autres routeurs avec `dependencies=[Depends(require_access_token)]`. |
| `backend-fastapi/tests/conftest.py` | **Nouveau** — client de test isolé, signeur HS256 indépendant de `app.security`, fabrique de claims conformes au contrat NestJS. |
| `backend-fastapi/tests/test_security.py` | **Nouveau** — 33 cas : 9 routes × (sans jeton → 401 / jeton valide → succès), 9 variants de jetons invalides, audience liste, `/health` public, 4 cas de configuration fail-fast. |
| `backend-fastapi/tests/test_api.py` | Les 4 tests HTTP utilisent désormais les fixtures `client` et `auth_headers`. |
| `backend-fastapi/.gitignore`, `backend-fastapi/.env.example` | `.env`/`.env.*` ignorés (sauf `.env.example`) ; modèle de configuration sans valeur secrète réelle. |
| `backend-fastapi/README.md` | Auth documentée, tableau des endpoints avec colonne `Auth`, passage de 29 à 62 tests (puis 68 au lot 2), retrait de l'étape « JWT à ajouter ». |

### Décisions documentées

1. **Même secret que NestJS** : `JWT_ACCESS_SECRET`, `JWT_ISSUER` et `JWT_AUDIENCE` reprennent exactement les noms et valeurs par défaut de `backend/src/config/configuration.ts`. Aucun nouveau secret, aucun `VITE_*`, aucun secret journalisé.
2. **Échec fermé** : en l'absence d'en-tête Bearer ou sur n'importe quelle règle de validation, la réponse est un 401 générique. Le détail ne révèle pas quelle vérification a échoué.
3. **Refresh jamais accepté** : `type=refresh` est rejeté même si le jeton est signé avec le secret d'accès ; le secret de refresh n'est jamais lu par FastAPI.
4. **Développement non ambigu** : sans secret, un secret aléatoire local garde le service fermé ; les jetons NestJS ne sont pas acceptés tant que `JWT_ACCESS_SECRET` n'est pas défini. En production, l'absence de secret fait échouer le démarrage.
5. **Session non vérifiée** : FastAPI ne contacte pas MongoDB. Le `sid` doit être présent mais sa révocation n'est pas détectée ; un endpoint d'introspection NestJS sera nécessaire avant production.
6. **Simulation intacte** : aucun service IA, schéma Pydantic ou comportement déterministe n'a changé ; FastAPI reste non appelé par le frontend et l'IA reste étiquetée simulée.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && python -m pytest -q` | **62 passed** (29 existants + 33 sécurité), 1 warning `pytest-asyncio` non bloquant, 0,55 s. |
| `JWT_ACCESS_SECRET=<valeur CI> python -m pytest -q` | **62 passed**, 0,45 s — le secret global du workflow CI est compatible. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

À l'issue du lot 1, les docs `/docs`, `/redoc` et `/openapi.json` restaient publiques, `allow_headers` valait `"*"` et il n'y avait ni `TrustedHostMiddleware` (corrigés au lot 2). Restent le rate limit, les bornes sur `projects`/`materials`/`content`, l'enveloppe d'erreurs commune, l'introspection de session NestJS, #F7, #F4, #B15 et l'IA simulée (étape 5).

---

## 29. Étape 4, lot 2 — Surface d'attaque réduite

### Périmètre et écarts relevés dans le code

Le lot 1 avait protégé les routes mais laissé `/docs`, `/redoc` et `/openapi.json` publics, `allow_headers=["*"]` et aucun contrôle du `Host`. Le README annonçait d'ailleurs `/docs` comme point d'entrée. Aucun service IA ni schéma Pydantic n'est modifié dans ce lot.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/config.py` | `allowed_hosts` et `enable_docs` ajoutés au `Settings` ; listes CSV validées ; documentation forcément désactivée en production même si `SMARTSITE_ENABLE_DOCS=true`. |
| `backend-fastapi/app/main.py` | `docs_url`/`redoc_url`/`openapi_url` conditionnels ; `TrustedHostMiddleware` ajouté après CORS pour filtrer le `Host` en premier ; en-têtes CORS réduits à `Authorization` et `Content-Type`. |
| `backend-fastapi/.env.example`, `backend-fastapi/README.md` | Nouvelles variables documentées, `/docs` présenté comme opt-in développement, 68 tests annoncés (85 après le lot 3). |
| `backend-fastapi/tests/test_security.py` | Six cas : docs 404 par défaut, opt-in développement, hôte inconnu 400, preflight CORS strict (en-têtes requis, refus d'un en-tête arbitraire et d'une origine inconnue), docs interdits en production, hôtes configurables. |

### Décisions documentées

1. **Fail-closed documentaire** : sans `SMARTSITE_ENABLE_DOCS=true`, les trois routes de documentation n'existent pas (404), y compris en local.
2. **Production plus stricte** : même avec l'option activée, la documentation reste désactivée en production ; `CORS_ORIGINS=*` y est déjà refusé depuis le lot 1.
3. **Hôtes explicites** : `SMARTSITE_ALLOWED_HOSTS` remplace la liste par défaut (`localhost`, `127.0.0.1`, `testserver` pour les tests) ; un `Host` inconnu donne 400 via Starlette.
4. **CORS minimal** : seules les origines configurées et les en-têtes `Authorization`/`Content-Type` sont acceptés ; les en-têtes safelistés par le navigateur restent gérés par Starlette, mais aucun `*` n'est annoncé.
5. **Aucune régression IA** : les 9 routes protégées par JWT, `/health` public et les simulations étiquetées restent inchangés.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && python -m pytest -q` | **68 passed** (62 avant le lot + 6 nouveaux), 1 warning `pytest-asyncio` non bloquant, 0,69 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

À l'issue du lot 2, restaient ouverts : les bornes Pydantic et la limite de taille des documents RAG (traitées au lot 3), le rate limit, l'enveloppe d'erreurs commune, l'introspection de session NestJS, #F7, #F4, #B15 et l'IA simulée (étape 5).

---

## 30. Étape 4, lot 3 — Entrées Pydantic strictes et bornées

### Périmètre et écarts relevés dans le code

Les modèles de `app/schemas.py` laissaient passer des champs inconnus et n'imposaient aucune limite au nombre de projets/matériaux envoyés à `POST /predictions/recompute`, à la taille de `content` d'un document RAG ou à `sizeBytes` au-delà de la vérification métier de `vision.py`. `RagEngine` conservait tous les documents, tous les chunks et tout l'historique en mémoire sans plafond. La route de prédictions recevait deux paramètres de liste séparés, ce qui empêchait d'exprimer un `extra="forbid"` global sur le corps. Aucun endpoint n'a été inventé et aucun service de simulation n'a été réécrit.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/schemas.py` | `StrictModel` (`extra="forbid"`) dont héritent les 15 modèles ; `PredictionInput` regroupe `projects` et `materials` ; bornes sur IDs (128), noms (200), listes de prédictions (200 each), contenu RAG (20 000), `topK` (1–20), `sizeBytes` (≤ upload max), `contentType` (100), `projectId` (128). |
| `backend-fastapi/app/config.py` | `max_prediction_projects`, `max_prediction_materials`, `rag_max_documents`, `rag_max_content_chars`, `rag_max_chunks_per_document`, `rag_max_history`, tous validés par `_positive_int()` et exposés dans `.env.example`. |
| `backend-fastapi/app/routers/predictions.py` | Un unique corps `PredictionInput`; la JSON valide reste `{"projects":[…],"materials":[…]}`. |
| `backend-fastapi/app/services/rag.py` | `RagEngine(settings_override, seed=True)` refuse un corpus plein ou un document dépassant le nombre de chunks autorisé, tronque l'historique à `rag_max_history` et comptabilise toutes les recherches dans `_search_count` (utilisé par `stats().searches`). |
| `backend-fastapi/tests/test_services.py`, `tests/test_security.py`, `tests/test_api.py` | 17 nouveaux cas : champs inconnus, listes trop longues, contenu RAG trop long, valeurs malformées, limite de config invalide, plafonds RAG ; la borne `sizeBytes` déplace le rejet HTTP de 400 vers 422 tout en gardant un test unitaire de la garde métier via `model_construct`. |
| `backend-fastapi/README.md`, `.env.example` | Nouvelles variables, comportement 422, plafonds RAG et passage de 68 à 85 tests documentés. |

### Décisions documentées

1. **Refus des champs inconnus** : tout modèle qui reçoit des données externes hérite de `StrictModel` ; une clé superflue dans un corps JSON donne 422. Les query params ne sont pas concernés (aucun champ métier ajouté).
2. **Bornes au démarrage** : les limites sont lues depuis l'environnement au chargement de `app.config`. Un changement à chaud nécessite un redémarrage ; c'est cohérent avec le reste de la configuration.
3. **JSON inchangé** : `PredictionInput` n'est qu'une factorisation du corps existant. Aucun champ requis supplémentaire, aucun renommage, aucune réponse modifiée.
4. **RAG borné sans perte de mesure** : l'historique affiché est tronqué mais `stats().searches` compte toujours toutes les recherches. Le comptage total est explicitement testé.
5. **Simulation intacte** : mêmes règles de score, même découpage 420/60 par défaut, mêmes citations, mêmes `simulated: true` / `mode: simulation-lexicale`. FastAPI reste non appelé par le frontend.
6. **Étapes suivantes préservées** : le rate limit, le corps HTTP brut et l'enveloppe d'erreurs commune ne sont pas traités ici pour garder un lot cohérent et vérifiable.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && python -m pytest -q` | **85 passed** (68 avant le lot + 17 nouveaux cas), 1 warning `pytest-asyncio` non bloquant, 0,78 s. |
| `JWT_ACCESS_SECRET=<valeur CI> python -m pytest -q` | **85 passed**, 0,84 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Le rate limiting, une limite brute de taille du corps HTTP, l'enveloppe d'erreurs commune, l'introspection de session NestJS, #F7, #F4, #B15 et l'IA simulée (étape 5) demeurent ouverts.

---

## 31. Étape 4, lot 4 — Rate limiting et erreurs normalisées

### Périmètre et écarts relevés dans le code

Après le lot 3, `FastAPI` renvoyait encore des erreurs sous la forme `{"detail": ...}` (texte ou
dictionnaire selon la route), tandis que NestJS utilise une enveloppe
`{ success, statusCode, message, error, ... }`. Aucune limite de débit n'existait : un jeton valide
pouvait appeler les 9 routes IA sans quota. Les valeurs d'erreur Pydantic pouvaient inclure la
valeur reçue (`input`) et un contexte interne (`ctx`), risquant de renvoyer un secret soumis par
erreur. Aucun endpoint métier n'a été créé ni aucune simulation réécrite.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/rate_limit.py` | **Nouveau** : `RateLimiter` thread-safe à fenêtre fixe (60 requêtes / 60 s par défaut), nettoyage des clés expirées, dépendance `rate_limit_dependency` appliquée après le JWT. Clé `sub:{sub}\|sid:{sid}`. En-têtes `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` et `Retry-After` sur la réponse 429. |
| `backend-fastapi/app/errors.py` | **Nouveau** : enveloppe `{success,statusCode,code,message,errors,requestId,path,timestamp}` et `X-Request-Id`. Handlers pour `StarletteHTTPException`, `RequestValidationError` et `Exception`. Le handler de validation réduit chaque erreur à `{field,message,type}` sans `input`/`ctx`. |
| `backend-fastapi/app/main.py` | Installe les handlers, stocke `app.state.rate_limiter`, ajoute `Depends(rate_limit_dependency)` aux routeurs `predictions`, `rag` et `vision`. `/api/v1/health` reste hors dépendances. |
| `backend-fastapi/app/config.py` | `rate_limit_enabled` (défaut `true`), `rate_limit_requests` (60), `rate_limit_window_seconds` (60), parsing booléen tolérant (`0/false/no/off` désactivent) et entiers positifs validés au démarrage. |
| `backend-fastapi/app/security.py` | Les 401 portent désormais un objet `detail` avec `code` (`auth.required` ou `auth.invalid_token`), `message` et `errors`, tout en conservant `WWW-Authenticate: Bearer`. |
| `backend-fastapi/app/routers/rag.py`, `app/routers/vision.py` | Codes métier `rag.document_rejected`, `rag.document_not_found` et `vision.invalid_request` pour les 400/404 métier existants. |
| `backend-fastapi/tests/test_rate_limit_errors.py` | **Nouveau** : 11 cas couvrant la fenêtre fixe, l'enveloppe 429 et ses en-têtes, l'isolation par session, la désactivation, l'exemption de `/health`, la configuration par variables d'environnement et les enveloppes 401/400/404/422/404 générique. |
| `backend-fastapi/.env.example`, `backend-fastapi/README.md` | Trois variables documentées, comportement 429/enveloppe expliqué, passage de 85 à 96 tests et avertissement multi-workers. |

### Décisions documentées

1. **Comptage après authentification** : un appel sans JWT valide est rejeté en 401 et ne consomme pas le quota d'une session.
2. **Clé de session** : le quota est attaché à `sub` et `sid` du jeton vérifié, pas à l'adresse IP ; deux sessions du même utilisateur ont donc des compteurs distincts.
3. **Fenêtre fixe** : suffisante pour protéger le service local sans nouvelle dépendance. Le prix est une possible rafale aux frontières de fenêtre, documentée comme limite.
4. **Erreurs sans fuite** : les erreurs de validation n'exposent que le champ et le type ; ni la valeur reçue, ni `ctx`, ni stack n'est renvoyée. Le 500 générique ne journalise pas non plus le détail.
5. **Simulation préservée** : aucune règle de prédiction, aucun chunking, aucune citation ni étiquette `simulated` / `mode=simulation-lexicale` n'a changé. FastAPI reste non appelé par le frontend.
6. **Déploiement** : le limiteur en mémoire est volontairement par instance ; un multi-workers doit le remplacer par un store partagé. La révocation `sid` nécessite toujours un endpoint d'introspection NestJS.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && python -m pytest -q` | **96 passed** (85 avant le lot + 11 nouveaux cas), 1 warning `pytest-asyncio` non bloquant, 1,10 s. |
| `$env:JWT_ACCESS_SECRET='<valeur CI>'; python -m pytest -q` | **96 passed**, 1,04 s. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

La limite brute du corps HTTP, la concurrence `RagEngine`, le RBAC côté FastAPI, l'introspection de session NestJS, le store de rate limit partagé, la vérification Python 3.11 sur le runner CI, #F7, #F4 et l'IA simulée (étape 5) demeurent ouverts. #B15 (limite d'upload) est traité au lot suivant.

---

## 32. Complément — alignement de la limite d'upload (#B15)

### Écart constaté

`FilesController.upload()` portait un plafond Multer codé en dur à 20 Mo, tandis que
`FilesService` validait `storage.maxUploadMb` (10 Mo par défaut). Un fichier de 15 Mo était donc
accepté par le middleware avant d'être rejeté par le service, gaspillant de la mémoire et rendant
le comportement imprévisible selon la configuration. Le driver S3 reste volontairement non configuré.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend/src/modules/files/file-upload-options.ts` | **Nouveau** : `fileUploadLimits(maxUploadMb)` convertit `MAX_UPLOAD_MB` en octets avec repli sûr à 10 Mo. |
| `backend/src/modules/files/files.module.ts` | `MulterModule.registerAsync()` injecte `ConfigService` : la limite Multer suit désormais la même configuration que le service. |
| `backend/src/modules/files/files.controller.ts` | Suppression du plafond littéral `20 * 1024 * 1024` ; le commentaire renvoie vers la configuration. |
| `backend/src/modules/files/file-upload-options.spec.ts` | **Nouveau** : 3 tests (valeur configurée, repli invalide, câblage réel `MULTER_MODULE_OPTIONS`). |

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend && npm test -- --run src/modules/files/file-upload-options.spec.ts src/modules/files/files-write-isolation.spec.ts` | **10 passed** (2 fichiers). |
| `cd backend && npm test` | **11 fichiers / 101 tests passés** (98 avant le lot + 3). |
| `cd backend && npm run lint` | 0 erreur ; warnings préexistants uniquement. |
| `cd backend && npm run build` | OK. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Le stockage objet S3/minIO reste différé. La limite d'upload est désormais unique et configurée ;
le fonctionnement local reste inchangé.

---

## 33. Étape 7, lot UX — navigation, gardes et isolation de la palette

### Écarts constatés

La visibilité de la sidebar (`utils/nav-access.ts`) et les gardes de routes (`App.tsx`) étaient
définis séparément : les écrans IA annonçaient des entrées de menu sans `permission`, alors que les
routes exigeaient `ai.read` / `ai.use`. `/unauthorized` renvoyait systématiquement vers `/dashboard`,
ce qui bouclait pour un `CLIENT` et pour un utilisateur non connecté. Enfin, la palette de commandes
(`⌘K`) lançait une recherche portefeuille (`projects`, `clients`, `suppliers`, …) même pour un
`CLIENT`, exposant des libellés d'autres clients en mode démo.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/constants/route-access.ts` | **Nouveau** : `NAV_ROUTE_GUARDS` / `routeGuard()` — source unique des gardes partagée par `App.tsx` et les tests de parité. |
| `frontend/src/constants/navigation.ts` | Les entrées IA déclarent `ai.read` (lecture) et `ai.use` (exécution) ; `Achats` accepte `orders.read` **ou** `deliveries.read` ; rôles internes/client centralisés. |
| `frontend/src/App.tsx` | Toutes les routes de la navigation utilisent `routeGuard(path)` ; `PublicRoute` utilise le même helper de destination. |
| `frontend/src/utils/home-route.ts` | **Nouveau** : `homePathFor()` — CLIENT → `/client/overview`, rôles internes → leur accueil, non connecté → `/login`. |
| `frontend/src/pages/Unauthorized.tsx` | Lien de retour déterminé par le rôle réel, sans boucle. |
| `frontend/src/components/dashboard/CommandPalette.tsx` | Recherche entité et actions rapides désactivées pour `CLIENT` ; la navigation reste filtrée par les permissions. |
| `frontend/src/pages/users/Users.tsx` | Message de réinitialisation démonstration explicite (aucun email réellement envoyé). |
| `frontend/src/test/route-access.test.ts`, `nav-rbac.test.tsx`, `command-palette.test.tsx` | **Nouveaux/étendus** : parité nav↔routes, permissions IA, boucle `/unauthorized`, isolation palette (10 tests). |

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd frontend && npx tsc --noEmit` | OK. |
| `cd frontend && npm test -- --reporter=dot` | **16 fichiers / 149 tests passés** (139 avant le lot + 3 parité + 5 UI + 2 palette). |
| `cd frontend && npm run lint` | 0 erreur, 35 warnings préexistants. |
| `cd frontend && npm run build` | OK (3683 modules). |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

La production hardening FastAPI et les adaptateurs métier restent à traiter ; `#F7` est clos ci-dessous.

---

## 34. Étape 2, lot `#F7` — référence de reset transmise uniquement par email

### Écarts constatés

`POST /auth/forgot-password` renvoyait une réponse générique (anti-énumération) mais n'exposait
aucune référence exploitable. Le frontend affichait donc « la saisie du code sera disponible dans
une prochaine version » : la réinitialisation par API n'était pas utilisable de bout en bout.
La `challengeId` est un `ObjectId` généré côté serveur ; elle ne doit ni être devinée par le client,
ni apparaître dans une réponse HTTP, ni être journalisée.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend/src/modules/auth/auth.service.ts` | `forgotPassword()` et `resendOtp()` transmettent la vraie `challengeId` à `sendOtpMail()` uniquement pour `reset-password` ; la réponse HTTP reste `{ sent, message }`. |
| `backend/src/modules/mail/mail.templates.ts` | Le template `reset-password` affiche « Référence de réinitialisation » + code en HTML (échappement via `infoRow()`) et en texte brut. |
| `backend/src/modules/mail/mail.templates.spec.ts` | **Nouveau** : 2 tests (présence référence/code, échappement HTML). |
| `backend/src/modules/auth/auth-security-regression.spec.ts` | **Nouveau lot** : 3 tests (référence dans l'email mais pas dans la réponse, réponse identique pour compte inconnu, référence seulement sur un resend `password_reset`). |
| `backend/test/auth.e2e-spec.ts` | La réponse générique est comparée entre deux emails inconnus ; nouveau parcours réel : register → forgot → lecture de l'outbox mail → verify-reset-otp → rejet de la réutilisation et d'une référence mal formée. |
| `frontend/src/stores/auth-store.ts` | `ResetChallengeState` ne contient plus `challengeId` ; `verifyResetOtp(code, reference)` valide le format 24 hex, puis délègue à l'API. |
| `frontend/src/pages/Login.tsx` | Trois étapes explicites : demande générique → saisie « référence + code » reçus par email → nouveau mot de passe. Aucun identifiant n'est fabriqué côté client. |
| `frontend/src/stores/auth-store.api.test.ts`, `frontend/src/test/api-auth-screens.test.tsx` | Tests adaptés au parcours explicite et ajout d'un test de référence mal formée. |

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend && npm test` | **12 fichiers / 106 tests passés** (101 avant le lot + 5). |
| `cd backend && npm run test:e2e` | **4 fichiers / 58 tests passés** (57 avant le lot + 1). |
| `cd backend && npm run lint` | 0 erreur ; warnings préexistants (dont un nouveau `no-base-to-string` sur le champ optionnel, cohérent avec les autres champs du template). |
| `cd backend && npm run build` | OK. |
| `cd frontend && npx tsc --noEmit` | OK. |
| `cd frontend && npm test -- --reporter=dot` | **16 fichiers / 150 tests passés** (149 avant le lot + 1). |
| `cd frontend && npm run lint` | 0 erreur, warnings préexistants. |
| `cd frontend && npm run build` | OK (13,63 s). |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

La production hardening FastAPI, les adaptateurs métier et l'IA réelle restent à traiter. Les
émails restent simulés en transport `console`/`memory` hors SMTP configuré : `#F7` garantit le
canal de confiance, pas la délivrance effective.

---

## 35. Étape 4, lot H1 — limite brute du corps HTTP FastAPI

### Écart constaté

Les schémas Pydantic bornaient les champs métier, mais aucun plafond ne s'appliquait au corps brut :
un client pouvait envoyer un flux volumineux avant validation, avec un coût mémoire CPU côté service.

### Modification réelle

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/body_limit.py` | **Nouveau** : middleware ASGI ; `Content-Length` rejeté immédiatement, flux chunké compté sans mise en mémoire, réponse 413 avec l'enveloppe commune. |
| `backend-fastapi/app/errors.py` | Ajout du code 413 `request.body_too_large` et d'un constructeur de réponse pour le middleware. |
| `backend-fastapi/app/config.py`, `.env.example` | Nouveau réglage `SMARTSITE_MAX_REQUEST_BODY_BYTES` (8 Mio par défaut, `>= MAX_UPLOAD_BYTES`). |
| `backend-fastapi/app/main.py` | Middleware installé en premier pour que le 413 traverse tout de même le CORS. |
| `backend-fastapi/tests/test_body_limit.py` | **Nouveau** : 3 tests (declared length, corps valide, flux chunké sans `Content-Length`). |

### Validation réelle

`cd backend-fastapi && py -3.11 -m pytest -q tests/test_body_limit.py` → **3 passed**, 1 warning
`StarletteDeprecationWarning` non bloquant. Le comportement des routes et des schémas est inchangé
pour les corps sous la limite.

### Reste ouvert

RBAC serveur, store de limitation partagé et concurrence `RagEngine` restent à traiter.

---

## 36. Étape 4, lot H2 — introspection du `sid` (session révoquée)

### Écart constaté

FastAPI validait la signature JWT mais faisait confiance au `sid` sans vérifier que la session
NestJS existait encore. Un jeton d'accès valide mais dont la session avait été révoquée restait
donc accepté jusqu'à `exp` (10 min par défaut). Le frontend, lui, révoque bien les sessions via
`/auth/sessions/:id` : les deux services n'étaient pas cohérents.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend/src/config/configuration.ts` | Nouveau `internal.serviceToken` lu depuis `INTERNAL_SERVICE_TOKEN` (jamais exposé au navigateur). |
| `backend/src/modules/auth/dto/auth.dto.ts` | `IntrospectSessionDto` (`userId` MongoId, `sessionId` 1–200 chars). |
| `backend/src/modules/auth/auth.service.ts` | `introspectSession()` délègue à `TokenService.isSessionActive()`. |
| `backend/src/modules/auth/auth.controller.ts` | `POST /auth/internal/session` protégé par `x-internal-service-token` comparé en `timingSafeEqual` ; rejet 401 sans fuite d'état si le secret est absent ou erroné. |
| `backend/test/helpers/test-app.helper.ts` | `setTestEnv()` pose le secret interne de test ; `seedAndMintToken()` renvoie aussi le `sessionId`. |
| `backend/test/auth.e2e-spec.ts` | 2 tests : session active puis révoquée, et refus sans/mauvais secret interne. |
| `backend-fastapi/app/config.py` | Réglages `SESSION_INTROSPECTION_ENABLED` (actif par défaut en production), `URL`, `TOKEN`, `TIMEOUT_SECONDS`. Configuration incomplète en production → refus de démarrage (fail closed). |
| `backend-fastapi/app/session.py` | **Nouveau** : `HttpSessionIntrospector` (POST interne, secret en en-tête) et `NoopSessionIntrospector`. Timeout, statut ≠ 200, JSON mal formé ou `active` non strictement `true` → session inactive. |
| `backend-fastapi/app/security.py`, `app/main.py` | `require_access_token()` consulte l'introspecteur injecté dans `app.state` ; `create_app()` accepte un introspecteur de test. |
| `backend-fastapi/.env.example` | Documentation des 4 variables (secret aligné sur `INTERNAL_SERVICE_TOKEN`). |
| `backend-fastapi/tests/test_session.py` | **Nouveau** : 15 tests (charge utile + secret, révocation, 6 modes de défaillance, désactivation par défaut, config production, timeout invalide, `/health` public). |
| `backend-fastapi/tests/test_security.py` | Le test production existant renseigne désormais le canal d'introspection requis. |

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend && npm run build` | OK. |
| `cd backend && npm test` | **12 fichiers / 106 tests passés**. |
| `cd backend && npm run test:e2e` | **4 fichiers / 60 tests passés** (58 avant le lot + 2). |
| `cd backend && npm run lint` | 0 erreur, warnings préexistants. |
| `cd backend-fastapi && py -3.11 -m pytest -q` | **114 passed** (99 avant le lot + 15), 1 warning `StarletteDeprecationWarning` non bloquant. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

L'introspection est désactivée hors production (comportement historique des tests) : un
déploiement de développement avec un jeton révoqué reste permissif tant que le drapeau n'est pas
activé. RBAC serveur, store de limitation partagé et concurrence `RagEngine` restent à traiter.

---

## 37. Étape 4, lot H3 — RBAC serveur FastAPI depuis les permissions NestJS

### Écart constaté

Toute session valide pouvait appeler les 9 routes IA, y compris un `CLIENT` ou un `SITE_MANAGER`
sans permission IA. Le seul filtre existant était côté React : un contrôle frontend n'est pas une
sécurité serveur. Le JWT ne contient pas de champ `permissions` : la source autoritative est
`ROLE_PERMISSIONS` dans `backend/src/common/constants/permissions.ts` (7 rôles, 54 permissions).

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/permissions.py` | **Nouveau** : miroir serveur des 7 rôles et 54 permissions, dérivé du rôle **signé** du JWT. Aucun champ `permissions` venant du client n'est accepté. |
| `backend-fastapi/app/security.py` | `require_permission(code)` : dépendance 403 `auth.permission_denied` si le rôle du JWT n'a pas la permission. Réutilise le cache FastAPI pour ne pas rejouer l'introspection. |
| `backend-fastapi/app/routers/{predictions,rag,vision}.py` | GET → `ai.read`, POST/DELETE → `ai.use`. Le rôle `QHSE_MANAGER` (lecture seule IA) ne peut donc pas inférer. |
| `backend-fastapi/tests/test_permissions.py` | **Nouveau** : 75 tests (rôles complets, lecture seule, sans IA, champs `permissions`/`isAdmin` forgés, rôle manquant, priorité 401 sur 403). |
| `backend-fastapi/tests/test_permissions_parity.py` | **Nouveau** : 2 tests de parité (7 rôles / 54 permissions, égalité exacte avec le fichier TypeScript NestJS). |

### Application des permissions

| Rôle | `ai.read` | `ai.use` |
| --- | --- | --- |
| `SUPER_ADMIN`, `DIRECTOR`, `PROJECT_MANAGER` | ✅ | ✅ |
| `QHSE_MANAGER` | ✅ | ❌ |
| `SITE_MANAGER`, `PROCUREMENT_MANAGER`, `CLIENT`, rôle inconnu | ❌ | ❌ |

### Validation réelle

`cd backend-fastapi && py -3.11 -m pytest -q` → **191 passed** (114 avant le lot + 77), 1 warning
`StarletteDeprecationWarning` non bloquant. `git diff --check` → aucune erreur.

### Reste ouvert

Store de limitation partagé et concurrence `RagEngine` restent à traiter. L'IA reste simulée :
les routes IA ne sont pas encore branchées au frontend, et aucun embedding/LLM n'est prouvé.

---

## 38. Étape 4, lot H4 — store de limitation partagé entre workers

### Écart constaté

`RateLimiter` stockait les fenêtres dans un `dict` Python : avec plusieurs workers derrière un
reverse proxy, chaque worker avait son propre compteur et la limite effective était multipliée
par le nombre de workers. Le commentaire du module le documentait mais aucun correctif n'était
appliqué.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/config.py` | Nouveaux réglages `SMARTSITE_RATE_LIMIT_STORE` (`memory`/`sqlite`) et `SMARTSITE_RATE_LIMIT_SQLITE_PATH`. Validation : nom inconnu ou chemin SQLite absent → refus de démarrage. Production force `sqlite` même si `memory` est demandé. |
| `backend-fastapi/app/rate_limit.py` | Protocole `RateLimitStore` partagé ; nouveau `SqliteRateLimitStore` (table `rate_limit_windows`, `BEGIN IMMEDIATE`, `PRAGMA busy_timeout`, `ON CONFLICT ... DO UPDATE`, horloge murale comparable entre processus, nettoyage périodique). Le compteur en mémoire reste inchangé pour dev/tests. |
| `backend-fastapi/app/main.py` | `_build_rate_limiter()` sélectionne le store depuis la configuration ; `create_app()` accepte aussi un store injecté. |
| `backend-fastapi/.env.example` | Documente les deux variables, avec un chemin de volume partagé. |
| `backend-fastapi/tests/test_rate_limit_store.py` | **Nouveau** : 10 tests (fenêtre fixe, partage entre deux instances, 16 accès concurrents → exactement 3 autorisés, partage entre deux `create_app`, défaut mémoire, casse du nom, refus config invalide, production forcée). |
| `backend-fastapi/tests/test_security.py` | Le test production existant renseigne le chemin SQLite requis et vérifie la sélection automatique. |

### Portée et limite

Le store SQLite couvre plusieurs **workers sur le même hôte** partageant un volume. Il ne
remplace pas Redis pour un déploiement multi-hôtes ; dans ce cas, un store centralisé reste à
prévoir. L'enveloppe 429, les en-têtes `X-RateLimit-*` et l'exclusion de `/health` sont inchangés.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && py -3.11 -m pytest -q` | **201 passed** (191 avant le lot + 10), 1 warning `StarletteDeprecationWarning` non bloquant. |
| Idem avec `JWT_ACCESS_SECRET` global (configuration CI) | **201 passed**. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Concurrence `RagEngine` (state partagé) reste à traiter. Un store Redis serait nécessaire pour
un déploiement multi-hôtes. L'IA reste simulée et non branchée au frontend.

---

## 39. Étape 4, lot H5 — concurrence du moteur RAG

### Écart constaté

Les routes FastAPI sont des handlers `def` (exécutés dans un pool de threads), mais `RagEngine`
modifiait quatre structures partagées sans synchronisation : `documents`, `_chunks`, `history` et
`_search_count`. Deux requêtes pouvaient donc : ajouter le même identifiant deux fois, dépasser la
capacité maximale, ou provoquer une `KeyError` si un document était supprimé pendant une recherche.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/services/rag.py` | Verrou réentrant unique (`threading.RLock`) dans `RagEngine`. Les méthodes publiques `add`, `list_documents`, `delete`, `search` et `stats` délèguent à des variantes internes exécutées sous verrou ; la logique et les résultats sont inchangés. Les fonctions pures `tokenize`/`chunk_text` restent sans verrou. |
| `backend-fastapi/tests/test_rag_concurrency.py` | **Nouveau** : 5 tests avec `ThreadPoolExecutor` (24 ajouts distincts, 16 ajouts du même identifiant → 1 seul retenu, 16 ajouts avec capacité 3 → 3 retenus, 24 recherches → 24 entrées d'historique, suppression concurrente de recherches → aucune erreur). |

### Pourquoi un seul verrou

Le moteur est un composant de démonstration en mémoire : la simplicité d'un verrou unique garantit
que chaque opération publique est atomique sans risque d'interblocage. Le verrou est réentrant
car `__init__` utilise `add()` pour charger les documents initiaux. La portée reste limitée au
traitement d'une requête (aucune E/S réseau sous verrou).

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && py -3.11 -m pytest -q tests/test_rag_concurrency.py` | **5 passed**. |
| `cd backend-fastapi && py -3.11 -m pytest -q` | **206 passed** (201 avant le lot + 5), 1 warning `StarletteDeprecationWarning` non bloquant. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

La production hardening FastAPI est désormais complète sur ces quatre points (H1–H5). Restent
ouverts les adaptateurs métier de l'étape 3, l'IA réelle non prouvée, le déploiement/staging et le
statut CI distant non lisible localement.

---

## 40. Clôture d'un écart de sécurité — filtre `projectId` écrasant le périmètre CLIENT

### Écart constaté

Cinq requêtes de liste suivaient le motif : poser `filter.projectId = { $in: accessible }` pour un
`CLIENT`, puis **écraser** ce filtre avec le `projectId` fourni par l'appelant. Un client
authentifié pouvait donc lire les entrepôts, bons de commande, livraisons et incidents d'un autre
chantier en ajoutant `?projectId=<objectId d'autrui>`. Le motif correct existait déjà dans
`progress.service.ts` (intersection) et `reports.service.ts` (échec fermé).

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend/src/modules/warehouses/warehouses.service.ts` | `list()` et `findAll()` intersectent le périmètre accessible avec le `projectId` demandé. |
| `backend/src/modules/purchase-orders/purchase-orders.service.ts` | `list()` : même correction. |
| `backend/src/modules/deliveries/deliveries.service.ts` | `list()` : même correction. |
| `backend/src/modules/incidents/incidents.service.ts` | `list()` : même correction. |
| `backend/src/modules/client-scope-regression.spec.ts` | **Étendu** de 14 tests : pour chaque endpoint, un `projectId` étranger donne `{ $in: [] }`, un `projectId` possédé donne `{ $in: [own] }`, et un rôle interne conserve son filtre libre. Cas supplémentaire pour `findAll()`. |

Les routes de détail utilisaient déjà `assertProjectAccess()` et restent inchangées. Aucun identifiant
de permission ni contrat d'API n'a été modifié.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend && npm test` | **12 fichiers / 120 tests passés** (106 avant le lot + 14). |
| `cd backend && npm run test:e2e` | **4 fichiers / 60 tests passés**. |
| `cd backend && npm run build` | OK. |
| `cd backend && npm run lint` | 0 erreur (warnings préexistants). |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Les services globaux sans `projectId` dans leur schéma (matériaux, fournisseurs, clients, audit)
restent non cloisonnés ; avec la matrice 7 rôles / 54 permissions par défaut, un `CLIENT` ne peut
pas les atteindre, mais un octroi manuel de permission exposerait des données globales. Le portail
client et la messagerie n'ont pas encore d'API dédiée.

---

## 41. Étape 3 — adaptateur API des commentaires de tâches

### Écart constaté

Le backend NestJS expose déjà `GET/POST /tasks/:id/comments` et
`DELETE /tasks/:id/comments/:commentId` (permissions `tasks.read` / `tasks.update`), mais le
frontend n'avait qu'un `addComment()` dans le service **démo**. En mode API, aucune façade ne
permettait d'appeler ces routes : la fonctionnalité existait côté serveur sans être atteignable.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `frontend/src/services/api/tasks.api-service.ts` | Nouveaux `listComments(taskId)`, `addComment(taskId, content)` et `removeComment(taskId, commentId)`. Validation des ObjectId, `{ content }` seul (trim, 1–2000 caractères), mappage des commentaires, retour de la tâche mise à jour pour `addComment()`. Le `userId` n'est **jamais** envoyé : l'auteur vient du JWT signé. |
| `frontend/src/services/planning.service.ts` | Expose les trois méthodes avec repli démo : `listComments` lit `getById().comments`, `addComment` délègue au mock, `removeComment` filtre les commentaires via `update()`. Le mode API garde la signature `addComment(taskId, userId, content)` pour ne pas casser un futur appel UI, mais ignore `userId`. |
| `frontend/src/test/api-business.test.ts` | **4 tests ajoutés** : mappage de `GET /comments`, corps strict `{ content }` sans `userId`, rejet avant HTTP des valeurs vides/trop longues/ids démo, et `DELETE /comments/:commentId` exact. |

Aucune route, permission ni identifiant n'a été modifié côté backend ; le mode démo conserve son
comportement localStorage d'origine.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd frontend && npm test` | **16 fichiers / 154 tests passés** (150 avant le lot + 4). |
| `cd frontend && npx tsc --noEmit` | Aucune erreur. |
| `cd frontend && npm run lint` | **0 erreur** (36 warnings préexistants). |
| `cd frontend && npm run build` | OK. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

Les autres domaines métier restent pilotés par le mock en mode API (matériaux, achats, incidents,
portail client, audit). L'IA reste simulée et non branchée au frontend.

---

## 42. Étape 5 — marqueurs de simulation explicites et documentation à jour

### Écart constaté

`PredictionBatch` et la réponse vision portaient `simulated: true`, mais `RagSearchResponse` et
`RagStats` n'exposaient que `mode: "simulation-lexicale"`. Un consommateur pouvait donc manquer le
caractère simulé de la recherche RAG. Par ailleurs, `backend-fastapi/README.md` annonçait encore
**96 tests**, décrivait le limiteur comme uniquement en mémoire et présentait l'introspection de
session comme à faire, alors que H2 et H4 sont livrés.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/app/schemas.py` | `simulated: bool = True` ajouté à `RagSearchResponse` et `RagStats`, au même titre que `PredictionBatch`. |
| `backend-fastapi/tests/test_api.py`, `tests/test_services.py` | Assertions sur le nouveau marqueur dans les tests RAG existants (HTTP et service), sans changer le nombre de tests. |
| `backend-fastapi/README.md` | **206 tests** annoncés, nouvelles variables documentées (corps HTTP, store SQLite, introspection), RBAC serveur et révocation décrits comme livrés, limite multi-hôtes explicite, et avertissement final « aucun modèle réel prouvé ». |
| `docs/SMARTSITE-CURRENT-STATE-AUDIT.md` | Compteurs d'en-tête alignés sur 206 tests FastAPI. |

Aucun comportement de simulation n'a changé : seuls les marqueurs et la documentation ont été
alignés. Aucun provider, modèle ou version n'a été introduit.

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && py -3.11 -m pytest -q` | **206 passed**, 1 warning `StarletteDeprecationWarning` non bloquant. |
| `git diff --check` | Aucune erreur. |

### Reste ouvert

L'IA reste **explicitement simulée** : aucun LLM, embedding, moteur de vision, base vectorielle ou
provider versionné n'est prouvé localement, et les routes FastAPI ne sont pas branchées au frontend.

---

## 43. Étape 8 — image FastAPI, service compose optionnel et gate CI honnête

### Écart constaté

Le workflow canonical ne construisait que l'image NestJS. Le service FastAPI, pourtant testé en CI,
n'avait ni `Dockerfile`, ni service compose, ni smoke build : il n'existait aucun chemin de
déploiement même minimal. Par ailleurs, le « deploy gate » affichait « ready to deploy » alors
qu'aucun déploiement n'était configuré.

### Modifications réelles

| Fichier | Contenu |
| --- | --- |
| `backend-fastapi/Dockerfile` | **Nouveau** : Python 3.11 slim, requirements épinglés, utilisateur non-root, port 8001, `HEALTHCHECK` sur `/api/v1/health` (route publique). |
| `backend-fastapi/.dockerignore` | **Nouveau** : exclut `.env`, `.venv`, `__pycache__`, `tests/`, fichiers SQLite et caches du contexte de build. |
| `backend/docker-compose.yml` | **Nouveau service `ai`** sous le profil `ai` (donc absent du `docker compose up` par défaut) : build depuis `../backend-fastapi`, mêmes secrets JWT que NestJS, store SQLite sur volume dédié, introspection de session vers `http://api:3000/...`, healthcheck, dépendance à `api`. |
| `.github/workflows/ci.yml` | **Nouveau job `fastapi-docker`** (build sans push, cache GHA) ajouté aux dépendances du gate : 13 jobs au total. Le gate annonce désormais explicitement qu'**aucun déploiement** n'est effectué. |
| `backend-fastapi/README.md` | Commandes de build et de démarrage compose documentées. |

Aucun secret n'est ajouté : le service compose réutilise `backend/.env` via `env_file`, comme le
service `api` existant. En production, l'absence de jeton d'introspection fait échouer le
démarrage (comportement fail-closed déjà livré en H2).

### Validation réelle

| Commande | Résultat |
| --- | --- |
| `docker compose --profile ai config --quiet` (depuis `backend/`) | OK — configuration valide. |
| Parse YAML du workflow CI (PyYAML) | OK — 13 jobs dont `fastapi-docker`. |
| `cd backend-fastapi && py -3.11 -m pytest -q` | **206 passed** (aucun code applicatif modifié dans ce lot). |
| `git diff --check` | Aucune erreur. |

**Limite locale** : le CLI Docker est installé mais le **daemon n'est pas démarré** sur cette
machine (`failed to connect to ... dockerDesktopLinuxEngine`). Le build n'a donc pas pu être
exécuté localement. Le job CI `fastapi-docker` a réellement tourné et a **échoué** au premier
 passage : `ERROR: Could not open requirements file: 'requirements.txt'`. Le `Dockerfile`
 n'incluait pas le manifeste dans le contexte de build. Correctif appliqué : `COPY requirements.txt
 ./` avant l'installation pip (également meilleur pour le cache de couches). Le job a été renforcé
 avec `load: true` et une étape qui démarre le conteneur et appelle
 `GET /api/v1/health`, afin de détecter aussi les images qui compilent mais ne démarrent pas.
Aucun déploiement staging/production n'est configuré ni exécuté.

### Reste ouvert

Déploiement réel (staging/production) non configuré ; statut CI distant non lisible localement
(`gh` indisponible). `#F3` (actions Éditer/QR de `MaterialsEnhanced` réduites à des toasts)
reste ouvert.

---

## 44. Vérification Docker locale (daemon démarré)

Une fois le daemon Docker disponible, les vérifications suivantes ont été réellement exécutées :

| Commande | Résultat |
| --- | --- |
| `cd backend-fastapi && docker build -t smartsite-ai:local .` | **OK** — image 282 Mo, Python 3.11, utilisateur non-root. |
| `docker run -p 18001:8001 smartsite-ai:local` + `GET /api/v1/health` | **200 OK**, corps `{"status":"ok","mode":"simulation-locale",...}`, logs uvicorn propres. |
| `GET /api/v1/rag/stats` sans jeton dans le conteneur | **401** — l'authentification reste appliquée dans l'image. |
| `docker inspect` sur le conteneur | `Health.Status = healthy` (HEALTHCHECK Docker valide). |
| `cd backend && docker build -t smartsite-backend:local .` | **OK** — image NestJS construite. |
| `cd backend && docker compose --profile ai up -d --no-deps ai` | Service `ai` **Up (healthy)**, port 8001, health 200 et route protégée 401. |
| `docker compose --profile ai up -d` (stack complète) | **Échec de `api`** : `RECAPTCHA_SECRET_KEY`, `RECAPTCHA_SITE_KEY`, `MAIL_HOST` manquants et `RECAPTCHA_ENABLED`/`MAIL_TRANSPORT`/`AUTH_REFRESH_TOKEN_IN_BODY` incompatibles avec `NODE_ENV=production` dans le `.env` local. |

Le dernier point est un **écart de configuration local préexistant**, sans rapport avec le service
FastAPI : le `.env` présent n'est pas une configuration de production valide pour NestJS. Le
service `ai` a donc été validé isolément avec `--no-deps`. Les conteneurs et images de test ont
été supprimés après vérification ; aucun autre conteneur du poste n'a été touché.

### Ce que cela confirme

Les deux images sont générables, l'image FastAPI démarre, répond sur sa route publique et refuse
les appels non authentifiés, et le service compose optionnel fonctionne. Le chemin de
déploiement reste limité à la construction d'images : aucun registry, aucun staging et aucune
production ne sont configurés.
