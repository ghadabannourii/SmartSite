import type {
  PurchaseOrder, PurchaseOrderStatus, PurchaseOrderItem, Delivery, DeliveryItem, PaginatedResult,
} from '@/types';
import { MOCK_PURCHASE_ORDERS } from '@/mocks/purchase-orders.mock';
import { MOCK_DELIVERIES } from '@/mocks/deliveries.mock';
import { MOCK_WAREHOUSES } from '@/mocks/warehouses.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';
import { currentUserId } from './current-user';
import { auditMockService } from './audit.mock-service';
import { notificationsMockService } from './notifications.mock-service';
import { materialsMockService } from './materials.mock-service';
import { suppliersMockService, supplierBlockReason } from './suppliers.mock-service';

const PO_KEY = 'purchase_orders';
const DEL_KEY = 'deliveries';

/** Workflow-aware alias kept for history and transitions. */
export type PurchaseOrderWorkflowStatus = PurchaseOrderStatus;
export type PurchaseOrderUpdate = Partial<PurchaseOrder> & { status?: PurchaseOrderWorkflowStatus };

export interface PurchaseOrderHistoryEntry {
  from?: PurchaseOrderWorkflowStatus;
  to: PurchaseOrderWorkflowStatus;
  at: string;
  userId: string;
  note?: string;
}

export type StoredPurchaseOrder = Omit<PurchaseOrder, 'status'> & {
  status: PurchaseOrderWorkflowStatus;
  history?: PurchaseOrderHistoryEntry[];
  rejectionReason?: string;
};

export interface DeliveryReceipt {
  id: string;
  receivedAt: string;
  receivedById: string;
  items: DeliveryItem[];
  notes?: string;
}

export type DeliveryWithReceipts = Delivery & { receipts?: DeliveryReceipt[] };

const PO_TRANSITIONS: Record<PurchaseOrderWorkflowStatus, PurchaseOrderWorkflowStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['SENT', 'CANCELLED'],
  SENT: ['PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED'],
  PARTIALLY_DELIVERED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['CLOSED'],
  CLOSED: [],
  REJECTED: [],
  CANCELLED: [],
};

function isArray(value: unknown): boolean { return Array.isArray(value); }

function getPOs(): StoredPurchaseOrder[] { return storageGet<StoredPurchaseOrder[]>(PO_KEY, MOCK_PURCHASE_ORDERS, isArray); }
function savePOs(data: StoredPurchaseOrder[]): void { storageSet(PO_KEY, data); }
function getDeliveriesRaw(): DeliveryWithReceipts[] { return storageGet<DeliveryWithReceipts[]>(DEL_KEY, MOCK_DELIVERIES, isArray); }
function saveDeliveries(data: DeliveryWithReceipts[]): void { storageSet(DEL_KEY, data); }

function asPO(value: StoredPurchaseOrder): PurchaseOrder { return value as PurchaseOrder; }

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeItems(items: PurchaseOrderItem[]): PurchaseOrderItem[] {
  return items.map(item => ({
    ...item,
    quantity: Math.max(0, item.quantity),
    unitPrice: Math.max(0, item.unitPrice),
    totalPrice: round2(Math.max(0, item.quantity) * Math.max(0, item.unitPrice)),
    deliveredQuantity: Math.max(0, item.deliveredQuantity),
  }));
}

function recomputeTotals(items: PurchaseOrderItem[], taxRate: number) {
  const subtotal = round2(items.reduce((sum, item) => sum + item.totalPrice, 0));
  const taxAmount = round2(subtotal * (Math.max(0, taxRate) / 100));
  return { subtotal, taxAmount, totalAmount: round2(subtotal + taxAmount) };
}

function nextReference(orders: StoredPurchaseOrder[]): string {
  const year = new Date().getFullYear();
  const nums = orders
    .map(o => Number(/BC-\d{4}-(\d+)/.exec(o.reference)?.[1]))
    .filter(n => Number.isFinite(n));
  const max = nums.length ? Math.max(...nums) : 37;
  return `BC-${year}-${String(max + 1).padStart(3, '0')}`;
}

function ensurePOHistory(po: StoredPurchaseOrder): StoredPurchaseOrder {
  if (Array.isArray(po.history) && po.history.length > 0) return po;
  return {
    ...po,
    history: [{
      to: po.status,
      at: po.updatedAt || po.createdAt,
      userId: po.approvedById || 'system',
      note: po.rejectionReason,
    }],
  };
}

async function assertSupplierEligible(supplierId: string): Promise<void> {
  const supplier = await suppliersMockService.getById(supplierId);
  if (!supplier) throw new Error('Fournisseur introuvable.');
  const reason = supplierBlockReason(supplier);
  if (reason) throw new Error(`${reason} Impossible de créer un bon de commande.`);
}

export const procurementMockService = {
  // ── Purchase Orders ────────────────────────────────────────
  async listPOs(params?: {
    page?: number; pageSize?: number; search?: string; status?: string; supplierId?: string;
  }): Promise<PaginatedResult<PurchaseOrder>> {
    await sleep();
    let data = getPOs();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(p => p.reference.toLowerCase().includes(q));
    }
    if (params?.status) data = data.filter(p => p.status === params.status);
    if (params?.supplierId) data = data.filter(p => p.supplierId === params.supplierId);
    data = data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return {
      data: data.slice((page - 1) * pageSize, page * pageSize).map(asPO),
      total, page, pageSize, totalPages: Math.ceil(total / pageSize),
    };
  },

  async getAllPOs(): Promise<PurchaseOrder[]> {
    await sleep(200);
    return getPOs()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(asPO);
  },

  async getPOById(id: string): Promise<PurchaseOrder | null> {
    await sleep();
    const po = getPOs().find(p => p.id === id);
    return po ? asPO(ensurePOHistory(po)) : null;
  },

  async createPO(
    payload: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'> & {
      status?: PurchaseOrderWorkflowStatus;
    },
  ): Promise<PurchaseOrder> {
    await sleep(500);
    await assertSupplierEligible(payload.supplierId);
    if (payload.items.length === 0) throw new Error('Ajoutez au moins une ligne de commande.');

    const pos = getPOs();
    const now = new Date().toISOString();
    const actorId = currentUserId();
    const status: PurchaseOrderWorkflowStatus = payload.status ?? 'DRAFT';
    if (!PO_TRANSITIONS.DRAFT.includes(status) && status !== 'PENDING_APPROVAL') {
      throw new Error(`Statut initial ${status} invalide.`);
    }
    const items = normalizeItems(payload.items);
    const totals = recomputeTotals(items, payload.taxRate);
    const history: PurchaseOrderHistoryEntry[] = [{ to: 'DRAFT', at: now, userId: actorId }];
    if (status !== 'DRAFT') history.push({ to: status, at: now, userId: actorId });

    const newPO: StoredPurchaseOrder = {
      ...payload,
      status,
      reference: payload.reference?.trim() || nextReference(pos),
      items,
      ...totals,
      id: generateId('po'),
      createdAt: now,
      updatedAt: now,
      history,
    };
    savePOs([...pos, newPO]);
    await auditMockService.log({
      userId: actorId,
      action: 'CREATE',
      module: 'Achats',
      resourceId: newPO.id,
      resourceType: 'PurchaseOrder',
      description: `Création bon de commande ${newPO.reference} – ${newPO.totalAmount.toFixed(2)} DT`,
      after: { reference: newPO.reference, status: newPO.status, totalAmount: newPO.totalAmount },
      severity: 'info',
    });
    return asPO(newPO);
  },

  async updatePO(
    id: string,
    updates: PurchaseOrderUpdate,
    options: { actorId?: string; note?: string } = {},
  ): Promise<PurchaseOrder> {
    await sleep(400);
    const pos = getPOs();
    const idx = pos.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Bon de commande introuvable.');
    const current = ensurePOHistory(pos[idx]);
    const actorId = currentUserId(options.actorId);
    const nextStatus = updates.status;

    if (nextStatus && nextStatus !== current.status) {
      const allowed = PO_TRANSITIONS[current.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new Error(`Transition ${current.status} → ${nextStatus} non autorisée.`);
      }
    }
    if (updates.supplierId && updates.supplierId !== current.supplierId) {
      await assertSupplierEligible(updates.supplierId);
    }
    if (nextStatus === 'REJECTED' && !options.note?.trim()) {
      throw new Error('Le motif du refus est obligatoire.');
    }

    const items = normalizeItems(updates.items ?? current.items);
    const taxRate = updates.taxRate ?? current.taxRate;
    const now = new Date().toISOString();
    const updated: StoredPurchaseOrder = {
      ...current,
      ...updates,
      status: nextStatus ?? current.status,
      items,
      taxRate,
      ...recomputeTotals(items, taxRate),
      id,
      updatedAt: now,
      rejectionReason: nextStatus === 'REJECTED' ? options.note?.trim() : current.rejectionReason,
    };
    if (nextStatus && nextStatus !== current.status) {
      updated.history = [
        ...(current.history ?? []),
        { from: current.status, to: nextStatus, at: now, userId: actorId, note: options.note },
      ];
    }
    if (nextStatus === 'APPROVED') {
      updated.approvedById = updates.approvedById ?? actorId;
      updated.approvedAt = now;
    }

    pos[idx] = updated;
    savePOs(pos);

    if (nextStatus && nextStatus !== current.status) {
      await Promise.all([
        auditMockService.log({
          userId: actorId,
          action: nextStatus === 'APPROVED' ? 'APPROVE' : nextStatus === 'REJECTED' ? 'REJECT' : 'UPDATE',
          module: 'Achats',
          resourceId: updated.id,
          resourceType: 'PurchaseOrder',
          description: `BC ${updated.reference}: ${current.status} → ${nextStatus}`,
          before: { status: current.status },
          after: { status: nextStatus, rejectionReason: updated.rejectionReason },
          severity: nextStatus === 'REJECTED' || nextStatus === 'CANCELLED' ? 'warning' : 'info',
        }),
        notificationsMockService.push({
          title: `Bon de commande ${updated.reference}`,
          message: `Statut mis à jour : ${nextStatus}.`,
          category: 'procurement',
          priority: nextStatus === 'REJECTED' ? 'high' : 'low',
          userId: actorId,
          link: '/procurement',
        }),
      ]);
    }
    return asPO(updated);
  },

  async submitPO(id: string): Promise<PurchaseOrder> {
    return this.updatePO(id, { status: 'PENDING_APPROVAL' });
  },

  async approvePO(id: string, approverId: string): Promise<PurchaseOrder> {
    return this.updatePO(id, {
      status: 'APPROVED',
      approvedById: approverId,
      approvedAt: new Date().toISOString(),
    }, { actorId: approverId });
  },

  async rejectPO(id: string, reason: string, actorId?: string): Promise<PurchaseOrder> {
    return this.updatePO(id, { status: 'REJECTED' as PurchaseOrder['status'] }, {
      actorId,
      note: reason,
    });
  },

  async sendPO(id: string, actorId?: string): Promise<PurchaseOrder> {
    return this.updatePO(id, { status: 'SENT' }, { actorId });
  },

  async cancelPO(id: string, actorId?: string): Promise<PurchaseOrder> {
    return this.updatePO(id, { status: 'CANCELLED' }, { actorId });
  },

  async closePO(id: string, actorId?: string): Promise<PurchaseOrder> {
    return this.updatePO(id, { status: 'CLOSED' as PurchaseOrder['status'] }, { actorId });
  },

  async getPOStats(): Promise<{
    totalOrders: number;
    pendingApproval: number;
    totalValue: number;
    delivered: number;
    partiallyDelivered: number;
  }> {
    await sleep(200);
    const pos = getPOs();
    return {
      totalOrders: pos.length,
      pendingApproval: pos.filter(p => p.status === 'PENDING_APPROVAL').length,
      totalValue: pos.filter(p => p.status !== 'CANCELLED' && p.status !== 'REJECTED').reduce((s, p) => s + p.totalAmount, 0),
      delivered: pos.filter(p => p.status === 'DELIVERED' || p.status === 'CLOSED').length,
      partiallyDelivered: pos.filter(p => p.status === 'PARTIALLY_DELIVERED').length,
    };
  },

  // ── Deliveries ─────────────────────────────────────────────
  async listDeliveries(params?: {
    page?: number; pageSize?: number; poId?: string; status?: string;
  }): Promise<PaginatedResult<Delivery>> {
    await sleep();
    let data = getDeliveriesRaw();
    if (params?.poId) data = data.filter(d => d.purchaseOrderId === params.poId);
    if (params?.status) data = data.filter(d => d.status === params.status);
    data = data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return {
      data: data.slice((page - 1) * pageSize, page * pageSize),
      total, page, pageSize, totalPages: Math.ceil(total / pageSize),
    };
  },

  async getDeliveryById(id: string): Promise<Delivery | null> {
    await sleep();
    return getDeliveriesRaw().find(d => d.id === id) ?? null;
  },

  async createDelivery(payload: Omit<Delivery, 'id' | 'createdAt'>): Promise<Delivery> {
    await sleep(500);
    const po = getPOs().find(p => p.id === payload.purchaseOrderId);
    if (!po) throw new Error('Bon de commande introuvable.');
    if (!['APPROVED', 'SENT', 'PARTIALLY_DELIVERED'].includes(po.status)) {
      throw new Error(`Impossible de planifier une livraison pour un BC ${po.status}.`);
    }
    if (!MOCK_WAREHOUSES.some(w => w.id === payload.warehouseId)) {
      throw new Error('Entrepôt de livraison invalide.');
    }
    const delivery: DeliveryWithReceipts = {
      ...payload,
      id: generateId('del'),
      createdAt: new Date().toISOString(),
      receipts: [],
    };
    saveDeliveries([...getDeliveriesRaw(), delivery]);
    return delivery;
  },

  /**
   * Records one incremental reception. `items` contains the quantities of THIS
   * receipt (not cumulative totals); cumulative values are recomputed here.
   */
  async receiveDelivery(id: string, receivedById: string, items: Delivery['items'], notes?: string): Promise<Delivery> {
    await sleep(600);
    const actorId = currentUserId(receivedById);
    const deliveries = getDeliveriesRaw();
    const idx = deliveries.findIndex(d => d.id === id);
    if (idx === -1) throw new Error('Livraison introuvable.');
    const delivery = deliveries[idx];

    if (delivery.status === 'DELIVERED' || delivery.status === 'REJECTED') {
      throw new Error('Cette livraison est déjà clôturée.');
    }
    const pos = getPOs();
    const poIdx = pos.findIndex(p => p.id === delivery.purchaseOrderId);
    if (poIdx === -1) throw new Error('Bon de commande associé introuvable.');
    if (['CANCELLED', 'REJECTED', 'CLOSED'].includes(pos[poIdx].status)) {
      throw new Error('Le bon de commande n\'est plus actif.');
    }

    const now = new Date().toISOString();
    const receiptId = generateId('rcp');
    const receiptItems: DeliveryItem[] = [];
    const updatedItems: DeliveryItem[] = [];

    for (const current of delivery.items) {
      const incoming = items.find(i => i.materialId === current.materialId);
      const received = Math.max(0, incoming?.deliveredQuantity ?? 0);
      const alreadyReceived = current.deliveredQuantity;
      const remaining = Math.max(0, current.orderedQuantity - alreadyReceived);
      if (received > remaining) {
        throw new Error(`Réception excessive pour ${current.materialId}: ${received} reçus, ${remaining} attendus.`);
      }

      const accepted = Math.max(0, incoming?.acceptedQuantity ?? 0);
      let rejected = Math.max(0, incoming?.rejectedQuantity ?? 0);
      const damaged = Math.max(0, incoming?.damagedQuantity ?? 0);
      const accounted = accepted + rejected + damaged;
      if (accounted > received) {
        throw new Error('La somme accepté + rejeté + endommagé dépasse la quantité reçue.');
      }
      if (accounted < received) rejected += received - accounted;

      if (received > 0) {
        receiptItems.push({
          materialId: current.materialId,
          orderedQuantity: current.orderedQuantity,
          deliveredQuantity: received,
          acceptedQuantity: accepted,
          rejectedQuantity: rejected,
          damagedQuantity: damaged,
        });
      }
      updatedItems.push({
        ...current,
        deliveredQuantity: alreadyReceived + received,
        acceptedQuantity: current.acceptedQuantity + accepted,
        rejectedQuantity: current.rejectedQuantity + rejected,
        damagedQuantity: current.damagedQuantity + damaged,
      });
    }

    if (receiptItems.length === 0) throw new Error('Aucune quantité à réceptionner.');

    const fullyReceived = updatedItems.every(i => i.deliveredQuantity >= i.orderedQuantity);
    const updatedDelivery: DeliveryWithReceipts = {
      ...delivery,
      items: updatedItems,
      status: fullyReceived ? 'INSPECTION_PENDING' : 'PARTIALLY_DELIVERED',
      receivedById: actorId,
      deliveryDate: now.slice(0, 10),
      notes: notes?.trim() || delivery.notes,
      receipts: [
        ...(delivery.receipts ?? []),
        { id: receiptId, receivedAt: now, receivedById: actorId, items: receiptItems, notes: notes?.trim() },
      ],
    };
    deliveries[idx] = updatedDelivery;
    saveDeliveries(deliveries);

    // Credit stock only for the accepted quantity of this incremental receipt.
    for (const item of receiptItems) {
      if (item.acceptedQuantity <= 0) continue;
      await materialsMockService.recordMovement({
        materialId: item.materialId,
        movementType: 'IN',
        quantity: item.acceptedQuantity,
        previousStock: 0,
        newStock: 0,
        warehouseId: delivery.warehouseId,
        projectId: pos[poIdx].projectId,
        userId: actorId,
        reason: `Réception ${delivery.reference}${notes?.trim() ? ` – ${notes.trim()}` : ''}`,
        reference: `${delivery.reference}-${receiptId.slice(-6).toUpperCase()}`,
      });
    }

    // PO line deliveredQuantity mirrors the accepted (stocked) quantity.
    const acceptedByMaterial = new Map<string, number>();
    deliveries.forEach(d => d.items.forEach(i => {
      acceptedByMaterial.set(i.materialId, (acceptedByMaterial.get(i.materialId) ?? 0) + i.acceptedQuantity);
    }));
    const currentPO = pos[poIdx];
    const poItems = currentPO.items.map(item => ({
      ...item,
      deliveredQuantity: Math.min(item.quantity, acceptedByMaterial.get(item.materialId) ?? 0),
    }));
    const poTotalsOrdered = currentPO.items.reduce((s, i) => s + i.quantity, 0);
    const poTotalsReceived = poItems.reduce((s, i) => s + i.deliveredQuantity, 0);
    const allAccepted = poTotalsReceived >= poTotalsOrdered;
    pos[poIdx] = {
      ...currentPO,
      items: poItems,
      status: (allAccepted ? 'DELIVERED' : 'PARTIALLY_DELIVERED') as PurchaseOrderStatus,
      actualDeliveryDate: allAccepted ? now.slice(0, 10) : currentPO.actualDeliveryDate,
      updatedAt: now,
    };
    savePOs(pos);

    const rejectedTotal = receiptItems.reduce((s, i) => s + i.rejectedQuantity, 0);
    const damagedTotal = receiptItems.reduce((s, i) => s + i.damagedQuantity, 0);
    await Promise.all([
      auditMockService.log({
        userId: actorId,
        action: 'UPDATE',
        module: 'Achats',
        resourceId: delivery.id,
        resourceType: 'Delivery',
        description: `Réception ${delivery.reference} – ${receiptItems.reduce((s, i) => s + i.deliveredQuantity, 0)} reçus / ${receiptItems.reduce((s, i) => s + i.acceptedQuantity, 0)} acceptés`,
        after: { status: updatedDelivery.status, rejectedTotal, damagedTotal },
        severity: rejectedTotal + damagedTotal > 0 ? 'warning' : 'info',
      }),
      notificationsMockService.push({
        title: `Livraison ${delivery.reference} réceptionnée`,
        message: `${fullyReceived ? 'Livraison complète' : 'Livraison partielle'} – ${receiptItems.reduce((s, i) => s + i.acceptedQuantity, 0)} unités acceptées en stock.${rejectedTotal + damagedTotal > 0 ? ` ${rejectedTotal} rejetées, ${damagedTotal} endommagées.` : ''}`,
        category: 'procurement',
        priority: 'medium',
        userId: actorId,
        link: '/procurement',
      }),
    ]);

    return updatedDelivery;
  },

  async inspectDelivery(id: string, inspectorId: string, items: Delivery['items']): Promise<Delivery> {
    await sleep(500);
    const actorId = currentUserId(inspectorId);
    const deliveries = getDeliveriesRaw();
    const idx = deliveries.findIndex(d => d.id === id);
    if (idx === -1) throw new Error('Livraison introuvable.');
    if (deliveries[idx].status === 'REJECTED') throw new Error('Livraison déjà rejetée.');

    const updated: DeliveryWithReceipts = {
      ...deliveries[idx],
      items,
      status: 'DELIVERED',
      inspectedById: actorId,
    };
    deliveries[idx] = updated;
    saveDeliveries(deliveries);

    const pos = getPOs();
    const poIdx = pos.findIndex(p => p.id === updated.purchaseOrderId);
    if (poIdx !== -1) {
      const po = pos[poIdx];
      const allDelivered = items.every(i => i.acceptedQuantity >= i.orderedQuantity);
      pos[poIdx] = {
        ...po,
        status: (allDelivered ? 'DELIVERED' : 'PARTIALLY_DELIVERED') as PurchaseOrderStatus,
        updatedAt: new Date().toISOString(),
      };
      savePOs(pos);
    }

    await Promise.all([
      auditMockService.log({
        userId: actorId,
        action: 'UPDATE',
        module: 'Achats',
        resourceId: updated.id,
        resourceType: 'Delivery',
        description: `Contrôle qualité livraison ${updated.reference}`,
        severity: 'info',
      }),
      notificationsMockService.push({
        title: `Contrôle qualité – ${updated.reference}`,
        message: 'Contrôle qualité enregistré.',
        category: 'procurement',
        priority: 'low',
        userId: actorId,
        link: '/procurement',
      }),
    ]);
    return updated;
  },

  resetToDefaults(): void {
    storageSet(PO_KEY, MOCK_PURCHASE_ORDERS);
    storageSet(DEL_KEY, MOCK_DELIVERIES);
  },
};
