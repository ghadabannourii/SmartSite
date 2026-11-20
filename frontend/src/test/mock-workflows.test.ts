import { beforeEach, describe, expect, it } from 'vitest';
import { MOCK_MATERIALS } from '@/mocks/materials.mock';
import { MOCK_USERS } from '@/mocks/users.mock';
import { auditMockService } from '@/services/mock/audit.mock-service';
import {
  clientProjects,
  isProjectVisibleToClient,
  resolveClientIdForUser,
} from '@/services/mock/client-scope';
import { employeesMockService } from '@/services/mock/employees.mock-service';
import { materialsMockService, availableStock } from '@/services/mock/materials.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { resetAllDemoData } from '@/services/mock/reset-demo';
import { storageSet } from '@/services/mock/storage.service';
import type { User } from '@/types';

function signedInUser(user: User): void {
  storageSet('auth', { state: { user, isAuthenticated: true } });
}

beforeEach(() => {
  localStorage.clear();
  resetAllDemoData();
  signedInUser(MOCK_USERS[0]); // SUPER_ADMIN u1
});

describe('team lifecycle and client isolation', () => {
  it('creates, updates, toggles and deletes a team without leaving stale project links', async () => {
    const created = await employeesMockService.createTeam({
      name: 'Équipe Test Isolation',
      leadId: '',
      projectId: 'p7',
      memberIds: [],
      specialty: 'Test',
      status: 'active',
    });
    expect(created.id).toMatch(/^t_/);

    expect((await projectsMockService.getById('p7'))?.teamIds).toContain(created.id);

    const renamed = await employeesMockService.updateTeam(created.id, { name: 'Équipe Test Renommée' });
    expect(renamed.name).toBe('Équipe Test Renommée');

    const toggled = await employeesMockService.toggleTeamStatus(created.id);
    expect(toggled.status).toBe('inactive');

    await employeesMockService.deleteTeam(created.id);
    expect(await employeesMockService.getTeamById(created.id)).toBeNull();
    expect((await projectsMockService.getById('p7'))?.teamIds).not.toContain(created.id);
  });

  it('rejects duplicate names, duplicate members and a lead outside the member list', async () => {
    await expect(employeesMockService.createTeam({
      name: 'Équipe Structure – Les Pins', leadId: '', projectId: 'p7', memberIds: [], specialty: 'Test', status: 'active',
    })).rejects.toThrow(/existe déjà/);

    await expect(employeesMockService.createTeam({
      name: 'Équipe Doublon', leadId: 'e1', projectId: 'p7', memberIds: ['e2'], specialty: 'Test', status: 'active',
    })).rejects.toThrow(/doit faire partie des membres/);

    await expect(employeesMockService.createTeam({
      name: 'Équipe Membres Dupliqués', leadId: 'e1', projectId: 'p7', memberIds: ['e1', 'e1'], specialty: 'Test', status: 'active',
    })).rejects.toThrow(/deux fois/);
  });

  it('never falls back to another client when the CLIENT scope is ambiguous', async () => {
    const client = MOCK_USERS.find(user => user.id === 'u7');
    expect(client).toBeDefined();
    const typedClient = client!;

    expect(await resolveClientIdForUser(typedClient)).toBe('cl1');
    expect(await resolveClientIdForUser({ ...typedClient, clientId: 'cl2' })).toBe('cl2');
    expect(await resolveClientIdForUser({ ...typedClient, assignedProjects: ['p1', 'p2'] })).toBeNull();
    expect(await resolveClientIdForUser(MOCK_USERS[0])).toBeNull();

    const visible = await clientProjects('cl1', typedClient);
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.every(project => project.clientId === 'cl1')).toBe(true);
    expect(isProjectVisibleToClient(visible[0], 'cl2', typedClient)).toBe(false);
  });
});

describe('stock and material requests', () => {
  it('keeps available stock consistent with movements and refuses over-issuing', async () => {
    const material = MOCK_MATERIALS.find(item => item.id === 'm1')!;
    expect(availableStock(material)).toBe(material.currentStock - material.reservedStock);

    await materialsMockService.recordMovement({
      materialId: 'm1', movementType: 'IN', quantity: 10, previousStock: 0, newStock: 0,
      warehouseId: 'wh1', userId: 'u1', reason: 'Réception de test',
    });
    expect((await materialsMockService.getById('m1'))?.currentStock).toBe(material.currentStock + 10);

    await expect(materialsMockService.recordMovement({
      materialId: 'm1', movementType: 'OUT', quantity: 5_000, previousStock: 0, newStock: 0,
      warehouseId: 'wh1', userId: 'u1', reason: 'Sortie excessive',
    })).rejects.toThrow(/Stock disponible insuffisant/);
  });

  it('enforces material-request transitions and records the approver', async () => {
    const request = await materialsMockService.createRequest({
      reference: 'MR-TEST-001', projectId: 'p1', requestedById: 'u1', status: 'DRAFT',
      items: [{ materialId: 'm1', quantity: 2 }], requiredDate: '2026-12-31',
      justification: 'Test de workflow',
    });

    await expect(materialsMockService.approveRequest(request.id, 'u2')).rejects.toThrow(/non autorisée/);

    const submitted = await materialsMockService.transitionRequest(request.id, 'SUBMITTED', { actorId: 'u1' });
    expect(submitted.status).toBe('SUBMITTED');

    const approved = await materialsMockService.approveRequest(request.id, 'u2');
    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedById).toBe('u2');
    expect(approved.approvedAt).toBeTruthy();
  });

  it('writes audit CSV with the real signed-in user and no invented IP', async () => {
    const entry = await auditMockService.log({
      userId: '', action: 'CREATE', module: 'Test', resourceType: 'team',
      resourceId: 't_test', description: 'Test "isolé"', severity: 'info',
    });
    expect(entry.userId).toBe('u1');
    expect(entry.ipAddress).toBe('demo-local');

    const csv = auditMockService.toCsv([entry]);
    expect(csv).toContain('"Test ""isolé"""');
    expect(csv.split('\n')[0]).toContain('"Utilisateur"');
  });
});
