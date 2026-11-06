import type { Supplier, PaginatedResult, PurchaseOrder, Delivery } from '@/types';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_PURCHASE_ORDERS } from '@/mocks/purchase-orders.mock';
import { MOCK_DELIVERIES } from '@/mocks/deliveries.mock';
import { storageGet, sleep, storageSet, generateId } from './storage.service';

const KEY = 'suppliers';
const PO_KEY = 'purchase_orders';
const DEL_KEY = 'deliveries';

function getSuppliers(): Supplier[] { return storageGet<Supplier[]>(KEY, MOCK_SUPPLIERS); }
function save(data: Supplier[]): void { storageSet(KEY, data); }
function getPOs(): PurchaseOrder[] { return storageGet<PurchaseOrder[]>(PO_KEY, MOCK_PURCHASE_ORDERS); }
function getDeliveries(): Delivery[] { return storageGet<Delivery[]>(DEL_KEY, MOCK_DELIVERIES); }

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

function computePerformance(supplier: Supplier): SupplierPerformance {
  const pos = getPOs().filter(p => p.supplierId === supplier.id && p.status !== 'CANCELLED');
  const del = getDeliveries().filter(d => d.supplierId === supplier.id);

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
  del.forEach(d => d.items.forEach(i => {
    accepted += i.acceptedQuantity;
    deliveredQty += i.deliveredQuantity;
  }));
  const conformityRate = deliveredQty > 0 ? Math.round((accepted / deliveredQty) * 100) : supplier.qualityScore;

  const completed = pos.filter(p => p.actualDeliveryDate);
  const onTime = completed.filter(p => daysBetween(p.actualDeliveryDate!, p.expectedDeliveryDate) <= 0).length;
  const onTimeRate = completed.length > 0 ? Math.round((onTime / completed.length) * 100) : 100;
  const avgDelayDays = completed.length > 0
    ? Math.round(completed.reduce((s, p) => s + Math.max(0, daysBetween(p.actualDeliveryDate!, p.expectedDeliveryDate)), 0) / completed.length)
    : 0;

  return {
    supplier,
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
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(): Promise<Supplier[]> {
    await sleep(200);
    return getSuppliers();
  },

  async getById(id: string): Promise<Supplier | null> {
    await sleep();
    return getSuppliers().find(s => s.id === id) ?? null;
  },

  async create(payload: Omit<Supplier, 'id' | 'createdAt'>): Promise<Supplier> {
    await sleep(500);
    const newSupplier: Supplier = { ...payload, id: generateId('sup'), createdAt: new Date().toISOString() };
    save([...getSuppliers(), newSupplier]);
    return newSupplier;
  },

  async update(id: string, updates: Partial<Supplier>): Promise<Supplier> {
    await sleep(400);
    const suppliers = getSuppliers();
    const idx = suppliers.findIndex(s => s.id === id);
    if (idx === -1) throw new Error('Fournisseur introuvable.');
    const updated: Supplier = { ...suppliers[idx], ...updates, id };
    suppliers[idx] = updated;
    save(suppliers);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    save(getSuppliers().filter(s => s.id !== id));
  },

  async toggleStatus(id: string): Promise<Supplier> {
    await sleep(300);
    const supplier = getSuppliers().find(s => s.id === id);
    if (!supplier) throw new Error('Fournisseur introuvable.');
    return this.update(id, { status: supplier.status === 'active' ? 'inactive' : 'active' });
  },

  async compare(ids: string[]): Promise<Supplier[]> {
    await sleep(300);
    return getSuppliers().filter(s => ids.includes(s.id));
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
    const rows = getSuppliers().filter(s => ids.includes(s.id)).map(computePerformance);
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
