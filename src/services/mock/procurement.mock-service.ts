import type { PurchaseOrder, Delivery, PaginatedResult } from '@/types';
import { MOCK_PURCHASE_ORDERS } from '@/mocks/purchase-orders.mock';
import { MOCK_DELIVERIES } from '@/mocks/deliveries.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const PO_KEY = 'purchase_orders';
const DEL_KEY = 'deliveries';

function getPOs(): PurchaseOrder[] { return storageGet<PurchaseOrder[]>(PO_KEY, MOCK_PURCHASE_ORDERS); }
function savePOs(d: PurchaseOrder[]): void { storageSet(PO_KEY, d); }
function getDeliveries(): Delivery[] { return storageGet<Delivery[]>(DEL_KEY, MOCK_DELIVERIES); }
function saveDeliveries(d: Delivery[]): void { storageSet(DEL_KEY, d); }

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
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAllPOs(): Promise<PurchaseOrder[]> {
    await sleep(200);
    return getPOs().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async getPOById(id: string): Promise<PurchaseOrder | null> {
    await sleep();
    return getPOs().find(p => p.id === id) ?? null;
  },

  async createPO(payload: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>): Promise<PurchaseOrder> {
    await sleep(500);
    const pos = getPOs();
    const newPO: PurchaseOrder = {
      ...payload,
      id: generateId('po'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    savePOs([...pos, newPO]);
    return newPO;
  },

  async updatePO(id: string, updates: Partial<PurchaseOrder>): Promise<PurchaseOrder> {
    await sleep(400);
    const pos = getPOs();
    const idx = pos.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Bon de commande introuvable.');
    const updated: PurchaseOrder = { ...pos[idx], ...updates, id, updatedAt: new Date().toISOString() };
    pos[idx] = updated;
    savePOs(pos);
    return updated;
  },

  async approvePO(id: string, approverId: string): Promise<PurchaseOrder> {
    return this.updatePO(id, {
      status: 'APPROVED',
      approvedById: approverId,
      approvedAt: new Date().toISOString(),
    });
  },

  async cancelPO(id: string): Promise<PurchaseOrder> {
    return this.updatePO(id, { status: 'CANCELLED' });
  },

  async getPOStats(): Promise<{
    totalOrders: number;
    pendingApproval: number;
    totalValue: number;
    delivered: number;
  }> {
    await sleep(200);
    const pos = getPOs();
    return {
      totalOrders: pos.length,
      pendingApproval: pos.filter(p => p.status === 'PENDING_APPROVAL').length,
      totalValue: pos.filter(p => p.status !== 'CANCELLED').reduce((s, p) => s + p.totalAmount, 0),
      delivered: pos.filter(p => p.status === 'DELIVERED').length,
    };
  },

  // ── Deliveries ─────────────────────────────────────────────
  async listDeliveries(params?: {
    page?: number; pageSize?: number; poId?: string; status?: string;
  }): Promise<PaginatedResult<Delivery>> {
    await sleep();
    let data = getDeliveries();
    if (params?.poId) data = data.filter(d => d.purchaseOrderId === params.poId);
    if (params?.status) data = data.filter(d => d.status === params.status);
    data = data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getDeliveryById(id: string): Promise<Delivery | null> {
    await sleep();
    return getDeliveries().find(d => d.id === id) ?? null;
  },

  async createDelivery(payload: Omit<Delivery, 'id' | 'createdAt'>): Promise<Delivery> {
    await sleep(500);
    const deliveries = getDeliveries();
    const newDelivery: Delivery = {
      ...payload,
      id: generateId('del'),
      createdAt: new Date().toISOString(),
    };
    saveDeliveries([...deliveries, newDelivery]);
    return newDelivery;
  },

  async receiveDelivery(id: string, receivedById: string, items: Delivery['items'], notes?: string): Promise<Delivery> {
    await sleep(600);
    const deliveries = getDeliveries();
    const idx = deliveries.findIndex(d => d.id === id);
    if (idx === -1) throw new Error('Livraison introuvable.');

    const totalOrdered = items.reduce((s, i) => s + i.orderedQuantity, 0);
    const totalDelivered = items.reduce((s, i) => s + i.deliveredQuantity, 0);
    const isPartial = totalDelivered < totalOrdered;

    const updated: Delivery = {
      ...deliveries[idx],
      id,
      items,
      status: isPartial ? 'PARTIALLY_DELIVERED' : 'INSPECTION_PENDING',
      receivedById,
      notes,
      deliveryDate: new Date().toISOString().split('T')[0],
    };
    deliveries[idx] = updated;
    saveDeliveries(deliveries);
    return updated;
  },

  async inspectDelivery(id: string, inspectorId: string, items: Delivery['items']): Promise<Delivery> {
    await sleep(500);
    const deliveries = getDeliveries();
    const idx = deliveries.findIndex(d => d.id === id);
    if (idx === -1) throw new Error('Livraison introuvable.');

    const updated: Delivery = {
      ...deliveries[idx],
      id,
      items,
      status: 'DELIVERED',
      inspectedById: inspectorId,
    };
    deliveries[idx] = updated;
    saveDeliveries(deliveries);

    // Update PO status if needed
    const pos = getPOs();
    const poIdx = pos.findIndex(p => p.id === deliveries[idx].purchaseOrderId);
    if (poIdx !== -1) {
      const allDelivered = items.every(i => i.acceptedQuantity >= i.orderedQuantity);
      savePOs(pos.map((p, i) =>
        i === poIdx
          ? { ...p, status: allDelivered ? 'DELIVERED' : 'PARTIALLY_DELIVERED', updatedAt: new Date().toISOString() }
          : p
      ));
    }

    return updated;
  },

  resetToDefaults(): void {
    storageSet(PO_KEY, MOCK_PURCHASE_ORDERS);
    storageSet(DEL_KEY, MOCK_DELIVERIES);
  },
};
