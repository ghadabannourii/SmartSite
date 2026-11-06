// ============================================================
// SmartSite AI – Permissions seed data
// The persisted, editable copy of the role → permission matrix.
// ============================================================
import type { RolePermissionConfig, UserPermissionOverride, UserRole, Permission } from '@/types';
import { ROLE_PERMISSIONS } from '@/constants/permissions';
import { ALL_PERMISSIONS } from '@/constants/permission-catalog';

const ROLES: UserRole[] = [
  'SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER',
  'PROCUREMENT_MANAGER', 'QHSE_MANAGER', 'CLIENT',
];

/** Default matrix, filtered against the catalog so removed keys never leak back. */
export function defaultRoleMatrix(): RolePermissionConfig[] {
  const known = new Set<Permission>(ALL_PERMISSIONS);
  return ROLES.map(role => ({
    role,
    permissions: (ROLE_PERMISSIONS[role] ?? []).filter(p => known.has(p)),
  }));
}

/**
 * Example per-user deviations, so the admin screen is not empty on first load.
 * u4 = chef de chantier, u5 = responsable achats.
 */
export const DEFAULT_USER_OVERRIDES: UserPermissionOverride[] = [
  {
    userId: 'u4',
    granted: ['reports.export'],
    revoked: [],
    updatedAt: '2026-10-18T09:12:00Z',
    updatedBy: 'u1',
  },
  {
    userId: 'u5',
    granted: [],
    revoked: ['orders.approve'],
    updatedAt: '2026-10-24T14:40:00Z',
    updatedBy: 'u1',
  },
];
