// ============================================================
// SmartSite AI – Clients service facade
// ============================================================
// API mode uses /clients endpoints exclusively; demo mode keeps the
// localStorage implementation unchanged.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { clientsApiService } from './api/clients.api-service';
import { clientsMockService } from './mock/clients.mock-service';

type ListParams = Parameters<typeof clientsMockService.list>[0];
type CreatePayload = Parameters<typeof clientsMockService.create>[0];
type UpdatePayload = Parameters<typeof clientsMockService.update>[1];

export const clientsService = {
  list: (params?: ListParams) =>
    isApiMode() ? clientsApiService.list(params) : clientsMockService.list(params),
  getAll: () =>
    isApiMode() ? clientsApiService.getAll() : clientsMockService.getAll(),
  getById: (id: string) =>
    isApiMode() ? clientsApiService.getById(id) : clientsMockService.getById(id),
  create: (payload: CreatePayload) =>
    isApiMode() ? clientsApiService.create(payload) : clientsMockService.create(payload),
  update: (id: string, updates: UpdatePayload) =>
    isApiMode() ? clientsApiService.update(id, updates) : clientsMockService.update(id, updates),
  delete: (id: string) =>
    isApiMode() ? clientsApiService.delete(id) : clientsMockService.delete(id),
  toggleStatus: (id: string) =>
    isApiMode() ? clientsApiService.toggleStatus(id) : clientsMockService.toggleStatus(id),
  resetToDefaults: () => clientsMockService.resetToDefaults(),
};
