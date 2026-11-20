import 'reflect-metadata';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { INTERNAL_ROLES, type UserRole } from '../../common/constants/permissions.js';
import { PERMISSIONS_KEY, ROLES_KEY } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';

const INTERNAL_ID = '507f1f77bcf86cd799439099';
const CLIENT_ID = '507f1f77bcf86cd799439010';

function actor(role: UserRole): AuthenticatedUser {
  return {
    id: INTERNAL_ID,
    email: 'test@smartsite.tn',
    firstName: 'Test',
    lastName: 'User',
    role,
    permissions: ['projects.read'],
    sessionId: 'session-1',
    ...(role === 'CLIENT' ? { clientId: CLIENT_ID } : {}),
    mustChangePassword: false,
    emailVerified: true,
  };
}

function makeService() {
  const lean = vi.fn().mockResolvedValue({
    uploadedById: new Types.ObjectId(INTERNAL_ID),
    deletedAt: null,
  });
  const findOne = vi.fn().mockReturnValue({ lean });
  const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 1 });
  const create = vi.fn();
  const fileModel = { findOne, updateOne, create, find: vi.fn() } as never;
  const config = {
    get: vi.fn((key: string) => {
      if (key === 'storage.driver') return 'local';
      if (key === 'storage.maxUploadMb') return 10;
      return 'var/uploads';
    }),
  } as never;
  const projectsService = {
    assertProjectAccess: vi.fn().mockResolvedValue({}),
    accessibleProjectIds: vi.fn().mockResolvedValue(null),
  } as never;

  return { service: new FilesService(fileModel, config, projectsService), findOne, updateOne, create };
}

function handlerOf(controller: object, name: string): (...args: never[]) => unknown {
  return Object.getOwnPropertyDescriptor(controller, name)?.value as (...args: never[]) => unknown;
}

function rolesOf(handler: (...args: never[]) => unknown): UserRole[] | undefined {
  return Reflect.getMetadata(ROLES_KEY, handler) as UserRole[] | undefined;
}

function permissionsOf(handler: (...args: never[]) => unknown): string[] | undefined {
  return Reflect.getMetadata(PERMISSIONS_KEY, handler) as string[] | undefined;
}

describe('files write isolation (#B7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('restricts upload to internal roles and keeps the read permission', () => {
    const upload = handlerOf(FilesController.prototype, 'upload');

    expect(rolesOf(upload)).toEqual(INTERNAL_ROLES);
    expect(rolesOf(upload)).not.toContain('CLIENT');
    expect(permissionsOf(upload)).toEqual(['projects.read']);
  });

  it('restricts delete to internal roles and keeps the read permission', () => {
    const remove = handlerOf(FilesController.prototype, 'remove');

    expect(rolesOf(remove)).toEqual(INTERNAL_ROLES);
    expect(rolesOf(remove)).not.toContain('CLIENT');
    expect(permissionsOf(remove)).toEqual(['projects.read']);
  });

  it('preserves CLIENT read access on list, metadata and download routes', () => {
    for (const name of ['list', 'findOne', 'download']) {
      const handler = handlerOf(FilesController.prototype, name);
      expect(permissionsOf(handler)).toEqual(['projects.read']);
      expect(rolesOf(handler)).toBeUndefined();
    }
  });

  it('refuses a CLIENT upload before any validation or storage write', async () => {
    const { service, create } = makeService();

    await expect(service.upload({} as Express.Multer.File, {}, actor('CLIENT'))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses a CLIENT delete before any database access', async () => {
    const { service, findOne, updateOne } = makeService();

    await expect(service.remove(String(new Types.ObjectId()), actor('CLIENT'))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(findOne).not.toHaveBeenCalled();
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('still lets an internal role reach upload validation', async () => {
    const { service, create } = makeService();
    const invalidFile = {
      size: 10,
      mimetype: 'application/octet-stream',
      originalname: 'archive.exe',
    } as Express.Multer.File;

    // BadRequest (not Forbidden) proves the write-guard let the internal role through.
    await expect(service.upload(invalidFile, {}, actor('SITE_MANAGER'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('still lets an internal role delete a file', async () => {
    const { service, findOne, updateOne } = makeService();
    const id = String(new Types.ObjectId());

    await expect(service.remove(id, actor('SITE_MANAGER'))).resolves.toEqual({ id, deleted: true });
    expect(findOne).toHaveBeenCalledTimes(1);
    expect(updateOne).toHaveBeenCalledTimes(1);
  });
});
