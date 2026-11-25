// ============================================================
// SmartSite AI – NestJS materials / stock adapter
// ============================================================
// Only real Materials, StockMovements, MaterialRequests, Warehouses and
// Reports endpoints are called. Mongo ids are opaque strings and are never
// looked up in the u1/m1/... demo directories. Request bodies are whitelisted
// to the backend DTOs; fields owned by the server (stock balances, totals)
// are never sent.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated } from './pagination';
import type {
  Material,
  MaterialRequest,
  MaterialRequestStatus,
  PaginatedResult,
  StockMovement,
  Warehouse,
} from '@/types';
import type {
  RequestHistoryEntry,
  StockAlert,
} from '@/services/mock/materials.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const isOpaqueId = (value: unknown): value is string =>
  typeof value === 'string' && OBJECT_ID.test(value);

const MATERIAL_FIELDS = [
  'code', 'name', 'description', 'category', 'unit', 'unitPrice', 'currentStock',
  'minimumStock', 'maximumStock', 'supplierId', 'warehouseId', 'specifications',
  'expirationDate',
] as const;

const MOVEMENT_TYPES = new Set([
  'IN', 'OUT', 'TRANSFER', 'RETURN', 'DAMAGE', 'ADJUSTMENT', 'RESERVE', 'RELEASE',
]);
const REQUEST_STATUSES = new Set<MaterialRequestStatus>([
  'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'PROCUREMENT', 'PURCHASE_ORDER',
  'DELIVERY', 'QUALITY_INSPECTION', 'STOCK_UPDATE', 'ALLOCATED', 'CONSUMED',
  'CLOSED', 'CANCELLED',
]);

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(value: unknown, fallback = ''): string {
  return value == null ? fallback : String(value);
}

function pick(payload: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

export function mapApiMaterial(raw: Record<string, unknown>): Material {
  return {
    id: str(raw.id),
    code: str(raw.code ?? raw.reference),
    name: str(raw.name),
    description: str(raw.description),
    category: (raw.category as Material['category']) ?? 'equipment',
    unit: (raw.unit as Material['unit']) ?? 'unit',
    unitPrice: num(raw.unitPrice),
    currentStock: num(raw.currentStock),
    reservedStock: num(raw.reservedStock),
    minimumStock: num(raw.minimumStock),
    maximumStock: num(raw.maximumStock),
    supplierId: str(raw.supplierId),
    warehouseId: str(raw.warehouseId),
    ...(raw.specifications != null ? { specifications: str(raw.specifications) } : {}),
    ...(asDate(raw.expirationDate) ? { expirationDate: asDate(raw.expirationDate) } : {}),
    createdAt: asDate(raw.createdAt) ?? new Date(0).toISOString(),
    updatedAt: asDate(raw.updatedAt) ?? asDate(raw.createdAt) ?? new Date(0).toISOString(),
  };
}

function mapApiMovement(raw: Record<string, unknown>): StockMovement {
  const movementType = str(raw.movementType);
  return {
    id: str(raw.id),
    materialId: str(raw.materialId),
    movementType: (MOVEMENT_TYPES.has(movementType) ? movementType : 'ADJUSTMENT') as StockMovement['movementType'],
    quantity: num(raw.quantity),
    previousStock: num(raw.previousStock),
    newStock: num(raw.newStock),
    warehouseId: str(raw.warehouseId),
    ...(isOpaqueId(raw.destinationWarehouseId) ? { destinationWarehouseId: str(raw.destinationWarehouseId) } : {}),
    ...(isOpaqueId(raw.projectId) ? { projectId: str(raw.projectId) } : {}),
    ...(isOpaqueId(raw.taskId) ? { taskId: str(raw.taskId) } : {}),
    userId: str(raw.userId ?? raw.createdBy),
    reason: str(raw.reason),
    ...(raw.reference != null ? { reference: str(raw.reference) } : {}),
    createdAt: asDate(raw.createdAt) ?? new Date(0).toISOString(),
  };
}

function mapRequestHistory(raw: unknown, fallbackStatus: MaterialRequestStatus, fallbackAt: string, fallbackUser: string): RequestHistoryEntry[] {
  if (!Array.isArray(raw)) {
    return [{ status: fallbackStatus, at: fallbackAt, userId: fallbackUser }];
  }
  const rows = raw
    .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
    .map((entry) => ({
      status: REQUEST_STATUSES.has(entry.status as MaterialRequestStatus)
        ? (entry.status as MaterialRequestStatus)
        : fallbackStatus,
      at: asDate(entry.changedAt ?? entry.at) ?? fallbackAt,
      userId: str(entry.changedById ?? entry.userId, fallbackUser),
      ...(entry.note != null ? { note: str(entry.note) } : {}),
    }));
  return rows.length > 0 ? rows : [{ status: fallbackStatus, at: fallbackAt, userId: fallbackUser }];
}

export function mapApiRequest(raw: Record<string, unknown>): MaterialRequest & { history?: RequestHistoryEntry[] } {
  const status = REQUEST_STATUSES.has(raw.status as MaterialRequestStatus)
    ? (raw.status as MaterialRequestStatus)
    : 'DRAFT';
  const createdAt = asDate(raw.createdAt) ?? new Date(0).toISOString();
  const updatedAt = asDate(raw.updatedAt) ?? createdAt;
  return {
    id: str(raw.id),
    reference: str(raw.reference),
    projectId: str(raw.projectId),
    requestedById: str(raw.requestedById ?? raw.createdBy),
    status,
    items: Array.isArray(raw.items)
      ? raw.items.map((item) => {
        const row = (item ?? {}) as Record<string, unknown>;
        return {
          materialId: str(row.materialId),
          quantity: num(row.quantity),
          ...(row.notes != null ? { notes: str(row.notes) } : {}),
        };
      })
      : [],
    requiredDate: asDate(raw.requiredDate) ?? createdAt,
    justification: str(raw.justification),
    ...(isOpaqueId(raw.approvedById) ? { approvedById: str(raw.approvedById) } : {}),
    ...(asDate(raw.approvedAt) ? { approvedAt: asDate(raw.approvedAt) } : {}),
    ...(raw.rejectionReason != null ? { rejectionReason: str(raw.rejectionReason) } : {}),
    ...(isOpaqueId(raw.purchaseOrderId) ? { purchaseOrderId: str(raw.purchaseOrderId) } : {}),
    createdAt,
    updatedAt,
    history: mapRequestHistory(
      raw.statusHistory,
      status,
      updatedAt,
      str(raw.approvedById ?? raw.requestedById ?? raw.createdBy),
    ),
  };
}

type MaterialListParams = {
  page?: number; pageSize?: number; search?: string; category?: string;
  warehouseId?: string; lowStock?: boolean;
};
type RequestListParams = {
  page?: number; pageSize?: number; projectId?: string; status?: string;
};
type CreateMaterialPayload = Omit<Material, 'id' | 'createdAt' | 'updatedAt'>;

function materialQuery(params?: MaterialListParams): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.search) query.set('search', params.search);
  if (params?.category) query.set('category', params.category);
  if (isOpaqueId(params?.warehouseId)) query.set('warehouseId', String(params?.warehouseId));
  if (params?.lowStock) query.set('lowStock', 'true');
  const value = query.toString();
  return value ? `?${value}` : '';
}

function requestQuery(params?: RequestListParams): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (isOpaqueId(params?.projectId)) query.set('projectId', String(params?.projectId));
  if (params?.status) query.set('status', params.status);
  const value = query.toString();
  return value ? `?${value}` : '';
}

/** Alerts are derived from real low-stock rows; the API has no alert entity. */
function toAlert(material: Material, warehouses: Warehouse[]): StockAlert | null {
  const available = Math.max(0, material.currentStock - material.reservedStock);
  const warehouse = warehouses.find((w) => w.id === material.warehouseId);
  const common = {
    materialId: material.id,
    materialName: material.name,
    warehouseId: material.warehouseId || undefined,
    projectId: warehouse?.projectId,
  };
  if (available <= 0) {
    return {
      ...common,
      id: `${material.id}|OUT_OF_STOCK`,
      type: 'OUT_OF_STOCK',
      severity: 'critical',
      message: `Rupture de ${material.name} (0 ${material.unit} disponible).`,
      createdAt: material.updatedAt,
    };
  }
  if (material.minimumStock > 0 && available <= material.minimumStock * 1.2) {
    return {
      ...common,
      id: `${material.id}|LOW_STOCK`,
      type: 'LOW_STOCK',
      severity: available <= material.minimumStock ? 'critical' : 'warning',
      message: `Stock faible pour ${material.name} : ${available} ${material.unit} disponibles (seuil ${material.minimumStock}).`,
      createdAt: material.updatedAt,
    };
  }
  if (material.maximumStock > 0 && available > material.maximumStock) {
    return {
      ...common,
      id: `${material.id}|OVER_MAX`,
      type: 'OVER_MAX',
      severity: 'warning',
      message: `Sur-stock pour ${material.name} : ${available} ${material.unit} disponibles (max ${material.maximumStock}).`,
      createdAt: material.updatedAt,
    };
  }
  return null;
}

async function requestAction(id: string, action: string, body: Record<string, unknown> = {}) {
  if (!isOpaqueId(id)) throw new ApiError({ status: 400, code: 'INVALID_ID', message: 'Identifiant matériau invalide.' });
  return apiRequest<Record<string, unknown>>(`/material-requests/${id}/${action}`, { method: 'POST', body });
}

export const materialsApiService = {
  async list(params?: MaterialListParams): Promise<PaginatedResult<Material>> {
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/materials${materialQuery(params)}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapApiMaterial) };
  },

  async getAll(): Promise<Material[]> {
    const rows = await apiRequest<Array<Record<string, unknown>>>('/materials/all');
    return rows.map(mapApiMaterial);
  },

  async getById(id: string): Promise<Material | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Record<string, unknown>>(`/materials/${id}`);
      return mapApiMaterial(raw);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async create(payload: CreateMaterialPayload): Promise<Material> {
    const body = pick(payload as Record<string, unknown>, MATERIAL_FIELDS);
    return mapApiMaterial(await apiRequest<Record<string, unknown>>('/materials', { method: 'POST', body }));
  },

  async update(id: string, updates: Partial<Material>): Promise<Material> {
    if (!isOpaqueId(id)) throw new ApiError({ status: 400, code: 'INVALID_ID', message: 'Identifiant matériau invalide.' });
    const body = pick(updates as Record<string, unknown>, MATERIAL_FIELDS);
    return mapApiMaterial(await apiRequest<Record<string, unknown>>(`/materials/${id}`, { method: 'PATCH', body }));
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new ApiError({ status: 400, code: 'INVALID_ID', message: 'Identifiant matériau invalide.' });
    await apiRequest(`/materials/${id}`, { method: 'DELETE' });
  },

  async getInventoryStats(): Promise<{
    totalItems: number; totalValue: number; availableValue: number;
    lowStockCount: number; criticalCount: number; outOfStockCount: number;
  }> {
    const [apiStats, materials] = await Promise.all([
      apiRequest<Record<string, unknown>>('/materials/stats'),
      this.getAll(),
    ]);
    return {
      totalItems: num(apiStats.totalItems),
      totalValue: num(apiStats.totalValue),
      availableValue: materials.reduce(
        (sum, material) => sum + Math.max(0, material.currentStock - material.reservedStock) * material.unitPrice,
        0,
      ),
      lowStockCount: num(apiStats.lowStockCount),
      criticalCount: num(apiStats.criticalCount),
      outOfStockCount: num(apiStats.outOfStockCount),
    };
  },

  async listAlerts(includeResolved = false): Promise<StockAlert[]> {
    void includeResolved; // The API has no resolved-alert store.
    const [lowStock, warehouses] = await Promise.all([
      apiRequest<Array<Record<string, unknown>>>('/materials/low-stock'),
      apiRequest<Array<Record<string, unknown>>>('/warehouses/all').catch(() => [] as Array<Record<string, unknown>>),
    ]);
    return lowStock
      .map(mapApiMaterial)
      .map((material) => toAlert(material, warehouses.map((raw) => this.mapWarehouse(raw))))
      .filter((alert): alert is StockAlert => !!alert)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  mapWarehouse(raw: Record<string, unknown>): Warehouse {
    return {
      id: str(raw.id),
      name: str(raw.name),
      location: str(raw.location),
      address: str(raw.address),
      ...(typeof raw.latitude === 'number' ? { latitude: raw.latitude } : {}),
      ...(typeof raw.longitude === 'number' ? { longitude: raw.longitude } : {}),
      capacity: num(raw.capacity),
      currentUsage: num(raw.currentUsage ?? raw.usage),
      ...(isOpaqueId(raw.projectId) ? { projectId: str(raw.projectId) } : {}),
      ...(isOpaqueId(raw.managerId) ? { managerId: str(raw.managerId) } : {}),
      status: (raw.status as Warehouse['status']) ?? 'active',
      createdAt: asDate(raw.createdAt) ?? new Date(0).toISOString(),
    };
  },

  async recordMovement(movement: Omit<StockMovement, 'id' | 'createdAt'>): Promise<StockMovement> {
    const body = pick(movement as unknown as Record<string, unknown>, [
      'materialId', 'warehouseId', 'movementType', 'quantity', 'destinationWarehouseId',
      'projectId', 'taskId', 'materialRequestId', 'purchaseOrderId', 'deliveryId',
      'reason', 'reference', 'idempotencyKey',
    ]);
    return mapApiMovement(await apiRequest<Record<string, unknown>>('/stock-movements', { method: 'POST', body }));
  },

  async getMovements(materialId?: string, projectId?: string): Promise<StockMovement[]> {
    const query = new URLSearchParams();
    if (isOpaqueId(materialId)) query.set('materialId', String(materialId));
    if (isOpaqueId(projectId)) query.set('projectId', String(projectId));
    query.set('pageSize', '100');
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/stock-movements?${query.toString()}`,
    );
    return toPaginated(page, 100).data.map(mapApiMovement);
  },

  async listRequests(params?: RequestListParams): Promise<PaginatedResult<MaterialRequest>> {
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/material-requests${requestQuery(params)}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapApiRequest) };
  },

  async getRequestById(id: string): Promise<MaterialRequest | null> {
    if (!isOpaqueId(id)) return null;
    try {
      return mapApiRequest(await apiRequest<Record<string, unknown>>(`/material-requests/${id}`));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async createRequest(payload: Omit<MaterialRequest, 'id' | 'createdAt' | 'updatedAt'>): Promise<MaterialRequest> {
    const body = pick(payload as unknown as Record<string, unknown>, ['projectId', 'items', 'requiredDate', 'justification']);
    return mapApiRequest(await apiRequest<Record<string, unknown>>('/material-requests', { method: 'POST', body }));
  },

  async updateRequest(id: string, updates: Partial<MaterialRequest>): Promise<MaterialRequest> {
    if (!isOpaqueId(id)) throw new ApiError({ status: 400, code: 'INVALID_ID', message: 'Identifiant de demande invalide.' });
    if (updates.status) {
      return this.transitionRequest(id, updates.status, {
        note: updates.rejectionReason,
      });
    }
    const body = pick(updates as unknown as Record<string, unknown>, ['projectId', 'items', 'requiredDate', 'justification']);
    return mapApiRequest(await apiRequest<Record<string, unknown>>(`/material-requests/${id}`, { method: 'PATCH', body }));
  },

  async transitionRequest(
    id: string,
    status: MaterialRequestStatus,
    options: { actorId?: string; note?: string; purchaseOrderId?: string } = {},
  ): Promise<MaterialRequest> {
    void options.actorId; // The actor comes from the JWT in API mode.
    void options.purchaseOrderId; // No backend route links a request to a PO on transition.
    if (!isOpaqueId(id)) throw new ApiError({ status: 400, code: 'INVALID_ID', message: 'Identifiant de demande invalide.' });
    const note = options.note?.trim();
    if (status === 'SUBMITTED') {
      return mapApiRequest(await requestAction(id, 'submit', note ? { note } : {}));
    }
    if (status === 'APPROVED') {
      return mapApiRequest(await requestAction(id, 'approve', note ? { note } : {}));
    }
    if (status === 'REJECTED') {
      return mapApiRequest(await requestAction(id, 'reject', {
        ...(note ? { note } : {}),
        rejectionReason: note || 'Rejet sans motif précisé',
      }));
    }
    if (status === 'CANCELLED') {
      return mapApiRequest(await requestAction(id, 'cancel', note ? { reason: note } : {}));
    }
    return mapApiRequest(await apiRequest<Record<string, unknown>>(`/material-requests/${id}/transition`, {
      method: 'PATCH',
      body: { status, ...(note ? { note } : {}) },
    }));
  },

  async approveRequest(id: string, approverId: string): Promise<MaterialRequest> {
    void approverId;
    return this.transitionRequest(id, 'APPROVED');
  },

  async rejectRequest(id: string, approverId: string, reason: string): Promise<MaterialRequest> {
    void approverId;
    if (!reason?.trim()) throw new Error('Le motif du rejet est obligatoire.');
    return this.transitionRequest(id, 'REJECTED', { note: reason.trim() });
  },

  async cancelRequest(id: string, reason?: string): Promise<MaterialRequest> {
    return this.transitionRequest(id, 'CANCELLED', { note: reason });
  },

  async listWarehouses(): Promise<Warehouse[]> {
    const rows = await apiRequest<Array<Record<string, unknown>>>('/warehouses/all');
    return rows.map((row) => this.mapWarehouse(row));
  },
};
