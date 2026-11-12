import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { RolesService } from '../modules/roles/roles.service.js';

/**
 * Idempotent reference-data seed: the 7 system roles and their default
 * permission matrix. No business/demo data is ever inserted.
 */
async function run(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  try {
    const roles = app.get(RolesService);
    await roles.seedReferenceRoles();
    console.log('Reference roles seeded (idempotent).');
  } finally {
    await app.close();
  }
}

await run();
