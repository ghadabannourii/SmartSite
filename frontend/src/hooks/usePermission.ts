// ============================================================
// SmartSite AI – Permission hooks
// Components ask for a capability, never for a role name.
// ============================================================
import { useMemo } from 'react';
import type { Permission, PermissionDefinition, PermissionGroupKey, UserRole } from '@/types';
import { permissionGroup } from '@/constants/permission-catalog';
import { isApiMode } from '@/lib/auth-config';
import { useAuthStore } from '@/stores/auth-store';
import { usePermissionsStore, effectivePermissions, rolesWithPermission } from '@/stores/permissions-store';

function useAccess() {
  const user = useAuthStore(s => s.user);
  const matrix = usePermissionsStore(s => s.matrix);
  const overrides = usePermissionsStore(s => s.overrides);
  const apiMode = isApiMode();
  return useMemo(() => ({
    user,
    // API mode: trust only the permissions delivered with the backend profile.
    // Demo mode: keep the locally editable role matrix (unchanged behaviour).
    list: user
      ? apiMode
        ? (user.permissions ?? [])
        : effectivePermissions({ matrix, overrides }, user.role, user.id)
      : [],
  }), [user, matrix, overrides, apiMode]);
}

/** True when the signed-in user holds every listed permission. */
export function usePermission(permission: Permission | Permission[]): boolean {
  const { list } = useAccess();
  const required = Array.isArray(permission) ? permission : [permission];
  return useMemo(() => required.every(p => list.includes(p)), [list, required.join('|')]);
}

export function useAnyPermission(permission: Permission[]): boolean {
  const { list } = useAccess();
  return useMemo(() => permission.some(p => list.includes(p)), [list, permission.join('|')]);
}

export function useIsAdmin(): boolean {
  const user = useAuthStore(s => s.user);
  return user?.role === 'SUPER_ADMIN';
}

/** Full effective permission list of the signed-in user (for badges and debug panels). */
export function useEffectivePermissions(): Permission[] {
  return useAccess().list;
}

/** Which roles currently hold this permission – used by the admin matrix and route guards. */
export function useRolesWith(permission: Permission): UserRole[] {
  const matrix = usePermissionsStore(s => s.matrix);
  const overrides = usePermissionsStore(s => s.overrides);
  return useMemo(() => rolesWithPermission({ matrix, overrides }, permission), [matrix, overrides, permission]);
}

/**
 * Per-module capability flags, e.g. `const { can } = useModulePermissions('projects')`
 * then `can.create`. `can` only contains the actions the module actually defines.
 */
export function useModulePermissions(module: PermissionGroupKey) {
  const { list } = useAccess();
  return useMemo(() => {
    const group = permissionGroup(module);
    const can: Partial<Record<PermissionDefinition['action'], boolean>> = {};
    (group?.permissions ?? []).forEach(def => { can[def.action] = list.includes(def.key); });
    return {
      can,
      allowed: (group?.permissions ?? []).filter(def => list.includes(def.key)).map(def => def.key),
      readable: can.read === true,
      writable: can.create === true || can.update === true,
    };
  }, [list, module]);
}
