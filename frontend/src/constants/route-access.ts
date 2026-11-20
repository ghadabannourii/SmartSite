// ============================================================
// SmartSite AI — Guard metadata for the routes shown in navigation
// ============================================================
// Imported by App.tsx and by the nav↔route parity tests, so a sidebar entry
// can never advertise a screen that ProtectedRoute would refuse to open.
import type { Permission, UserRole } from '@/types';

export interface RouteGuard {
  permission?: Permission | Permission[];
  mode?: 'all' | 'any';
  allowedRoles?: UserRole[];
}

export const NON_CLIENT_ROLES: UserRole[] = [
  'SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER', 'PROCUREMENT_MANAGER', 'QHSE_MANAGER',
];

export const CLIENT_ROLES: UserRole[] = ['CLIENT'];

export const NAV_ROUTE_GUARDS: Record<string, RouteGuard> = {
  '/dashboard': { allowedRoles: NON_CLIENT_ROLES },
  '/projects': { permission: 'projects.read' },
  '/employees': { permission: 'employees.read' },
  '/clients': { permission: 'clients.read' },
  '/suppliers': { permission: 'suppliers.read' },
  '/materials': { permission: 'materials.read' },
  '/procurement': { permission: ['orders.read', 'deliveries.read'], mode: 'any' },
  '/planning': { permission: 'tasks.read' },
  '/progress': { permission: 'projects.read' },
  '/incidents': { permission: 'incidents.read' },
  '/ai-copilot': { permission: 'ai.read' },
  '/ai-predictions': { permission: 'ai.read' },
  '/rag': { permission: 'ai.read' },
  '/computer-vision': { permission: 'ai.read' },
  '/tool-calling': { permission: 'ai.use' },
  '/reports': { permission: 'reports.read' },
  '/users': { permission: ['users.create', 'users.update', 'users.delete'], mode: 'any' },
  '/permissions': { permission: 'permissions.read' },
  '/notifications': { permission: 'notifications.read' },
  '/audit': { permission: 'audit.read' },
  '/settings': { permission: 'settings.read' },
  // ClientPortal owns every /client/* child route.
  '/client': { allowedRoles: CLIENT_ROLES },
};

export function routeGuard(path: string): RouteGuard {
  return NAV_ROUTE_GUARDS[path] ?? {};
}
