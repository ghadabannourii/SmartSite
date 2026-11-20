import 'reflect-metadata';
import { PERMISSIONS, ROLE_PERMISSIONS, USER_ROLES } from '../../common/constants/permissions.js';
import { PERMISSIONS_KEY } from '../../common/decorators/index.js';
import { describe, expect, it } from 'vitest';

import { TasksController } from './tasks.controller.js';

function handlerOf(name: string): (...args: never[]) => unknown {
  return Object.getOwnPropertyDescriptor(TasksController.prototype, name)?.value as (
    ...args: never[]
  ) => unknown;
}

function permissionOf(name: string): string[] | undefined {
  return Reflect.getMetadata(PERMISSIONS_KEY, handlerOf(name)) as string[] | undefined;
}

describe('task comment write permissions (#B9)', () => {
  it('keeps comment listing readable with tasks.read', () => {
    expect(permissionOf('listComments')).toEqual(['tasks.read']);
  });

  it('requires tasks.update to add a comment', () => {
    expect(permissionOf('addComment')).toEqual(['tasks.update']);
  });

  it('requires tasks.update to remove a comment', () => {
    expect(permissionOf('removeComment')).toEqual(['tasks.update']);
  });

  it('does not remove the capability from any role that had tasks.read', () => {
    for (const role of USER_ROLES) {
      const granted = ROLE_PERMISSIONS[role] as readonly string[];
      if (granted.includes('tasks.read')) {
        expect(granted, `${role} avait tasks.read et doit encore pouvoir écrire`).toContain(
          'tasks.update',
        );
      }
    }
  });

  it('still denies CLIENT both reading and writing task comments', () => {
    const granted = ROLE_PERMISSIONS.CLIENT as readonly string[];
    expect(granted).not.toContain('tasks.read');
    expect(granted).not.toContain('tasks.update');
  });

  it('does not change the 7 roles / 54 permissions invariant', () => {
    expect(USER_ROLES).toHaveLength(7);
    expect(PERMISSIONS).toHaveLength(54);
  });
});
