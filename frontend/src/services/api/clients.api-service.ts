// ============================================================
// SmartSite AI – NestJS clients adapter
// ============================================================
// Mirrors ClientsController. Demo ids (`cl1`) are never sent to the API and
// backend ObjectIds are kept opaque: no lookup into MOCK_CLIENTS happens here.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated } from './pagination';
import type { Client, PaginatedResult } from '@/types';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const isOpaqueId = (value: string): boolean => OBJECT_ID.test(value);

const CLIENT_FIELDS = [
  'companyName', 'contactPerson', 'email', 'phone', 'address', 'city',
  'country', 'taxId', 'projectIds', 'status', 'notes',
] as const;

function pickClientFields(payload: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of CLIENT_FIELDS) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

export function mapApiClient(raw: Record<string, unknown>): Client {
  return {
    id: String(raw.id ?? ''),
    companyName: String(raw.companyName ?? ''),
    contactPerson: String(raw.contactPerson ?? ''),
    email: String(raw.email ?? ''),
    phone: String(raw.phone ?? ''),
    address: String(raw.address ?? ''),
    city: String(raw.city ?? ''),
    country: String(raw.country ?? ''),
    taxId: String(raw.taxId ?? ''),
    projectIds: Array.isArray(raw.projectIds) ? raw.projectIds.map(String) : [],
    status: raw.status === 'inactive' ? 'inactive' : 'active',
    ...(typeof raw.notes === 'string' ? { notes: raw.notes } : {}),
    createdAt: String(raw.createdAt ?? new Date(0).toISOString()),
  };
}

function queryString(params?: { page?: number; pageSize?: number; search?: string; status?: string }): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.search) query.set('search', params.search);
  if (params?.status === 'active' || params?.status === 'inactive') query.set('status', params.status);
  const value = query.toString();
  return value ? `?${value}` : '';
}

export const clientsApiService = {
  async list(params?: { page?: number; pageSize?: number; search?: string; status?: string }): Promise<PaginatedResult<Client>> {
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/clients${queryString(params)}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapApiClient) };
  },

  async getAll(): Promise<Client[]> {
    const rows = await apiRequest<Array<Record<string, unknown>>>('/clients/all');
    return rows.map(mapApiClient);
  },

  async getById(id: string): Promise<Client | null> {
    if (!isOpaqueId(id)) return null;
    try {
      return mapApiClient(await apiRequest<Record<string, unknown>>(`/clients/${id}`));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async create(payload: Omit<Client, 'id' | 'createdAt'>): Promise<Client> {
    const raw = await apiRequest<Record<string, unknown>>('/clients', {
      method: 'POST',
      body: pickClientFields(payload as unknown as Record<string, unknown>),
    });
    return mapApiClient(raw);
  },

  async update(id: string, updates: Partial<Client>): Promise<Client> {
    if (!isOpaqueId(id)) throw new Error('Identifiant client invalide pour l\'API.');
    const raw = await apiRequest<Record<string, unknown>>(`/clients/${id}`, {
      method: 'PATCH',
      body: pickClientFields(updates as Record<string, unknown>),
    });
    return mapApiClient(raw);
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant client invalide pour l\'API.');
    await apiRequest(`/clients/${id}`, { method: 'DELETE' });
  },

  async toggleStatus(id: string): Promise<Client> {
    const current = await this.getById(id);
    if (!current) throw new Error('Client introuvable.');
    return this.update(id, { status: current.status === 'active' ? 'inactive' : 'active' });
  },
};
