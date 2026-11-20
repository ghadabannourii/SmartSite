import type {
  Material, StockMovement, MaterialRequest, MaterialRequestStatus, PaginatedResult,
} from '@/types';
import { MOCK_MATERIALS } from '@/mocks/materials.mock';
import { MOCK_STOCK_MOVEMENTS } from '@/mocks/stock-movements.mock';
import { MOCK_MATERIAL_REQUESTS } from '@/mocks/material-requests.mock';
import { MOCK_WAREHOUSES } from '@/mocks/warehouses.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';
import { currentUserId } from './current-user';
import { auditMockService } from './audit.mock-service';
import { notificationsMockService } from './notifications.mock-service';

const MAT_KEY = 'materials';
const MOV_KEY = 'stock_movements';
const REQ_KEY = 'material_requests';
const ALERT_KEY = 'stock_alerts';

export type StockAlertType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'OVER_MAX';

export interface StockAlert {
  id: string;
  materialId: string;
  materialName: string;
  type: StockAlertType;
  severity: 'warning' | 'critical';
  message: string;
  warehouseId?: string;
  projectId?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface RequestHistoryEntry {
  status: MaterialRequestStatus;
  at: string;
  userId: string;
  note?: string;
}

/** Historical fields are intentionally local: the shared domain types are not owned by this change. */
export type MaterialRequestWithHistory = MaterialRequest & { history?: RequestHistoryEntry[] };

function isArray(value: unknown): boolean { return Array.isArray(value); }

function getMaterials(): Material[] { return storageGet<Material[]>(MAT_KEY, MOCK_MATERIALS, isArray); }
function saveMaterials(data: Material[]): void { storageSet(MAT_KEY, data); }
function getMovements(): StockMovement[] { return storageGet<StockMovement[]>(MOV_KEY, MOCK_STOCK_MOVEMENTS, isArray); }
function saveMovements(data: StockMovement[]): void { storageSet(MOV_KEY, data); }
function getRequestsRaw(): MaterialRequestWithHistory[] {
  return storageGet<MaterialRequestWithHistory[]>(REQ_KEY, MOCK_MATERIAL_REQUESTS, isArray);
}
function saveRequests(data: MaterialRequestWithHistory[]): void { storageSet(REQ_KEY, data); }
function getAlerts(): StockAlert[] { return storageGet<StockAlert[]>(ALERT_KEY, [], isArray); }
function saveAlerts(data: StockAlert[]): void { storageSet(ALERT_KEY, data); }

/** Physical stock minus what is already promised to ongoing requests. */
export function availableStock(material: Pick<Material, 'currentStock' | 'reservedStock'>): number {
  return Math.max(0, material.currentStock - material.reservedStock);
}

const REQUEST_TRANSITIONS: Record<MaterialRequestStatus, MaterialRequestStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PROCUREMENT', 'PURCHASE_ORDER', 'REJECTED', 'CANCELLED'],
  REJECTED: [],
  PROCUREMENT: ['PURCHASE_ORDER', 'REJECTED', 'CANCELLED'],
  PURCHASE_ORDER: ['DELIVERY', 'CANCELLED'],
  DELIVERY: ['QUALITY_INSPECTION', 'CANCELLED'],
  QUALITY_INSPECTION: ['STOCK_UPDATE', 'REJECTED', 'CANCELLED'],
  STOCK_UPDATE: ['ALLOCATED', 'CANCELLED'],
  ALLOCATED: ['CONSUMED', 'CANCELLED'],
  CONSUMED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

function ensureRequestHistory(request: MaterialRequestWithHistory): MaterialRequestWithHistory {
  if (Array.isArray(request.history) && request.history.length > 0) return request;
  return {
    ...request,
    history: [{
      status: request.status,
      at: request.updatedAt || request.createdAt,
      userId: request.approvedById || request.requestedById,
      note: request.rejectionReason,
    }],
  };
}

function alertKey(alert: Pick<StockAlert, 'materialId' | 'type'>): string {
  return `${alert.materialId}|${alert.type}`;
}

function buildDesiredAlerts(materials: Material[]): Array<Omit<StockAlert, 'id' | 'createdAt'>> {
  const desired: Array<Omit<StockAlert, 'id' | 'createdAt'>> = [];
  for (const material of materials) {
    const available = availableStock(material);
    const warehouse = MOCK_WAREHOUSES.find(w => w.id === material.warehouseId);
    const common = {
      materialId: material.id,
      materialName: material.name,
      warehouseId: material.warehouseId,
      projectId: warehouse?.projectId,
    };
    if (available <= 0) {
      desired.push({
        ...common,
        type: 'OUT_OF_STOCK',
        severity: 'critical',
        message: `Rupture de ${material.name} (0 ${material.unit} disponible).`,
      });
    } else if (material.minimumStock > 0 && available <= material.minimumStock * 1.2) {
      desired.push({
        ...common,
        type: 'LOW_STOCK',
        severity: available <= material.minimumStock ? 'critical' : 'warning',
        message: `Stock faible pour ${material.name} : ${available} ${material.unit} disponibles (seuil ${material.minimumStock}).`,
      });
    }
    if (material.maximumStock > 0 && available > material.maximumStock) {
      desired.push({
        ...common,
        type: 'OVER_MAX',
        severity: 'warning',
        message: `Sur-stock pour ${material.name} : ${available} ${material.unit} disponibles (max ${material.maximumStock}).`,
      });
    }
  }
  return desired;
}

/** Rebuilds the persistent alert list and notifies only for alerts that are newly raised. */
async function syncStockAlerts(materials: Material[], actorId: string): Promise<StockAlert[]> {
  const now = new Date().toISOString();
  const existing = getAlerts();
  const active = existing.filter(a => !a.resolvedAt);
  const desired = buildDesiredAlerts(materials);
  const desiredKeys = new Set(desired.map(alertKey));

  const reconciled = existing.map(alert =>
    !alert.resolvedAt && !desiredKeys.has(alertKey(alert)) ? { ...alert, resolvedAt: now } : alert,
  );

  const fresh = desired
    .filter(candidate => !active.some(alert => alertKey(alert) === alertKey(candidate)))
    .map(candidate => ({ ...candidate, id: generateId('alert'), createdAt: now }));

  saveAlerts([...reconciled, ...fresh]);

  await Promise.all(fresh.map(alert => notificationsMockService.push({
    title: alert.type === 'OUT_OF_STOCK' ? 'Rupture de stock' : alert.type === 'OVER_MAX' ? 'Sur-stock détecté' : 'Stock faible',
    message: alert.message,
    category: 'material',
    priority: alert.severity === 'critical' ? 'high' : 'medium',
    userId: actorId,
    link: '/materials',
  })));

  return getAlerts();
}

function normalizeMovementInput(movement: Omit<StockMovement, 'id' | 'createdAt'>): Omit<StockMovement, 'id' | 'createdAt'> {
  const reason = movement.reason?.trim();
  if (!reason) throw new Error('Le motif du mouvement est requis.');
  const quantity = movement.quantity;
  if (!Number.isFinite(quantity)) throw new Error('Quantité invalide.');
  if (movement.movementType === 'ADJUSTMENT') {
    if (quantity === 0) throw new Error("L'ajustement doit être non nul.");
  } else if (quantity <= 0) {
    throw new Error('La quantité doit être positive.');
  }
  const qty = movement.movementType === 'ADJUSTMENT' ? quantity : Math.abs(quantity);
  return {
    ...movement,
    quantity: qty,
    reason,
    reference: movement.reference?.trim() || generateId('mv'),
    userId: currentUserId(movement.userId),
  };
}

export const materialsMockService = {
  // ── Materials ──────────────────────────────────────────────
  async list(params?: {
    page?: number; pageSize?: number; search?: string; category?: string; warehouseId?: string; lowStock?: boolean;
  }): Promise<PaginatedResult<Material>> {
    await sleep();
    let data = getMaterials();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(m => m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q));
    }
    if (params?.category) data = data.filter(m => m.category === params.category);
    if (params?.warehouseId) data = data.filter(m => m.warehouseId === params.warehouseId);
    if (params?.lowStock) {
      data = data.filter(m => m.minimumStock > 0 && availableStock(m) <= m.minimumStock * 1.2);
    }
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(): Promise<Material[]> {
    await sleep(200);
    return getMaterials();
  },

  async getById(id: string): Promise<Material | null> {
    await sleep();
    return getMaterials().find(m => m.id === id) ?? null;
  },

  async create(payload: Omit<Material, 'id' | 'createdAt' | 'updatedAt'>): Promise<Material> {
    await sleep(500);
    if (payload.reservedStock > payload.currentStock) {
      throw new Error('Le stock réservé ne peut pas dépasser le stock actuel.');
    }
    const materials = getMaterials();
    if (materials.some(m => m.code === payload.code)) throw new Error('Code matériau déjà utilisé.');
    const newMat: Material = {
      ...payload,
      currentStock: Math.max(0, payload.currentStock),
      reservedStock: Math.max(0, payload.reservedStock),
      id: generateId('m'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveMaterials([...materials, newMat]);
    await syncStockAlerts([...materials, newMat], currentUserId());
    return newMat;
  },

  async update(id: string, updates: Partial<Material>): Promise<Material> {
    await sleep(400);
    const materials = getMaterials();
    const idx = materials.findIndex(m => m.id === id);
    if (idx === -1) throw new Error('Matériau introuvable.');
    const candidate = { ...materials[idx], ...updates, id };
    if (candidate.reservedStock > candidate.currentStock) {
      throw new Error('Le stock réservé ne peut pas dépasser le stock actuel.');
    }
    if (candidate.currentStock < 0 || candidate.reservedStock < 0) {
      throw new Error('Le stock ne peut pas être négatif.');
    }
    const updated: Material = { ...candidate, updatedAt: new Date().toISOString() };
    materials[idx] = updated;
    saveMaterials(materials);
    await syncStockAlerts(materials, currentUserId());
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    const remaining = getMaterials().filter(m => m.id !== id);
    saveMaterials(remaining);
    await syncStockAlerts(remaining, currentUserId());
  },

  async getInventoryStats(): Promise<{
    totalItems: number;
    totalValue: number;
    availableValue: number;
    lowStockCount: number;
    criticalCount: number;
    outOfStockCount: number;
  }> {
    await sleep(200);
    const materials = getMaterials();
    return {
      totalItems: materials.length,
      totalValue: materials.reduce((s, m) => s + m.currentStock * m.unitPrice, 0),
      availableValue: materials.reduce((s, m) => s + availableStock(m) * m.unitPrice, 0),
      lowStockCount: materials.filter(m => m.minimumStock > 0 && availableStock(m) > 0 && availableStock(m) <= m.minimumStock * 1.2).length,
      criticalCount: materials.filter(m => m.minimumStock > 0 && availableStock(m) <= m.minimumStock).length,
      outOfStockCount: materials.filter(m => m.minimumStock > 0 && availableStock(m) === 0).length,
    };
  },

  // ── Stock alerts ───────────────────────────────────────────
  async listAlerts(includeResolved = false): Promise<StockAlert[]> {
    await sleep(200);
    return getAlerts()
      .filter(alert => includeResolved || !alert.resolvedAt)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  // ── Stock Movements ────────────────────────────────────────
  async recordMovement(movement: Omit<StockMovement, 'id' | 'createdAt'>): Promise<StockMovement> {
    await sleep(500);
    const now = new Date().toISOString();
    const input = normalizeMovementInput(movement);
    const actorId = input.userId;
    const materials = getMaterials();
    const sourceIdx = materials.findIndex(m => m.id === input.materialId);
    if (sourceIdx === -1) throw new Error('Matériau introuvable.');
    const source = materials[sourceIdx];

    const sourceWarehouse = MOCK_WAREHOUSES.find(w => w.id === input.warehouseId);
    if (!sourceWarehouse) throw new Error('Entrepôt source invalide.');
    if (source.warehouseId !== input.warehouseId) {
      throw new Error(`Ce matériau est stocké dans ${sourceWarehouse.name}. Sélectionnez le bon entrepôt source.`);
    }

    const projectId = input.projectId || sourceWarehouse.projectId;
    const base: Omit<StockMovement, 'id' | 'createdAt'> = { ...input, projectId };
    const qty = input.quantity;
    const available = availableStock(source);
    let nextCurrentStock = source.currentStock;
    let nextReservedStock = source.reservedStock;
    let transferCredit: StockMovement | null = null;
    let transferDestination: Material | null = null;

    switch (input.movementType) {
      case 'IN':
      case 'RETURN':
        nextCurrentStock += qty;
        break;
      case 'OUT':
      case 'DAMAGE':
        if (available < qty) throw new Error(`Stock disponible insuffisant (${available} ${source.unit}).`);
        nextCurrentStock -= qty;
        break;
      case 'RESERVE':
        if (available < qty) throw new Error(`Stock disponible insuffisant (${available} ${source.unit}).`);
        nextReservedStock += qty;
        break;
      case 'RELEASE':
        if (input.quantity > source.reservedStock) throw new Error('Quantité réservée insuffisante.');
        nextReservedStock -= qty;
        break;
      case 'ADJUSTMENT':
        if (qty < 0 && available < Math.abs(qty)) throw new Error(`Stock disponible insuffisant (${available} ${source.unit}).`);
        nextCurrentStock = Math.max(0, source.currentStock + qty);
        if (qty < 0) nextReservedStock = Math.min(source.reservedStock, nextCurrentStock);
        break;
      case 'TRANSFER': {
        const destinationId = input.destinationWarehouseId;
        if (!destinationId) throw new Error('Entrepôt de destination requis.');
        if (destinationId === input.warehouseId) throw new Error('La destination doit être un autre entrepôt.');
        const destination = MOCK_WAREHOUSES.find(w => w.id === destinationId);
        if (!destination) throw new Error('Entrepôt de destination invalide.');
        if (available < qty) throw new Error(`Stock disponible insuffisant pour le transfert (${available} ${source.unit}).`);
        nextCurrentStock -= qty;

        const existingIdx = materials.findIndex(m => m.warehouseId === destinationId && m.code === source.code);
        const existing = existingIdx === -1 ? null : materials[existingIdx];
        const destinationMaterial: Material = existing
          ? { ...existing, currentStock: existing.currentStock + qty, updatedAt: now }
          : {
              ...source,
              id: generateId('m'),
              code: `${source.code}-${destinationId.slice(-3).toUpperCase()}`,
              warehouseId: destinationId,
              currentStock: qty,
              reservedStock: 0,
              createdAt: now,
              updatedAt: now,
            };
        transferDestination = destinationMaterial;
        transferCredit = {
          ...base,
          id: '',
          materialId: destinationMaterial.id,
          movementType: 'IN',
          quantity: qty,
          warehouseId: destinationId,
          destinationWarehouseId: undefined,
          projectId: input.projectId || destination.projectId,
          previousStock: existing?.currentStock ?? 0,
          newStock: destinationMaterial.currentStock,
          reason: `Transfert depuis ${sourceWarehouse.name} – ${input.reason}`,
          createdAt: now,
        };
        break;
      }
    }

    if (nextCurrentStock < 0) throw new Error('Le stock ne peut pas être négatif.');
    if (nextReservedStock > nextCurrentStock) throw new Error('Le stock réservé ne peut pas dépasser le stock disponible.');

    const primary: StockMovement = {
      ...base,
      id: generateId('sm'),
      previousStock: source.currentStock,
      newStock: nextCurrentStock,
      createdAt: now,
    };
    if (transferCredit) transferCredit = { ...transferCredit, id: generateId('sm') };

    const updatedSource: Material = { ...source, currentStock: nextCurrentStock, reservedStock: nextReservedStock, updatedAt: now };
    const nextMaterials = [...materials];
    nextMaterials[sourceIdx] = updatedSource;
    if (transferDestination) {
      const destIdx = nextMaterials.findIndex(m => m.id === transferDestination?.id);
      if (destIdx === -1) nextMaterials.push(transferDestination);
      else nextMaterials[destIdx] = transferDestination;
    }

    saveMaterials(nextMaterials);
    saveMovements([...getMovements(), primary, ...(transferCredit ? [transferCredit] : [])]);

    await Promise.all([
      syncStockAlerts(nextMaterials, actorId),
      auditMockService.log({
        userId: actorId,
        action: 'UPDATE',
        module: 'Stock',
        resourceId: source.id,
        resourceType: 'Material',
        description: `Mouvement ${input.movementType} – ${source.name} (${qty} ${source.unit}) – ${input.reason}`,
        before: { currentStock: source.currentStock, reservedStock: source.reservedStock },
        after: { currentStock: nextCurrentStock, reservedStock: nextReservedStock, reference: input.reference },
        severity: 'info',
      }),
      notificationsMockService.push({
        title: 'Mouvement de stock enregistré',
        message: `${input.movementType} – ${source.name} : ${qty} ${source.unit}. Réf. ${input.reference ?? '—'}`,
        category: 'material',
        priority: 'low',
        userId: actorId,
        link: '/materials',
      }),
    ]);

    return primary;
  },

  async getMovements(materialId?: string, projectId?: string): Promise<StockMovement[]> {
    await sleep(200);
    let data = getMovements();
    if (materialId) data = data.filter(m => m.materialId === materialId);
    if (projectId) data = data.filter(m => m.projectId === projectId);
    return data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  // ── Material Requests ──────────────────────────────────────
  async listRequests(params?: {
    page?: number; pageSize?: number; projectId?: string; status?: string;
  }): Promise<PaginatedResult<MaterialRequest>> {
    await sleep();
    let data = getRequestsRaw().map(ensureRequestHistory);
    if (params?.projectId) data = data.filter(r => r.projectId === params.projectId);
    if (params?.status) data = data.filter(r => r.status === params.status);
    data = data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getRequestById(id: string): Promise<MaterialRequest | null> {
    await sleep();
    const request = getRequestsRaw().find(r => r.id === id);
    return request ? ensureRequestHistory(request) : null;
  },

  async createRequest(payload: Omit<MaterialRequest, 'id' | 'createdAt' | 'updatedAt'>): Promise<MaterialRequest> {
    await sleep(500);
    if (payload.status !== 'DRAFT' && payload.status !== 'SUBMITTED') {
      throw new Error('Une nouvelle demande doit être en brouillon ou soumise.');
    }
    if (payload.items.length === 0) throw new Error('Ajoutez au moins un matériau.');
    const now = new Date().toISOString();
    const actorId = currentUserId(payload.requestedById);
    const history: RequestHistoryEntry[] = [{ status: 'DRAFT', at: now, userId: actorId }];
    if (payload.status === 'SUBMITTED') history.push({ status: 'SUBMITTED', at: now, userId: actorId });
    const newRequest: MaterialRequestWithHistory = {
      ...payload,
      requestedById: actorId,
      id: generateId('mr'),
      createdAt: now,
      updatedAt: now,
      history,
    };
    saveRequests([...getRequestsRaw(), newRequest]);
    await auditMockService.log({
      userId: actorId,
      action: 'CREATE',
      module: 'Matériaux',
      resourceId: newRequest.id,
      resourceType: 'MaterialRequest',
      description: `Demande matériau ${newRequest.reference} créée (${payload.status})`,
      severity: 'info',
    });
    return newRequest;
  },

  async updateRequest(id: string, updates: Partial<MaterialRequest>): Promise<MaterialRequest> {
    await sleep(400);
    const requests = getRequestsRaw();
    const idx = requests.findIndex(r => r.id === id);
    if (idx === -1) throw new Error('Demande introuvable.');
    const current = ensureRequestHistory(requests[idx]);
    const nextStatus = updates.status;
    const actorId = currentUserId();

    if (nextStatus && nextStatus !== current.status) {
      const allowed = REQUEST_TRANSITIONS[current.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new Error(`Transition ${current.status} → ${nextStatus} non autorisée.`);
      }
    }
    if (nextStatus === 'REJECTED' && !(updates.rejectionReason ?? current.rejectionReason)?.trim()) {
      throw new Error('Le motif du rejet est obligatoire.');
    }

    const now = new Date().toISOString();
    const updated: MaterialRequestWithHistory = { ...current, ...updates, id, updatedAt: now };
    if (nextStatus && nextStatus !== current.status) {
      updated.history = [
        ...(current.history ?? []),
        { status: nextStatus, at: now, userId: actorId, note: updates.rejectionReason },
      ];
    }
    if (nextStatus === 'APPROVED' && !updated.approvedAt) {
      updated.approvedById = updates.approvedById ?? actorId;
      updated.approvedAt = now;
    }
    if (nextStatus === 'REJECTED') {
      updated.approvedById = updates.approvedById ?? actorId;
      updated.approvedAt = now;
    }

    requests[idx] = updated;
    saveRequests(requests);

    if (nextStatus && nextStatus !== current.status) {
      await Promise.all([
        auditMockService.log({
          userId: actorId,
          action: nextStatus === 'APPROVED' ? 'APPROVE' : nextStatus === 'REJECTED' ? 'REJECT' : 'UPDATE',
          module: 'Matériaux',
          resourceId: updated.id,
          resourceType: 'MaterialRequest',
          description: `Demande ${updated.reference}: ${current.status} → ${nextStatus}`,
          before: { status: current.status },
          after: { status: nextStatus, rejectionReason: updated.rejectionReason },
          severity: nextStatus === 'REJECTED' ? 'warning' : 'info',
        }),
        notificationsMockService.push({
          title: `Demande ${updated.reference}`,
          message: `Statut mis à jour : ${nextStatus}.`,
          category: 'material',
          priority: nextStatus === 'REJECTED' ? 'high' : 'low',
          userId: actorId,
          link: '/procurement',
        }),
      ]);
    }
    return updated;
  },

  /** Generic workflow action used by the procurement/material screens. */
  async transitionRequest(
    id: string,
    status: MaterialRequestStatus,
    options: { actorId?: string; note?: string; purchaseOrderId?: string } = {},
  ): Promise<MaterialRequest> {
    const actorId = currentUserId(options.actorId);
    return this.updateRequest(id, {
      status,
      ...(status === 'REJECTED' ? { rejectionReason: options.note?.trim() || 'Rejet sans motif précisé' } : {}),
      ...(status === 'PURCHASE_ORDER' && options.purchaseOrderId ? { purchaseOrderId: options.purchaseOrderId } : {}),
      ...(status === 'APPROVED' ? { approvedById: actorId, approvedAt: new Date().toISOString() } : {}),
    });
  },

  async approveRequest(id: string, approverId: string): Promise<MaterialRequest> {
    return this.transitionRequest(id, 'APPROVED', { actorId: approverId });
  },

  async rejectRequest(id: string, approverId: string, reason: string): Promise<MaterialRequest> {
    if (!reason?.trim()) throw new Error('Le motif du rejet est obligatoire.');
    return this.transitionRequest(id, 'REJECTED', { actorId: approverId, note: reason.trim() });
  },

  cancelRequest(id: string, reason?: string): Promise<MaterialRequest> {
    return this.transitionRequest(id, 'CANCELLED', { note: reason });
  },

  resetToDefaults(): void {
    storageSet(MAT_KEY, MOCK_MATERIALS);
    storageSet(MOV_KEY, MOCK_STOCK_MOVEMENTS);
    storageSet(REQ_KEY, MOCK_MATERIAL_REQUESTS);
    storageSet(ALERT_KEY, []);
  },
};
