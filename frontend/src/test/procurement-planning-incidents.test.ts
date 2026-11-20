import { beforeEach, describe, expect, it } from 'vitest';
import { MOCK_USERS } from '@/mocks/users.mock';
import { incidentsMockService } from '@/services/mock/incidents.mock-service';
import { materialsMockService } from '@/services/mock/materials.mock-service';
import { planningMockService, type ProgressCreatePayload } from '@/services/mock/planning.mock-service';
import { procurementMockService } from '@/services/mock/procurement.mock-service';
import { resetAllDemoData } from '@/services/mock/reset-demo';
import { storageSet } from '@/services/mock/storage.service';

function signedInAdmin(): void {
  storageSet('auth', { state: { user: MOCK_USERS[0], isAuthenticated: true } });
}

async function createDraftPO() {
  return procurementMockService.createPO({
    reference: 'BC-TEST-001',
    supplierId: 'sup2',
    projectId: 'p1',
    status: 'DRAFT',
    items: [{ materialId: 'm1', quantity: 5, unitPrice: 14.5, totalPrice: 72.5, deliveredQuantity: 0 }],
    subtotal: 72.5,
    taxRate: 19,
    taxAmount: 13.78,
    totalAmount: 86.28,
    expectedDeliveryDate: '2026-12-31',
    notes: 'Bon de commande de test',
  });
}

beforeEach(() => {
  localStorage.clear();
  resetAllDemoData();
  signedInAdmin();
});

describe('purchase orders and deliveries', () => {
  it('enforces the PO lifecycle and refuses an illegal early close', async () => {
    const po = await createDraftPO();
    expect(po.status).toBe('DRAFT');
    expect(po.reference).toBe('BC-TEST-001');

    await expect(procurementMockService.closePO(po.id)).rejects.toThrow(/non autorisée/);

    const submitted = await procurementMockService.submitPO(po.id);
    expect(submitted.status).toBe('PENDING_APPROVAL');

    const approved = await procurementMockService.approvePO(po.id, 'u2');
    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedById).toBe('u2');

    const sent = await procurementMockService.sendPO(po.id);
    expect(sent.status).toBe('SENT');
  });

  it('credits stock only for accepted quantities and blocks excessive receipts', async () => {
    const po = await createDraftPO();
    await procurementMockService.submitPO(po.id);
    await procurementMockService.approvePO(po.id, 'u2');

    const delivery = await procurementMockService.createDelivery({
      reference: 'BL-TEST-001',
      purchaseOrderId: po.id,
      supplierId: po.supplierId,
      warehouseId: 'wh1',
      status: 'SCHEDULED',
      items: [{ materialId: 'm1', orderedQuantity: 5, deliveredQuantity: 0, acceptedQuantity: 0, rejectedQuantity: 0, damagedQuantity: 0 }],
      deliveryDate: '2026-12-31',
    });

    await expect(procurementMockService.receiveDelivery(delivery.id, 'u1', [{
      materialId: 'm1', orderedQuantity: 5, deliveredQuantity: 6, acceptedQuantity: 6, rejectedQuantity: 0, damagedQuantity: 0,
    }])).rejects.toThrow(/Réception excessive/);

    const received = await procurementMockService.receiveDelivery(delivery.id, 'u1', [{
      materialId: 'm1', orderedQuantity: 5, deliveredQuantity: 2, acceptedQuantity: 2, rejectedQuantity: 0, damagedQuantity: 0,
    }]);
    expect(received.status).toBe('PARTIALLY_DELIVERED');
    expect(received.items[0].deliveredQuantity).toBe(2);
    expect((await materialsMockService.getById('m1'))?.currentStock).toBe(1_202);
  });
});

describe('planning', () => {
  it('validates assignments, completes tasks with 100% and reopens explicitly', async () => {
    await expect(planningMockService.create({
      title: 'Tâche sans affecté', description: 'Test', projectId: 'p1', status: 'TODO', priority: 'MEDIUM',
      assigneeIds: [], startDate: '2026-11-20', dueDate: '2026-11-30', progress: 0,
      dependencies: [], tags: [], comments: [],
    })).rejects.toThrow(/au moins un employé/);

    const task = await planningMockService.create({
      title: 'Tâche test planning', description: 'Test de workflow', projectId: 'p1', status: 'TODO', priority: 'MEDIUM',
      assigneeIds: ['e1'], startDate: '2026-11-20', dueDate: '2026-11-30', progress: 0,
      dependencies: [], tags: ['test'], comments: [],
    });

    const done = await planningMockService.update(task.id, { status: 'DONE' });
    expect(done.status).toBe('DONE');
    expect(done.progress).toBe(100);

    const reopened = await planningMockService.reopen(task.id);
    expect(reopened.status).toBe('TODO');
    expect(reopened.progress).toBe(99);
    expect(reopened.completedAt).toBeUndefined();
  });

  it('rejects out-of-range progress reports', async () => {
    const payload: ProgressCreatePayload = {
      projectId: 'p1', taskId: 't1', reportedById: 'u1', progressPercent: 120,
      description: 'Avancement invalide', photos: [], reportDate: '2026-11-20', validated: false,
    };
    await expect(planningMockService.createProgress(payload)).rejects.toThrow(/compris entre 0 et 100/);
  });
});

describe('incidents', () => {
  it('enforces transitions and requires completed corrective actions before resolution', async () => {
    const before = await incidentsMockService.getById('inc1');
    expect(before?.status).toBe('investigating');

    await expect(incidentsMockService.changeStatus('inc1', 'closed', 'u6')).rejects.toThrow(/Transition interdite/);

    const open = await incidentsMockService.changeStatus('inc1', 'open', 'u6');
    expect(open.status).toBe('open');

    await expect(incidentsMockService.changeStatus('inc1', 'resolved', 'u6')).rejects.toThrow(/Transition interdite/);
    await incidentsMockService.changeStatus('inc1', 'investigating', 'u6');

    await expect(incidentsMockService.changeStatus('inc1', 'resolved', 'u6')).rejects.toThrow(/actions correctives/);

    const current = await incidentsMockService.getById('inc1');
    for (const action of current!.correctiveActions) {
      await incidentsMockService.updateCorrectiveAction('inc1', action.id, { status: 'completed' });
    }

    const resolved = await incidentsMockService.changeStatus('inc1', 'resolved', 'u6');
    expect(resolved.status).toBe('resolved');
    expect((await incidentsMockService.listTransitions('inc1')).length).toBeGreaterThan(0);
  });
});
