// ============================================================
// SmartSite AI – Materials / stock service facade
// ============================================================
// Demo mode keeps the full localStorage workflow. API mode delegates to the
// real NestJS materials, stock-movement, material-request and warehouse
// endpoints; mock materials/alerts are never used as a fallback.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { MOCK_WAREHOUSES } from '@/mocks/warehouses.mock';
import { materialsApiService } from '@/services/api/materials.api-service';
import { materialsMockService } from '@/services/mock/materials.mock-service';
import type { Warehouse } from '@/types';

export {
  availableStock,
  type StockAlert,
  type RequestHistoryEntry,
  type MaterialRequestWithHistory,
  type StockAlertType,
} from '@/services/mock/materials.mock-service';

type ListParams = Parameters<typeof materialsMockService.list>[0];
type CreateMaterial = Parameters<typeof materialsMockService.create>[0];
type CreateMovement = Parameters<typeof materialsMockService.recordMovement>[0];
type ListRequests = Parameters<typeof materialsMockService.listRequests>[0];
type CreateRequest = Parameters<typeof materialsMockService.createRequest>[0];
type TransitionOptions = Parameters<typeof materialsMockService.transitionRequest>[2];

export const materialsService = {
  list: (params?: ListParams) =>
    isApiMode() ? materialsApiService.list(params) : materialsMockService.list(params),
  getAll: () =>
    isApiMode() ? materialsApiService.getAll() : materialsMockService.getAll(),
  getById: (id: string) =>
    isApiMode() ? materialsApiService.getById(id) : materialsMockService.getById(id),
  create: (payload: CreateMaterial) =>
    isApiMode() ? materialsApiService.create(payload) : materialsMockService.create(payload),
  update: (id: string, updates: Parameters<typeof materialsMockService.update>[1]) =>
    isApiMode() ? materialsApiService.update(id, updates) : materialsMockService.update(id, updates),
  delete: (id: string) =>
    isApiMode() ? materialsApiService.delete(id) : materialsMockService.delete(id),
  getInventoryStats: () =>
    isApiMode() ? materialsApiService.getInventoryStats() : materialsMockService.getInventoryStats(),
  listAlerts: (includeResolved = false) =>
    isApiMode()
      ? materialsApiService.listAlerts(includeResolved)
      : materialsMockService.listAlerts(includeResolved),
  recordMovement: (movement: CreateMovement) =>
    isApiMode()
      ? materialsApiService.recordMovement(movement)
      : materialsMockService.recordMovement(movement),
  getMovements: (materialId?: string, projectId?: string) =>
    isApiMode()
      ? materialsApiService.getMovements(materialId, projectId)
      : materialsMockService.getMovements(materialId, projectId),
  listRequests: (params?: ListRequests) =>
    isApiMode() ? materialsApiService.listRequests(params) : materialsMockService.listRequests(params),
  getRequestById: (id: string) =>
    isApiMode() ? materialsApiService.getRequestById(id) : materialsMockService.getRequestById(id),
  createRequest: (payload: CreateRequest) =>
    isApiMode() ? materialsApiService.createRequest(payload) : materialsMockService.createRequest(payload),
  updateRequest: (id: string, updates: Parameters<typeof materialsMockService.updateRequest>[1]) =>
    isApiMode()
      ? materialsApiService.updateRequest(id, updates)
      : materialsMockService.updateRequest(id, updates),
  transitionRequest: (
    id: string,
    status: Parameters<typeof materialsMockService.transitionRequest>[1],
    options?: TransitionOptions,
  ) =>
    isApiMode()
      ? materialsApiService.transitionRequest(id, status, options)
      : materialsMockService.transitionRequest(id, status, options),
  approveRequest: (id: string, approverId: string) =>
    isApiMode()
      ? materialsApiService.approveRequest(id, approverId)
      : materialsMockService.approveRequest(id, approverId),
  rejectRequest: (id: string, approverId: string, reason: string) =>
    isApiMode()
      ? materialsApiService.rejectRequest(id, approverId, reason)
      : materialsMockService.rejectRequest(id, approverId, reason),
  cancelRequest: (id: string, reason?: string) =>
    isApiMode()
      ? materialsApiService.cancelRequest(id, reason)
      : materialsMockService.cancelRequest(id, reason),
  listWarehouses: (): Promise<Warehouse[]> =>
    isApiMode()
      ? materialsApiService.listWarehouses()
      : Promise.resolve(MOCK_WAREHOUSES.map((warehouse) => ({ ...warehouse }))),
  resetToDefaults: () =>
    isApiMode() ? undefined : materialsMockService.resetToDefaults(),
};
