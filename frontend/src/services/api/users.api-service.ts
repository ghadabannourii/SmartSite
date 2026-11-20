// ============================================================
// SmartSite AI – NestJS users adapter
// ============================================================
// Reuses mapPublicUser() from the auth adapter so `User` objects have exactly
// the same shape in both auth and business screens. Backend ids stay opaque;
// peekByEmail()/peekAll() are deliberately inert because an API user must
// never be resolved inside the u1/u2/... demo directory.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import type { PaginatedResult, User } from '@/types';
import { mapPublicUser, type ApiPublicUser } from './auth.api-service';
import { toPaginated } from './pagination';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const isOpaqueId = (value: string): boolean => OBJECT_ID.test(value);

const USER_FIELDS = [
  'firstName', 'lastName', 'email', 'phone', 'password', 'role', 'status',
  'department', 'jobTitle', 'address', 'avatar', 'assignedProjects',
  'clientId', 'employeeId',
] as const;

function pickUserFields(payload: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of USER_FIELDS) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

function queryString(params?: { page?: number; pageSize?: number; search?: string; role?: string; status?: string }): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.search) query.set('search', params.search);
  if (params?.role) query.set('role', params.role);
  if (params?.status) query.set('status', params.status);
  const value = query.toString();
  return value ? `?${value}` : '';
}

export interface ApiUserCreatePayload extends Partial<User> {
  /** Required by POST /users; collected by the form only in API mode. */
  password?: string;
}

export const usersApiService = {
  async list(params?: { page?: number; pageSize?: number; search?: string; role?: string; status?: string }): Promise<PaginatedResult<User>> {
    const page = await apiRequest<{ data: ApiPublicUser[]; meta?: Record<string, unknown> }>(
      `/users${queryString(params)}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapPublicUser) };
  },

  async getById(id: string): Promise<User | null> {
    if (!isOpaqueId(id)) return null;
    try {
      return mapPublicUser(await apiRequest<ApiPublicUser>(`/users/${id}`));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async create(payload: ApiUserCreatePayload): Promise<User> {
    if (!payload.password) {
      throw new Error('La création d\'utilisateur via l\'API nécessite un mot de passe initial.');
    }
    const raw = await apiRequest<ApiPublicUser>('/users', {
      method: 'POST',
      body: pickUserFields(payload as unknown as Record<string, unknown>),
    });
    return mapPublicUser(raw);
  },

  async update(id: string, updates: Partial<User>): Promise<User> {
    if (!isOpaqueId(id)) throw new Error('Identifiant utilisateur invalide pour l\'API.');
    const raw = await apiRequest<ApiPublicUser>(`/users/${id}`, {
      method: 'PATCH',
      body: pickUserFields(updates as Record<string, unknown>),
    });
    return mapPublicUser(raw);
  },

  async toggleStatus(id: string): Promise<User> {
    if (!isOpaqueId(id)) throw new Error('Identifiant utilisateur invalide pour l\'API.');
    return mapPublicUser(await apiRequest<ApiPublicUser>(`/users/${id}/toggle-status`, { method: 'POST', body: {} }));
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant utilisateur invalide pour l\'API.');
    await apiRequest(`/users/${id}`, { method: 'DELETE' });
  },

  /** Demo-only synchronous helpers: never fall back to MOCK_USERS in API mode. */
  peekAll(): User[] { return []; },
  peekByEmail(): User | null { return null; },
};
