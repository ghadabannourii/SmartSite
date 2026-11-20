import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  INTERNAL_ROLES,
  PERMISSIONS,
  PERMISSION_DEFINITIONS,
  PERMISSION_GROUP_LABELS,
  ROLE_DEFINITIONS,
  ROLE_PERMISSIONS,
  SENSITIVE_PERMISSIONS,
  USER_ROLES,
} from './permissions.js';

/**
 * The frontend catalog lives in a different Vite/TypeScript project and uses
 * the `@/types` path alias plus React-facing types. Importing it from the
 * backend test would require cross-project alias resolution and would pull UI
 * code into a pure backend unit test. We therefore read the two source files
 * as text and compare their actual declarations with the imported backend
 * constants, so the test still fails if either catalog changes.
 */
const catalogSource = readFileSync(
  fileURLToPath(new URL('../../../../frontend/src/constants/permission-catalog.ts', import.meta.url)),
  'utf8',
);
const roleMatrixSource = readFileSync(
  fileURLToPath(new URL('../../../../frontend/src/constants/permissions.ts', import.meta.url)),
  'utf8',
);
const backendSource = readFileSync(fileURLToPath(new URL('./permissions.ts', import.meta.url)), 'utf8');

function sliceBetween(source: string, start: RegExp, end: RegExp, label: string): string {
  const startMatch = start.exec(source);
  if (!startMatch) throw new Error(`${label}: start marker not found`);
  const afterStart = source.slice(startMatch.index + startMatch[0].length);
  const endMatch = end.exec(afterStart);
  if (!endMatch) throw new Error(`${label}: end marker not found`);
  return afterStart.slice(0, endMatch.index);
}

function permissionKeys(block: string): string[] {
  return [...block.matchAll(/'([a-z][a-z0-9_]*\.[a-z][a-z0-9_]*)'/g)].map((match) => match[1]!);
}

const seedsBlock = sliceBetween(
  catalogSource,
  /const SEEDS: Seed\[\] = \[/,
  /\n\];/,
  'frontend SEEDS',
);
const sensitiveBlock = sliceBetween(
  catalogSource,
  /export const SENSITIVE_PERMISSIONS[\s\S]*?new Set<Permission>\(\[/,
  /\]\);/,
  'frontend SENSITIVE_PERMISSIONS',
);
const actionLabelsBlock = sliceBetween(
  catalogSource,
  /export const ACTION_LABELS[^=]*=\s*\{/,
  /\n\};/,
  'frontend ACTION_LABELS',
);
const roleMatrixBlock = sliceBetween(
  roleMatrixSource,
  /export const ROLE_PERMISSIONS[^=]*=\s*\{/,
  /\n\};/,
  'frontend ROLE_PERMISSIONS',
);
const backendActionBlock = sliceBetween(
  backendSource,
  /export type PermissionAction\s*=\s*/,
  /;/,
  'backend PermissionAction',
);

const frontendPermissionKeys = permissionKeys(seedsBlock);
const frontendSensitiveKeys = permissionKeys(sensitiveBlock);
const frontendActions = [...actionLabelsBlock.matchAll(/^\s*([a-z_]+):\s*'/gm)].map(
  (match) => match[1]!,
);
const backendActions = [...backendActionBlock.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]!);
const frontendGroupLabels = new Map(
  [...seedsBlock.matchAll(/^\s*\['([a-z]+)',\s*(?:'([^']*)'|"([^"]*)")/gm)].map((match) => [
    match[1]!,
    match[2] ?? match[3] ?? '',
  ]),
);

function frontendRoleKeys(role: string): string[] {
  const roleBlock = sliceBetween(
    roleMatrixBlock,
    new RegExp(`^\\s*${role}:\\s*\\[`, 'm'),
    /\n\s*\],?/,
    `${role} frontend permissions`,
  );
  return permissionKeys(roleBlock);
}

describe('permission catalog parity', () => {
  it('keeps the exact permission key set aligned', () => {
    expect(frontendPermissionKeys).toHaveLength(PERMISSIONS.length);
    expect([...frontendPermissionKeys].sort()).toEqual([...PERMISSIONS].sort());
    expect(new Set(frontendPermissionKeys).size).toBe(frontendPermissionKeys.length);
  });

  it('keeps groups and group labels aligned', () => {
    const backendModules = [...new Set(PERMISSIONS.map((key) => key.split('.')[0]))].sort();

    expect([...frontendGroupLabels.keys()].sort()).toEqual(backendModules);
    expect(Object.keys(PERMISSION_GROUP_LABELS).sort()).toEqual(backendModules);
    expect([...new Set(PERMISSION_DEFINITIONS.map((definition) => definition.module))].sort()).toEqual(
      backendModules,
    );

    for (const [group, label] of Object.entries(PERMISSION_GROUP_LABELS)) {
      expect(frontendGroupLabels.get(group)).toBe(label);
    }
  });

  it('keeps sensitive permissions aligned with the frontend catalog', () => {
    expect([...frontendSensitiveKeys].sort()).toEqual([...SENSITIVE_PERMISSIONS].sort());
    expect(new Set(frontendSensitiveKeys).size).toBe(frontendSensitiveKeys.length);

    const sensitiveFromDefinitions = PERMISSION_DEFINITIONS.filter((definition) => definition.isSensitive)
      .map((definition) => definition.code);
    expect([...sensitiveFromDefinitions].sort()).toEqual([...SENSITIVE_PERMISSIONS].sort());

    for (const code of SENSITIVE_PERMISSIONS) {
      expect(PERMISSIONS).toContain(code);
    }
  });

  it('keeps the action vocabulary aligned (read_only is frontend UI only)', () => {
    expect(frontendActions).toContain('read_only');
    expect([...backendActions].sort()).toEqual(
      frontendActions.filter((action) => action !== 'read_only').sort(),
    );
    expect([...new Set(PERMISSION_DEFINITIONS.map((definition) => definition.action))].sort()).toEqual(
      [...backendActions].sort(),
    );

    for (const action of ['read', 'create', 'update', 'delete', 'approve', 'receive', 'manage', 'use']) {
      expect(backendActions).toContain(action);
    }
  });

  it('keeps the backend role matrix aligned with the frontend one', () => {
    for (const role of USER_ROLES) {
      expect([...ROLE_PERMISSIONS[role]].sort()).toEqual(frontendRoleKeys(role).sort());
    }
  });
});

describe('backend permission invariants', () => {
  it('treats SUPER_ADMIN as the full catalog', () => {
    expect(ROLE_PERMISSIONS.SUPER_ADMIN).toEqual([...PERMISSIONS]);
    expect(new Set(ROLE_PERMISSIONS.SUPER_ADMIN).size).toBe(PERMISSIONS.length);
  });

  it('keeps every role and granted permission inside the catalog', () => {
    expect(ROLE_DEFINITIONS.map((definition) => definition.code)).toEqual([...USER_ROLES]);
    expect(INTERNAL_ROLES).toEqual(USER_ROLES.filter((role) => role !== 'CLIENT'));

    for (const role of USER_ROLES) {
      const granted = ROLE_PERMISSIONS[role];
      expect(new Set(granted).size).toBe(granted.length);
      for (const code of granted) {
        expect(PERMISSIONS).toContain(code);
      }
    }
  });
});
