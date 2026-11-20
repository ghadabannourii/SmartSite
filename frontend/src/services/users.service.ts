// ============================================================
// SmartSite AI – Users service facade
// ============================================================
// API mode reads/writes /users with opaque ObjectIds. The synchronous demo
// helpers are inert so no API user can leak into the u1/u2/... directory.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { usersApiService, type ApiUserCreatePayload } from './api/users.api-service';
import { usersMockService } from './mock/users.mock-service';

export const usersService = {
  list: (params?: Parameters<typeof usersMockService.list>[0]) =>
    isApiMode() ? usersApiService.list(params) : usersMockService.list(params),
  getById: (id: string) =>
    isApiMode() ? usersApiService.getById(id) : usersMockService.getById(id),
  create: (payload: ApiUserCreatePayload) =>
    isApiMode()
      ? usersApiService.create(payload)
      : usersMockService.create(payload as Parameters<typeof usersMockService.create>[0]),
  update: (id: string, updates: Parameters<typeof usersMockService.update>[1]) =>
    isApiMode() ? usersApiService.update(id, updates) : usersMockService.update(id, updates),
  delete: (id: string) =>
    isApiMode() ? usersApiService.delete(id) : usersMockService.delete(id),
  toggleStatus: (id: string) =>
    isApiMode() ? usersApiService.toggleStatus(id) : usersMockService.toggleStatus(id),
  peekAll: () =>
    isApiMode() ? usersApiService.peekAll() : usersMockService.peekAll(),
  peekByEmail: (email: string) =>
    isApiMode() ? usersApiService.peekByEmail() : usersMockService.peekByEmail(email),
  resetToDefaults: () => usersMockService.resetToDefaults(),
};
