import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  seedAndMintToken,
  setTestEnv,
} from './helpers/test-app.helper.js';

setTestEnv();

// ─── RBAC tests ───────────────────────────────────────────────────────────────

describe('RBAC — role-based access control', () => {
  let app: INestApplication;

  let superAdminToken: string;
  let clientToken: string;
  let qhseToken: string;
  let procurementToken: string;

  beforeAll(async () => {
    app = await createTestApp(`smartsite_rbac_${Date.now()}`);

    const [admin, client, qhse, procurement] = await Promise.all([
      seedAndMintToken(app, 'SUPER_ADMIN', 'rbac_admin'),
      seedAndMintToken(app, 'CLIENT', 'rbac_client'),
      seedAndMintToken(app, 'QHSE_MANAGER', 'rbac_qhse'),
      seedAndMintToken(app, 'PROCUREMENT_MANAGER', 'rbac_proc'),
    ]);
    superAdminToken = admin.token;
    clientToken = client.token;
    qhseToken = qhse.token;
    procurementToken = procurement.token;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  // ─── Unauthenticated ──────────────────────────────────────────────────────

  it('all protected routes return 401 without a token', async () => {
    const routes = [
      '/api/v1/projects', '/api/v1/users', '/api/v1/clients',
      '/api/v1/suppliers', '/api/v1/materials', '/api/v1/inventory',
      '/api/v1/purchase-orders', '/api/v1/deliveries', '/api/v1/tasks',
      '/api/v1/incidents', '/api/v1/audit-logs', '/api/v1/permissions',
    ];
    for (const route of routes) {
      const res = await request(app.getHttpServer()).get(route);
      expect(res.status, `Expected 401 for ${route}`).toBe(401);
    }
  });

  // ─── CLIENT ───────────────────────────────────────────────────────────────

  it('CLIENT cannot access /users', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/users').set('Authorization', clientToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('CLIENT cannot access /clients', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/clients').set('Authorization', clientToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('CLIENT cannot access /permissions', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/permissions').set('Authorization', clientToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('CLIENT cannot access /audit', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/audit-logs').set('Authorization', clientToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('CLIENT cannot access /purchase-orders', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/purchase-orders').set('Authorization', clientToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('CLIENT can read /projects (returns empty list when no projects assigned)', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/projects').set('Authorization', clientToken).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(0);
  });

  // ─── QHSE Manager ─────────────────────────────────────────────────────────

  it('QHSE_MANAGER cannot create users', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/users').set('Authorization', qhseToken)
      .send({ firstName: 'X', lastName: 'Y', email: 'x@test.com', phone: '0600' })
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('QHSE_MANAGER cannot access /permissions', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/permissions').set('Authorization', qhseToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('QHSE_MANAGER can read incidents (empty list)', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/incidents').set('Authorization', qhseToken).expect(200);
    expect(res.body.success).toBe(true);
  });

  it('QHSE_MANAGER cannot access purchase-orders', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/purchase-orders').set('Authorization', qhseToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  // ─── Procurement Manager ──────────────────────────────────────────────────

  it('PROCUREMENT_MANAGER cannot administer users', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/users').set('Authorization', procurementToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('PROCUREMENT_MANAGER can read purchase-orders', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/purchase-orders').set('Authorization', procurementToken).expect(200);
    expect(res.body.success).toBe(true);
  });

  it('PROCUREMENT_MANAGER can read deliveries', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/deliveries').set('Authorization', procurementToken).expect(200);
    expect(res.body.success).toBe(true);
  });

  // ─── SUPER_ADMIN ──────────────────────────────────────────────────────────

  it('SUPER_ADMIN can read all sensitive routes', async () => {
    const routes = [
      '/api/v1/users', '/api/v1/permissions', '/api/v1/audit-logs',
      '/api/v1/projects', '/api/v1/clients', '/api/v1/suppliers',
      '/api/v1/materials', '/api/v1/inventory', '/api/v1/purchase-orders',
      '/api/v1/deliveries', '/api/v1/tasks', '/api/v1/incidents',
    ];
    for (const route of routes) {
      const res = await request(app.getHttpServer()).get(route).set('Authorization', superAdminToken);
      expect(res.status, `Expected 200 for ${route}`).toBe(200);
      expect(res.body.success, `Expected success:true for ${route}`).toBe(true);
    }
  });

  // ─── Privilege escalation ─────────────────────────────────────────────────

  it('CLIENT cannot POST /users to create a privileged account', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/users').set('Authorization', clientToken)
      .send({ firstName: 'Hacker', lastName: 'Test', email: `hack.${Date.now()}@t.com`, phone: '0611111111', role: 'SUPER_ADMIN' })
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('Invalid ObjectId in route param returns 400', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/projects/not-an-object-id').set('Authorization', superAdminToken).expect(400);
    expect(res.body.success).toBe(false);
  });
});
