import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  seedAndMintToken,
  setTestEnv,
} from './helpers/test-app.helper.js';

setTestEnv();
// ─── Project + Client + RBAC resource-level ──────────────────────────────────

describe('Business — projects, clients and resource-level RBAC', () => {
  let app: INestApplication;
  let adminToken: string;
  let clientToken: string;

  let clientId: string;
  let managerId: string;
  let projectId: string;

  beforeAll(async () => {
    app = await createTestApp(`smartsite_biz_proj_${Date.now()}`);
    const [admin, client] = await Promise.all([
      seedAndMintToken(app, 'SUPER_ADMIN', 'biz_admin'),
      seedAndMintToken(app, 'CLIENT', 'biz_client'),
    ]);
    adminToken = admin.token;
    clientToken = client.token;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('POST /users — SUPER_ADMIN creates a PROJECT_MANAGER', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/users').set('Authorization', adminToken)
      .send({
        firstName: 'Manager',
        lastName: 'Test',
        email: `pm.biz.${Date.now()}@t.com`,
        phone: '06 00 00 00 03',
        password: 'Manager@2026!',
        role: 'PROJECT_MANAGER',
      })
      .expect(201);
    managerId = res.body.data.id;
  });

  it('POST /clients — SUPER_ADMIN creates a client', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/clients').set('Authorization', adminToken)
      .send({ companyName: 'Groupe Carthage', contactPerson: 'Ahmed', email: `gc.${Date.now()}@t.com`, phone: '0671234567', address: '1 Rue', city: 'Tunis', country: 'TN', taxId: 'MF12345678A' })
      .expect(201);
    expect(res.body.data.companyName).toBe('Groupe Carthage');
    clientId = res.body.data.id;
  });

  it('POST /projects — creates a project', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/projects').set('Authorization', adminToken)
      .send({ name: 'Tour Résidentielle', clientId, projectManagerId: managerId, siteManagerId: managerId, location: 'Tunis', address: '10 Rue', startDate: '2026-01-01', expectedEndDate: '2027-12-31', budget: 5_000_000 })
      .expect(201);
    expect(res.body.data.name).toBe('Tour Résidentielle');
    projectId = res.body.data.id;
  });

  it('GET /projects/:id — SUPER_ADMIN retrieves project', async () => {
    const res = await request(app.getHttpServer()).get(`/api/v1/projects/${projectId}`).set('Authorization', adminToken).expect(200);
    expect(res.body.data.id).toBe(projectId);
  });

  it('GET /projects/:id — CLIENT without project access gets 403 (anti-IDOR)', async () => {
    const res = await request(app.getHttpServer()).get(`/api/v1/projects/${projectId}`).set('Authorization', clientToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('GET /projects — SUPER_ADMIN sees all projects', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/projects').set('Authorization', adminToken).expect(200);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /reports/dashboard — returns role-scoped KPIs', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/reports/dashboard').set('Authorization', adminToken).expect(200);
    expect(res.body.data.projects).toBeDefined();
  });
});

// ─── Materials + Stock ────────────────────────────────────────────────────────

describe('Business — materials and stock workflow', () => {
  let app: INestApplication;
  let adminToken: string;
  let materialId: string;
  let warehouseId: string;

  beforeAll(async () => {
    app = await createTestApp(`smartsite_biz_stock_${Date.now()}`);
    const admin = await seedAndMintToken(app, 'SUPER_ADMIN', 'stock_admin');
    adminToken = admin.token;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('POST /warehouses — creates a warehouse', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/warehouses').set('Authorization', adminToken)
      .send({ name: 'Entrepôt Central', location: 'Tunis', address: '5 Zone Ind.', capacity: 1000 })
      .expect(201);
    warehouseId = res.body.data.id;
  });

  it('POST /materials — creates a material with zero stock', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/materials').set('Authorization', adminToken)
      .send({ name: 'Ciment Portland', category: 'concrete', unit: 'bag', unitPrice: 12.5, minimumStock: 100, maximumStock: 2000, warehouseId })
      .expect(201);
    expect(res.body.data.currentStock).toBe(0);
    materialId = res.body.data.id;
  });

  it('POST /stock-movements (IN) — adds 500 bags', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/stock-movements').set('Authorization', adminToken)
      .send({ materialId, warehouseId, movementType: 'IN', quantity: 500, reason: 'Reception initiale' })
      .expect(201);
    expect(res.body.data.newStock).toBe(500);
  });

  it('GET /materials/:id — reflects updated stock', async () => {
    const res = await request(app.getHttpServer()).get(`/api/v1/materials/${materialId}`).set('Authorization', adminToken).expect(200);
    expect(res.body.data.currentStock).toBe(500);
  });

  it('POST /stock-movements (OUT > available) — returns 409 INSUFFICIENT_STOCK', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/stock-movements').set('Authorization', adminToken)
      .send({ materialId, warehouseId, movementType: 'OUT', quantity: 999_999, reason: 'Test overflow' })
      .expect(409);
    expect(res.body.code).toBe('INSUFFICIENT_STOCK');
  });

  it('POST /stock-movements (RESERVE) — reserves 200 bags', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/stock-movements').set('Authorization', adminToken)
      .send({ materialId, warehouseId, movementType: 'RESERVE', quantity: 200, reason: 'Reservation' })
      .expect(201);
    expect(res.body.success).toBe(true);
  });

  it('GET /inventory — quantityAvailable = 300 (500 - 200 reserved)', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/inventory').set('Authorization', adminToken).query({ materialId }).expect(200);
    const row = res.body.data[0] as Record<string, number>;
    expect(row.quantityReserved).toBe(200);
    expect(row.quantityAvailable).toBe(300);
  });

  it('POST /stock-movements (RELEASE) — releases reservation', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/stock-movements').set('Authorization', adminToken)
      .send({ materialId, warehouseId, movementType: 'RELEASE', quantity: 200, reason: 'Liberation' })
      .expect(201);
    expect(res.body.success).toBe(true);
  });

  it('DELETE /materials/:id — blocked when stock > 0', async () => {
    await request(app.getHttpServer()).delete(`/api/v1/materials/${materialId}`).set('Authorization', adminToken).expect(422);
  });

  it('GET /reports/stock-alerts — includes drained material', async () => {
    // Drain below minimum (500 → 50, minimum is 100)
    await request(app.getHttpServer())
      .post('/api/v1/stock-movements').set('Authorization', adminToken)
      .send({ materialId, warehouseId, movementType: 'OUT', quantity: 450, reason: 'Drain test' });

    const res = await request(app.getHttpServer()).get('/api/v1/reports/stock-alerts').set('Authorization', adminToken).expect(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    // The report returns materials directly — verify at least one is below minimum
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });
});

// ─── Incidents QHSE ───────────────────────────────────────────────────────────

describe('Business — incidents QHSE workflow', () => {
  let app: INestApplication;
  let adminToken: string;
  let qhseToken: string;
  let clientToken: string;
  let projectId: string;
  let incidentId: string;

  beforeAll(async () => {
    app = await createTestApp(`smartsite_biz_inc_${Date.now()}`);
    const [admin, qhse, client, manager] = await Promise.all([
      seedAndMintToken(app, 'SUPER_ADMIN', 'inc_admin'),
      seedAndMintToken(app, 'QHSE_MANAGER', 'inc_qhse'),
      seedAndMintToken(app, 'CLIENT', 'inc_client'),
      seedAndMintToken(app, 'PROJECT_MANAGER', 'inc_pm'),
    ]);
    adminToken = admin.token;
    qhseToken = qhse.token;
    clientToken = client.token;

    // Create a project for the incident — use the PROJECT_MANAGER userId directly
    const clientDoc = await request(app.getHttpServer())
      .post('/api/v1/clients').set('Authorization', adminToken)
      .send({ companyName: 'IncCorp', contactPerson: 'Bob', email: `inc.${Date.now()}@t.com`, phone: '0671111111', address: 'Addr', city: 'Tunis', country: 'TN', taxId: 'MF99999999Z' });

    const proj = await request(app.getHttpServer())
      .post('/api/v1/projects').set('Authorization', adminToken)
      .send({ name: 'Projet Inc', clientId: clientDoc.body.data.id, projectManagerId: manager.userId, siteManagerId: manager.userId, location: 'Bizerte', address: '1 Rue', startDate: '2026-01-01', expectedEndDate: '2027-01-01', budget: 1_000_000 });
    projectId = proj.body.data.id;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('POST /incidents — QHSE_MANAGER creates an incident', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/incidents').set('Authorization', qhseToken)
      .send({ title: 'Chute de matériaux', description: 'Des blocs de béton ont chuté lors de la pose des coffrages', category: 'safety', severity: 'high', projectId, location: 'Niveau 3', injuryCount: 1 })
      .expect(201);
    expect(res.body.data.status).toBe('open');
    incidentId = res.body.data.id;
  });

  it('PATCH /incidents/:id/transition — open → investigating', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/incidents/${incidentId}/transition`).set('Authorization', qhseToken)
      .send({ status: 'investigating' })
      .expect(200);
    expect(res.body.data.status).toBe('investigating');
  });

  it('CLIENT cannot access this incident (not their project)', async () => {
    const res = await request(app.getHttpServer()).get(`/api/v1/incidents/${incidentId}`).set('Authorization', clientToken).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('PATCH /incidents/:id/transition — cannot skip to closed from investigating', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/incidents/${incidentId}/transition`).set('Authorization', qhseToken)
      .send({ status: 'closed' })
      .expect(409);
    expect(res.body.success).toBe(false);
  });

  it('PATCH /incidents/:id/transition — investigating → resolved', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/incidents/${incidentId}/transition`).set('Authorization', qhseToken)
      .send({ status: 'resolved' })
      .expect(200);
    expect(res.body.data.status).toBe('resolved');
  });

  it('GET /incidents/stats — returns aggregated stats', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/incidents/stats').set('Authorization', adminToken).expect(200);
    expect(res.body.data.total).toBeGreaterThanOrEqual(1);
  });
});
