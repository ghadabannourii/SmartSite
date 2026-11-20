import type { Supplier, PaginatedResult, PurchaseOrder, Delivery } from '@/types';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_PURCHASE_ORDERS } from '@/mocks/purchase-orders.mock';
import { MOCK_DELIVERIES } from '@/mocks/deliveries.mock';
import { storageGet, sleep, storageSet, generateId } from './storage.service';
import { currentUserId } from './current-user';
import { auditMockService } from './audit.mock-service';
import { notificationsMockService } from './notifications.mock-service';

const KEY = 'suppliers';
const PO_KEY = 'purchase_orders';
const DEL_KEY = 'deliveries';

/**
 * The shared Supplier type predates the suspended state. The mock layer keeps
 * the extra value persisted while exposing the canonical type to callers.
 */
export type SupplierWorkflowStatus = Supplier['status'] | 'suspended';
export type StoredSupplier = Omit<Supplier, 'status'> & { status: SupplierWorkflowStatus };

function isArray(value: unknown): boolean { return Array.isArray(value); }

function getSuppliers(): StoredSupplier[] { return storageGet<StoredSupplier[]>(KEY, MOCK_SUPPLIERS, isArray); }
function save(data: StoredSupplier[]): void { storageSet(KEY, data); }
function getPOs(): PurchaseOrder[] { return storageGet<PurchaseOrder[]>(PO_KEY, MOCK_PURCHASE_ORDERS, isArray); }
function getDeliveries(): Delivery[] { return storageGet<Delivery[]>(DEL_KEY, MOCK_DELIVERIES, isArray); }
function asSupplier(value: StoredSupplier): Supplier { return value as Supplier; }

export interface SupplierPerformance {
  supplier: Supplier;
  ordersCount: number;
  deliveredVolume: number;
  avgUnitPrice: number;
  conformityRate: number;
  onTimeRate: number;
  avgDelayDays: number;
}

export interface SupplierRecommendation {
  supplier: Supplier;
  score: number;
  costScore: number;
  delayScore: number;
  qualityScore: number;
  performance: SupplierPerformance;
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86_400_000);
}

/** Suspended and blacklisted suppliers are never eligible for new orders. */
export function isSupplierEligible(supplier: Pick<StoredSupplier, 'status'>): boolean {
  return supplier.status === 'active';
}

export function supplierBlockReason(supplier: Pick<StoredSupplier, 'status' | 'name'>): string | null {
  if (supplier.status === 'blacklisted') return `${supplier.name} est blacklisté.`;
  if (supplier.status === 'suspended') return `${supplier.name} est suspendu.`;
  if (supplier.status === 'inactive') return `${supplier.name} est inactif.`;
  return null;
}

function computePerformance(supplier: StoredSupplier): SupplierPerformance {
  const pos = getPOs().filter(p => p.supplierId === supplier.id && p.status !== 'CANCELLED' && p.status !== 'REJECTED');
  const deliveries = getDeliveries().filter(d => d.supplierId === supplier.id);

  let priceSum = 0;
  let qtySum = 0;
  let deliveredVolume = 0;
  pos.forEach(p => p.items.forEach(i => {
    priceSum += i.unitPrice * i.deliveredQuantity;
    qtySum += i.deliveredQuantity;
    deliveredVolume += i.deliveredQuantity;
  }));

  let accepted = 0;
  let deliveredQty = 0;
  deliveries.forEach(d => d.items.forEach(i => {
    accepted += i.acceptedQuantity;
    deliveredQty += i.deliveredQuantity;
  }));
  const conformityRate = deliveredQty > 0 ? Math.round((accepted / deliveredQty) * 100) : supplier.qualityScore;

  const datedOrders = pos.map(p => {
    const deliveryDate = deliveries
      .filter(d => d.purchaseOrderId === p.id && d.status === 'DELIVERED')
      .map(d => d.deliveryDate)
      .sort((a, b) => a.localeCompare(b))[0];
    const actual = p.actualDeliveryDate || deliveryDate;
    return actual ? { expected: p.expectedDeliveryDate, actual } : null;
  }).filter((value): value is { expected: string; actual: string } => value !== null);

  const onTime = datedOrders.filter(o => daysBetween(o.actual, o.expected) <= 0).length;
  const onTimeRate = datedOrders.length > 0 ? Math.round((onTime / datedOrders.length) * 100) : 100;
  const avgDelayDays = datedOrders.length > 0
    ? Math.round(datedOrders.reduce((s, o) => s + Math.max(0, daysBetween(o.actual, o.expected)), 0) / datedOrders.length)
    : 0;

  return {
    supplier: asSupplier(supplier),
    ordersCount: pos.length,
    deliveredVolume,
    avgUnitPrice: qtySum > 0 ? Math.round(priceSum / qtySum) : 0,
    conformityRate,
    onTimeRate,
    avgDelayDays,
  };
}

function normalizeLower(values: number[], value: number): number {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return 100;
  return Math.round(((max - value) / (max - min)) * 100);
}

async function applySupplierUpdate(
  id: string,
  updates: Partial<StoredSupplier>,
  actorId: string,
  reason?: string,
): Promise<StoredSupplier> {
  const suppliers = getSuppliers();
  const idx = suppliers.findIndex(s => s.id === id);
  if (idx === -1) throw new Error('Fournisseur introuvable.');
  const before = suppliers[idx];
  const updated: StoredSupplier = {
    ...before,
    ...updates,
    id,
    notes: reason ? `${before.notes ? `${before.notes} · ` : ''}${reason}` : before.notes,
  };
  suppliers[idx] = updated;
  save(suppliers);
  await auditMockService.log({
    userId: actorId,
    action: 'UPDATE',
    module: 'Fournisseurs',
    resourceId: updated.id,
    resourceType: 'Supplier',
    description: `Fournisseur ${updated.name}: ${before.status} → ${updated.status}${reason ? ` (${reason})` : ''}`,
    before: { status: before.status },
    after: { status: updated.status },
    severity: updated.status === 'blacklisted' || updated.status === 'suspended' ? 'warning' : 'info',
  });
  return updated;
}

export const suppliersMockService = {
  async list(params?: {
    page?: number; pageSize?: number; search?: string; category?: string; status?: string;
  }): Promise<PaginatedResult<Supplier>> {
    await sleep();
    let data = getSuppliers();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(s =>
        s.name.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q)
      );
    }
    if (params?.category) data = data.filter(s => s.categories.includes(params.category as Supplier['category']));
    if (params?.status) data = data.filter(s => s.status === params.status);
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return {
      data: data.slice((page - 1) * pageSize, page * pageSize).map(asSupplier),
      total, page, pageSize, totalPages: Math.ceil(total / pageSize),
    };
  },

  async getAll(): Promise<Supplier[]> {
    await sleep(200);
    return getSuppliers().map(asSupplier);
  },

  async getById(id: string): Promise<Supplier | null> {
    await sleep();
    const supplier = getSuppliers().find(s => s.id === id);
    return supplier ? asSupplier(supplier) : null;
  },

  async create(payload: Omit<Supplier, 'id' | 'createdAt'>): Promise<Supplier> {
    await sleep(500);
    const supplier: StoredSupplier = { ...payload, id: generateId('sup'), createdAt: new Date().toISOString() };
    save([...getSuppliers(), supplier]);
    await auditMockService.log({
      userId: currentUserId(),
      action: 'CREATE',
      module: 'Fournisseurs',
      resourceId: supplier.id,
      resourceType: 'Supplier',
      description: `Création fournisseur ${supplier.name}`,
      severity: 'info',
    });
    return asSupplier(supplier);
  },

  async update(id: string, updates: Partial<Supplier>): Promise<Supplier> {
    await sleep(400);
    const current = getSuppliers().find(s => s.id === id);
    if (!current) throw new Error('Fournisseur introuvable.');
    const nextStatus = updates.status as SupplierWorkflowStatus | undefined;
    if (nextStatus && nextStatus !== current.status) {
      const reason = supplierBlockReason(current);
      if (reason && nextStatus === 'active') {
        throw new Error(`${reason} Utilisez l'action explicite de réactivation.`);
      }
    }
    return asSupplier(await applySupplierUpdate(id, updates as Partial<StoredSupplier>, currentUserId()));
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    const supplier = getSuppliers().find(s => s.id === id);
    if (!supplier) throw new Error('Fournisseur introuvable.');
    save(getSuppliers().filter(s => s.id !== id));
    await auditMockService.log({
      userId: currentUserId(),
      action: 'DELETE',
      module: 'Fournisseurs',
      resourceId: supplier.id,
      resourceType: 'Supplier',
      description: `Suppression fournisseur ${supplier.name}`,
      severity: 'warning',
    });
  },

  /** Deliberately safe: suspended/blacklisted suppliers cannot be revived by a toggle. */
  async toggleStatus(id: string): Promise<Supplier> {
    await sleep(300);
    const supplier = getSuppliers().find(s => s.id === id);
    if (!supplier) throw new Error('Fournisseur introuvable.');
    const reason = supplierBlockReason(supplier);
    if (reason) throw new Error(`${reason} Réactivation impossible par bascule; utilisez l'action dédiée.`);
    const next: SupplierWorkflowStatus = supplier.status === 'active' ? 'inactive' : 'active';
    return asSupplier(await applySupplierUpdate(id, { status: next }, currentUserId()));
  },

  /** Explicit status change, including controlled reactivation of suspended suppliers. */
  async setStatus(id: string, status: SupplierWorkflowStatus, reason?: string): Promise<Supplier> {
    await sleep(350);
    const supplier = getSuppliers().find(s => s.id === id);
    if (!supplier) throw new Error('Fournisseur introuvable.');
    if (status === 'blacklisted' && !reason?.trim()) {
      throw new Error('Le motif de blacklistage est obligatoire.');
    }
    if (status === 'suspended' && !reason?.trim()) {
      throw new Error('Le motif de suspension est obligatoire.');
    }
    const updated = await applySupplierUpdate(id, { status }, currentUserId(), reason?.trim());
    await notificationsMockService.push({
      title: 'Statut fournisseur mis à jour',
      message: `${updated.name} est désormais ${status}.${reason ? ` Motif : ${reason}` : ''}`,
      category: 'procurement',
      priority: status === 'blacklisted' || status === 'suspended' ? 'high' : 'low',
      userId: currentUserId(),
      link: `/suppliers/${updated.id}`,
    });
    return asSupplier(updated);
  },

  suspend(id: string, reason: string): Promise<Supplier> {
    return this.setStatus(id, 'suspended', reason);
  },

  blacklist(id: string, reason: string): Promise<Supplier> {
    return this.setStatus(id, 'blacklisted', reason);
  },

  reactivate(id: string): Promise<Supplier> {
    return this.setStatus(id, 'active', 'Réactivation explicite');
  },

  async compare(ids: string[]): Promise<Supplier[]> {
    await sleep(300);
    return getSuppliers().filter(s => ids.includes(s.id)).map(asSupplier);
  },

  async performance(ids: string[]): Promise<SupplierPerformance[]> {
    await sleep(300);
    return getSuppliers().filter(s => ids.includes(s.id)).map(computePerformance);
  },

  async recommend(
    ids: string[],
    weights: { cost: number; delay: number; quality: number },
  ): Promise<SupplierRecommendation[]> {
    await sleep(400);
    const eligible = getSuppliers().filter(s => ids.includes(s.id) && isSupplierEligible(s));
    const rows = eligible.map(computePerformance);
    if (rows.length === 0) return [];

    const priced = rows.map(r => (r.avgUnitPrice > 0 ? r.avgUnitPrice : Math.max(...rows.map(x => x.avgUnitPrice))));
    const delays = rows.map(r => r.supplier.deliveryTime);
    const wSum = weights.cost + weights.delay + weights.quality || 1;

    const scored = rows.map((r, i) => {
      const costScore = normalizeLower(priced, priced[i]);
      const delayScore = normalizeLower(delays, delays[i]);
      const qualityScore = Math.round((r.supplier.qualityScore + r.conformityRate) / 2);
      const score = Math.round(
        (weights.cost * costScore + weights.delay * delayScore + weights.quality * qualityScore) / wSum,
      );
      return { supplier: r.supplier, score, costScore, delayScore, qualityScore, performance: r };
    });

    return scored.sort((a, b) => b.score - a.score);
  },

  resetToDefaults(): void { storageSet(KEY, MOCK_SUPPLIERS); },
};
