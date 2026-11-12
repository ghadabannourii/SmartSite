import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApplication } from '../src/configure-app.js';

/**
 * Phase 1 infrastructure smoke test: the whole module graph must boot against
 * a real MongoDB instance (in-memory server) and expose the health probes.
 */
describe('Phase 1 - application bootstrap', () => {
  let app: INestApplication;
  let mongod: MongoMemoryServer;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.MAIL_TRANSPORT = 'memory';
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri('smartsite_test');
    process.env.MONGODB_DB_NAME = 'smartsite_test';
    process.env.MONGODB_TRANSACTIONS = 'false';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication({ logger: false, bodyParser: false });
    configureApplication(app, { swagger: false });
    await app.init();
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    await mongod?.stop();
  });

  it('GET /api/v1/health returns the standard success envelope', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        status: 'ok',
        service: 'smartsite-ai-backend',
        checks: { api: 'up', database: 'up' },
      },
    });
    expect(response.body.meta).toBeNull();
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('GET /api/v1/health/ready pings MongoDB', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(response.body.data.checks.database).toBe('up');
  });

  it('returns a clean error envelope for unknown routes', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .expect(404);
    expect(response.body).toMatchObject({ success: false, code: 'NOT_FOUND' });
    expect(response.body).not.toHaveProperty('stack');
  });
});
