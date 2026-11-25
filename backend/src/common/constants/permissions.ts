/**
 * Permission catalog — mirrored 1:1 from the existing React frontend
 * (`frontend/src/constants/permission-catalog.ts`).
 *
 * Verified count: 54 permissions across 17 groups.
 * The backend is the only authority: guard checks never trust the client.
 */
export const USER_ROLES = [
  'SUPER_ADMIN',
  'DIRECTOR',
  'PROJECT_MANAGER',
  'SITE_MANAGER',
  'PROCUREMENT_MANAGER',
  'QHSE_MANAGER',
  'CLIENT',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const PERMISSIONS = [
  'users.read',
  'users.create',
  'users.update',
  'users.delete',
  'permissions.read',
  'permissions.update',
  'projects.read',
  'projects.create',
  'projects.update',
  'projects.delete',
  'employees.read',
  'employees.create',
  'employees.update',
  'employees.delete',
  'clients.read',
  'clients.create',
  'clients.update',
  'clients.delete',
  'suppliers.read',
  'suppliers.create',
  'suppliers.update',
  'suppliers.delete',
  'materials.read',
  'materials.create',
  'materials.update',
  'materials.delete',
  'materials.approve',
  'materials.receive',
  'materials.transfer',
  'inventory.read',
  'inventory.adjust',
  'orders.read',
  'orders.create',
  'orders.approve',
  'orders.cancel',
  'deliveries.read',
  'deliveries.receive',
  'tasks.read',
  'tasks.create',
  'tasks.update',
  'tasks.delete',
  'incidents.read',
  'incidents.create',
  'incidents.update',
  'incidents.delete',
  'reports.read',
  'reports.export',
  'audit.read',
  'settings.read',
  'settings.update',
  'ai.read',
  'ai.use',
  'notifications.read',
  'notifications.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type PermissionAction =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'approve'
  | 'receive'
  | 'transfer'
  | 'adjust'
  | 'cancel'
  | 'export'
  | 'manage'
  | 'use';

export interface PermissionDefinition {
  code: Permission;
  module: string;
  action: PermissionAction;
  group: string;
  isSensitive: boolean;
}

export const PERMISSION_GROUP_LABELS: Record<string, string> = {
  users: 'Utilisateurs',
  permissions: 'Permissions & Rôles',
  projects: 'Projets & Chantiers',
  employees: 'Employés & Équipes',
  clients: 'Clients',
  suppliers: 'Fournisseurs',
  materials: 'Matériaux',
  inventory: 'Inventaire & Stock',
  orders: 'Bons de commande',
  deliveries: 'Livraisons',
  tasks: 'Planning & Tâches',
  incidents: 'Incidents & QHSE',
  reports: 'Rapports & Analytiques',
  audit: "Journal d'audit",
  settings: 'Paramètres système',
  ai: 'Intelligence artificielle',
  notifications: 'Notifications',
};

export const SENSITIVE_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  'users.delete',
  'permissions.update',
  'settings.update',
  'materials.delete',
  'inventory.adjust',
  'orders.approve',
  'orders.cancel',
  'deliveries.receive',
  'incidents.delete',
]);

const ACTION_BY_PERMISSION: Record<string, PermissionAction> = {
  'materials.approve': 'approve',
  'materials.receive': 'receive',
  'materials.transfer': 'transfer',
  'inventory.adjust': 'adjust',
  'orders.approve': 'approve',
  'orders.cancel': 'cancel',
  'reports.export': 'export',
  'deliveries.receive': 'receive',
  'notifications.manage': 'manage',
  'ai.use': 'use',
};

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = PERMISSIONS.map((code) => {
  const [module, action] = code.split('.');
  return {
    code,
    module,
    action: ACTION_BY_PERMISSION[code] ?? (action as PermissionAction),
    group: module,
    isSensitive: SENSITIVE_PERMISSIONS.has(code),
  };
});

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  SUPER_ADMIN: [...PERMISSIONS],
  DIRECTOR: [
    'users.read',
    'permissions.read',
    'projects.read',
    'projects.update',
    'employees.read',
    'clients.read',
    'clients.create',
    'clients.update',
    'suppliers.read',
    'materials.read',
    'inventory.read',
    'orders.read',
    'orders.approve',
    'deliveries.read',
    'tasks.read',
    'tasks.update',
    'incidents.read',
    'reports.read',
    'reports.export',
    'audit.read',
    'settings.read',
    'ai.read',
    'ai.use',
    'notifications.read',
  ],
  PROJECT_MANAGER: [
    'projects.read',
    'projects.create',
    'projects.update',
    'employees.read',
    'clients.read',
    'suppliers.read',
    'materials.read',
    'materials.create',
    'materials.approve',
    'inventory.read',
    'orders.read',
    'orders.create',
    'deliveries.read',
    'tasks.read',
    'tasks.create',
    'tasks.update',
    'tasks.delete',
    'incidents.read',
    'reports.read',
    'reports.export',
    'settings.read',
    'ai.read',
    'ai.use',
    'notifications.read',
  ],
  SITE_MANAGER: [
    'projects.read',
    'employees.read',
    'materials.read',
    'materials.create',
    'materials.receive',
    'materials.transfer',
    'inventory.read',
    'inventory.adjust',
    'orders.read',
    'deliveries.read',
    'deliveries.receive',
    'tasks.read',
    'tasks.create',
    'tasks.update',
    'incidents.read',
    'incidents.create',
    'incidents.update',
    'reports.read',
    'settings.read',
    'notifications.read',
  ],
  PROCUREMENT_MANAGER: [
    // Required to select the chantier when creating a purchase order.
    'projects.read',
    'suppliers.read',
    'suppliers.create',
    'suppliers.update',
    'materials.read',
    'materials.create',
    'materials.update',
    'inventory.read',
    'inventory.adjust',
    'orders.read',
    'orders.create',
    'orders.approve',
    'orders.cancel',
    'deliveries.read',
    'deliveries.receive',
    'reports.read',
    'reports.export',
    'settings.read',
    'notifications.read',
  ],
  QHSE_MANAGER: [
    'projects.read',
    'employees.read',
    'incidents.read',
    'incidents.create',
    'incidents.update',
    'incidents.delete',
    'reports.read',
    'reports.export',
    'settings.read',
    'ai.read',
    'notifications.read',
  ],
  CLIENT: ['projects.read', 'reports.read', 'notifications.read'],
};

export const ROLE_DEFINITIONS: Array<{
  code: UserRole;
  name: string;
  description: string;
  isSystem: boolean;
}> = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Administrateur',
    description: 'Administration complète de la plateforme',
    isSystem: true,
  },
  {
    code: 'DIRECTOR',
    name: 'Directeur',
    description: 'Vision globale et pilotage stratégique',
    isSystem: true,
  },
  {
    code: 'PROJECT_MANAGER',
    name: 'Chef de Projet',
    description: 'Gestion des projets et des équipes projet',
    isSystem: true,
  },
  {
    code: 'SITE_MANAGER',
    name: 'Chef de Chantier',
    description: 'Opérations terrain, stock et incidents',
    isSystem: true,
  },
  {
    code: 'PROCUREMENT_MANAGER',
    name: 'Responsable Achats',
    description: 'Achats, approvisionnement et livraisons',
    isSystem: true,
  },
  {
    code: 'QHSE_MANAGER',
    name: 'Responsable QHSE',
    description: 'Qualité, hygiène, sécurité et environnement',
    isSystem: true,
  },
  {
    code: 'CLIENT',
    name: 'Client',
    description: 'Accès portail restreint à ses propres projets',
    isSystem: true,
  },
];

export const INTERNAL_ROLES: UserRole[] = USER_ROLES.filter((role) => role !== 'CLIENT');
