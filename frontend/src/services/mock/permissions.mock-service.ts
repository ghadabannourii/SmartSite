// ============================================================
// SmartSite AI – Permissions mock service
// Editable role matrix + per-user overrides, persisted in localStorage.
// Reads are synchronous so guards and menus can resolve access while rendering.
// ============================================================
import type { Permission, RolePermissionConfig, UserPermissionOverride, UserRole } from '@/types';
import { ALL_PERMISSIONS } from '@/constants/permission-catalog';
import { defaultRoleMatrix, DEFAULT_USER_OVERRIDES } from '@/mocks/permissions.mock';
import { sleep, storageGet, storageSet } from './storage.service';
import { auditMockService } from './audit.mock-service';
import { currentUserId } from './current-user';

const MATRIX_KEY = 'permission_matrix';
const OVERRIDES_KEY = 'permission_overrides';

const KNOWN = new Set<Permission>(ALL_PERMISSIONS);

function readMatrix(): RolePermissionConfig[] {
  const stored = storageGet<RolePermissionConfig[]>(MATRIX_KEY, defaultRoleMatrix(), value => Array.isArray(value));
  const seed = defaultRoleMatrix();
  // Merge so newly introduced permission keys appear without discarding edits.
  return seed.map(cfg => {
    const saved = stored.find(s => s.role === cfg.role);
    if (!saved) return cfg;
    return { ...saved, permissions: saved.permissions.filter(p => KNOWN.has(p)) };
  });
}

function writeMatrix(matrix: RolePermissionConfig[]): void {
  storageSet(MATRIX_KEY, matrix);
}

function readOverrides(): UserPermissionOverride[] {
  return storageGet<UserPermissionOverride[]>(
    OVERRIDES_KEY, DEFAULT_USER_OVERRIDES, value => Array.isArray(value)
  );
}

function writeOverrides(overrides: UserPermissionOverride[]): void {
  storageSet(OVERRIDES_KEY, overrides);
}

function unique(list: Permission[]): Permission[] {
  return Array.from(new Set(list));
}

export interface EffectivePermissions {
  permissions: Permission[];
  inherited: Permission[];
  granted: Permission[];
  revoked: Permission[];
}

/** Single implementation of the resolution rule, usable with in-memory or stored data. */
export function computeEffective(
  matrix: RolePermissionConfig[],
  overrides: UserPermissionOverride[],
  role: UserRole,
  userId?: string,
): EffectivePermissions {
  // SUPER_ADMIN can never be locked out of the platform.
  const inherited = role === 'SUPER_ADMIN' ? ALL_PERMISSIONS : (matrix.find(c => c.role === role)?.permissions ?? []);
  const override = userId ? overrides.find(o => o.userId === userId) : undefined;
  const granted = override?.granted ?? [];
  const revoked = role === 'SUPER_ADMIN' ? [] : (override?.revoked ?? []);
  const revokedSet = new Set(revoked);
  return { inherited, granted, revoked, permissions: unique([...inherited, ...granted]).filter(p => !revokedSet.has(p)) };
}

export const permissionsMockService = {
  // ── Synchronous reads ──────────────────────────────────────
  getMatrix(): RolePermissionConfig[] {
    return readMatrix();
  },

  getOverrides(): UserPermissionOverride[] {
    return readOverrides();
  },

  rolePermissions(role: UserRole): Permission[] {
    // SUPER_ADMIN can never be locked out of the platform.
    if (role === 'SUPER_ADMIN') return ALL_PERMISSIONS;
    return readMatrix().find(cfg => cfg.role === role)?.permissions ?? [];
  },

  overrideFor(userId: string): UserPermissionOverride | undefined {
    return readOverrides().find(o => o.userId === userId);
  },

  /** inherited role matrix ∪ explicitly granted − explicitly revoked. */
  effective(role: UserRole, userId?: string): EffectivePermissions {
    return computeEffective(readMatrix(), readOverrides(), role, userId);
  },

  has(userRole: UserRole, permission: Permission, userId?: string): boolean {
    return this.effective(userRole, userId).permissions.includes(permission);
  },

  /** Roles allowed to reach a screen – derived from the live matrix, not a static list. */
  rolesWith(permission: Permission): UserRole[] {
    const matrix = readMatrix();
    const overrides = readOverrides();
    return matrix
      .filter(cfg => computeEffective(matrix, overrides, cfg.role).permissions.includes(permission))
      .map(cfg => cfg.role);
  },

  // ── Mutations ──────────────────────────────────────────────
  async setRolePermissions(role: UserRole, permissions: Permission[], actorId = currentUserId()): Promise<RolePermissionConfig> {
    await sleep(250);
    if (role === 'SUPER_ADMIN') throw new Error('Les droits du Super Administrateur ne peuvent pas être réduits.');
    const matrix = readMatrix();
    const before = matrix.find(c => c.role === role)?.permissions ?? [];
    const clean = unique(permissions).filter(p => KNOWN.has(p));
    const next = matrix.map(c =>
      c.role === role
        ? { ...c, permissions: clean, updatedAt: new Date().toISOString(), updatedBy: actorId }
        : c,
    );
    writeMatrix(next);
    await auditMockService.log({
      userId: actorId,
      action: 'UPDATE',
      module: 'Permissions',
      resourceId: role,
      resourceType: 'Role',
      description: `Matrice des permissions modifiée – ${role} (${clean.length} droits)`,
      ipAddress: '192.168.1.10',
      severity: 'critical',
      before: { permissions: before.length },
      after: { permissions: clean.length },
    });
    return next.find(c => c.role === role)!;
  },

  async toggleRolePermission(role: UserRole, permission: Permission, actorId = currentUserId()): Promise<RolePermissionConfig> {
    await sleep(150);
    const current = this.rolePermissions(role);
    const next = current.includes(permission)
      ? current.filter(p => p !== permission)
      : [...current, permission];
    return this.setRolePermissions(role, next, actorId);
  },

  async setGroupForRole(role: UserRole, groupPermissions: Permission[], enabled: boolean, actorId = currentUserId()): Promise<RolePermissionConfig> {
    const current = this.rolePermissions(role);
    const set = new Set(current);
    groupPermissions.forEach(p => (enabled ? set.add(p) : set.delete(p)));
    return this.setRolePermissions(role, Array.from(set), actorId);
  },

  async setOverride(userId: string, granted: Permission[], revoked: Permission[], actorId = currentUserId()): Promise<UserPermissionOverride> {
    await sleep(250);
    const overrides = readOverrides();
    const before = overrides.find(o => o.userId === userId);
    const record: UserPermissionOverride = {
      userId,
      granted: unique(granted).filter(p => KNOWN.has(p)),
      revoked: unique(revoked).filter(p => KNOWN.has(p)),
      updatedAt: new Date().toISOString(),
      updatedBy: actorId,
    };
    const next = before
      ? overrides.map(o => (o.userId === userId ? record : o))
      : [...overrides, record];
    writeOverrides(next);
    await auditMockService.log({
      userId: actorId,
      action: 'UPDATE',
      module: 'Permissions',
      resourceId: userId,
      resourceType: 'User',
      description: `Dérogations de permissions – utilisateur ${userId} (+${record.granted.length} / −${record.revoked.length})`,
      ipAddress: '192.168.1.10',
      severity: 'critical',
      before: before ? { granted: before.granted.length, revoked: before.revoked.length } : undefined,
      after: { granted: record.granted.length, revoked: record.revoked.length },
    });
    return record;
  },

  async clearOverride(userId: string, actorId = currentUserId()): Promise<void> {
    await sleep(200);
    writeOverrides(readOverrides().filter(o => o.userId !== userId));
    await auditMockService.log({
      userId: actorId,
      action: 'DELETE',
      module: 'Permissions',
      resourceId: userId,
      resourceType: 'User',
      description: `Suppression des dérogations de permissions – utilisateur ${userId}`,
      ipAddress: '192.168.1.10',
      severity: 'warning',
    });
  },

  resetToDefaults(): void {
    writeMatrix(defaultRoleMatrix());
    writeOverrides(DEFAULT_USER_OVERRIDES);
  },
};
