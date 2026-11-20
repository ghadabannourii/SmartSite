import { describe, expect, it } from 'vitest';
import { CLIENT_NAV_GROUPS, MAIN_NAV_GROUPS } from '@/constants/navigation';
import { NAV_ROUTE_GUARDS, routeGuard } from '@/constants/route-access';

describe('nav ↔ route guards (#F1/#F4)', () => {
  it('gives every internal nav item the exact guard used by its route', () => {
    const items = MAIN_NAV_GROUPS.flatMap(group => group.items);

    for (const item of items) {
      const guard = routeGuard(item.path);
      expect(guard, `no route guard registered for ${item.path}`).not.toEqual({});

      if (guard.permission) {
        expect(item.permission, `permission mismatch for ${item.path}`).toEqual(guard.permission);
        expect(item.permissionMode ?? 'all', `mode mismatch for ${item.path}`).toBe(guard.mode ?? 'all');
      } else {
        expect(item.permission, `unexpected permission on ${item.path}`).toBeUndefined();
        expect(item.roles, `role mismatch for ${item.path}`).toEqual(guard.allowedRoles);
      }
    }
  });

  it('keeps every client nav item inside the CLIENT-only portal guard', () => {
    const guard = routeGuard('/client');
    expect(guard.allowedRoles).toEqual(['CLIENT']);

    for (const item of CLIENT_NAV_GROUPS.flatMap(group => group.items)) {
      expect(item.path.startsWith('/client')).toBe(true);
      expect(item.roles).toEqual(guard.allowedRoles);
      expect(item.permission).toBeUndefined();
    }
  });

  it('requires ai.read for read-only AI screens and ai.use for tool execution', () => {
    expect(NAV_ROUTE_GUARDS['/ai-copilot'].permission).toBe('ai.read');
    expect(NAV_ROUTE_GUARDS['/ai-predictions'].permission).toBe('ai.read');
    expect(NAV_ROUTE_GUARDS['/rag'].permission).toBe('ai.read');
    expect(NAV_ROUTE_GUARDS['/computer-vision'].permission).toBe('ai.read');
    expect(NAV_ROUTE_GUARDS['/tool-calling'].permission).toBe('ai.use');
  });
});
