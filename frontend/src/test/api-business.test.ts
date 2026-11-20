// ============================================================
// Step 3 — real business adapters, API mode only
// ============================================================
// These tests mock the HTTP boundary, not the demo services. They prove that
// API mode never falls back to localStorage directories and that the NestJS
// DTO whitelist / pagination meta are honoured.
// ============================================================
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Employee, Project, Team } from '@/types';

const http = vi.hoisted(() => ({ request: vi.fn() }));
const employeeMock = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  toggleStatus: vi.fn(),
  getHistory: vi.fn(),
  createTeam: vi.fn(),
  updateTeam: vi.fn(),
  deleteTeam: vi.fn(),
  toggleTeamStatus: vi.fn(),
  getTeamConflicts: vi.fn(),
}));
const planningMock = vi.hoisted(() => ({
  list: vi.fn(),
  getAll: vi.fn(),
  getById: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  addComment: vi.fn(),
  reopen: vi.fn(),
  delete: vi.fn(),
  getStats: vi.fn(),
  listProgress: vi.fn(),
  getProgressById: vi.fn(),
  getProgressHistory: vi.fn(),
  getProgressMaterials: vi.fn(),
  createProgress: vi.fn(),
  validateProgress: vi.fn(),
  deleteProgress: vi.fn(),
}));
const notificationsMock = vi.hoisted(() => ({
  list: vi.fn(),
  getUnreadCount: vi.fn(),
  markAsRead: vi.fn(),
  markAsUnread: vi.fn(),
  markAllAsRead: vi.fn(),
  delete: vi.fn(),
  deleteAll: vi.fn(),
}));
const settingsMock = vi.hoisted(() => ({
  getPreferences: vi.fn(),
  savePreferences: vi.fn(),
  resetToDefaults: vi.fn(),
}));
const usersMock = vi.hoisted(() => ({ create: vi.fn() }));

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
vi.mock('@/services/mock/employees.mock-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/mock/employees.mock-service')>();
  return { ...actual, ...employeeMock };
});
vi.mock('@/services/mock/planning.mock-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/mock/planning.mock-service')>();
  return { ...actual, ...planningMock };
});
vi.mock('@/services/mock/notifications.mock-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/mock/notifications.mock-service')>();
  return { ...actual, ...notificationsMock };
});
vi.mock('@/services/mock/settings.mock-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/mock/settings.mock-service')>();
  return { ...actual, ...settingsMock };
});
vi.mock('@/services/mock/users.mock-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/mock/users.mock-service')>();
  return { ...actual, create: usersMock.create };
});

import { projectsService, type ProjectCreatePayload } from '@/services/projects.service';
import { clientsService } from '@/services/clients.service';
import { usersService } from '@/services/users.service';
import { employeesService } from '@/services/employees.service';
import { planningService } from '@/services/planning.service';
import { progressService } from '@/services/progress.service';
import { notificationsService } from '@/services/notifications.service';
import { settingsService } from '@/services/settings.service';
import { usersMockService } from '@/services/mock/users.mock-service';

const PROJECT_ID = '65f0c3a2b9d4e8f1a2b3c4d5';
const CLIENT_ID = '65f0c3a2b9d4e8f1a2b3c4d6';
const EMPLOYEE_ID = '65f0c3a2b9d4e8f1a2b3c4dd';
const TEAM_ID = '65f0c3a2b9d4e8f1a2b3c4de';
const TASK_ID = '65f0c3a2b9d4e8f1a2b3c4e1';
const OTHER_TASK_ID = '65f0c3a2b9d4e8f1a2b3c4e2';
const REPORT_ID = '65f0c3a2b9d4e8f1a2b3c4e4';
const NOTIFICATION_ID = '65f0c3a2b9d4e8f1a2b3c4e6';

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

const apiEmployee = {
  id: EMPLOYEE_ID,
  firstName: 'Sara',
  lastName: 'Benali',
  email: 'sara@smartsite.tn',
  phone: '+216 95 123 456',
  position: 'Chef de chantier',
  department: 'Génie Civil',
  skills: ['Béton armé'],
  certifications: [],
  status: 'available',
  availability: true,
  projectIds: [] as string[],
  hireDate: '2026-01-01',
  salary: 2500,
  avatar: 'SB',
  address: 'Tunis',
  emergencyContact: '+216 22 000 000',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const apiTeam = {
  id: TEAM_ID,
  name: 'Gros œuvre',
  leadId: EMPLOYEE_ID,
  projectId: PROJECT_ID,
  memberIds: [EMPLOYEE_ID],
  specialty: 'Structure',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const apiTask = {
  id: TASK_ID,
  title: 'Couler les fondations',
  description: 'Lot A – dalle basse',
  projectId: PROJECT_ID,
  status: 'IN_PROGRESS',
  priority: 'HIGH',
  assigneeIds: [EMPLOYEE_ID],
  teamId: TEAM_ID,
  startDate: '2027-01-01T00:00:00.000Z',
  dueDate: '2027-01-31T00:00:00.000Z',
  completedAt: null,
  progress: 45,
  dependencies: [] as string[],
  tags: ['gros-oeuvre'],
  comments: [{
    id: '65f0c3a2b9d4e8f1a2b3c4e3',
    taskId: TASK_ID,
    userId: '65f0c3a2b9d4e8f1a2b3c4d7',
    content: 'Prêt pour coulage',
    createdAt: '2027-01-10T00:00:00.000Z',
  }],
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-05T00:00:00.000Z',
};

const apiProgress = {
  id: REPORT_ID,
  projectId: PROJECT_ID,
  taskId: TASK_ID,
  reportedById: '65f0c3a2b9d4e8f1a2b3c4d7',
  progressPercent: 45,
  description: 'Fondations coulées sur le lot A',
  photos: ['lot_a.jpg'],
  reportDate: '2027-01-14T00:00:00.000Z',
  validated: false,
  createdAt: '2027-01-14T10:00:00.000Z',
  updatedAt: '2027-01-14T10:00:00.000Z',
};

beforeEach(() => {
  http.request.mockReset();
  Object.values(employeeMock).forEach(mock => mock.mockReset());
  Object.values(planningMock).forEach(mock => mock.mockReset());
  Object.values(notificationsMock).forEach(mock => mock.mockReset());
  Object.values(settingsMock).forEach(mock => mock.mockReset());
  Object.values(usersMock).forEach(mock => mock.mockReset());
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

  it('creates an API user with the server-required password and whitelisted fields', async () => {
    const newId = '65f0c3a2b9d4e8f1a2b3c4da';
    http.request.mockResolvedValueOnce({
      id: newId,
      firstName: 'Sara', lastName: 'Benali', email: 'sara@smartsite.tn',
      phone: '+216 71 100 001', role: 'PROJECT_MANAGER', status: 'active',
      assignedProjects: [], permissions: ['users.read'],
      createdAt: '2026-11-20T10:00:00.000Z', emailVerified: true,
      mustChangePassword: true,
    });

    const created = await usersService.create({
      firstName: 'Sara', lastName: 'Benali', email: 'sara@smartsite.tn',
      phone: '+216 71 100 001', password: 'Strong@2026!', role: 'PROJECT_MANAGER',
      status: 'active', department: 'Opérations', jobTitle: 'Chef de Projet',
      assignedProjects: [], userId: 'u1', lastLogin: '1999-01-01T00:00:00.000Z',
      unknownDemoField: true,
    } as never);

    expect(http.request.mock.calls[0][0]).toBe('/users');
    expect(http.request.mock.calls[0][1].method).toBe('POST');
    const body = http.request.mock.calls[0][1].body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([
      'assignedProjects', 'department', 'email', 'firstName', 'jobTitle',
      'lastName', 'password', 'phone', 'role', 'status',
    ].sort());
    expect(body.password).toBe('Strong@2026!');
    expect(body).not.toHaveProperty('userId');
    expect(body).not.toHaveProperty('lastLogin');
    expect(body).not.toHaveProperty('unknownDemoField');
    expect(created.id).toBe(newId);
    expect(created.email).toBe('sara@smartsite.tn');
    expect(created.assignedProjects).toEqual([]);
    expect(usersMock.create).not.toHaveBeenCalled();
  });

  it('refuses API user creation without a password before any HTTP call', async () => {
    await expect(usersService.create({ firstName: 'Sara', role: 'PROJECT_MANAGER' })).rejects.toThrow(/mot de passe/i);

    expect(http.request).not.toHaveBeenCalled();
    expect(usersMock.create).not.toHaveBeenCalled();
  });

  it('maps teams returned by /teams/all to the frontend type', async () => {
    http.request.mockResolvedValueOnce([apiTeam]);

    const teams = await employeesService.listTeams(PROJECT_ID);

    expect(http.request).toHaveBeenCalledWith(`/teams/all?projectId=${PROJECT_ID}`);
    expect(teams[0]).toMatchObject({ id: TEAM_ID, projectId: PROJECT_ID });
  });

  it('filters list query ids that are not Mongo ObjectIds', async () => {
    http.request.mockResolvedValueOnce({ data: [], meta: { total: 0, pageSize: 10 } });

    await employeesService.list({ page: 1, pageSize: 10, projectId: 'p1', department: 'QHSE' });

    expect(http.request).toHaveBeenCalledWith('/employees?page=1&pageSize=10&department=QHSE');
  });
});

describe('employees — API writes', () => {
  it('posts only employee DTO fields and drops demo ids', async () => {
    http.request.mockResolvedValueOnce(apiEmployee);
    const payload = {
      ...apiEmployee,
      id: 'e1',
      createdAt: '2026-01-01T00:00:00.000Z',
      priority: 'high',
      projectIds: ['p1', PROJECT_ID],
      teamId: 't1',
    } as unknown as Parameters<typeof employeesService.create>[0];

    await employeesService.create(payload);

    const [path, options] = http.request.mock.calls[0] ?? [];
    expect(path).toBe('/employees');
    expect(options?.method).toBe('POST');
    expect(options?.body).not.toHaveProperty('id');
    expect(options?.body).not.toHaveProperty('createdAt');
    expect(options?.body).not.toHaveProperty('priority');
    expect(options?.body).toMatchObject({ email: apiEmployee.email, projectIds: [PROJECT_ID] });
    expect(options?.body).not.toHaveProperty('teamId');
    expect(options?.body.hireDate).toBe('2026-01-01T00:00:00.000Z');
    expect(employeeMock.create).not.toHaveBeenCalled();
  });

  it('rejects demo ids without calling the backend or the mock', async () => {
    expect(await employeesService.getById('e1')).toBeNull();
    await expect(employeesService.update('e1', { firstName: 'X' })).rejects.toThrow(/invalide/);
    await expect(employeesService.delete('e1')).rejects.toThrow(/invalide/);
    expect(http.request).not.toHaveBeenCalled();
    expect(employeeMock.update).not.toHaveBeenCalled();
  });

  it('toggles employee status via PATCH and keeps the demo deactivation guard', async () => {
    http.request.mockResolvedValueOnce(apiEmployee);
    http.request.mockResolvedValueOnce({ ...apiEmployee, status: 'inactive', availability: false });

    const updated = await employeesService.toggleStatus(EMPLOYEE_ID);

    expect(http.request.mock.calls[0]?.[0]).toBe(`/employees/${EMPLOYEE_ID}`);
    const [path, options] = http.request.mock.calls[1] ?? [];
    expect(path).toBe(`/employees/${EMPLOYEE_ID}`);
    expect(options?.method).toBe('PATCH');
    expect(options?.body).toMatchObject({ status: 'inactive', availability: false });
    expect(updated.status).toBe('inactive');
    expect(employeeMock.toggleStatus).not.toHaveBeenCalled();

    http.request.mockReset();
    http.request.mockResolvedValueOnce({ ...apiEmployee, projectIds: [PROJECT_ID] });
    await expect(employeesService.toggleStatus(EMPLOYEE_ID)).rejects.toThrow(/Retirez l/);
    expect(http.request).toHaveBeenCalledTimes(1);
  });

  it('maps employee history from real audit logs instead of localStorage', async () => {
    http.request.mockResolvedValueOnce({ data: [
      {
        id: 'log1', resourceId: EMPLOYEE_ID, action: 'CREATE',
        description: 'Création de l’employé Sara Benali',
        createdAt: '2026-01-01T00:00:00.000Z', userId: '65f0c3a2b9d4e8f1a2b3c4d7',
      },
      {
        id: 'log2', resourceId: '65f0c3a2b9d4e8f1a2b3c4ff', action: 'UPDATE',
        description: 'Autre employé', createdAt: '2026-01-02T00:00:00.000Z',
      },
    ] });

    const history = await employeesService.getHistory(EMPLOYEE_ID);

    expect(http.request).toHaveBeenCalledWith(
      `/audit-logs?module=Employees&search=${EMPLOYEE_ID}&pageSize=100`,
    );
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ action: 'created', employeeId: EMPLOYEE_ID });
    expect(employeeMock.getHistory).not.toHaveBeenCalled();
  });
});

describe('teams — API writes', () => {
  it('creates a team with whitelisted MongoId fields only', async () => {
    http.request.mockResolvedValueOnce(apiTeam);
    const payload = {
      ...apiTeam,
      id: 't1',
      createdAt: '2026-01-01T00:00:00.000Z',
      unknown: true,
      memberIds: ['e1', EMPLOYEE_ID],
    } as unknown as Parameters<typeof employeesService.createTeam>[0];

    await employeesService.createTeam(payload);

    const [path, options] = http.request.mock.calls[0] ?? [];
    expect(path).toBe('/teams');
    expect(options?.method).toBe('POST');
    expect(options?.body).toMatchObject({
      name: apiTeam.name, leadId: EMPLOYEE_ID, projectId: PROJECT_ID, memberIds: [EMPLOYEE_ID],
    });
    expect(options?.body).not.toHaveProperty('id');
    expect(options?.body).not.toHaveProperty('createdAt');
    expect(options?.body).not.toHaveProperty('unknown');
    expect(employeeMock.createTeam).not.toHaveBeenCalled();
  });

  it('refuses an empty team lead before sending an invalid DTO', async () => {
    await expect(employeesService.createTeam({
      ...apiTeam, leadId: '',
    } as unknown as Parameters<typeof employeesService.createTeam>[0])).rejects.toThrow(/responsable/);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('toggles team status via PATCH without an invented endpoint', async () => {
    http.request.mockResolvedValueOnce(apiTeam);
    http.request.mockResolvedValueOnce({ ...apiTeam, status: 'inactive' });

    const updated = await employeesService.toggleTeamStatus(TEAM_ID);

    expect(http.request.mock.calls[0]?.[0]).toBe(`/teams/${TEAM_ID}`);
    const [path, options] = http.request.mock.calls[1] ?? [];
    expect(path).toBe(`/teams/${TEAM_ID}`);
    expect(options?.method).toBe('PATCH');
    expect(options?.body).toMatchObject({ status: 'inactive' });
    expect(updated.status).toBe('inactive');
    expect(employeeMock.toggleTeamStatus).not.toHaveBeenCalled();
  });

  it('deletes a team through DELETE /teams/:id', async () => {
    http.request.mockResolvedValueOnce({ id: TEAM_ID, deleted: true });

    await employeesService.deleteTeam(TEAM_ID);

    expect(http.request).toHaveBeenCalledWith(`/teams/${TEAM_ID}`, { method: 'DELETE' });
    expect(employeeMock.deleteTeam).not.toHaveBeenCalled();
  });
});

describe('team conflicts — derived from API rows', () => {
  it('reports an unavailable member without calling localStorage or an endpoint', () => {
    const conflicts = employeesService.getTeamConflicts(
      apiTeam as unknown as Team,
      [{ ...apiEmployee, status: 'on-leave' }] as unknown as Employee[],
      [apiProject] as unknown as Project[],
    );

    expect(conflicts).toEqual([`Sara Benali n'est pas disponible pour une nouvelle affectation.`]);
    expect(http.request).not.toHaveBeenCalled();
    expect(employeeMock.getTeamConflicts).not.toHaveBeenCalled();
  });

  it('reports a distant overlapping assignment using loaded projects', () => {
    const distantProject = {
      ...apiProject,
      id: '65f0c3a2b9d4e8f1a2b3c4e0',
      name: 'Chantier Sfax',
      latitude: 34.74,
      longitude: 10.76,
      startDate: '2026-02-01T00:00:00.000Z',
      expectedEndDate: '2026-11-30T00:00:00.000Z',
    };
    const conflicts = employeesService.getTeamConflicts(
      { ...apiTeam, projectId: distantProject.id } as unknown as Team,
      [{ ...apiEmployee, projectIds: [PROJECT_ID] }] as unknown as Employee[],
      [apiProject, distantProject] as unknown as Project[],
    );

    expect(conflicts[0]).toContain('chantier éloigné');
    expect(conflicts[0]).toContain('Résidence Les Pins');
    expect(http.request).not.toHaveBeenCalled();
  });
});

describe('tasks — API mode', () => {
  it('pages through GET /tasks because there is no /tasks/all endpoint', async () => {
    http.request.mockResolvedValueOnce({
      data: [apiTask],
      meta: { page: 1, pageSize: 100, total: 2, totalPages: 2 },
    });
    http.request.mockResolvedValueOnce({
      data: [{ ...apiTask, id: OTHER_TASK_ID, status: 'DONE' }],
      meta: { page: 2, pageSize: 100, total: 2, totalPages: 2 },
    });

    const tasks = await planningService.getAll();

    expect(http.request.mock.calls.map(call => call[0])).toEqual([
      '/tasks?page=1&pageSize=100',
      '/tasks?page=2&pageSize=100',
    ]);
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toMatchObject({
      id: TASK_ID, projectId: PROJECT_ID, progress: 45, isLate: false,
      comments: [{ id: '65f0c3a2b9d4e8f1a2b3c4e3', taskId: TASK_ID }],
    });
    expect(planningMock.getAll).not.toHaveBeenCalled();
  });

  it('derives isLate from API status and dueDate without localStorage', async () => {
    http.request.mockResolvedValueOnce({
      data: [{ ...apiTask, dueDate: '2020-01-31T00:00:00.000Z' }],
      meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });

    const [task] = await planningService.getAll();

    expect(task.isLate).toBe(true);
  });

  it('maps backend byStatus stats onto the dashboard counters', async () => {
    http.request.mockResolvedValueOnce({
      total: 7,
      overdue: 2,
      byStatus: { TODO: 3, IN_PROGRESS: 2, DONE: 1, BLOCKED: 1 },
    });

    const stats = await planningService.getStats();

    expect(http.request).toHaveBeenCalledWith('/tasks/stats');
    expect(stats).toEqual({
      total: 7, todo: 3, inProgress: 2, done: 1, blocked: 1, overdue: 2, late: 2,
    });
    expect(planningMock.getStats).not.toHaveBeenCalled();
  });

  it('posts only task DTO fields and filters demo ids from references', async () => {
    http.request.mockResolvedValueOnce(apiTask);

    await planningService.create({
      ...apiTask,
      id: 'tk1',
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-02T00:00:00.000Z',
      isLate: true,
      teamId: 't1',
      startDate: '2027-01-01',
      assigneeIds: ['e1', EMPLOYEE_ID],
      dependencies: ['tk9', OTHER_TASK_ID],
    } as unknown as Parameters<typeof planningService.create>[0]);

    const [path, options] = http.request.mock.calls[0] ?? [];
    expect(path).toBe('/tasks');
    expect(options?.method).toBe('POST');
    expect(options?.body).toMatchObject({
      title: apiTask.title,
      projectId: PROJECT_ID,
      startDate: '2027-01-01T00:00:00.000Z',
      assigneeIds: [EMPLOYEE_ID],
      dependencies: [OTHER_TASK_ID],
    });
    expect(options?.body).not.toHaveProperty('id');
    expect(options?.body).not.toHaveProperty('createdAt');
    expect(options?.body).not.toHaveProperty('isLate');
    expect(options?.body).not.toHaveProperty('comments');
    expect(options?.body).not.toHaveProperty('teamId');
    expect(planningMock.create).not.toHaveBeenCalled();
  });

  it('uses the real transition endpoint for board moves and reopen', async () => {
    http.request.mockResolvedValueOnce({ ...apiTask, status: 'REVIEW' });
    http.request.mockResolvedValueOnce({ ...apiTask, status: 'IN_PROGRESS' });

    await planningService.transition(TASK_ID, 'REVIEW');
    const reopened = await planningService.reopen(TASK_ID);

    expect(http.request.mock.calls[0]).toEqual([
      `/tasks/${TASK_ID}/status`,
      { method: 'PATCH', body: { status: 'REVIEW' } },
    ]);
    expect(http.request.mock.calls[1]).toEqual([
      `/tasks/${TASK_ID}/status`,
      { method: 'PATCH', body: { status: 'IN_PROGRESS' } },
    ]);
    expect(reopened.status).toBe('IN_PROGRESS');
    expect(planningMock.reopen).not.toHaveBeenCalled();
  });

  it('rejects demo task ids without calling HTTP or the mock', async () => {
    expect(await planningService.getById('tk1')).toBeNull();
    await expect(planningService.update('tk1', { title: 'X' })).rejects.toThrow(/invalide/);
    await expect(planningService.delete('tk1')).rejects.toThrow(/invalide/);
    expect(http.request).not.toHaveBeenCalled();
    expect(planningMock.update).not.toHaveBeenCalled();
    expect(planningMock.delete).not.toHaveBeenCalled();
  });

  it('deletes through DELETE /tasks/:id', async () => {
    http.request.mockResolvedValueOnce({ id: TASK_ID, deleted: true });

    await planningService.delete(TASK_ID);

    expect(http.request).toHaveBeenCalledWith(`/tasks/${TASK_ID}`, { method: 'DELETE' });
  });

  it('lists comments from the real route and maps the taskId onto each row', async () => {
    http.request.mockResolvedValueOnce([{
      id: '65f0c3a2b9d4e8f1a2b3c4e3',
      userId: '65f0c3a2b9d4e8f1a2b3c4d7',
      content: 'Prêt pour coulage',
      createdAt: '2027-01-10T00:00:00.000Z',
    }]);

    const comments = await planningService.listComments(TASK_ID);

    expect(http.request).toHaveBeenCalledWith(`/tasks/${TASK_ID}/comments`);
    expect(comments).toEqual([{
      id: '65f0c3a2b9d4e8f1a2b3c4e3',
      taskId: TASK_ID,
      userId: '65f0c3a2b9d4e8f1a2b3c4d7',
      content: 'Prêt pour coulage',
      createdAt: '2027-01-10T00:00:00.000Z',
    }]);
  });

  it('posts only { content } and never forwards a caller-supplied userId', async () => {
    http.request.mockResolvedValueOnce({
      ...apiTask,
      comments: [...apiTask.comments, {
        id: '65f0c3a2b9d4e8f1a2b3c4e9',
        taskId: TASK_ID,
        userId: '65f0c3a2b9d4e8f1a2b3c4d7',
        content: 'Coulage terminé',
        createdAt: '2027-01-11T00:00:00.000Z',
      }],
    });

    const updated = await planningService.addComment(
      TASK_ID,
      '65f0c3a2b9d4e8f1a2b3c4d7',
      '  Coulage terminé  ',
    );

    expect(http.request).toHaveBeenCalledWith(`/tasks/${TASK_ID}/comments`, {
      method: 'POST',
      body: { content: 'Coulage terminé' },
    });
    expect(updated.comments).toHaveLength(2);
    expect(planningMock.addComment).not.toHaveBeenCalled();
  });

  it('rejects empty, oversized and demo-id comments before any HTTP call', async () => {
    await expect(planningService.addComment(TASK_ID, 'u1', '   ')).rejects.toThrow(/vide/);
    await expect(planningService.addComment(TASK_ID, 'u1', 'x'.repeat(2001))).rejects.toThrow(/2000/);
    await expect(planningService.listComments('tk1')).rejects.toThrow(/invalide/);
    await expect(planningService.removeComment('tk1', 'cm1')).rejects.toThrow(/invalide/);
    expect(http.request).not.toHaveBeenCalled();
    expect(planningMock.addComment).not.toHaveBeenCalled();
  });

  it('deletes the exact comment through DELETE /tasks/:id/comments/:commentId', async () => {
    http.request.mockResolvedValueOnce({
      id: '65f0c3a2b9d4e8f1a2b3c4e3',
      deleted: true,
    });

    await planningService.removeComment(TASK_ID, '65f0c3a2b9d4e8f1a2b3c4e3');

    expect(http.request).toHaveBeenCalledWith(
      `/tasks/${TASK_ID}/comments/65f0c3a2b9d4e8f1a2b3c4e3`,
      { method: 'DELETE' },
    );
  });
});

describe('progress reports — API mode', () => {
  it('pages through GET /progress and keeps demo decorations out of the mapping', async () => {
    http.request.mockResolvedValueOnce({
      data: [apiProgress],
      meta: { page: 1, pageSize: 100, total: 2, totalPages: 2 },
    });
    http.request.mockResolvedValueOnce({
      data: [{ ...apiProgress, id: '65f0c3a2b9d4e8f1a2b3c4e5', validated: true }],
      meta: { page: 2, pageSize: 100, total: 2, totalPages: 2 },
    });

    const reports = await progressService.listProgress();

    expect(http.request.mock.calls.map(call => call[0])).toEqual([
      '/progress?page=1&pageSize=100',
      '/progress?page=2&pageSize=100',
    ]);
    expect(reports).toHaveLength(2);
    expect(reports[0]).toMatchObject({
      id: REPORT_ID,
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      // Single backend taskId becomes a one-item demo decoration.
      taskIds: [TASK_ID],
      materialIds: [],
      validated: false,
    });
    expect(planningMock.listProgress).not.toHaveBeenCalled();
  });

  it('posts only the DTO whitelist and maps the first selected task to taskId', async () => {
    http.request.mockResolvedValueOnce(apiProgress);

    await progressService.createProgress({
      id: 'pr1',
      projectId: PROJECT_ID,
      taskIds: [TASK_ID, OTHER_TASK_ID],
      reportedById: 'u1',
      progressPercent: 45,
      description: '  Fondations coulées sur le lot A  ',
      photos: ['lot_a.jpg'],
      reportDate: '2027-01-14',
      validated: true,
      materialIds: ['m1'],
      createdAt: '2027-01-01T00:00:00.000Z',
    } as unknown as Parameters<typeof progressService.createProgress>[0]);

    const [path, options] = http.request.mock.calls[0] ?? [];
    expect(path).toBe('/progress');
    expect(options?.method).toBe('POST');
    expect(options?.body).toEqual({
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      progressPercent: 45,
      description: 'Fondations coulées sur le lot A',
      photos: ['lot_a.jpg'],
      reportDate: '2027-01-14T00:00:00.000Z',
    });
    expect(planningMock.createProgress).not.toHaveBeenCalled();
  });

  it('refuses demo project ids and out-of-range percentages before HTTP', async () => {
    await expect(progressService.createProgress({
      projectId: 'p1', progressPercent: 40, description: 'Relevé valide',
    } as unknown as Parameters<typeof progressService.createProgress>[0])).rejects.toThrow(/projet/);
    await expect(progressService.createProgress({
      projectId: PROJECT_ID, progressPercent: 140, description: 'Relevé valide',
    } as unknown as Parameters<typeof progressService.createProgress>[0])).rejects.toThrow(/pourcentage/);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('validates through POST /:id/validate without sending a demo validator id', async () => {
    http.request.mockResolvedValueOnce({ ...apiProgress, validated: true });

    const updated = await progressService.validateProgress(REPORT_ID, 'u1');

    expect(http.request).toHaveBeenCalledWith(`/progress/${REPORT_ID}/validate`, {
      method: 'POST',
    });
    expect(updated.validated).toBe(true);
    expect(planningMock.validateProgress).not.toHaveBeenCalled();
  });

  it('deletes through DELETE /progress/:id', async () => {
    http.request.mockResolvedValueOnce({ id: REPORT_ID, deleted: true });

    await progressService.deleteProgress(REPORT_ID);

    expect(http.request).toHaveBeenCalledWith(`/progress/${REPORT_ID}`, { method: 'DELETE' });
    expect(planningMock.deleteProgress).not.toHaveBeenCalled();
  });

  it('reads the backend stats endpoint without inventing a mock counter', async () => {
    http.request.mockResolvedValueOnce({ total: 6, validated: 4, pending: 2, averageProgress: 55 });

    const stats = await progressService.getStats();

    expect(http.request).toHaveBeenCalledWith('/progress/stats');
    expect(stats).toEqual({ total: 6, validated: 4, pending: 2, averageProgress: 55 });
  });

  it('derives report history from real audit entries with mapped actions', async () => {
    http.request.mockResolvedValueOnce({
      data: [
        {
          id: 'log-1', resourceId: REPORT_ID, action: 'CREATE',
          description: 'Rapport créé', createdAt: '2027-01-14T10:00:00.000Z', userId: '65f0c3a2b9d4e8f1a2b3c4d7',
        },
        {
          id: 'log-2', resourceId: REPORT_ID, action: 'APPROVE',
          description: 'Rapport validé', createdAt: '2027-01-15T10:00:00.000Z', userId: '65f0c3a2b9d4e8f1a2b3c4d7',
        },
        { id: 'log-3', resourceId: '65f0c3a2b9d4e8f1a2b3c4e9', action: 'DELETE', description: 'Autre rapport' },
      ],
    });

    const history = await progressService.getProgressHistory(REPORT_ID);

    expect(http.request).toHaveBeenCalledWith(
      `/audit-logs?module=Progress&search=${REPORT_ID}&pageSize=100`,
    );
    expect(history.map(entry => entry.action)).toEqual(['created', 'validated']);
    expect(history[1]).toMatchObject({
      id: 'log-2', reportId: REPORT_ID, summary: 'Rapport validé',
    });
    expect(planningMock.getProgressHistory).not.toHaveBeenCalled();
  });

  it('returns empty history for a role without audit.read instead of a 403', async () => {
    const { ApiError } = await import('@/lib/api');
    http.request.mockRejectedValueOnce(
      ApiError.from(403, { code: 'FORBIDDEN', message: 'Accès refusé' }),
    );

    expect(await progressService.getProgressHistory(REPORT_ID)).toEqual([]);
  });

  it('never invents a materials-by-report endpoint in API mode', async () => {
    expect(await progressService.getProgressMaterials(REPORT_ID)).toEqual([]);
    expect(http.request).not.toHaveBeenCalled();
    expect(planningMock.getProgressMaterials).not.toHaveBeenCalled();
  });

  it('rejects demo report ids without calling HTTP or the mock', async () => {
    expect(await progressService.getProgressById('pr1')).toBeNull();
    await expect(progressService.validateProgress('pr1')).rejects.toThrow(/invalide/);
    await expect(progressService.deleteProgress('pr1')).rejects.toThrow(/invalide/);
    expect(http.request).not.toHaveBeenCalled();
    expect(planningMock.validateProgress).not.toHaveBeenCalled();
  });
});

describe('notifications — API mode', () => {
  const apiNotification = {
    id: NOTIFICATION_ID,
    title: 'Incident résolu',
    message: 'Le chantier est sécurisé',
    category: 'incident',
    priority: 'high',
    read: false,
    recipientId: '65f0c3a2b9d4e8f1a2b3c4d7',
    link: '/incidents/65f0c3a2b9d4e8f1a2b3c4e7',
    createdAt: '2027-01-14T10:00:00.000Z',
  };

  it('pages through GET /notifications and maps recipientId to userId', async () => {
    http.request.mockResolvedValueOnce({
      data: [apiNotification],
      meta: { page: 1, pageSize: 100, total: 2, totalPages: 2 },
    });
    http.request.mockResolvedValueOnce({
      data: [{ ...apiNotification, id: '65f0c3a2b9d4e8f1a2b3c4e8', read: true }],
      meta: { page: 2, pageSize: 100, total: 2, totalPages: 2 },
    });

    // A demo userId is accepted for call-site compatibility but never sent.
    const rows = await notificationsService.list('u1');

    expect(http.request.mock.calls.map(call => call[0])).toEqual([
      '/notifications?page=1&pageSize=100',
      '/notifications?page=2&pageSize=100',
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: NOTIFICATION_ID,
      userId: apiNotification.recipientId,
      category: 'incident',
      priority: 'high',
      read: false,
      link: apiNotification.link,
    });
    expect(notificationsMock.list).not.toHaveBeenCalled();
  });

  it('passes server-side filters through the real query DTO only', async () => {
    http.request.mockResolvedValueOnce({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
    http.request.mockResolvedValueOnce({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } });

    await notificationsService.list('u1');
    // The facade currently loads all rows for local muted-category filtering;
    // the adapter also exposes the server filters for future callers.
    const { notificationsApiService } = await import('@/services/api/notifications.api-service');
    await notificationsApiService.list({ unreadOnly: true, category: 'incident', priority: 'urgent' });

    expect(http.request.mock.calls[1][0]).toBe(
      '/notifications?unreadOnly=true&category=incident&priority=urgent',
    );
  });

  it('reads the unread counter from the real count endpoint', async () => {
    http.request.mockResolvedValueOnce({ count: 7 });

    expect(await notificationsService.getUnreadCount('u1')).toBe(7);

    expect(http.request).toHaveBeenCalledWith('/notifications/count');
    expect(notificationsMock.getUnreadCount).not.toHaveBeenCalled();
  });

  it('marks one notification read with the batch endpoint and an ObjectId', async () => {
    http.request.mockResolvedValueOnce({ updated: 1 });

    await notificationsService.markAsRead(NOTIFICATION_ID, 'u1');

    expect(http.request).toHaveBeenCalledWith('/notifications/mark-read', {
      method: 'PATCH',
      body: { ids: [NOTIFICATION_ID] },
    });
    await expect(notificationsService.markAsRead('n1', 'u1')).rejects.toThrow(/invalide/);
    expect(notificationsMock.markAsRead).not.toHaveBeenCalled();
  });

  it('uses the real mark-all, mark-unread, delete and delete-all routes', async () => {
    http.request.mockResolvedValueOnce({ updated: 3 });
    http.request.mockResolvedValueOnce({ updated: 1 });
    http.request.mockResolvedValueOnce({ id: NOTIFICATION_ID, deleted: true });
    http.request.mockResolvedValueOnce({ deleted: 2 });

    await notificationsService.markAllAsRead('u1');
    await notificationsService.markAsUnread(NOTIFICATION_ID);
    await notificationsService.delete(NOTIFICATION_ID);
    await notificationsService.deleteAll('u1');

    expect(http.request.mock.calls.map(call => call[0])).toEqual([
      '/notifications/mark-all-read',
      `/notifications/${NOTIFICATION_ID}/mark-unread`,
      `/notifications/${NOTIFICATION_ID}`,
      '/notifications/all',
    ]);
    expect(http.request.mock.calls.map(call => call[1]?.method)).toEqual([
      'PATCH', 'PATCH', 'DELETE', 'DELETE',
    ]);
    expect(notificationsMock.deleteAll).not.toHaveBeenCalled();
  });

  it('loads real preferences for the notification centre without touching demo storage', async () => {
    http.request.mockResolvedValueOnce({
      emailNotifs: true, pushNotifs: false, projectUpdates: true, materialAlerts: true,
      incidentAlerts: true, procurementAlerts: false, aiInsights: true, systemUpdates: false,
      quietHours: { enabled: true, start: '23:00', end: '06:30' },
      pageSize: 50, language: 'fr', theme: 'light', updatedAt: '2027-01-14T10:00:00.000Z',
    });

    const prefs = await notificationsService.getPreferences('65f0c3a2b9d4e8f1a2b3c4d7');

    expect(http.request).toHaveBeenCalledWith('/settings/preferences');
    expect(prefs).toMatchObject({
      userId: '65f0c3a2b9d4e8f1a2b3c4d7',
      pushNotifs: false,
      pageSize: 50,
      theme: 'light',
      quietHours: { enabled: true, start: '23:00', end: '06:30' },
    });
    expect(settingsMock.getPreferences).not.toHaveBeenCalled();
  });

  it('returns null for a missing notification and rejects demo ids', async () => {
    const { ApiError } = await import('@/lib/api');
    http.request.mockRejectedValueOnce(
      ApiError.from(404, { code: 'NOT_FOUND', message: 'Introuvable' }),
    );

    const { notificationsApiService } = await import('@/services/api/notifications.api-service');
    expect(await notificationsApiService.getById('n1')).toBeNull();
    expect(await notificationsApiService.getById(NOTIFICATION_ID)).toBeNull();
    expect(http.request).toHaveBeenCalledWith(`/notifications/${NOTIFICATION_ID}`);
  });
});

describe('settings — user preferences API mode', () => {
  const USER_ID = '65f0c3a2b9d4e8f1a2b3c4d9';
  const backendPrefs = {
    emailNotifs: true, pushNotifs: true, projectUpdates: true, materialAlerts: true,
    incidentAlerts: true, procurementAlerts: false, aiInsights: true, systemUpdates: false,
    quietHours: { enabled: false, start: '22:00', end: '07:00' },
    pageSize: 20, language: 'fr', theme: 'dark',
    updatedAt: '2027-01-14T10:00:00.000Z',
  };

  it('maps the real preferences document without sending the caller id', async () => {
    http.request.mockResolvedValueOnce({ ...backendPrefs, userId: USER_ID });

    const prefs = await settingsService.getPreferences(USER_ID);

    expect(http.request).toHaveBeenCalledWith('/settings/preferences');
    expect(prefs).toMatchObject({
      userId: USER_ID, pageSize: 20, theme: 'dark',
      quietHours: { enabled: false, start: '22:00', end: '07:00' },
      updatedAt: '2027-01-14T10:00:00.000Z',
    });
    expect(settingsMock.getPreferences).not.toHaveBeenCalled();
  });

  it('sends only UpdateUserPreferencesDto fields on PATCH', async () => {
    http.request.mockResolvedValueOnce({ ...backendPrefs, pageSize: 50, pushNotifs: false });

    const saved = await settingsService.savePreferences(USER_ID, {
      ...backendPrefs,
      userId: 'u1',
      updatedAt: '1999-01-01T00:00:00.000Z',
      pageSize: 50,
      pushNotifs: false,
      quietHours: { enabled: true, start: '23:15', end: '06:45' },
      unknownDemoField: true,
    } as never);

    expect(http.request.mock.calls[0][0]).toBe('/settings/preferences');
    expect(http.request.mock.calls[0][1].method).toBe('PATCH');
    const body = http.request.mock.calls[0][1].body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([
      'aiInsights', 'emailNotifs', 'incidentAlerts', 'language', 'materialAlerts',
      'pageSize', 'procurementAlerts', 'projectUpdates', 'pushNotifs', 'quietHours',
      'systemUpdates', 'theme',
    ].sort());
    expect(body.quietHours).toEqual({ enabled: true, start: '23:15', end: '06:45' });
    expect(body).not.toHaveProperty('updatedAt');
    expect(saved.pageSize).toBe(50);
    expect(saved.userId).toBe(USER_ID);
    expect(settingsMock.savePreferences).not.toHaveBeenCalled();
  });

  it('rejects out-of-range values before any HTTP call', async () => {
    await expect(settingsService.savePreferences(USER_ID, { pageSize: 25 })).rejects.toThrow(/page/i);
    await expect(settingsService.savePreferences(USER_ID, { theme: 'solar' as never })).rejects.toThrow(/thème/i);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('uses the real reset route and maps the returned defaults', async () => {
    http.request.mockResolvedValueOnce(backendPrefs);

    const reset = await settingsService.resetPreferences(USER_ID);

    expect(http.request).toHaveBeenCalledWith('/settings/preferences/reset', { method: 'POST' });
    expect(reset).toMatchObject({ userId: USER_ID, pageSize: 20, theme: 'dark' });
    expect(settingsMock.resetToDefaults).not.toHaveBeenCalled();
  });

  it('falls back to safe values when the backend sends malformed fields', async () => {
    http.request.mockResolvedValueOnce({
      ...backendPrefs, pageSize: 999, language: 'xx', theme: 'solar',
      quietHours: { enabled: 'yes', start: '25:99', end: null },
    });

    const prefs = await settingsService.getPreferences(USER_ID);

    expect(prefs).toMatchObject({
      pageSize: 20, language: 'fr', theme: 'dark',
      quietHours: { enabled: false, start: '22:00', end: '07:00' },
    });
  });
});
