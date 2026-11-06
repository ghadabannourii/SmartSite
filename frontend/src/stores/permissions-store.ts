// ============================================================
// SmartSite AI – Live permission matrix store
// Holds the editable role matrix + user overrides in memory so that
// guards, menus and buttons re-render when an admin changes access.
// ============================================================
import { create } from 'zustand';
import type { Permission, RolePermissionConfig, UserPermissionOverride, UserRole } from '@/types';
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
  resetToDefaults: () => void;
  reload: () => void;
}

function applyRole(matrix: RolePermissionConfig[], role: UserRole, permissions: Permission[]): RolePermissionConfig[] {
  return matrix.map(c => (c.role === role ? { ...c, permissions } : c));
}

export const usePermissionsStore = create<PermissionsState>((set, get) => ({
  matrix: permissionsMockService.getMatrix(),
  overrides: permissionsMockService.getOverrides(),
  savingRole: null,
  savingUser: null,

  setRolePermissions: async (role, permissions, actorId) => {
    const clean = Array.from(new Set(permissions));
    // Optimistic: menus, buttons and the grid react on the next render.
    set(state => ({ matrix: applyRole(state.matrix, role, clean), savingRole: role }));
    try {
      await permissionsMockService.setRolePermissions(role, clean, actorId);
    } finally {
      set({ savingRole: null });
    }
  },

  toggleRolePermission: async (role, permission, actorId) => {
    const current = get().matrix.find(c => c.role === role)?.permissions ?? [];
    const next = current.includes(permission)
      ? current.filter(p => p !== permission)
      : [...current, permission];
    await get().setRolePermissions(role, next, actorId);
  },

  setGroupPermissions: async (role, groupPermissions, enabled, actorId) => {
    const set2 = new Set(get().matrix.find(c => c.role === role)?.permissions ?? []);
    groupPermissions.forEach(p => (enabled ? set2.add(p) : set2.delete(p)));
    await get().setRolePermissions(role, Array.from(set2), actorId);
  },

  saveOverride: async (userId, granted, revoked, actorId) => {
    set({ savingUser: userId });
    const record: UserPermissionOverride = {
      userId,
      granted: Array.from(new Set(granted)),
      revoked: Array.from(new Set(revoked)),
      updatedAt: new Date().toISOString(),
      updatedBy: actorId ?? 'u1',
    };
    set(state => ({
      overrides: state.overrides.some(o => o.userId === userId)
        ? state.overrides.map(o => (o.userId === userId ? record : o))
        : [...state.overrides, record],
    }));
    try {
      await permissionsMockService.setOverride(userId, record.granted, record.revoked, actorId);
    } finally {
      set({ savingUser: null });
    }
  },

  clearOverride: async (userId, actorId) => {
    set(state => ({ overrides: state.overrides.filter(o => o.userId !== userId) }));
    await permissionsMockService.clearOverride(userId, actorId);
  },

  resetToDefaults: () => {
    permissionsMockService.resetToDefaults();
    get().reload();
  },

  reload: () => set({
    matrix: permissionsMockService.getMatrix(),
    overrides: permissionsMockService.getOverrides(),
  }),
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
