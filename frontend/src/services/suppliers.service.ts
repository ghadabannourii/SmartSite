// ============================================================
// SmartSite AI – Suppliers service facade
// ============================================================
// API mode uses /suppliers endpoints exclusively; demo mode keeps the
// localStorage implementation unchanged. Pure helpers/types are re-exported so
// callers no longer need to import the mock service for data access.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { suppliersApiService } from './api/suppliers.api-service';
import { suppliersMockService } from './mock/suppliers.mock-service';

export { isSupplierEligible, supplierBlockReason } from './mock/suppliers.mock-service';
export type {
  StoredSupplier,
  SupplierPerformance,
  SupplierRecommendation,
  SupplierWorkflowStatus,
} from './mock/suppliers.mock-service';

type ListParams = Parameters<typeof suppliersMockService.list>[0];
type CreatePayload = Parameters<typeof suppliersMockService.create>[0];
type UpdatePayload = Parameters<typeof suppliersMockService.update>[1];
type Status = Parameters<typeof suppliersMockService.setStatus>[1];
type PerformanceIds = Parameters<typeof suppliersMockService.performance>[0];
type RecommendWeights = Parameters<typeof suppliersMockService.recommend>[1];

export const suppliersService = {
  list: (params?: ListParams) =>
    isApiMode() ? suppliersApiService.list(params) : suppliersMockService.list(params),
  getAll: () =>
    isApiMode() ? suppliersApiService.getAll() : suppliersMockService.getAll(),
  getById: (id: string) =>
    isApiMode() ? suppliersApiService.getById(id) : suppliersMockService.getById(id),
  create: (payload: CreatePayload) =>
    isApiMode() ? suppliersApiService.create(payload) : suppliersMockService.create(payload),
  update: (id: string, updates: UpdatePayload) =>
    isApiMode() ? suppliersApiService.update(id, updates) : suppliersMockService.update(id, updates),
  delete: (id: string) =>
    isApiMode() ? suppliersApiService.delete(id) : suppliersMockService.delete(id),
  toggleStatus: (id: string) =>
    isApiMode() ? suppliersApiService.toggleStatus(id) : suppliersMockService.toggleStatus(id),
  setStatus: (id: string, status: Status, reason?: string) =>
    isApiMode()
      ? suppliersApiService.setStatus(id, status, reason)
      : suppliersMockService.setStatus(id, status, reason),
  suspend: (id: string, reason: string) =>
    isApiMode() ? suppliersApiService.suspend(id, reason) : suppliersMockService.suspend(id, reason),
  blacklist: (id: string, reason: string) =>
    isApiMode() ? suppliersApiService.blacklist(id, reason) : suppliersMockService.blacklist(id, reason),
  reactivate: (id: string) =>
    isApiMode() ? suppliersApiService.reactivate(id) : suppliersMockService.reactivate(id),
  compare: (ids: string[]) =>
    isApiMode() ? suppliersApiService.compare(ids) : suppliersMockService.compare(ids),
  performance: (ids: PerformanceIds) =>
    isApiMode() ? suppliersApiService.performance(ids) : suppliersMockService.performance(ids),
  recommend: (ids: PerformanceIds, weights: RecommendWeights) =>
    isApiMode()
      ? suppliersApiService.recommend(ids, weights)
      : suppliersMockService.recommend(ids, weights),
  resetToDefaults: () => suppliersMockService.resetToDefaults(),
};
