import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { MULTER_MODULE_OPTIONS } from '@nestjs/platform-express/multer/files.constants.js';
import { describe, expect, it } from 'vitest';

import { DEFAULT_MAX_UPLOAD_MB, fileUploadLimits } from './file-upload-options.js';
import { FilesModule } from './files.module.js';

describe('#B15 — upload limit alignment', () => {
  it('uses the configured MAX_UPLOAD_MB value', () => {
    expect(fileUploadLimits(10)).toEqual({ limits: { fileSize: 10 * 1024 * 1024 } });
    expect(fileUploadLimits(25)).toEqual({ limits: { fileSize: 25 * 1024 * 1024 } });
  });

  it('falls back safely for missing or invalid configuration', () => {
    expect(fileUploadLimits(undefined)).toEqual({
      limits: { fileSize: DEFAULT_MAX_UPLOAD_MB * 1024 * 1024 },
    });
    expect(fileUploadLimits(0)).toEqual({
      limits: { fileSize: DEFAULT_MAX_UPLOAD_MB * 1024 * 1024 },
    });
  });

  it('wires Multer to the live ConfigService instead of a hard-coded cap', () => {
    const imports = (Reflect.getMetadata('imports', FilesModule) ?? []) as Array<{
      module?: unknown;
      providers?: Array<{
        provide?: unknown;
        useFactory?: (config: ConfigService) => unknown;
        inject?: unknown[];
      }>;
    }>;
    const multer = imports.find(entry => entry.module === MulterModule);
    const provider = multer?.providers?.find(entry => entry.provide === MULTER_MODULE_OPTIONS);

    expect(provider?.inject).toEqual([ConfigService]);
    expect(provider?.useFactory?.({ get: () => 25 } as never)).toEqual({
      limits: { fileSize: 25 * 1024 * 1024 },
    });
  });
});
