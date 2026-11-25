// ============================================================
// SmartSite AI – NestJS purchase-order / delivery adapter
// ============================================================
// Real `/purchase-orders` and `/deliveries` endpoints only. Mongo ids stay
// opaque strings; no demo PO/delivery is ever used as a fallback. Request
// bodies are whitelisted to the backend DTOs, and server-owned fields
// (reference, totals, stock movements) are never sent by the client.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated, type ApiPage } from './pagination';
import type {
  Delivery,
  PaginatedResult,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
} from '@/types';
import type {
  DeliveryReceipt,
  DeliveryWithReceipts,
  PurchaseOrderHistoryEntry,
  PurchaseOrderUpdate,
  StoredPurchaseOrder,
} from '@/services/mock/procurement.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const isOpaqueId = (value: unknown): value is string =>
  typeof value === 'string' && OBJECT_ID.test(value);

const PO_STATUSES = new Set<PurchaseOrderStatus>([
  'DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SENT',
  'PARTIALLY_DELIVERED', 'DELIVERED', 'CLOSED', 'CANCELLED',
]);
const DELIVERY_STATUSES = new Set<Delivery['status']>([
  'SCHEDULED', 'IN_TRANSIT', 'INSPECTION_PENDING', 'PARTIALLY_DELIVERED', 'DELIVERED', 'REJECTED',
]);

type Raw = Record<string, unknown>;

type CreatePurchaseOrderPayload = Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'> & {
  status?: PurchaseOrderStatus;
};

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

function pick(payload: Raw, fields: readonly string[]): Raw {
  const body: Raw = {};
  for (const field of fields) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

function queryString(params: Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    query.set(key, String(value));
  }
  const encoded = query.toString();
  return encoded ? `?${encoded}` : '';
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function mapPOItem(raw: unknown): PurchaseOrderItem {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  const quantity = num(item.quantity);
  const unitPrice = num(item.unitPrice);
  return {
    materialId: str(item.materialId),
    quantity,
    unitPrice,
    totalPrice: num(item.totalPrice, quantity * unitPrice),
    deliveredQuantity: num(item.deliveredQuantity),
  };
}

function mapPOHistory(raw: unknown): PurchaseOrderHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: PurchaseOrderHistoryEntry[] = [];
  for (const value of raw) {
    const row = (value && typeof value === 'object' ? value : {}) as Raw;
    const status = str(row.status);
    if (!PO_STATUSES.has(status as PurchaseOrderStatus)) continue;
    const at = asDate(row.changedAt) ?? new Date(0).toISOString();
    if (entries.length > 0) {
      entries[entries.length - 1].to = status as PurchaseOrderStatus;
    }
    entries.push({
      to: status as PurchaseOrderStatus,
      at,
      userId: str(row.changedById, 'system'),
      ...(typeof row.note === 'string' && row.note ? { note: row.note } : {}),
    });
  }
  return entries;
}

export function mapApiPurchaseOrder(raw: Raw): StoredPurchaseOrder {
  const status = str(raw.status);
  const updatedAt = asDate(raw.updatedAt) ?? asDate(raw.createdAt) ?? new Date(0).toISOString();
  const createdAt = asDate(raw.createdAt) ?? updatedAt;
  const history = mapPOHistory(raw.statusHistory);
  return {
    id: str(raw.id),
    reference: str(raw.reference),
    supplierId: str(raw.supplierId),
    ...(isOpaqueId(raw.materialRequestId) ? { materialRequestId: str(raw.materialRequestId) } : {}),
    ...(isOpaqueId(raw.projectId) ? { projectId: str(raw.projectId) } : {}),
    status: PO_STATUSES.has(status as PurchaseOrderStatus)
      ? (status as PurchaseOrderStatus)
      : 'DRAFT',
    items: Array.isArray(raw.items) ? raw.items.map(mapPOItem) : [],
    subtotal: num(raw.subtotal),
    taxRate: num(raw.taxRate),
    taxAmount: num(raw.taxAmount),
    totalAmount: num(raw.totalAmount),
    expectedDeliveryDate: asDate(raw.expectedDeliveryDate) ?? createdAt,
    ...(asDate(raw.actualDeliveryDate) ? { actualDeliveryDate: asDate(raw.actualDeliveryDate) } : {}),
    ...(isOpaqueId(raw.approvedById) ? { approvedById: str(raw.approvedById) } : {}),
    ...(asDate(raw.approvedAt) ? { approvedAt: asDate(raw.approvedAt) } : {}),
    ...(typeof raw.notes === 'string' && raw.notes ? { notes: raw.notes } : {}),
    createdAt,
    updatedAt,
    history: history.length > 0
      ? history
      : [{ to: status as PurchaseOrderStatus, at: updatedAt, userId: 'system' }],
  } as StoredPurchaseOrder;
}

function mapDeliveryItem(raw: unknown): Delivery['items'][number] {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  return {
    materialId: str(item.materialId),
    orderedQuantity: num(item.orderedQuantity),
    deliveredQuantity: num(item.deliveredQuantity),
    acceptedQuantity: num(item.acceptedQuantity),
    rejectedQuantity: num(item.rejectedQuantity),
    damagedQuantity: num(item.damagedQuantity),
  };
}

export function mapApiDelivery(raw: Raw): DeliveryWithReceipts {
  const status = str(raw.status);
  return {
    id: str(raw.id),
    reference: str(raw.reference),
    purchaseOrderId: str(raw.purchaseOrderId),
    supplierId: str(raw.supplierId),
    warehouseId: str(raw.warehouseId),
    status: DELIVERY_STATUSES.has(status as Delivery['status'])
      ? (status as Delivery['status'])
      : 'SCHEDULED',
    items: Array.isArray(raw.items) ? raw.items.map(mapDeliveryItem) : [],
    deliveryDate: asDate(raw.deliveryDate) ?? new Date(0).toISOString(),
    ...(isOpaqueId(raw.receivedById) ? { receivedById: str(raw.receivedById) } : {}),
    ...(isOpaqueId(raw.inspectedById) ? { inspectedById: str(raw.inspectedById) } : {}),
    ...(typeof raw.notes === 'string' && raw.notes ? { notes: raw.notes } : {}),
    createdAt: asDate(raw.createdAt) ?? new Date(0).toISOString(),
    // Receipts are not exposed by the NestJS API; never invent local rows.
    receipts: [] as DeliveryReceipt[],
  };
}

function mapPOs(page: ApiPage<Raw> | Raw[] | null | undefined): PaginatedResult<StoredPurchaseOrder> {
  const paginated = toPaginated(page);
  return { ...paginated, data: paginated.data.map(mapApiPurchaseOrder) };
}

function mapDeliveries(page: ApiPage<Raw> | Raw[] | null | undefined): PaginatedResult<DeliveryWithReceipts> {
  const paginated = toPaginated(page);
  return { ...paginated, data: paginated.data.map(mapApiDelivery) };
}

function emptyPage<T>(page = 1, pageSize = 10): PaginatedResult<T> {
  return { data: [], total: 0, page, pageSize, totalPages: 0 };
}

/** Write payload: the backend DTO computes totals and rejects derived fields. */
function poItems(
  items: unknown,
): Array<{ materialId: string; quantity: number; unitPrice?: number }> | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  const mapped = items.map((value) => {
    const item = (value && typeof value === 'object' ? value : {}) as Raw;
    const materialId = str(item.materialId);
    if (!isOpaqueId(materialId)) return null;
    const quantity = num(item.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return null;
    const unitPrice = num(item.unitPrice);
    return Number.isFinite(unitPrice) && unitPrice >= 0
      ? { materialId, quantity, unitPrice }
      : { materialId, quantity };
  });
  return mapped.some((item) => item === null) ? null : mapped as Array<{
    materialId: string; quantity: number; unitPrice?: number;
  }>;
}

function actionBody(note?: string): Raw {
  return note ? { note } : {};
}

export const procurementApiService = {
  async listPOs(params?: {
    page?: number; pageSize?: number; search?: string; status?: string; supplierId?: string;
  }): Promise<PaginatedResult<PurchaseOrder>> {
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    if (params?.status && !PO_STATUSES.has(params.status as PurchaseOrderStatus)) {
      return emptyPage(page, pageSize);
    }
    if (params?.supplierId && !isOpaqueId(params.supplierId)) {
      return emptyPage(page, pageSize);
    }
    const response = await apiRequest<ApiPage<Raw>>(`/purchase-orders${queryString({
      page,
      pageSize,
      search: params?.search,
      status: params?.status,
      supplierId: params?.supplierId,
    })}`);
    return mapPOs(response) as PaginatedResult<PurchaseOrder>;
  },

  async getAllPOs(): Promise<PurchaseOrder[]> {
    const first = await apiRequest<ApiPage<Raw>>('/purchase-orders?page=1&pageSize=100');
    const rows = [...(Array.isArray(first?.data) ? first.data : [])];
    const totalPages = Number(first?.meta?.totalPages ?? 1) || 1;
    for (let page = 2; page <= totalPages; page += 1) {
      const next = await apiRequest<ApiPage<Raw>>(`/purchase-orders?page=${page}&pageSize=100`);
      rows.push(...(Array.isArray(next?.data) ? next.data : []));
    }
    return rows.map(mapApiPurchaseOrder);
  },

  async getPOById(id: string): Promise<PurchaseOrder | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Raw | null>(`/purchase-orders/${encodeURIComponent(id)}`);
      return raw ? (mapApiPurchaseOrder(raw) as PurchaseOrder) : null;
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  async createPO(payload: CreatePurchaseOrderPayload): Promise<PurchaseOrder> {
    const items = poItems(payload.items);
    if (!items) throw new Error('Ajoutez au moins une ligne de commande.');
    if (!isOpaqueId(payload.supplierId)) throw new Error('Fournisseur invalide.');
    const expectedDeliveryDate = asDate(payload.expectedDeliveryDate);
    if (!expectedDeliveryDate) throw new Error('La date de livraison prévue est invalide.');

    const body = pick(payload as Raw, ['supplierId', 'taxRate', 'expectedDeliveryDate', 'notes']);
    if (isOpaqueId(payload.materialRequestId)) body.materialRequestId = payload.materialRequestId;
    if (isOpaqueId(payload.projectId)) body.projectId = payload.projectId;
    body.items = items;

    let created = await apiRequest<Raw>('/purchase-orders', { method: 'POST', body });
    if (payload.status === 'PENDING_APPROVAL') {
      created = await apiRequest<Raw>(
        `/purchase-orders/${encodeURIComponent(str(created.id))}/submit`,
        { method: 'POST', body: {} },
      );
    }
    return mapApiPurchaseOrder(created) as PurchaseOrder;
  },

  async updatePO(
    id: string,
    updates: PurchaseOrderUpdate,
    options: { actorId?: string; note?: string } = {},
  ): Promise<PurchaseOrder> {
    if (!isOpaqueId(id)) throw new Error('Bon de commande introuvable.');
    const current = await this.getPOById(id);
    if (!current) throw new Error('Bon de commande introuvable.');
    const encoded = encodeURIComponent(id);

    if (updates.status && updates.status !== current.status) {
      const status = updates.status;
      if (!PO_STATUSES.has(status)) throw new Error(`Statut ${status} invalide.`);
      return apiRequest<Raw>(`/purchase-orders/${encoded}/transition`, {
        method: 'PATCH',
        body: { status, ...actionBody(options.note) },
      }).then((raw) => mapApiPurchaseOrder(raw) as PurchaseOrder);
    }

    const body = pick(updates as Raw, ['supplierId', 'taxRate', 'expectedDeliveryDate', 'notes']);
    for (const key of ['materialRequestId', 'projectId'] as const) {
      const value = updates[key];
      if (value !== undefined && !isOpaqueId(value)) throw new Error(`${key} invalide.`);
      if (isOpaqueId(value)) body[key] = value;
    }
    if (updates.items !== undefined) {
      const items = poItems(updates.items);
      if (!items) throw new Error('Ajoutez au moins une ligne de commande.');
      body.items = items;
    }
    if (Object.keys(body).length === 0) return current;
    const raw = await apiRequest<Raw>(`/purchase-orders/${encoded}`, { method: 'PATCH', body });
    return mapApiPurchaseOrder(raw) as PurchaseOrder;
  },

  async submitPO(id: string): Promise<PurchaseOrder> {
    return this.actionPO(id, 'submit');
  },

  async approvePO(id: string, _approverId: string): Promise<PurchaseOrder> {
    // The backend derives the approver from the authenticated user.
    return this.actionPO(id, 'approve');
  },

  async rejectPO(id: string, reason: string, _actorId?: string): Promise<PurchaseOrder> {
    return this.actionPO(id, 'reject', reason);
  },

  async sendPO(id: string, _actorId?: string): Promise<PurchaseOrder> {
    return this.actionPO(id, 'send');
  },

  async cancelPO(id: string, _actorId?: string): Promise<PurchaseOrder> {
    return this.actionPO(id, 'cancel');
  },

  async closePO(id: string, _actorId?: string): Promise<PurchaseOrder> {
    return this.actionPO(id, 'close');
  },

  async actionPO(id: string, action: string, note?: string): Promise<PurchaseOrder> {
    if (!isOpaqueId(id)) throw new Error('Bon de commande introuvable.');
    const raw = await apiRequest<Raw>(`/purchase-orders/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      body: actionBody(note),
    });
    return mapApiPurchaseOrder(raw) as PurchaseOrder;
  },

  async getPOStats(): Promise<{
    totalOrders: number;
    pendingApproval: number;
    totalValue: number;
    delivered: number;
    partiallyDelivered: number;
  }> {
    const raw = await apiRequest<Raw>('/purchase-orders/stats');
    const byStatus = (raw?.byStatus && typeof raw.byStatus === 'object' ? raw.byStatus : {}) as Record<string, unknown>;
    const count = (status: string) => num(byStatus[status]);
    return {
      totalOrders: num(raw?.total),
      pendingApproval: count('PENDING_APPROVAL'),
      totalValue: num(raw?.totalAmount),
      delivered: count('DELIVERED') + count('CLOSED'),
      partiallyDelivered: count('PARTIALLY_DELIVERED'),
    };
  },

  async listDeliveries(params?: {
    page?: number; pageSize?: number; poId?: string; status?: string;
  }): Promise<PaginatedResult<Delivery>> {
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    if (params?.status && !DELIVERY_STATUSES.has(params.status as Delivery['status'])) {
      return emptyPage(page, pageSize);
    }
    if (params?.poId && !isOpaqueId(params.poId)) return emptyPage(page, pageSize);
    const response = await apiRequest<ApiPage<Raw>>(`/deliveries${queryString({
      page,
      pageSize,
      status: params?.status,
      purchaseOrderId: params?.poId,
    })}`);
    return mapDeliveries(response) as PaginatedResult<Delivery>;
  },

  async getDeliveryById(id: string): Promise<Delivery | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Raw | null>(`/deliveries/${encodeURIComponent(id)}`);
      return raw ? mapApiDelivery(raw) : null;
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  async createDelivery(payload: Omit<Delivery, 'id' | 'createdAt'>): Promise<Delivery> {
    if (!isOpaqueId(payload.purchaseOrderId)) throw new Error('Bon de commande invalide.');
    if (!isOpaqueId(payload.warehouseId)) throw new Error('Entrepôt invalide.');
    const deliveryDate = asDate(payload.deliveryDate);
    if (!deliveryDate) throw new Error('La date de livraison est invalide.');
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new Error('Ajoutez au moins une ligne de livraison.');
    }
    const body = pick(payload as Raw, ['purchaseOrderId', 'warehouseId', 'notes']);
    body.deliveryDate = deliveryDate;
    body.items = payload.items.map((item) => ({
      materialId: item.materialId,
      deliveredQuantity: num(item.deliveredQuantity, num(item.orderedQuantity)),
    }));
    const raw = await apiRequest<Raw>('/deliveries', { method: 'POST', body });
    return mapApiDelivery(raw);
  },

  async receiveDelivery(
    id: string,
    _receivedById: string,
    items: Delivery['items'],
    notes?: string,
  ): Promise<Delivery> {
    if (!isOpaqueId(id)) throw new Error('Livraison introuvable.');
    if (!Array.isArray(items) || items.length === 0) throw new Error('Aucune quantité à réceptionner.');
    // The backend accepts /receive only from INSPECTION_PENDING. Reach that
    // state through the real dispatch/inspect endpoints instead of showing a
    // misleading 409, and reject terminal deliveries client-side.
    const current = await this.getDeliveryById(id);
    if (!current) throw new Error('Livraison introuvable.');
    if (['DELIVERED', 'PARTIALLY_DELIVERED', 'REJECTED'].includes(current.status)) {
      throw new Error('Cette livraison est déjà réceptionnée ou clôturée.');
    }
    const encodedId = encodeURIComponent(id);
    if (current.status === 'SCHEDULED') {
      await apiRequest<Raw>(`/deliveries/${encodedId}/dispatch`, { method: 'POST', body: {} });
    }
    if (current.status === 'SCHEDULED' || current.status === 'IN_TRANSIT') {
      await apiRequest<Raw>(`/deliveries/${encodedId}/inspect`, { method: 'POST', body: {} });
    }
    const body = {
      items: items.map((item) => ({
        materialId: item.materialId,
        acceptedQuantity: num(item.acceptedQuantity),
        ...(item.rejectedQuantity ? { rejectedQuantity: item.rejectedQuantity } : {}),
        ...(item.damagedQuantity ? { damagedQuantity: item.damagedQuantity } : {}),
      })),
      // ReceiveDeliveryDto uses `notes` (plural); action routes use `note`.
      ...(notes ? { notes } : {}),
    };
    const raw = await apiRequest<Raw>(`/deliveries/${encodedId}/receive`, {
      method: 'POST',
      body,
    });
    return mapApiDelivery(raw);
  },

  async inspectDelivery(
    id: string,
    _inspectorId: string,
    _items: Delivery['items'],
  ): Promise<Delivery> {
    if (!isOpaqueId(id)) throw new Error('Livraison introuvable.');
    const raw = await apiRequest<Raw>(`/deliveries/${encodeURIComponent(id)}/inspect`, {
      method: 'POST',
      body: {},
    });
    return mapApiDelivery(raw);
  },

  resetToDefaults(): void {
    // No localStorage mutations in API mode.
  },
};
