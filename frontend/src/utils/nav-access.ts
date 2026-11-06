// ============================================================
// SmartSite AI – Navigation access helpers
// Shared by the sidebar and the admin Permissions preview.
// ============================================================
import type { NavGroup, NavItem } from '@/constants/navigation';
import type { Permission, UserRole } from '@/types';

/**
 * A nav entry is reachable when the signed-in user holds its permission.
 * Entries without a `permission` counterpart fall back to the static role list.
 */
export function isNavItemAllowed(item: NavItem, role: UserRole | undefined, held: Permission[]): boolean {
  if (!role) return false;
  if (!item.permission) return item.roles.includes(role);
  const required = Array.isArray(item.permission) ? item.permission : [item.permission];
  return item.permissionMode === 'any'
    ? required.some(p => held.includes(p))
    : required.every(p => held.includes(p));
}

export function filterNavGroups(
  groups: NavGroup[],
  role: UserRole | undefined,
  held: Permission[],
): NavGroup[] {
  return groups
    .map(group => ({ ...group, items: group.items.filter(item => isNavItemAllowed(item, role, held)) }))
    .filter(group => group.items.length > 0);
}
