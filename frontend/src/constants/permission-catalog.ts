// ============================================================
// SmartSite AI – Central Permission Catalog
// Single source of truth for permission keys, labels and grouping.
// ============================================================
import type { Permission, PermissionDefinition, PermissionGroupKey } from '@/types';

export interface PermissionGroup {
  key: PermissionGroupKey;
  label: string;
  icon: string;
  permissions: PermissionDefinition[];
}

export const ACTION_LABELS: Record<PermissionDefinition['action'], string> = {
  read: 'Consulter',
  create: 'Créer',
  update: 'Modifier',
  delete: 'Supprimer',
  approve: 'Approuver',
  receive: 'Réceptionner',
  transfer: 'Transférer',
  adjust: 'Ajuster',
  cancel: 'Annuler',
  export: 'Exporter',
  manage: 'Gérer',
  use: 'Utiliser',
  read_only: 'Accès lecture',
};

/** Actions that change money, stock or security – flagged in the admin UI. */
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

type Seed = [group: PermissionGroupKey, label: string, icon: string, entries: Array<[Permission, PermissionDefinition['action']]>];

const SEEDS: Seed[] = [
  ['users', 'Utilisateurs', 'UserCog', [
    ['users.read', 'read'], ['users.create', 'create'], ['users.update', 'update'], ['users.delete', 'delete'],
  ]],
  ['permissions', 'Permissions & Rôles', 'ShieldCheck', [
    ['permissions.read', 'read'], ['permissions.update', 'update'],
  ]],
  ['projects', 'Projets & Chantiers', 'Building2', [
    ['projects.read', 'read'], ['projects.create', 'create'], ['projects.update', 'update'], ['projects.delete', 'delete'],
  ]],
  ['employees', 'Employés & Équipes', 'Users', [
    ['employees.read', 'read'], ['employees.create', 'create'], ['employees.update', 'update'], ['employees.delete', 'delete'],
  ]],
  ['clients', 'Clients', 'Briefcase', [
    ['clients.read', 'read'], ['clients.create', 'create'], ['clients.update', 'update'], ['clients.delete', 'delete'],
  ]],
  ['suppliers', 'Fournisseurs', 'Truck', [
    ['suppliers.read', 'read'], ['suppliers.create', 'create'], ['suppliers.update', 'update'], ['suppliers.delete', 'delete'],
  ]],
  ['materials', 'Matériaux', 'Package', [
    ['materials.read', 'read'], ['materials.create', 'create'], ['materials.update', 'update'], ['materials.delete', 'delete'],
    ['materials.approve', 'approve'], ['materials.receive', 'receive'], ['materials.transfer', 'transfer'],
  ]],
  ['inventory', 'Inventaire & Stock', 'Warehouse', [
    ['inventory.read', 'read'], ['inventory.adjust', 'adjust'],
  ]],
  ['orders', 'Bons de commande', 'ShoppingCart', [
    ['orders.read', 'read'], ['orders.create', 'create'], ['orders.approve', 'approve'], ['orders.cancel', 'cancel'],
  ]],
  ['deliveries', 'Livraisons', 'PackageCheck', [
    ['deliveries.read', 'read'], ['deliveries.receive', 'receive'],
  ]],
  ['tasks', 'Planning & Tâches', 'CalendarDays', [
    ['tasks.read', 'read'], ['tasks.create', 'create'], ['tasks.update', 'update'], ['tasks.delete', 'delete'],
  ]],
  ['incidents', 'Incidents & QHSE', 'ShieldAlert', [
    ['incidents.read', 'read'], ['incidents.create', 'create'], ['incidents.update', 'update'], ['incidents.delete', 'delete'],
  ]],
  ['reports', 'Rapports & Analytiques', 'BarChart3', [
    ['reports.read', 'read'], ['reports.export', 'export'],
  ]],
  ['audit', "Journal d'audit", 'ClipboardList', [['audit.read', 'read']]],
  ['settings', 'Paramètres système', 'Settings', [
    ['settings.read', 'read'], ['settings.update', 'update'],
  ]],
  ['ai', 'Intelligence artificielle', 'Bot', [['ai.read', 'read'], ['ai.use', 'use']]],
  ['notifications', 'Notifications', 'Bell', [
    ['notifications.read', 'read'], ['notifications.manage', 'manage'],
  ]],
];

export const PERMISSION_GROUPS: PermissionGroup[] = SEEDS.map(([key, label, icon, entries]) => ({
  key,
  label,
  icon,
  permissions: entries.map(([pkey, action]) => ({ key: pkey, action, group: key })),
}));

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap(g => g.permissions.map(p => p.key));

const DEFINITION_INDEX = new Map<Permission, PermissionDefinition>(
  PERMISSION_GROUPS.flatMap(g => g.permissions.map(p => [p.key, p] as const)),
);

const GROUP_INDEX = new Map<PermissionGroupKey, PermissionGroup>(
  PERMISSION_GROUPS.map(g => [g.key, g] as const),
);

export function permissionDefinition(permission: Permission): PermissionDefinition | undefined {
  return DEFINITION_INDEX.get(permission);
}

export function permissionGroup(group: PermissionGroupKey): PermissionGroup | undefined {
  return GROUP_INDEX.get(group);
}

/** Human label, e.g. "Matériaux · Approuver". */
export function permissionLabel(permission: Permission): string {
  const def = DEFINITION_INDEX.get(permission);
  if (!def) return permission;
  return `${GROUP_INDEX.get(def.group)?.label ?? def.group} · ${ACTION_LABELS[def.action]}`;
}

export function isSensitive(permission: Permission): boolean {
  return SENSITIVE_PERMISSIONS.has(permission);
}

/** Prefix of a permission key, used for grouping in compact views. */
export function permissionModule(permission: Permission): string {
  return permission.split('.')[0];
}
