# SmartSite AI — Audit final du dépôt

> Date : 20 novembre 2026 · Branche : `feature/backend-fastapi` · Périmètre : `frontend/`, `backend/`, `backend-fastapi/`, CI racine.
>
> Audit **réalisé avant les corrections de cette mission**. Les versions commitées et l’arbre de travail ont été inspectés séparément. Aucune modification n’a été apportée pendant la phase d’audit. Les fichiers backend préexistants non suivis/modifiés (`backend/.github/`, `backend/test/*`, `serialize.util.ts`, `vitest.config.e2e.ts`) sont des travaux locaux à ne pas écraser.

## Méthode et légende

Sources vérifiées : code source, services mock, types partagés, routes React, modules NestJS, schémas Mongoose, routeurs FastAPI, tests exécutables, configurations Vitest/pytest et `.github/workflows/ci.yml`. Les README servent uniquement de contexte ; aucun statut n’est déduit d’eux seul.

- **Implémentée et fonctionnelle** : parcours complet, données cohérentes, permissions appliquées, testé ou vérifié par exécution.
- **Partielle** : écran et logique présents mais lacune réelle (test manquant,_case non couvert, UX incomplète, garde frontend seulement).
- **Implémentée mais non testée** : code présent et compilable, sans test dédié.
- **Visuelle** : écran/champs présents sans parcours métier complet.
- **Simulée** : déterministe local ; aucune inférence IA réelle, aucun appel HTTP branché.
- **Bug** : comportement incorrect prouvé par lecture du code.
- **Non implémentée** : absente ou volontairement exclue du périmètre.

Priorité : **Haute** = parcours critique/sécurité/cohérence des données ; **Moyenne** = qualité, UX, test ou documentation ; **Basse** = cosmétique ou optionnel.

---

## Matrice d’audit

| Module | Fonctionnalité | État réel | Problème identifié | Action nécessaire | Priorité |
|---|---|---|---|---|---|
| Architecture | Séparation frontend / NestJS / FastAPI | Implémentée et fonctionnelle | Les trois composants sont autonomes ; aucun appel HTTP frontal. | Conserver la séparation ; documenter les adaptateurs futurs sans brancher d’API. | Haute |
| Architecture | Services mock + `localStorage` `smartsite_` | Implémentée et fonctionnelle | Le navigateur reste la source de vérité de la démo ; la sécurité réelle doit être backend lors du raccordement. | Maintenir l’abstraction de service et rappeler la limite dans la doc. | Haute |
| Auth frontend | Login, register, session 8 h, raccourcis de rôle, mot de passe haché | Implémentée et testée | Aucun OTP/JWT réel côté frontend (attendu en démo). | Conserver ; prévoir adaptateur HTTP/JWT/OTP plus tard. | Haute |
| Utilisateurs | CRUD, statut, protection du dernier SUPER_ADMIN | Implémentée et testée | Aucune suppression définitive du dernier administrateur. | Conserver la garde ; tester le raccordement backend. | Haute |
| Permissions | 54 permissions / 17 groupes, matrice éditable, dérogations, `Can`, gardes de routes | Implémentée et testée | Les permissions restent côté navigateur ; contournables hors démo. | Faire appliquer les mêmes clés côté NestJS lors de l’intégration. | Haute |
| Permissions | Cohérence frontend ↔ backend | Partielle | Le backend porte ses propres constantes de permissions ; aucune garantie automatisée d’alignement des identifiants. | Ajouter un test de parité des catalogues (sans modifier les IDs existants). | Moyenne |
| Projets | CRUD, filtres, détail, documents, affectations, suppression logique/historique | Implémentée mais non testée | BUG : `projects.mock-service.ts:348` enregistre l’audit de restauration avec `before = after` car la lecture se fait après mutation. | Capturer le snapshot avant mutation ; ajouter un test de restauration. | Moyenne |
| Projets | Formulaire création/modification | Bug | `ProjectForm.tsx:153` rejette les coordonnées `0` (`!latitude`/`!longitude`) ; `ProjectForm.tsx:221` dit « généré automatiquement si vide » alors que le schéma Zod exige un code. | Utiliser des contrôles `Number.isFinite` et rendre `code` optionnel à la création. | Haute |
| Projets | Cohérence tâches / avancement / dépenses | Implémentée mais non testée | Les relations sont synchronisées dans les services ; absence de test de parcours dédié. | Ajouter des tests services sur création + affectations + suppression logique. | Moyenne |
| Équipes | CRUD dans l’onglet « Équipes » de `/employees` | Partielle | CRUD présent (`Employees.tsx:171-218,310-369,440-506`, `employees.mock-service.ts:330-384`) mais pas de consultation dédiée, pas d’activation/désactivation, pas de recherche/tri/pagination, pas d’affichage des compétences/disponibilités/conflits ni des projets associés. `/teams` redirige vers `/employees` (`App.tsx:192`). | Finaliser l’UX dans la page existante et le service existant ; ne pas créer de seconde entité `Team`. | **Haute** |
| Équipes | Responsable, membres, affectation projet | Implémentée mais non testée | `syncTeam()` met à jour employés/projets, mais aucune validation du responsable membre ni de conflit d’affectation. | Ajouter validations et tests CRUD/affectation. | Haute |
| Employés | CRUD, historique, affectations, conflits géographiques/temporels | Implémentée mais non testée | Logique riche dans `employees.mock-service.ts:38-117`, sans tests dédiés. | Ajouter tests d’affectation et de conflit. | Moyenne |
| Clients | CRUD, isolation CLIENT | Implémentée et testée | Isolation centralisée dans `client-scope.ts`. | Conserver ; la vraie frontière de sécurité restera NestJS. | Haute |
| Clients | Résolution du périmètre CLIENT | Bug | `client-scope.ts:16` compare `p.teamIds` aux **IDs utilisateur** (`user.id`) au lieu des IDs employés ;Possible faux périmètre si un utilisateur et un employé partagent un ID. | Supprimer cette comparaison ou résoudre l’employé lié à l’utilisateur avant comparaison. | Haute |
| Portail client | Projets, rapports autorisés, documents, profil | Partielle | Isolation frontend respectée ; dépend d’un futur contrôle serveur. Pas de messagerie métier réelle. | Documenter comme garde de démo ; ne pas inventer de contrats/factures. | Haute |
| Fournisseurs | CRUD, statuts `active/inactive/suspended/blacklisted`, suspension/blacklist/réactivation | Implémentée mais non testée | Éligibilité et recommandation dérivées des PO/livraisons, sans test dédié. | Ajouter tests d’éligibilité et de réactivation contrôlée. | Moyenne |
| Achats / demandes | Machine à états complète, motifs, historique, notifications | Implémentée mais non testée | Parcours service présent, tests de workflow absents. | Ajouter test du parcours `SITE_MANAGER → APPROVED → PO → réceptions`. | Haute |
| Achats / commandes | Transitions, totaux recalculés, réceptions partielles/multiples, anti-double | Implémentée mais non testée | Logique dans `procurement.mock-service.ts`, non couverte par tests unitaires. | Ajouter tests totals, double réception, quantités acceptées/rejetées. | Haute |
| Livraisons | Suivi, jalons, éligibilité fournisseur | Partielle | BUG : `delivery-tracking.service.ts:296` renvoie toujours `delayed: 0`. | Calculer depuis `estimatedArrival` / `deliveredAt`. | Moyenne |
| Matériaux / stocks | 8 types de mouvements, disponible = actuel − réservé, gardes négatif/sur-réservation, transfert débit/crédit, alertes | Implémentée mais non testée | Règles centralisées dans `materials.mock-service.ts` ; aucun test unitaire dédié aux cas limites (0, négatif, double réception, même entrepôt, doublon). | Ajouter `materials-stock.test.ts` avec ces cas. | Haute |
| Matériaux / écran avancé | Enrichissement `MOCK_MATERIALS_EXTENDED` | Bug | `MaterialsEnhanced.tsx:1039-1040` ré-ajoute les matériaux étendus absents du service après suppression : l’élément supprimé réapparaît. | Ne plus concaténer les `extras` ; le service reste source de vérité. | Haute |
| Planning / tâches | CRUD, dépendances même projet, détection cycles, garde de complétion, progression projet | Implémentée mais non testée | Logique dans `planning.mock-service.ts` ; permissions inconsistante dans l’UI (voir ci-dessous). | Ajouter tests cycles, auto-dépendance, projet différent, `DONE` sans dépendances terminées ; corriger les gardes d’écran. | Haute |
| Planning | Permissions d’écriture | Partielle | Des boutons de création/modification de tâches ne sont pas systématiquement derrière `tasks.create/update` ; le service vérifie les règles métier mais l’UI doit refléter les droits. | Appliquer `Can` sur toutes les actions sensibles. | Moyenne |
| Avancement | Rapports, commentaires, tâches/matériaux liés, verrouillage après validation | Implémentée mais non testée | BUG d’affichage : `Progress.tsx:270` trie la tendance sur une date formatée `dd/MM` au lieu de la date ISO. | Trier sur la date brute puis formater. | Moyenne |
| Incidents / QHSE | CRUD, machine à états `OPEN → INVESTIGATING → RESOLVED → CLOSED`, actions correctives, blocage de résolution, notifications, audit | Implémentée mais non testée | Règles dans `incidents.mock-service.ts`, sans test dédié. | Ajouter tests transitions, régression interdite, actions obligatoires. | Haute |
| Incidents / détail | Chargement, erreur, transitions, historique | Bug | `IncidentDetail.tsx:240-241` rend « Incident introuvable » et retourne avant le bloc d’erreur `error` (`:261-265`) : une erreur de chargement n’affiche jamais de message ni de bouton « Réessayer ». | Afficher l’erreur avant l’état « introuvable ». | Moyenne |
| Notifications | Destinataire réel, préférences, badge, suppression, navigation | Implémentée et testée | Pas de temps réel ; sondage/local. | Conserver comme simulation ; prévoir WebSocket/SSE plus tard. | Moyenne |
| Audit | Journal centralisé, filtres, tri, pagination, export CSV | Implémentée mais non testée | BUG : `AuditLogs.tsx:91-94` invente `userId = userMap[0]?.id ?? 'u1'` et une IP fixe `192.168.1.30` pour l’audit d’export. | Utiliser `currentUserId()` et supprimer l’IP fabriquée. | Haute |
| Reporting | Séries dérivées des services, filtres période/projet/regroupement, CSV | Partielle | `reports.mock-service.ts` contient encore des séries statiques (`:533-565`, fallback `:524-530`, `:490-497`) et des erreurs dans `getReportDataset` : `:671` condition « `incidents.length >= 0` » toujours vraie, `:693` `projectsInScope = rows.length`, `:707` distribution de statuts non filtrée par périmètre. | Recalculer depuis `projects/tasks/incidents/orders` filtrés ; corriger KPI/séries ; ajouter tests. | Haute |
| Dashboard | KPIs recalculés depuis services, prédictions live, cartes par rôle | Implémentée mais non testée | Pas de test dédié garantissant l’absence de KPI fictif ni le filtrage par rôle après opération. | Ajouter test des KPI et du périmètre CLIENT. | Haute |
| Export CSV | Reports, audit, vision | Implémentée | Aucun test du contenu CSV ni du contrôle de permission sur tous les exporteurs. | Ajouter tests CSV et gardes `reports.export`. | Moyenne |
| Export PDF | — | Non implémentée | Aucune bibliothèque PDF dans la stack ; l’ajout doit être réel et testé. | Ne pas ajouter de faux export ; documenter comme non livré. | Basse |
| i18n FR/EN/AR | Store UI FR/EN/AR + RTL | Partielle | Des libellés d’écran restent codés en français ; l’arabe/RTL n’est pas vérifié écran par écran. | Auditer les textes et compléter le dictionnaire sans remplacer le store. | Moyenne |
| Responsive | Sidebar, tables, dialogs, cartes, graphiques | Partielle | Classes responsive présentes ; aucun audit navigateur desktop/tablette/mobile exhaustif. | Vérifier les pages critiques et corriger les débordements réels. | Moyenne |
| Accessibilité | Radix, labels, focus, messages d’erreur | Partielle | Composants Radix accessibles ; pas d’audit clavier/contraste complet. | Tester les parcours clavier et corriger les lacunes observées. | Moyenne |
| IA — Copilot | Conversations, historique, suppression, réponses fondées sur mocks, références | Simulée et partielle | Pas de LLM ; filtrage utilisateur à confirmer sur toutes les conversations. | Préserver la mention « simulation locale » ; ajouter tests de filtrage. | Moyenne |
| IA — RAG | Corpus, recherche lexicale, filtres, top K, citations, historique, métadonnées | Simulée + Bug | `rag.mock.ts:353` : priorité de l’opérateur `||` sur le ternaire rend le tri par score/date incorrect. Aucun embedding réel. | Corriger le comparateur ; documenter l’abstraction de moteur remplaçable. | Haute |
| IA — Prédictions | 7 moteurs de règles, dashboard/page synchronisées | Simulée et implémentée | Règles déterministes ; aucun modèle entraîné. | Conserver la terminologie « moteurs de règles », ajouter tests cas limites. | Moyenne |
| IA — Computer Vision | MIME, taille, quota, confirmation, historique, relecture, export, suppression | Simulée et partielle | Aucune analyse réelle d’image ; types de détections divergents avec FastAPI (voir intégration). | Mention visible obligatoire ; ajouter tests de validation et quotas. | Moyenne |
| IA — Tool Calling | 10 outils, 6 lecture / 4 écriture, confirmation, audit, notification | Simulée et partielle | Les outils d’écriture appellent les services métier ; permissions et confirmations déjà présentes mais à vérifier sur chaque action sensible. | Ajouter tests succès/annulation/erreur/permission. | Haute |
| Backend NestJS | 25 contrôleurs / 189 routes, global prefix `api/v1` | Implémentée | Les contrôleurs n’utilisent pas `@Roles()` : RBAC insuffisant malgré les gardes/services. | Appliquer les guards/permissions par route avant intégration HTTP. | **Haute** |
| Backend — client scope | Isolation CLIENT dans 8 services (`teams`, `warehouses`, `progress`, `purchase-orders`, `material-requests`, `incidents`, `deliveries`, `tasks`) | Bug | Les services acceptent un `clientId` fourni par le client et peuvent écraser le périmètre calculé côté serveur. | Dériver le périmètre de l’utilisateur authentifié uniquement ; tests d’isolation. | **Haute** |
| Backend — stocks | `findOne` d’un mouvement | Bug | Aucune autorisation sur la resource ; consultation possible hors périmètre. | Ajouter garde ressource/project. | Haute |
| Backend — upload | Multipart | Bug | Champs multipart lus avec `@Query()` ; limite Multer 20 Mo vs configuration 10 Mo ; driver S3 lève une erreur. Routes protégées uniquement par `projects.read`. | Corriger `@UploadedFile`/`@Body`, harmoniser la limite, choisir le stockage local ou S3 implémenté, durcir les permissions. | **Haute** |
| Backend — tâches | Commentaires POST/DELETE | Bug | Utilisent `tasks.read` au lieu de `tasks.update`/`tasks.delete`. | Corriger les permissions. | Haute |
| Backend — commandes | PATCH/DELETE | Bug | Référencent `orders.update` qui n’existe pas dans le catalogue (présence de `orders.approve/cancel`). | Corriger ou enrichir le catalogue de façon contrôlée. | Haute |
| Backend — reporting | `reports.export` | Partielle | Permission déclarée mais non utilisée par les contrôleurs. | Appliquer avant le branchement export. | Moyenne |
| Backend — équipes | Module `teams` 7 routes CRUD | Implémentée | Utilise les permissions `employees.*`, cohérent avec le frontend. | Réutiliser tel quel ; pas de seconde entité. | Haute |
| Backend — tests | 21 tests unitaires commités (`utils.spec.ts`) | Implémentée | La couverture ne porte que sur les utilitaires ; e2e locaux majoritairement non suivis. | Ajouter des specs pures (catalogue permissions, utils sécurité, transitions) dans `src/`. | Haute |
| CI racine | Backend + FastAPI | Partielle | Aucun job frontend ; paths filter exclut `frontend/**`. `backend/test-results` est uploadé sans producteur. `backend/.github/` non suivi est une copie obsolète. | Ajouter job frontend, corriger paths/artifacts, garder `.github/workflows/ci.yml` comme source canonique. | Haute |
| FastAPI | Health, predictions, RAG, vision | Implémentée et testée (29 tests) | Aucune auth, rate limit, DB, persistance ni upload réel. | Documenter comme service de simulation autonome ; prévoir validation JWT pour intégration. | Haute |
| FastAPI — prédictions | Payload | Bug | Body = listes nues sans limite de taille ni validation sémantique. | Ajouter schémas Pydantic bornés et tests 400. | Moyenne |
| FastAPI — RAG/vision | Contrats | Partielle | Schémas divergents du frontend ; types `ppe|site_safety|progress|defect` vs `helmet|safety_vest|ppe_check|hazard|defect|progress_comparison`. | Documenter l’écart ; définir adaptateur ou contrat commun avant intégration. | Moyenne |
| Phase 7 | Matrice de correspondance et plan HTTP/JWT/OTP/cookies/erreurs/pagination/upload/audit/temps réel/RBAC | Non implémentée | Aucune matrice ni plan consolidé dans les docs. | Produire la matrice et le plan sans câbler d’API. | Haute |

---

## Synthèse par domaine

### Parcours métier les plus solides

- Authentification de démonstration, RBAC local, notifications par utilisateur et reset contrôlé : tests frontend dédiés présents.
- Achats, stocks, planning et incidents disposent de services centralisés avec des règles réelles, mais insuffisamment testés.
- Le portail client applique une isolation frontend stricte et refuse les périmètres ambigus.

### Risques prioritaires avant toute intégration

1. **Sécurité backend** : RBAC déclaratif incomplet sur les routes, périmètre client écrasable par paramètre, upload mal typé et sur-limite.
2. **Cohérence des données** : suppression d’équipe/employé, restauration projet, export CSV inventé, KPI reporting partiellement statiques.
3. **Qualité de démonstration** : CRUD équipes incomplet, erreurs d’affichage, permissions UI hétérogènes.
4. **Tests** : 28 tests frontend, 21 tests backend unitaires, 29 tests FastAPI ; les scénarios métier ne sont pas couverts automatiquement.
5. **CI** : le frontend n’est jamais validé par le workflow racine.

### Ce qui doit rester explicitement simulé

Copilot (templates déterministes), RAG lexical (aucun embedding), prédictions (7 moteurs de règles), Computer Vision (détections scriptées), Tool Calling (outils démonstratifs passant par les services métier), service FastAPI autonome (aucun modèle chargé). Aucun de ces éléments ne doit être présenté comme une intelligence artificielle entraînée ou comme une intégration opérationnelle.
