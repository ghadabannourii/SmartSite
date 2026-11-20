// ============================================================
// Step 3 — real business adapters, API mode only
// ============================================================
// These tests mock the HTTP boundary, not the demo services. They prove that
// API mode never falls back to localStorage directories and that the NestJS
// DTO whitelist / pagination meta are honoured.
// ============================================================
import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, isApiMode: () => true, authMode: () => 'api' as const };
});
vi.mock('@/lib/api', () => ({
  apiRequest: http.request,
  ApiError: class ApiError extends Error {
    constructor(public status: number, public code: string, message: string) {
      super(message);
    }
    static from(status: number, payload: Record<string, unknown> | null) {
      return new this(status, String(payload?.code ?? 'ERROR'), String(payload?.message ?? 'Erreur'));
    }
  },
}));

import { projectsService, type ProjectCreatePayload } from '@/services/projects.service';
import { clientsService } from '@/services/clients.service';
import { usersService } from '@/services/users.service';
import { employeesService } from '@/services/employees.service';
import { usersMockService } from '@/services/mock/users.mock-service';

const PROJECT_ID = '65f0c3a2b9d4e8f1a2b3c4d5';
const CLIENT_ID = '65f0c3a2b9d4e8f1a2b3c4d6';

const apiProject = {
  id: PROJECT_ID,
  code: 'PRJ-2026-001',
  name: 'Résidence Les Pins',
  description: 'Programme résidentiel',
  clientId: CLIENT_ID,
  projectManagerId: '65f0c3a2b9d4e8f1a2b3c4d7',
  siteManagerId: '65f0c3a2b9d4e8f1a2b3c4d8',
  status: 'active',
  location: 'Tunis',
  address: '12 rue de la Paix',
  latitude: 36.8,
  longitude: 10.18,
  startDate: '2026-01-01T00:00:00.000Z',
  expectedEndDate: '2026-12-31T00:00:00.000Z',
  budget: 1_000_000,
  spent: 250_000,
  progress: 25,
  teamIds: [],
  employeeIds: [],
  documents: [],
  aiRiskScore: 30,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

beforeEach(() => {
  http.request.mockReset();
});

describe('projects — API mode', () => {
  it('maps the backend meta.limit/pageSize onto the frontend pageSize', async () => {
    http.request.mockResolvedValueOnce({
      data: [apiProject],
      meta: { page: 2, limit: 12, pageSize: 12, total: 25, totalPages: 3 },
    });

    const result = await projectsService.list({ page: 2, pageSize: 12, search: 'Pins' });

    expect(http.request).toHaveBeenCalledWith(
      `/projects?page=2&pageSize=12&search=Pins&sortOrder=asc`,
    );
    expect(result).toMatchObject({ total: 25, page: 2, pageSize: 12, totalPages: 3 });
    expect(result.data[0]).toMatchObject({ id: PROJECT_ID, code: 'PRJ-2026-001', budget: 1_000_000 });
  });

  it('never forwards a demo id to a MongoId-validated query', async () => {
    http.request.mockResolvedValueOnce({ data: [], meta: { total: 0, pageSize: 10 } });

    await projectsService.list({ clientId: 'cl1', page: 1, pageSize: 10 });

    const url = String(http.request.mock.calls[0]?.[0]);
    expect(url).not.toContain('cl1');
    expect(url).not.toContain('clientId');
  });

  it('sends only whitelisted create fields, dropping demo-only priority', async () => {
    http.request.mockResolvedValueOnce(apiProject);
    const payload = {
      ...apiProject,
      priority: 'high',
      updatedAt: '2026-01-03T00:00:00.000Z',
    } as ProjectCreatePayload;

    await projectsService.create(payload);

    const [path, options] = http.request.mock.calls[0] ?? [];
    expect(path).toBe('/projects');
    expect(options?.method).toBe('POST');
    expect(options?.body).not.toHaveProperty('priority');
    expect(options?.body).not.toHaveProperty('updatedAt');
    expect(options?.body).toMatchObject({ code: apiProject.code, budget: apiProject.budget });
  });

  it('does not fake the demo soft-delete bin or restore endpoint in API mode', async () => {
    expect(await projectsService.getDeleted()).toEqual([]);
    await expect(projectsService.restore(PROJECT_ID)).rejects.toThrow(/endpoint backend/);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('maps backend project stats without inventing demo-only counters', async () => {
    http.request.mockResolvedValueOnce({
      total: 4, active: 2, completed: 1, delayed: 1, atRisk: 0,
      totalBudget: 100, totalSpent: 40,
    });

    const stats = await projectsService.getStats();

    expect(stats).toMatchObject({ total: 4, active: 2, completed: 1, onHold: 1, avgProgress: 0 });
    expect(stats.statusCounts.planning).toBe(0);
  });
});

describe('referential lookups — API mode', () => {
  it('maps clients from /clients/all without touching MOCK_CLIENTS', async () => {
    http.request.mockResolvedValueOnce([{
      id: CLIENT_ID, companyName: 'Banque Nationale', contactPerson: 'Tarek',
      email: 'tarek@example.tn', phone: '', address: '', city: 'Tunis',
      country: 'TN', taxId: '123', projectIds: [PROJECT_ID], status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
    }]);

    const clients = await clientsService.getAll();

    expect(http.request).toHaveBeenCalledWith('/clients/all');
    expect(clients[0]).toMatchObject({ id: CLIENT_ID, companyName: 'Banque Nationale' });
    expect(clients[0].projectIds).toEqual([PROJECT_ID]);
  });

  it('keeps API user ids opaque and disables demo email lookup', async () => {
    http.request.mockResolvedValueOnce({
      id: '65f0c3a2b9d4e8f1a2b3c4d9',
      firstName: 'Sara', lastName: 'Benali', email: 'sara@smartsite.tn',
      phone: '', role: 'PROJECT_MANAGER', status: 'active',
      assignedProjects: [PROJECT_ID], permissions: ['projects.read'],
      createdAt: '2026-01-01T00:00:00.000Z', emailVerified: true,
      mustChangePassword: false,
    });

    const user = await usersService.getById('65f0c3a2b9d4e8f1a2b3c4d9');

    expect(user?.id).toBe('65f0c3a2b9d4e8f1a2b3c4d9');
    expect(user?.assignedProjects).toEqual([PROJECT_ID]);
    expect(usersService.peekByEmail('sara@smartsite.tn')).toBeNull();
    expect(usersService.peekAll()).toEqual([]);
    expect(usersMockService.peekByEmail('sara@smartsite.tn')).toBeNull();
  });

  it('maps teams returned by /teams/all to the frontend type', async () => {
    http.request.mockResolvedValueOnce([{
      id: '65f0c3a2b9d4e8f1a2b3c4da', name: 'Gros œuvre', leadId: '65f0c3a2b9d4e8f1a2b3c4db',
      projectId: PROJECT_ID, memberIds: ['65f0c3a2b9d4e8f1a2b3c4dc'],
      specialty: 'Structure', status: 'active', createdAt: '2026-01-01T00:00:00.000Z',
    }]);

    const teams = await employeesService.listTeams(PROJECT_ID);

    expect(http.request).toHaveBeenCalledWith(`/teams/all?projectId=${PROJECT_ID}`);
    expect(teams[0]).toMatchObject({ id: '65f0c3a2b9d4e8f1a2b3c4da', projectId: PROJECT_ID });
  });

  it('refuses unsupported demo writes in API mode instead of writing localStorage', async () => {
    await expect(
      employeesService.create({} as Parameters<typeof employeesService.create>[0]),
    ).rejects.toThrow(/étape 3/);
    expect(http.request).not.toHaveBeenCalled();
  });
});
