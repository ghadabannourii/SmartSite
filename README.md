# SmartSite AI — Frontend de gestion de chantiers

Application web (React + TypeScript) de pilotage d'une entreprise de BTP : chantiers, équipes, matériaux, achats, planning, QHSE, analytique et modules IA, avec un contrôle d'accès par rôles et permissions entièrement éditable depuis l'écran d'administration.

**Périmètre de ce dépôt : le frontend.** Toutes les données sont simulées côté navigateur (`localStorage`) : aucun appel réseau, aucun backend. Le serveur NestJS prévu dans la spécification reste à connecter — c'est lui qui devra imposer réellement les permissions (voir « Limites »).

## Démarrage

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # build de production dans dist/
npm run lint       # eslint
npm test           # tests unitaires (vitest)
```

## Comptes de démonstration

Mot de passe commun : `Demo@2026` (ou connexion en un clic depuis la page de login).

| Email | Rôle | Ce qui change |
| --- | --- | --- |
| `admin@smartsite.tn` | SUPER_ADMIN | Toutes les permissions, matrice éditable |
| `director@smartsite.tn` | DIRECTOR | Vision direction, audit, permissions en lecture |
| `project.manager@smartsite.tn` | PROJECT_MANAGER | Chantiers, planning, achats, clients |
| `site.manager@smartsite.tn` | SITE_MANAGER | Chantier, stock, tâches, incidents, avancement |
| `procurement@smartsite.tn` | PROCUREMENT_MANAGER | Fournisseurs, commandes, livraisons |
| `qhse@smartsite.tn` | QHSE_MANAGER | Incidents, vision IA, documents |
| `client@smartsite.tn` | CLIENT | Portail client uniquement (zone `/client/*`) |

Un compte créé depuis « S'inscrire » est un rôle CLIENT, avec son propre mot de passe.

## Architecture

| Dossier | Rôle |
| --- | --- |
| `src/pages/<module>/` | Écrans, un dossier par domaine (projects, materials, procurement, planning, incidents, ai, admin…) |
| `src/mocks/*.mock.ts` | Jeux de données initiales (projets, matériaux, entrepôts, commandes, incidents…) |
| `src/services/mock/*.mock-service.ts` | Couche d'accès aux données : `list / getAll / getById / create / update / delete / resetToDefaults`, latence simulée ~350 ms |
| `src/stores/` | Zustand + `persist` : `auth-store`, `permissions-store` |
| `src/components/common/` | Briques partagées : `FormFields`, `DataTable`, `StatCard`, `StatusBadge`, `ConfirmDialog`, `MapView`, `PermissionGate`, `NavIcon` |
| `src/constants/` | `navigation.ts` (menus), `permission-catalog.ts` (source de vérité des permissions), `permissions.ts` (rôles, libellés, couleurs) |
| `src/utils/nav-access.ts` | Visibilité du menu dérivée des permissions effectives |

Clés de stockage préfixées `smartsite_`. « Réinitialiser la démo » (menu utilisateur ou `src/services/mock/reset-demo.ts`) vide le stockage et recharge les jeux de données d'origine.

## Permissions (RBAC)

- **Catalogue** : 17 groupes, 57 permissions (`src/constants/permission-catalog.ts`), avec libellés français et drapeau « sensible » (argent, stock, sécurité).
- **Matrice éditable** : Admin → Permissions permet de/cocher par rôle, avec état tri-state par groupe, colonne SUPER_ADMIN verrouillée (jamais excluable) et prévisualisation de l'impact sur la navigation.
- **Dérogations utilisateur** : grants/revokes par personne ; le calcul effectif est `rôle ∪ grants − revokes`.
- **Application concrète** : le même état pilote (1) la sidebar (`filterNavGroups`), (2) les gardes de routes (`ProtectedRoute` dans `src/App.tsx`, redirection `/unauthorized`), (3) les boutons d'action (`<Can permission="…">` et `useModulePermissions('materials')`), (4) le journal d'audit — chaque changement de permission est journalisé en sévérité `critical`.
- **Réglage optimiste** : les écritures de matrice mettent l'UI à jour immédiatement puis persiste ; un utilisateur déconnecté/reconnecté récupère ses permissions effectives au hydrate.
- `npm test` couvre le moteur (`computeEffective`) et la règle de visibilité de navigation.

## Cartes (Leaflet)

`src/components/common/MapView.tsx` encapsule react-leaflet : tuiles sombres CARTO (sans clé API), marqueurs SVG (`L.divIcon`, insensibles aux assets de markers cassés), ajustement automatique du cadre, popups, cercles optionnels (`radiusOf`) et **mode édition** (`pickPosition`) qui positionne un chantier ou un incident au clic.

Intégrations : vue « Liste / Carte » des projets, fiche projet, formulaire de création/édition de chantier, inventaire par entrepôt (rayon proportionnel à la capacité), déclaration d'incident, et carte des chantiers géolocalisés sur le tableau de bord.

## Recherche globale

`Ctrl`/`Cmd` + `K` (ou `/`) ouvre la palette de commandes : navigation filtrée par permissions, actions rapides créées selon les droits détenus, et recherche transverse (projets, matériaux, clients, fournisseurs, employés, incidents) dans les données simulées.

## Ce qui est simulé

| Domain | Réalité |
| --- | --- |
| Authentification | Vérifiée contre l'annuaire simulé ; mot de passe de démonstration partagé |
| Données métier | 100 % `localStorage`, persistantes par navigateur |
| IA (Copilot, prédictions, RAG, vision, outils) | Moteurs déterministes locaux : scoring lexical, agrégations, détections scriptées. Aucun modèle, aucune image distante |
| Fichiers (documents, exports) | Blob généré côté client, téléchargement réel de contenu simulé |
| Notifications | Simulées et déclenchées par les actions de l'interface |

## Limites connues

- Le contrôle d'accès est **côté client** : il structure l'interface, il ne protège rien. Tant que le backend NestJS n'est pas branché, un utilisateur peut techniquement atteindre une route interdite en éditant le stockage local.
- Interface uniquement en français, thème sombre uniquement.
- Pas de synchronisation multi-navigateurs ni multi-utilisateurs : chaque navigateur joue avec son propre jeu de données.
