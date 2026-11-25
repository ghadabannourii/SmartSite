// ============================================================
// SmartSite AI – Live permission matrix store
// Holds the editable role matrix + user overrides in memory so that
// guards, menus and buttons re-render when an admin changes access.
// Demo mode keeps the localStorage implementation; API mode hydrates from
// /permissions and writes through the real role/override endpoints.
// ============================================================
import { create } from 'zustand';
import type { Permission, RolePermissionConfig, UserPermissionOverride, UserRole } from '@/types';
import { isApiMode } from '@/lib/auth-config';
import { ROLE_PERMISSIONS } from '@/constants/permissions';
import { permissionsApiService } from '@/services/api/permissions.api-service';
import { permissionsMockService, computeEffective } from '@/services/mock/permissions.mock-service';

interface PermissionsState {
  matrix: RolePermissionConfig[];
  overrides: UserPermissionOverride[];
  savingRole: UserRole | null;
  savingUser: string | null;
  setRolePermissions: (role: UserRole, permissions: Permission[], actorId?: string) => Promise<void>;
  toggleRolePermission: (role: UserRole, permission: Permission, actorId?: string) => Promise<void>;
  setGroupPermissions: (role: UserRole, groupPermissions: Permission[], enabled: boolean, actorId?: string) => Promise<void>;
  saveOverride: (userId: string, granted: Permission[], revoked: Permission[], actorId?: string) => Promise<void>;
  clearOverride: (userId: string, actorId?: string) => Promise<void>;
  resetToDefaults: () => Promise<void>;
  reload: () => Promise<void>;
}

function applyRole(matrix: RolePermissionConfig[], role: UserRole, permissions: Permission[]): RolePermissionConfig[] {
  return matrix.map(c => (c.role === role ? { ...c, permissions } : c));
}

function unique(permissions: Permission[]): Permission[] {
  return Array.from(new Set(permissions));
}

/** Static defaults only; the real matrix is fetched from /permissions/matrix. */
function staticApiMatrix(): RolePermissionConfig[] {
  return (Object.keys(ROLE_PERMISSIONS) as UserRole[]).map(role => ({
    role,
    permissions: ROLE_PERMISSIONS[role],
  }));
}

function initialMatrix(): RolePermissionConfig[] {
  return isApiMode() ? staticApiMatrix() : permissionsMockService.getMatrix();
}

function initialOverrides(): UserPermissionOverride[] {
  return isApiMode() ? [] : permissionsMockService.getOverrides();
}

export const usePermissionsStore = create<PermissionsState>((set, get) => ({
  matrix: initialMatrix(),
  overrides: initialOverrides(),
  savingRole: null,
  savingUser: null,

  setRolePermissions: async (role, permissions, actorId) => {
    const clean = unique(permissions);
    const before = get().matrix;
    // Optimistic: menus, buttons and the grid react on the next render.
    set(state => ({ matrix: applyRole(state.matrix, role, clean), savingRole: role }));
    try {
      if (isApiMode()) {
        await permissionsApiService.setRolePermissions(role, clean);
      } else {
        await permissionsMockService.setRolePermissions(role, clean, actorId);
      }
    } catch (error) {
      set({ matrix: before });
      throw error;
    } finally {
      set({ savingRole: null });
    }
  },

  toggleRolePermission: async (role, permission, actorId) => {
    const current = get().matrix.find(c => c.role === role)?.permissions ?? [];
    const enabled = !current.includes(permission);
    const next = enabled ? [...current, permission] : current.filter(p => p !== permission);
    const before = get().matrix;
    set(state => ({ matrix: applyRole(state.matrix, role, next), savingRole: role }));
    try {
      if (isApiMode()) {
        await permissionsApiService.toggleRolePermission(role, permission, enabled);
      } else {
        await permissionsMockService.setRolePermissions(role, next, actorId);
      }
    } catch (error) {
      set({ matrix: before });
      throw error;
    } finally {
      set({ savingRole: null });
    }
  },

  setGroupPermissions: async (role, groupPermissions, enabled, actorId) => {
    const set2 = new Set(get().matrix.find(c => c.role === role)?.permissions ?? []);
    groupPermissions.forEach(p => (enabled ? set2.add(p) : set2.delete(p)));
    const next = Array.from(set2);
    const before = get().matrix;
    set(state => ({ matrix: applyRole(state.matrix, role, next), savingRole: role }));
    try {
      if (isApiMode()) {
        await permissionsApiService.setGroupPermissions(role, next, enabled);
      } else {
        await permissionsMockService.setGroupForRole(role, groupPermissions, enabled, actorId);
      }
    } catch (error) {
      set({ matrix: before });
      throw error;
    } finally {
      set({ savingRole: null });
    }
  },

  saveOverride: async (userId, granted, revoked, actorId) => {
    const before = get().overrides;
    const record: UserPermissionOverride = {
      userId,
      granted: unique(granted),
      revoked: unique(revoked),
      updatedAt: new Date().toISOString(),
      updatedBy: isApiMode() ? (actorId ?? '') : (actorId ?? 'u1'),
    };
    set(state => ({
      savingUser: userId,
      overrides: state.overrides.some(o => o.userId === userId)
        ? state.overrides.map(o => (o.userId === userId ? record : o))
        : [...state.overrides, record],
    }));
    try {
      if (isApiMode()) {
        await permissionsApiService.setOverride(userId, record.granted, record.revoked);
      } else {
        await permissionsMockService.setOverride(userId, record.granted, record.revoked, actorId);
      }
    } catch (error) {
      set({ overrides: before });
      throw error;
    } finally {
      set({ savingUser: null });
    }
  },

  clearOverride: async (userId, actorId) => {
    const before = get().overrides;
    set(state => ({ overrides: state.overrides.filter(o => o.userId !== userId) }));
    try {
      if (isApiMode()) {
        await permissionsApiService.clearOverride(userId);
      } else {
        await permissionsMockService.clearOverride(userId, actorId);
      }
    } catch (error) {
      set({ overrides: before });
      throw error;
    }
  },

  resetToDefaults: async () => {
    if (isApiMode()) {
      // No backend reset route: fail explicitly instead of pretending.
      await permissionsApiService.resetToDefaults();
      return;
    }
    permissionsMockService.resetToDefaults();
    await get().reload();
  },

  reload: async () => {
    if (!isApiMode()) {
      set({
        matrix: permissionsMockService.getMatrix(),
        overrides: permissionsMockService.getOverrides(),
      });
      return;
    }
    try {
      const [matrix, overrides] = await Promise.all([
        permissionsApiService.getMatrix(),
        permissionsApiService.getOverrides(),
      ]);
      if (matrix.length > 0) set({ matrix, overrides });
    } catch {
      // Keep the static defaults: route guards still use the server profile.
    }
  },
}));

// ── Pure selectors ────────────────────────────────────────────
export function effectivePermissions(
  state: Pick<PermissionsState, 'matrix' | 'overrides'>,
  role: UserRole,
  userId?: string,
): Permission[] {
  return computeEffective(state.matrix, state.overrides, role, userId).permissions;
}

export function rolesWithPermission(
  state: Pick<PermissionsState, 'matrix' | 'overrides'>,
  permission: Permission,
): UserRole[] {
  return state.matrix
    .filter(cfg => computeEffective(state.matrix, state.overrides, cfg.role).permissions.includes(permission))
    .map(cfg => cfg.role);
}
