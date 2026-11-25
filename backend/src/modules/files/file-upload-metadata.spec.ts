import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { FileUploadQueryDto } from './dto/files.dto.js';
import { FilesController } from './files.controller.js';

const PROJECT_ID = '507f1f77bcf86cd799439012';

function actor(): AuthenticatedUser {
  return {
    id: '507f1f77bcf86cd799439099',
    email: 'leila.benali@smartsite.tn',
    firstName: 'Leila',
    lastName: 'Benali',
    role: 'SUPER_ADMIN',
    permissions: [],
    sessionId: 'session-1',
    mustChangePassword: false,
    emailVerified: true,
  };
}

describe('#QA — metadonnees de televersement', () => {
  it('lit les champs multipart du body et les fusionne avec la query', async () => {
    const files = { upload: vi.fn().mockResolvedValue({ id: '507f1f77bcf86cd799439099' }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const controller = new FilesController(files as never, audit as never);
    const file = {
      originalname: 'plan-chantier.pdf',
      size: 1024,
      mimetype: 'application/pdf',
    } as Express.Multer.File;
    const body = {
      entityType: 'project' as const,
      entityId: PROJECT_ID,
      description: 'Plan de chantier valide',
      isPublic: false,
    };

    await controller.upload(file, body, { entityType: 'general' }, actor());

    expect(files.upload).toHaveBeenCalledWith(
      file,
      { entityType: 'project', entityId: PROJECT_ID, description: 'Plan de chantier valide', isPublic: false },
      expect.objectContaining({ email: 'leila.benali@smartsite.tn' }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining('(project)') }),
      expect.anything(),
    );
  });

  it('accepte toujours les metadonnees fournies en query', async () => {
    const files = { upload: vi.fn().mockResolvedValue({ id: '507f1f77bcf86cd799439099' }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const controller = new FilesController(files as never, audit as never);
    const file = { originalname: 'note.txt', size: 12, mimetype: 'text/plain' } as Express.Multer.File;
    const query = { entityType: 'general' as const, isPublic: true };

    await controller.upload(file, {}, query, actor());

    expect(files.upload).toHaveBeenCalledWith(file, query, expect.anything());
  });

  it('convertit correctement la chaine "false" en booleen', () => {
    const dto = plainToInstance(FileUploadQueryDto, { entityType: 'general', isPublic: 'false' });
    expect(dto.isPublic).toBe(false);
    const enabled = plainToInstance(FileUploadQueryDto, { isPublic: 'true' });
    expect(enabled.isPublic).toBe(true);
  });
});
