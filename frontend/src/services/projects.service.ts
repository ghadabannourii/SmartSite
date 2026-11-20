// ============================================================
// SmartSite AI – Projects service facade
// ============================================================
// Demo mode keeps the full localStorage workflow (soft delete, restore,
// local history). API mode delegates to the real NestJS endpoints and never
// touches localStorage; unsupported demo-only operations fail explicitly.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { projectsApiService } from './api/projects.api-service';
import { projectsMockService } from './mock/projects.mock-service';

export type {
  ProjectPriority,
  ProjectQuery,
  ProjectCreatePayload,
  ProjectUpdatePayload,
  ProjectHistoryEntry,
  StoredProject,
} from './mock/projects.mock-service';

export const projectsService = {
  list: (params?: Parameters<typeof projectsMockService.list>[0]) =>
    isApiMode() ? projectsApiService.list(params) : projectsMockService.list(params),
  getAll: () =>
    isApiMode() ? projectsApiService.getAll() : projectsMockService.getAll(),
  getDeleted: () =>
    isApiMode() ? projectsApiService.getDeleted() : projectsMockService.getDeleted(),
  getById: (id: string) =>
    isApiMode() ? projectsApiService.getById(id) : projectsMockService.getById(id),
  getHistory: (id: string) =>
    isApiMode() ? projectsApiService.getHistory(id) : projectsMockService.getHistory(id),
  create: (payload: Parameters<typeof projectsMockService.create>[0]) =>
    isApiMode() ? projectsApiService.create(payload) : projectsMockService.create(payload),
  update: (id: string, updates: Parameters<typeof projectsMockService.update>[1]) =>
    isApiMode() ? projectsApiService.update(id, updates) : projectsMockService.update(id, updates),
  delete: (id: string, reason?: string) =>
    isApiMode() ? projectsApiService.delete(id) : projectsMockService.delete(id, reason),
  restore: (id: string) =>
    isApiMode() ? projectsApiService.restore() : projectsMockService.restore(id),
  getStats: () =>
    isApiMode() ? projectsApiService.getStats() : projectsMockService.getStats(),
  resetToDefaults: () => projectsMockService.resetToDefaults(),
};
