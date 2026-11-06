import type { Incident, PaginatedResult } from '@/types';
import { MOCK_INCIDENTS, MOCK_INCIDENT_COORDS, type IncidentCoords } from '@/mocks/incidents.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'incidents';
const COORD_KEY = 'incident_coords';
const TRANSITIONS_KEY = 'incident_transitions';

export interface IncidentTransition {
  from: string | null;
  to: string;
  at: string;
  byId: string;
  note?: string;
}

function getIncidents(): Incident[] { return storageGet<Incident[]>(KEY, MOCK_INCIDENTS); }
function save(d: Incident[]): void { storageSet(KEY, d); }
function getCoordsMap(): Record<string, IncidentCoords> { return storageGet<Record<string, IncidentCoords>>(COORD_KEY, MOCK_INCIDENT_COORDS); }
function saveCoordsMap(d: Record<string, IncidentCoords>): void { storageSet(COORD_KEY, d); }
function getTransitionsMap(): Record<string, IncidentTransition[]> { return storageGet<Record<string, IncidentTransition[]>>(TRANSITIONS_KEY, {}); }
function saveTransitionsMap(d: Record<string, IncidentTransition[]>): void { storageSet(TRANSITIONS_KEY, d); }

export const incidentsMockService = {
  async list(params?: {
    page?: number; pageSize?: number; search?: string; projectId?: string;
    category?: string; severity?: string; status?: string;
  }): Promise<PaginatedResult<Incident>> {
    await sleep();
    let data = getIncidents();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(i => i.title.toLowerCase().includes(q) || i.reference.toLowerCase().includes(q));
    }
    if (params?.projectId) data = data.filter(i => i.projectId === params.projectId);
    if (params?.category) data = data.filter(i => i.category === params.category);
    if (params?.severity) data = data.filter(i => i.severity === params.severity);
    if (params?.status) data = data.filter(i => i.status === params.status);
    data = data.sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getById(id: string): Promise<Incident | null> {
    await sleep();
    return getIncidents().find(i => i.id === id) ?? null;
  },

  async create(payload: Omit<Incident, 'id' | 'createdAt' | 'updatedAt'>, coords?: IncidentCoords | null): Promise<Incident> {
    await sleep(500);
    const newInc: Incident = {
      ...payload,
      id: generateId('inc'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    save([...getIncidents(), newInc]);
    if (coords) {
      const map = getCoordsMap();
      map[newInc.id] = coords;
      saveCoordsMap(map);
    }
    const tmap = getTransitionsMap();
    tmap[newInc.id] = [{ from: null, to: newInc.status, at: newInc.createdAt, byId: newInc.reportedById, note: 'Déclaration' }];
    saveTransitionsMap(tmap);
    return newInc;
  },

  async update(id: string, updates: Partial<Incident>): Promise<Incident> {
    await sleep(400);
    const incidents = getIncidents();
    const idx = incidents.findIndex(i => i.id === id);
    if (idx === -1) throw new Error('Incident introuvable.');
    const updated: Incident = { ...incidents[idx], ...updates, id, updatedAt: new Date().toISOString() };
    incidents[idx] = updated;
    save(incidents);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    save(getIncidents().filter(i => i.id !== id));
    const map = getCoordsMap();
    if (map[id]) {
      delete map[id];
      saveCoordsMap(map);
    }
    const tmap = getTransitionsMap();
    if (tmap[id]) {
      delete tmap[id];
      saveTransitionsMap(tmap);
    }
  },

  async getCoords(id: string): Promise<IncidentCoords | null> {
    await sleep(120);
    return getCoordsMap()[id] ?? null;
  },

  async setCoords(id: string, coords: IncidentCoords): Promise<void> {
    await sleep(120);
    const map = getCoordsMap();
    map[id] = coords;
    saveCoordsMap(map);
  },

  async listTransitions(id: string): Promise<IncidentTransition[]> {
    await sleep(120);
    return getTransitionsMap()[id] ?? [];
  },

  async changeStatus(id: string, to: Incident['status'], byId: string, note?: string): Promise<Incident> {
    await sleep(400);
    const incident = await this.getById(id);
    if (!incident) throw new Error('Incident introuvable.');
    const updated = await this.update(id, { status: to });
    const map = getTransitionsMap();
    const list = map[id] ?? [];
    list.push({ from: incident.status, to, at: new Date().toISOString(), byId, note });
    map[id] = list;
    saveTransitionsMap(map);
    return updated;
  },

  async addCorrectiveAction(id: string, action: Omit<Incident['correctiveActions'][number], 'id'>): Promise<Incident> {
    await sleep(300);
    const incident = await this.getById(id);
    if (!incident) throw new Error('Incident introuvable.');
    const next = [...incident.correctiveActions, { ...action, id: generateId('ca') }];
    return this.update(id, { correctiveActions: next });
  },

  async updateCorrectiveAction(id: string, actionId: string, patch: Partial<Incident['correctiveActions'][number]>): Promise<Incident> {
    await sleep(300);
    const incident = await this.getById(id);
    if (!incident) throw new Error('Incident introuvable.');
    const next = incident.correctiveActions.map(a => a.id === actionId ? { ...a, ...patch, id: actionId } : a);
    return this.update(id, { correctiveActions: next });
  },

  async deleteCorrectiveAction(id: string, actionId: string): Promise<Incident> {
    await sleep(300);
    const incident = await this.getById(id);
    if (!incident) throw new Error('Incident introuvable.');
    return this.update(id, { correctiveActions: incident.correctiveActions.filter(a => a.id !== actionId) });
  },

  async getStats(): Promise<{
    total: number; open: number; critical: number; investigating: number; resolved: number; totalInjuries: number;
  }> {
    await sleep(200);
    const incidents = getIncidents();
    return {
      total: incidents.length,
      open: incidents.filter(i => i.status === 'open').length,
      critical: incidents.filter(i => i.severity === 'critical').length,
      investigating: incidents.filter(i => i.status === 'investigating').length,
      resolved: incidents.filter(i => i.status === 'resolved' || i.status === 'closed').length,
      totalInjuries: incidents.reduce((s, i) => s + i.injuryCount, 0),
    };
  },

  resetToDefaults(): void {
    storageSet(KEY, MOCK_INCIDENTS);
    storageSet(COORD_KEY, MOCK_INCIDENT_COORDS);
    storageSet(TRANSITIONS_KEY, {});
  },
};
