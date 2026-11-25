// ============================================================
// SmartSite AI – Role Permissions Matrix
// ============================================================
import type { UserRole, Permission } from '@/types';

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  SUPER_ADMIN: [
    'users.read', 'users.create', 'users.update', 'users.delete',
    'projects.read', 'projects.create', 'projects.update', 'projects.delete',
    'employees.read', 'employees.create', 'employees.update', 'employees.delete',
    'clients.read', 'clients.create', 'clients.update', 'clients.delete',
    'suppliers.read', 'suppliers.create', 'suppliers.update', 'suppliers.delete',
    'materials.read', 'materials.create', 'materials.update', 'materials.delete',
    'materials.approve', 'materials.receive', 'materials.transfer',
    'inventory.read', 'inventory.adjust',
    'orders.read', 'orders.create', 'orders.approve', 'orders.cancel',
    'deliveries.read', 'deliveries.receive',
    'tasks.read', 'tasks.create', 'tasks.update', 'tasks.delete',
    'incidents.read', 'incidents.create', 'incidents.update', 'incidents.delete',
    'reports.read', 'reports.export',
    'audit.read',
    'settings.read', 'settings.update',
    'permissions.read', 'permissions.update',
    'ai.read', 'ai.use',
    'notifications.read', 'notifications.manage',
  ],
  DIRECTOR: [
    'users.read',
    'projects.read', 'projects.update',
    'employees.read',
    'clients.read', 'clients.create', 'clients.update',
    'suppliers.read',
    'materials.read',
    'inventory.read',
    'orders.read', 'orders.approve',
    'deliveries.read',
    'tasks.read', 'tasks.update',
    'incidents.read',
    'reports.read', 'reports.export',
    'audit.read',
    'permissions.read',
    'settings.read',
    'ai.read', 'ai.use',
    'notifications.read',
  ],
  PROJECT_MANAGER: [
    'projects.read', 'projects.create', 'projects.update',
    'employees.read',
    'clients.read',
    'suppliers.read',
    'materials.read', 'materials.create', 'materials.approve',
    'inventory.read',
    'orders.read', 'orders.create',
    'deliveries.read',
    'tasks.read', 'tasks.create', 'tasks.update', 'tasks.delete',
    'incidents.read',
    'reports.read', 'reports.export',
    'settings.read',
    'ai.read', 'ai.use',
    'notifications.read',
  ],
  SITE_MANAGER: [
    'projects.read',
    'employees.read',
    'materials.read', 'materials.create', 'materials.receive', 'materials.transfer',
    'inventory.read', 'inventory.adjust',
    'orders.read',
    'deliveries.read', 'deliveries.receive',
    'tasks.read', 'tasks.create', 'tasks.update',
    'incidents.read', 'incidents.create', 'incidents.update',
    'reports.read',
    'settings.read',
    'notifications.read',
  ],
  PROCUREMENT_MANAGER: [
    // Needed by the purchase-order form to select the chantier.
    'projects.read',
    'suppliers.read', 'suppliers.create', 'suppliers.update',
    'materials.read', 'materials.create', 'materials.update',
    'inventory.read', 'inventory.adjust',
    'orders.read', 'orders.create', 'orders.approve', 'orders.cancel',
    'deliveries.read', 'deliveries.receive',
    'reports.read', 'reports.export',
    'settings.read',
    'notifications.read',
  ],
  QHSE_MANAGER: [
    'projects.read',
    'employees.read',
    'incidents.read', 'incidents.create', 'incidents.update', 'incidents.delete',
    'reports.read', 'reports.export',
    'notifications.read',
    'ai.read',
    'settings.read',
  ],
  CLIENT: [
    'projects.read',
    'reports.read',
    'notifications.read',
  ],
};

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Administrateur',
  DIRECTOR: 'Directeur',
  PROJECT_MANAGER: 'Chef de Projet',
  SITE_MANAGER: 'Chef de Chantier',
  PROCUREMENT_MANAGER: 'Responsable Achats',
  QHSE_MANAGER: 'Responsable QHSE',
  CLIENT: 'Client',
};

export const ROLE_COLORS: Record<UserRole, string> = {
  SUPER_ADMIN: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  DIRECTOR: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  PROJECT_MANAGER: 'bg-green-500/20 text-green-400 border-green-500/30',
  SITE_MANAGER: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  PROCUREMENT_MANAGER: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  QHSE_MANAGER: 'bg-red-500/20 text-red-400 border-red-500/30',
  CLIENT: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
};

export const ROLE_DASHBOARD_REDIRECT: Record<UserRole, string> = {
  SUPER_ADMIN: '/dashboard',
  DIRECTOR: '/dashboard',
  PROJECT_MANAGER: '/dashboard',
  SITE_MANAGER: '/dashboard',
  PROCUREMENT_MANAGER: '/procurement',
  QHSE_MANAGER: '/incidents',
  CLIENT: '/client/overview',
};

export function hasPermission(userRole: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[userRole]?.includes(permission) ?? false;
}

export function hasAnyPermission(userRole: UserRole, permissions: Permission[]): boolean {
  return permissions.some(p => hasPermission(userRole, p));
}

export function hasAllPermissions(userRole: UserRole, permissions: Permission[]): boolean {
  return permissions.every(p => hasPermission(userRole, p));
}
