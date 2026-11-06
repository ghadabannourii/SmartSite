import type { Material, StockMovement, MaterialRequest, PaginatedResult } from '@/types';
import { MOCK_MATERIALS } from '@/mocks/materials.mock';
import { MOCK_STOCK_MOVEMENTS } from '@/mocks/stock-movements.mock';
import { MOCK_MATERIAL_REQUESTS } from '@/mocks/material-requests.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const MAT_KEY = 'materials';
const MOV_KEY = 'stock_movements';
const REQ_KEY = 'material_requests';

function getMaterials(): Material[] { return storageGet<Material[]>(MAT_KEY, MOCK_MATERIALS); }
function saveMaterials(d: Material[]): void { storageSet(MAT_KEY, d); }
function getMovements(): StockMovement[] { return storageGet<StockMovement[]>(MOV_KEY, MOCK_STOCK_MOVEMENTS); }
function saveMovements(d: StockMovement[]): void { storageSet(MOV_KEY, d); }
function getRequests(): MaterialRequest[] { return storageGet<MaterialRequest[]>(REQ_KEY, MOCK_MATERIAL_REQUESTS); }
function saveRequests(d: MaterialRequest[]): void { storageSet(REQ_KEY, d); }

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
    if (params?.lowStock) data = data.filter(m => m.currentStock <= m.minimumStock * 1.2);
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
    const materials = getMaterials();
    if (materials.some(m => m.code === payload.code)) throw new Error('Code matériau déjà utilisé.');
    const newMat: Material = {
      ...payload,
      id: generateId('m'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveMaterials([...materials, newMat]);
    return newMat;
  },

  async update(id: string, updates: Partial<Material>): Promise<Material> {
    await sleep(400);
    const materials = getMaterials();
    const idx = materials.findIndex(m => m.id === id);
    if (idx === -1) throw new Error('Matériau introuvable.');
    const updated: Material = { ...materials[idx], ...updates, id, updatedAt: new Date().toISOString() };
    materials[idx] = updated;
    saveMaterials(materials);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    saveMaterials(getMaterials().filter(m => m.id !== id));
  },

  async getInventoryStats(): Promise<{
    totalItems: number;
    totalValue: number;
    lowStockCount: number;
    criticalCount: number;
    outOfStockCount: number;
  }> {
    await sleep(200);
    const materials = getMaterials();
    return {
      totalItems: materials.length,
      totalValue: materials.reduce((s, m) => s + m.currentStock * m.unitPrice, 0),
      lowStockCount: materials.filter(m => m.currentStock > 0 && m.currentStock <= m.minimumStock * 1.2 && m.minimumStock > 0).length,
      criticalCount: materials.filter(m => m.currentStock <= m.minimumStock && m.minimumStock > 0).length,
      outOfStockCount: materials.filter(m => m.currentStock === 0 && m.minimumStock > 0).length,
    };
  },

  // ── Stock Movements ────────────────────────────────────────
  async recordMovement(movement: Omit<StockMovement, 'id' | 'createdAt'>): Promise<StockMovement> {
    await sleep(500);
    const materials = getMaterials();
    const matIdx = materials.findIndex(m => m.id === movement.materialId);
    if (matIdx === -1) throw new Error('Matériau introuvable.');

    const mat = materials[matIdx];
    let newStock = mat.currentStock;
    const qty = movement.quantity;

    switch (movement.movementType) {
      case 'IN':
      case 'RETURN':
        newStock += qty;
        break;
      case 'OUT':
      case 'DAMAGE':
        if (mat.currentStock < qty) throw new Error('Stock insuffisant.');
        newStock -= qty;
        break;
      case 'RESERVE': {
        if (mat.currentStock - mat.reservedStock < qty) throw new Error('Stock disponible insuffisant.');
        materials[matIdx] = { ...mat, reservedStock: mat.reservedStock + qty, updatedAt: new Date().toISOString() };
        saveMaterials(materials);
        const reserveMovement: StockMovement = {
          ...movement,
          id: generateId('sm'),
          previousStock: mat.currentStock,
          newStock: mat.currentStock,
          createdAt: new Date().toISOString(),
        };
        saveMovements([...getMovements(), reserveMovement]);
        return reserveMovement;
      }
      case 'RELEASE': {
        materials[matIdx] = { ...mat, reservedStock: Math.max(0, mat.reservedStock - qty), updatedAt: new Date().toISOString() };
        saveMaterials(materials);
        const releaseMovement: StockMovement = {
          ...movement,
          id: generateId('sm'),
          previousStock: mat.currentStock,
          newStock: mat.currentStock,
          createdAt: new Date().toISOString(),
        };
        saveMovements([...getMovements(), releaseMovement]);
        return releaseMovement;
      }
      case 'ADJUSTMENT':
        newStock = mat.currentStock + qty; // qty can be negative for downward adjustments
        if (newStock < 0) throw new Error('L\'ajustement produirait un stock négatif.');
        break;
      case 'TRANSFER':
        if (mat.currentStock < qty) throw new Error('Stock insuffisant pour le transfert.');
        newStock -= qty;
        break;
    }

    if (newStock < 0) throw new Error('Stock ne peut pas être négatif.');

    const newMovement: StockMovement = {
      ...movement,
      id: generateId('sm'),
      previousStock: mat.currentStock,
      newStock,
      createdAt: new Date().toISOString(),
    };

    materials[matIdx] = { ...mat, currentStock: newStock, updatedAt: new Date().toISOString() };
    saveMaterials(materials);
    saveMovements([...getMovements(), newMovement]);
    return newMovement;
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
    let data = getRequests();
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
    return getRequests().find(r => r.id === id) ?? null;
  },

  async createRequest(payload: Omit<MaterialRequest, 'id' | 'createdAt' | 'updatedAt'>): Promise<MaterialRequest> {
    await sleep(500);
    const requests = getRequests();
    const newRequest: MaterialRequest = {
      ...payload,
      id: generateId('mr'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveRequests([...requests, newRequest]);
    return newRequest;
  },

  async updateRequest(id: string, updates: Partial<MaterialRequest>): Promise<MaterialRequest> {
    await sleep(400);
    const requests = getRequests();
    const idx = requests.findIndex(r => r.id === id);
    if (idx === -1) throw new Error('Demande introuvable.');
    const updated: MaterialRequest = { ...requests[idx], ...updates, id, updatedAt: new Date().toISOString() };
    requests[idx] = updated;
    saveRequests(requests);
    return updated;
  },

  async approveRequest(id: string, approverId: string): Promise<MaterialRequest> {
    return this.updateRequest(id, {
      status: 'APPROVED',
      approvedById: approverId,
      approvedAt: new Date().toISOString(),
    });
  },

  async rejectRequest(id: string, approverId: string, reason: string): Promise<MaterialRequest> {
    return this.updateRequest(id, {
      status: 'REJECTED',
      approvedById: approverId,
      approvedAt: new Date().toISOString(),
      rejectionReason: reason,
    });
  },

  resetToDefaults(): void {
    storageSet(MAT_KEY, MOCK_MATERIALS);
    storageSet(MOV_KEY, MOCK_STOCK_MOVEMENTS);
    storageSet(REQ_KEY, MOCK_MATERIAL_REQUESTS);
  },
};
