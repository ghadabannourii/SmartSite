// ============================================================
// SmartSite AI – NestJS permissions adapter (mode API uniquement)
// ============================================================
// Les rôles et dérogations affichés dans l'administration viennent de
// /permissions/matrix et /permissions/overrides. Les mutations passent par
// /roles/:code/permissions* et /permissions/overrides/:userId, qui appliquent
// les règles côté serveur et écrivent l'audit. Aucun localStorage, aucun
// repli sur la matrice de démonstration.
// ============================================================
import { apiRequest } from '@/lib/api';
import { ALL_PERMISSIONS } from '@/constants/permission-catalog';
import type { Permission, RolePermissionConfig, UserPermissionOverride, UserRole } from '@/types';

const KNOWN = new Set<Permission>(ALL_PERMISSIONS);

interface ApiRole {
  code?: unknown;
  role?: unknown;
  permissions?: unknown;
  updatedAt?: unknown;
  updatedBy?: unknown;
}

interface ApiOverride {
  userId?: unknown;
  granted?: unknown;
  revoked?: unknown;
  updatedAt?: unknown;
  updatedBy?: unknown;
}

function asPermissionList(value: unknown): Permission[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(
    value.filter((item): item is Permission => typeof item === 'string' && KNOWN.has(item as Permission)),
  ));
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function asDate(value: unknown): string {
  if (typeof value !== 'string') return new Date(0).toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date(0).toISOString() : parsed.toISOString();
}

function mapRole(raw: ApiRole): RolePermissionConfig | null {
  const code = asString(raw.code ?? raw.role);
  if (!code) return null;
  return {
    role: code as UserRole,
    permissions: asPermissionList(raw.permissions),
    ...(raw.updatedAt ? { updatedAt: asDate(raw.updatedAt) } : {}),
    ...(raw.updatedBy ? { updatedBy: asString(raw.updatedBy) } : {}),
  };
}

function mapOverride(raw: ApiOverride): UserPermissionOverride | null {
  const userId = asString(raw.userId);
  if (!userId) return null;
  return {
    userId,
    granted: asPermissionList(raw.granted),
    revoked: asPermissionList(raw.revoked),
    updatedAt: asDate(raw.updatedAt),
    updatedBy: asString(raw.updatedBy),
  };
}

export const permissionsApiService = {
  async getMatrix(): Promise<RolePermissionConfig[]> {
    const rows = await apiRequest<ApiRole[]>('/permissions/matrix');
    return (Array.isArray(rows) ? rows : []).map(mapRole).filter((row): row is RolePermissionConfig => row !== null);
  },

  async getOverrides(): Promise<UserPermissionOverride[]> {
    const rows = await apiRequest<ApiOverride[]>('/permissions/overrides');
    return (Array.isArray(rows) ? rows : []).map(mapOverride).filter((row): row is UserPermissionOverride => row !== null);
  },

  async setRolePermissions(role: UserRole, permissions: Permission[]): Promise<void> {
    await apiRequest(`/roles/${encodeURIComponent(role)}/permissions`, {
      method: 'PUT',
      body: { permissions: asPermissionList(permissions) },
    });
  },

  async toggleRolePermission(role: UserRole, permission: Permission, enabled: boolean): Promise<void> {
    await apiRequest(`/roles/${encodeURIComponent(role)}/permissions/toggle`, {
      method: 'POST',
      body: { permission, enabled },
    });
  },

  async setGroupPermissions(role: UserRole, permissions: Permission[], enabled: boolean): Promise<void> {
    await apiRequest(`/roles/${encodeURIComponent(role)}/permissions/group`, {
      method: 'POST',
      body: { permissions: asPermissionList(permissions), enabled },
    });
  },

  async setOverride(userId: string, granted: Permission[], revoked: Permission[]): Promise<void> {
    await apiRequest(`/permissions/overrides/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      body: { granted: asPermissionList(granted), revoked: asPermissionList(revoked) },
    });
  },

  async clearOverride(userId: string): Promise<void> {
    await apiRequest(`/permissions/overrides/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  },

  /** Le backend ne fournit pas de réinitialisation : on échoue explicitement. */
  async resetToDefaults(): Promise<void> {
    throw new Error('Réinitialisation de la matrice indisponible via l’API.');
  },
};
