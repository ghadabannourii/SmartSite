// ============================================================
// SmartSite AI – NestJS suppliers adapter
// ============================================================
// Mirrors SuppliersController. Demo ids are never sent to the API and backend
// ObjectIds are kept opaque: no lookup into MOCK_SUPPLIERS happens here.
// The only import from the mock module is the pure status helper.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { supplierBlockReason } from '@/services/mock/suppliers.mock-service';
import type { SupplierPerformance, SupplierRecommendation } from '@/services/mock/suppliers.mock-service';
import type { PaginatedResult, Supplier, SupplierCategory } from '@/types';
import { toPaginated } from './pagination';

type SupplierStatus = Supplier['status'];

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const isOpaqueId = (value: string): boolean => OBJECT_ID.test(value);

const CATEGORIES: SupplierCategory[] = [
  'concrete', 'steel', 'electrical', 'plumbing',
  'equipment', 'finishing', 'chemicals', 'general',
];
const STATUSES: SupplierStatus[] = ['active', 'inactive', 'suspended', 'blacklisted'];

const SUPPLIER_FIELDS = [
  'name', 'contactPerson', 'email', 'phone', 'address', 'city', 'country',
  'taxId', 'category', 'categories', 'rating', 'reliabilityScore',
  'qualityScore', 'deliveryTime', 'paymentTerms', 'certifications',
  'status', 'notes', 'latitude', 'longitude',
] as const;

function pickSupplierFields(payload: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of SUPPLIER_FIELDS) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

function asNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

/** Maps a serialized Mongo supplier to the frontend shape, with safe defaults. */
export function mapApiSupplier(raw: Record<string, unknown>): Supplier {
  const category: SupplierCategory = CATEGORIES.includes(raw.category as SupplierCategory)
    ? (raw.category as SupplierCategory)
    : 'general';
  const categories = Array.isArray(raw.categories)
    ? raw.categories.map(String).filter((value): value is SupplierCategory =>
        CATEGORIES.includes(value as SupplierCategory))
    : [];
  const status: SupplierStatus = STATUSES.includes(raw.status as SupplierStatus)
    ? (raw.status as SupplierStatus)
    : 'active';

  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    contactPerson: String(raw.contactPerson ?? ''),
    email: String(raw.email ?? ''),
    phone: String(raw.phone ?? ''),
    address: String(raw.address ?? ''),
    city: String(raw.city ?? ''),
    country: String(raw.country ?? ''),
    taxId: String(raw.taxId ?? ''),
    category,
    categories: categories.length > 0 ? categories : [category],
    rating: asNumber(raw.rating),
    reliabilityScore: asNumber(raw.reliabilityScore),
    qualityScore: asNumber(raw.qualityScore),
    deliveryTime: asNumber(raw.deliveryTime),
    paymentTerms: String(raw.paymentTerms ?? ''),
    certifications: Array.isArray(raw.certifications) ? raw.certifications.map(String) : [],
    status,
    ...(typeof raw.notes === 'string' ? { notes: raw.notes } : {}),
    ...(typeof raw.latitude === 'number' ? { latitude: raw.latitude } : {}),
    ...(typeof raw.longitude === 'number' ? { longitude: raw.longitude } : {}),
    ...(typeof raw.distanceKm === 'number' ? { distanceKm: raw.distanceKm } : {}),
    createdAt: asDate(raw.createdAt) ?? new Date(0).toISOString(),
  };
}

function queryString(params?: {
  page?: number; pageSize?: number; search?: string; category?: string; status?: string;
}): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.search) query.set('search', params.search);
  if (params?.category && CATEGORIES.includes(params.category as SupplierCategory)) {
    query.set('category', params.category);
  }
  if (params?.status && STATUSES.includes(params.status as SupplierStatus)) {
    query.set('status', params.status);
  }
  const value = query.toString();
  return value ? `?${value}` : '';
}

function normalizeLower(values: number[], value: number): number {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return 100;
  return Math.round(((max - value) / (max - min)) * 100);
}

/** No purchase-order/delivery endpoint exists: expose only real supplier scores. */
function performanceFromSupplier(supplier: Supplier): SupplierPerformance {
  return {
    supplier,
    ordersCount: 0,
    deliveredVolume: 0,
    avgUnitPrice: 0,
    conformityRate: supplier.qualityScore,
    onTimeRate: supplier.reliabilityScore,
    avgDelayDays: 0,
  };
}

export const suppliersApiService = {
  async list(params?: {
    page?: number; pageSize?: number; search?: string; category?: string; status?: string;
  }): Promise<PaginatedResult<Supplier>> {
    const page = await apiRequest<{
      data: Array<Record<string, unknown>>;
      meta?: Record<string, unknown>;
    }>(`/suppliers${queryString(params)}`);
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapApiSupplier) };
  },

  async getAll(): Promise<Supplier[]> {
    const rows = await apiRequest<Array<Record<string, unknown>>>('/suppliers/all');
    return rows.map(mapApiSupplier);
  },

  async nearby(latitude: number, longitude: number, limit = 20): Promise<Supplier[]> {
    const query = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      limit: String(limit),
    });
    const rows = await apiRequest<Array<Record<string, unknown>>>(`/suppliers/nearby?${query}`);
    return rows.map(mapApiSupplier);
  },

  async getById(id: string): Promise<Supplier | null> {
    if (!isOpaqueId(id)) return null;
    try {
      return mapApiSupplier(await apiRequest<Record<string, unknown>>(`/suppliers/${id}`));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async create(payload: Omit<Supplier, 'id' | 'createdAt'>): Promise<Supplier> {
    const raw = await apiRequest<Record<string, unknown>>('/suppliers', {
      method: 'POST',
      body: pickSupplierFields(payload as unknown as Record<string, unknown>),
    });
    return mapApiSupplier(raw);
  },

  async update(id: string, updates: Partial<Supplier>): Promise<Supplier> {
    if (!isOpaqueId(id)) throw new Error('Identifiant fournisseur invalide pour l\'API.');
    const raw = await apiRequest<Record<string, unknown>>(`/suppliers/${id}`, {
      method: 'PATCH',
      body: pickSupplierFields(updates as Record<string, unknown>),
    });
    return mapApiSupplier(raw);
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant fournisseur invalide pour l\'API.');
    await apiRequest(`/suppliers/${id}`, { method: 'DELETE' });
  },

  /** Deliberately safe: blocked suppliers cannot be revived by a toggle. */
  async toggleStatus(id: string): Promise<Supplier> {
    const current = await this.getById(id);
    if (!current) throw new Error('Fournisseur introuvable.');
    const reason = supplierBlockReason(current);
    if (reason) throw new Error(`${reason} Réactivation impossible par bascule; utilisez l'action dédiée.`);
    return this.update(id, { status: current.status === 'active' ? 'inactive' : 'active' });
  },

  /** Explicit status change; reasons are appended to notes as in demo mode. */
  async setStatus(id: string, status: SupplierStatus, reason?: string): Promise<Supplier> {
    const trimmed = reason?.trim();
    if ((status === 'blacklisted' || status === 'suspended') && !trimmed) {
      throw new Error('Le motif est obligatoire pour cette action.');
    }
    const current = await this.getById(id);
    if (!current) throw new Error('Fournisseur introuvable.');
    const notes = trimmed
      ? `${current.notes ? `${current.notes} · ` : ''}${trimmed}`
      : undefined;
    return this.update(id, notes ? { status, notes } : { status });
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
    const suppliers = await this.getAll();
    return suppliers.filter(supplier => ids.includes(supplier.id));
  },

  /** Derived from real API supplier scores; no fake orders/deliveries. */
  async performance(ids: string[]): Promise<SupplierPerformance[]> {
    return (await this.compare(ids)).map(performanceFromSupplier);
  },

  /** Deterministic scoring from real API scores only (no order pricing exists). */
  async recommend(
    ids: string[],
    weights: { cost: number; delay: number; quality: number },
  ): Promise<SupplierRecommendation[]> {
    const eligible = (await this.compare(ids)).filter(supplier => supplier.status === 'active');
    const rows = eligible.map(performanceFromSupplier);
    if (rows.length === 0) return [];

    const delays = rows.map(row => row.supplier.deliveryTime);
    const weightSum = weights.cost + weights.delay + weights.quality || 1;
    return rows.map(row => {
      const costScore = 100; // No supplier order pricing is exposed by the API.
      const delayScore = normalizeLower(delays, row.supplier.deliveryTime);
      const qualityScore = Math.round((row.supplier.qualityScore + row.supplier.reliabilityScore) / 2);
      const score = Math.round(
        (weights.cost * costScore + weights.delay * delayScore + weights.quality * qualityScore) / weightSum,
      );
      return { supplier: row.supplier, score, costScore, delayScore, qualityScore, performance: row };
    }).sort((a, b) => b.score - a.score);
  },
};
