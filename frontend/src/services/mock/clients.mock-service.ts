import type { Client, PaginatedResult } from '@/types';
import { MOCK_CLIENTS } from '@/mocks/clients.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'clients';

function getClients(): Client[] { return storageGet<Client[]>(KEY, MOCK_CLIENTS); }
function save(data: Client[]): void { storageSet(KEY, data); }

export const clientsMockService = {
  async list(params?: { page?: number; pageSize?: number; search?: string; status?: string }): Promise<PaginatedResult<Client>> {
    await sleep();
    let data = getClients();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(c => c.companyName.toLowerCase().includes(q) || c.contactPerson.toLowerCase().includes(q));
    }
    if (params?.status) data = data.filter(c => c.status === params.status);
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(): Promise<Client[]> {
    await sleep(200);
    return getClients();
  },

  async getById(id: string): Promise<Client | null> {
    await sleep();
    return getClients().find(c => c.id === id) ?? null;
  },

  async create(payload: Omit<Client, 'id' | 'createdAt'>): Promise<Client> {
    await sleep(500);
    const clients = getClients();
    if (payload.email && clients.some(c => c.email.toLowerCase() === payload.email.toLowerCase())) {
      throw new Error('Un client avec cet email existe déjà.');
    }
    if (payload.taxId && clients.some(c => c.taxId.toLowerCase() === payload.taxId.toLowerCase())) {
      throw new Error('Un client avec cet identifiant fiscal existe déjà.');
    }
    const newClient: Client = { ...payload, id: generateId('cl'), createdAt: new Date().toISOString() };
    save([...clients, newClient]);
    return newClient;
  },

  async update(id: string, updates: Partial<Client>): Promise<Client> {
    await sleep(400);
    const clients = getClients();
    const idx = clients.findIndex(c => c.id === id);
    if (idx === -1) throw new Error('Client introuvable.');
    if (updates.email && clients.some(c => c.id !== id && c.email.toLowerCase() === updates.email!.toLowerCase())) {
      throw new Error('Un client avec cet email existe déjà.');
    }
    const updated: Client = { ...clients[idx], ...updates, id };
    clients[idx] = updated;
    save(clients);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    save(getClients().filter(c => c.id !== id));
  },

  async toggleStatus(id: string): Promise<Client> {
    await sleep(300);
    const client = getClients().find(c => c.id === id);
    if (!client) throw new Error('Client introuvable.');
    return this.update(id, { status: client.status === 'active' ? 'inactive' : 'active' });
  },

  resetToDefaults(): void { storageSet(KEY, MOCK_CLIENTS); },
};
