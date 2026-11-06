import { describe, it, expect } from 'vitest';
import { computeEffective } from '@/services/mock/permissions.mock-service';
import { ALL_PERMISSIONS } from '@/constants/permission-catalog';
import { isNavItemAllowed } from '@/utils/nav-access';
import type { NavItem } from '@/constants/navigation';
import type { Permission, RolePermissionConfig, UserPermissionOverride } from '@/types';

const matrix: RolePermissionConfig[] = [
  { role: 'SITE_MANAGER', permissions: ['projects.read', 'materials.read', 'tasks.read'] },
  { role: 'QHSE_MANAGER', permissions: ['incidents.read', 'incidents.create'] },
];

const overrides: UserPermissionOverride[] = [
  { userId: 'u4', granted: ['orders.approve'], revoked: ['materials.read'], updatedAt: '', updatedBy: 'u1' },
];

describe('computeEffective', () => {
  it('grants the whole catalog to SUPER_ADMIN, revocation-proof', () => {
    const result = computeEffective(matrix, overrides, 'SUPER_ADMIN', 'u1');
    expect(result.permissions).toEqual(ALL_PERMISSIONS);
    expect(result.revoked).toEqual([]);
  });

  it('inherits the editable role matrix', () => {
    expect(computeEffective(matrix, overrides, 'SITE_MANAGER').permissions)
      .toEqual(['projects.read', 'materials.read', 'tasks.read']);
  });

  it('applies user overrides as inherited ∪ granted − revoked', () => {
    const result = computeEffective(matrix, overrides, 'SITE_MANAGER', 'u4');
    expect(result.permissions).toContain('orders.approve');
    expect(result.permissions).not.toContain('materials.read');
    expect(result.permissions).toContain('projects.read');
  });

  it('ignores the overrides of another user', () => {
    expect(computeEffective(matrix, overrides, 'SITE_MANAGER', 'u5').permissions)
      .toContain('materials.read');
  });

  it('keeps a granted permission a role does not define', () => {
    const result = computeEffective(matrix, overrides, 'QHSE_MANAGER', 'u4');
    expect(result.permissions).toEqual(expect.arrayContaining<Permission>(['incidents.read', 'orders.approve']));
  });
});

const navItem: NavItem = {
  label: 'Matériaux & Stock',
  icon: 'Package',
  path: '/materials',
  roles: ['SUPER_ADMIN', 'SITE_MANAGER'],
  permission: 'materials.read',
};

describe('isNavItemAllowed', () => {
  it('trusts the live permission rather than the seeded role list', () => {
    expect(isNavItemAllowed(navItem, 'SITE_MANAGER', ['materials.read'])).toBe(true);
    expect(isNavItemAllowed(navItem, 'SITE_MANAGER', [])).toBe(false);
    expect(isNavItemAllowed(navItem, 'QHSE_MANAGER', ['materials.read'])).toBe(true);
  });

  it('falls back to the role list when no permission is declared', () => {
    const roleOnly: NavItem = { ...navItem, permission: undefined };
    expect(isNavItemAllowed(roleOnly, 'SITE_MANAGER', [])).toBe(true);
    expect(isNavItemAllowed(roleOnly, 'DIRECTOR', [])).toBe(false);
  });

  it('denies access without a signed-in role', () => {
    expect(isNavItemAllowed(navItem, undefined, ALL_PERMISSIONS)).toBe(false);
  });

  it('honours the any/all mode of multi-permission entries', () => {
    const anyItem: NavItem = { ...navItem, permission: ['orders.read', 'deliveries.read'], permissionMode: 'any' };
    expect(isNavItemAllowed(anyItem, 'SITE_MANAGER', ['deliveries.read'])).toBe(true);
    expect(isNavItemAllowed(anyItem, 'SITE_MANAGER', ['orders.read'])).toBe(true);
    expect(isNavItemAllowed(anyItem, 'SITE_MANAGER', ['tasks.read'])).toBe(false);

    const allItem: NavItem = { ...navItem, permission: ['orders.read', 'deliveries.read'] };
    expect(isNavItemAllowed(allItem, 'SITE_MANAGER', ['orders.read'])).toBe(false);
    expect(isNavItemAllowed(allItem, 'SITE_MANAGER', ['orders.read', 'deliveries.read'])).toBe(true);
  });
});
