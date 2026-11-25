// ============================================================
// SmartSite AI – NestJS incidents adapter
// ============================================================
// Mirrors IncidentsController. Demo ids are never sent to the API; backend
// ObjectIds are kept opaque. The only imports from the mock side are types.
// Demo-only extras without a backend route (coords, transitions, action
// deletion, QHSE role pushes) return safe empty values or fail explicitly.
// ============================================================
import type { IncidentCoords } from '@/mocks/incidents.mock';
import { apiRequest, ApiError } from '@/lib/api';
import type {
  IncidentOverdueAlert,
  IncidentTransition,
} from '@/services/mock/incidents.mock-service';
import type {
  CorrectiveAction,
  Incident,
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  PaginatedResult,
} from '@/types';
import { toPaginated } from './pagination';
import { usersApiService } from './users.api-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const isOpaqueId = (value: string): boolean => OBJECT_ID.test(value);

const CATEGORIES: IncidentCategory[] = ['safety', 'equipment', 'human', 'environmental', 'material'];
const SEVERITIES: IncidentSeverity[] = ['low', 'medium', 'high', 'critical'];
const STATUSES: IncidentStatus[] = ['open', 'investigating', 'resolved', 'closed'];
const ACTION_STATUSES: CorrectiveAction['status'][] = ['pending', 'in_progress', 'completed'];

const INCIDENT_FIELDS = [
  'title', 'description', 'category', 'severity', 'projectId', 'location',
  'injuryCount', 'damageEstimate', 'photos', 'reportedAt',
] as const;
const ACTION_FIELDS = ['description', 'assignedToId', 'dueDate', 'status'] as const;

function pickFields(
  payload: Record<string, unknown>,
  fields: readonly string[],
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

function asNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function isOverdue(action: CorrectiveAction): boolean {
  return action.status !== 'completed' && new Date(action.dueDate).getTime() < Date.now();
}

function mapApiAction(raw: unknown): CorrectiveAction {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const status: CorrectiveAction['status'] = ACTION_STATUSES.includes(value.status as CorrectiveAction['status'])
    ? (value.status as CorrectiveAction['status'])
    : 'pending';
  return {
    id: String(value.id ?? ''),
    description: String(value.description ?? ''),
    assignedToId: String(value.assignedToId ?? ''),
    dueDate: asDate(value.dueDate) ?? new Date(0).toISOString(),
    status,
    ...(asDate(value.completedAt) ? { completedAt: asDate(value.completedAt) } : {}),
  };
}

/** Maps a serialized Mongo incident to the frontend shape, with safe defaults. */
export function mapApiIncident(raw: Record<string, unknown>): Incident {
  const category: IncidentCategory = CATEGORIES.includes(raw.category as IncidentCategory)
    ? (raw.category as IncidentCategory)
    : 'safety';
  const severity: IncidentSeverity = SEVERITIES.includes(raw.severity as IncidentSeverity)
    ? (raw.severity as IncidentSeverity)
    : 'medium';
  const status: IncidentStatus = STATUSES.includes(raw.status as IncidentStatus)
    ? (raw.status as IncidentStatus)
    : 'open';
  const createdAt = asDate(raw.createdAt) ?? new Date(0).toISOString();
  const updatedAt = asDate(raw.updatedAt) ?? createdAt;

  return {
    id: String(raw.id ?? ''),
    reference: String(raw.reference ?? ''),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    category,
    severity,
    status,
    projectId: String(raw.projectId ?? ''),
    location: String(raw.location ?? ''),
    reportedById: String(raw.reportedById ?? ''),
    reportedAt: asDate(raw.reportedAt) ?? createdAt,
    injuryCount: asNumber(raw.injuryCount),
    ...(raw.damageEstimate !== undefined && raw.damageEstimate !== null
      ? { damageEstimate: asNumber(raw.damageEstimate) }
      : {}),
    correctiveActions: Array.isArray(raw.correctiveActions)
      ? raw.correctiveActions.map(mapApiAction)
      : [],
    photos: Array.isArray(raw.photos) ? raw.photos.map(String) : [],
    createdAt,
    updatedAt,
  };
}

function queryString(params?: {
  page?: number; pageSize?: number; search?: string; projectId?: string;
  category?: string; severity?: string; status?: string;
}): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  // The backend caps page/limit at 100; the demo's 500-row reads are clamped.
  if (params?.pageSize) query.set('pageSize', String(Math.min(100, params.pageSize)));
  if (params?.search) query.set('search', params.search);
  if (params?.projectId && isOpaqueId(params.projectId)) query.set('projectId', params.projectId);
  if (params?.category && CATEGORIES.includes(params.category as IncidentCategory)) {
    query.set('category', params.category);
  }
  if (params?.severity && SEVERITIES.includes(params.severity as IncidentSeverity)) {
    query.set('severity', params.severity);
  }
  if (params?.status && STATUSES.includes(params.status as IncidentStatus)) {
    query.set('status', params.status);
  }
  const value = query.toString();
  return value ? `?${value}` : '';
}

interface ApiIncidentStats {
  total?: number;
  injuries?: number;
  byStatus?: Record<string, number>;
  bySeverity?: Record<string, number>;
}

export const incidentsApiService = {
  async list(params?: {
    page?: number; pageSize?: number; search?: string; projectId?: string;
    category?: string; severity?: string; status?: string; overdueOnly?: boolean;
  }): Promise<PaginatedResult<Incident>> {
    const page = await apiRequest<{
      data: Array<Record<string, unknown>>;
      meta?: Record<string, unknown>;
    }>(`/incidents${queryString(params)}`);
    const mapped = toPaginated(page, Math.min(100, params?.pageSize ?? 10));
    const data = mapped.data.map(mapApiIncident);
    if (!params?.overdueOnly) return { ...mapped, data };
    const overdue = data.filter(incident => incident.correctiveActions.some(isOverdue));
    return { ...mapped, data: overdue, total: overdue.length };
  },

  async getById(id: string): Promise<Incident | null> {
    if (!isOpaqueId(id)) return null;
    try {
      return mapApiIncident(await apiRequest<Record<string, unknown>>(`/incidents/${id}`));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  /** Real user rows only; demo user ids resolve to null. */
  async getActorById(id: string) {
    return usersApiService.getById(id);
  },

  async create(
    payload: Omit<Incident, 'id' | 'createdAt' | 'updatedAt'>,
    _coords?: IncidentCoords | null,
  ): Promise<Incident> {
    // The backend owns reference/status/reporter and has no coords field.
    const raw = await apiRequest<Record<string, unknown>>('/incidents', {
      method: 'POST',
      body: pickFields(payload as unknown as Record<string, unknown>, INCIDENT_FIELDS),
    });
    let incident = mapApiIncident(raw);
    // Immediate measures become real actions when the assignee is a real user.
    for (const action of payload.correctiveActions ?? []) {
      if (!isOpaqueId(action.assignedToId)) continue;
      incident = await this.addCorrectiveAction(incident.id, action);
    }
    return incident;
  },

  async update(id: string, updates: Partial<Incident>): Promise<Incident> {
    if (!isOpaqueId(id)) throw new Error('Identifiant incident invalide pour l\'API.');
    if (updates.status) return this.changeStatus(id, updates.status);
    const raw = await apiRequest<Record<string, unknown>>(`/incidents/${id}`, {
      method: 'PATCH',
      body: pickFields(updates as Record<string, unknown>, INCIDENT_FIELDS),
    });
    return mapApiIncident(raw);
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant incident invalide pour l\'API.');
    await apiRequest(`/incidents/${id}`, { method: 'DELETE' });
  },

  /** No coordinate endpoint exists: never fall back to MOCK_INCIDENT_COORDS. */
  async getCoords(_id: string): Promise<IncidentCoords | null> {
    return null;
  },

  async setCoords(_id: string, _coords: IncidentCoords): Promise<void> {
    // Explicit no-op: coordinates are not persisted by the NestJS API.
  },

  /** No transition-log endpoint exists. */
  async listTransitions(_id: string): Promise<IncidentTransition[]> {
    return [];
  },

  /** The backend derives the actor from the bearer token and owns the rules. */
  async changeStatus(id: string, to: IncidentStatus, _byId?: string, _note?: string): Promise<Incident> {
    if (!isOpaqueId(id)) throw new Error('Identifiant incident invalide pour l\'API.');
    const raw = await apiRequest<Record<string, unknown>>(`/incidents/${id}/transition`, {
      method: 'PATCH',
      body: { status: to },
    });
    return mapApiIncident(raw);
  },

  async addCorrectiveAction(id: string, action: Omit<CorrectiveAction, 'id'>): Promise<Incident> {
    if (!isOpaqueId(id)) throw new Error('Identifiant incident invalide pour l\'API.');
    const raw = await apiRequest<Record<string, unknown>>(`/incidents/${id}/corrective-actions`, {
      method: 'POST',
      body: pickFields(action as unknown as Record<string, unknown>, ACTION_FIELDS),
    });
    return mapApiIncident(raw);
  },

  async updateCorrectiveAction(
    id: string,
    actionId: string,
    patch: Partial<CorrectiveAction>,
  ): Promise<Incident> {
    if (!isOpaqueId(id) || !isOpaqueId(actionId)) {
      throw new Error('Identifiant d\'action corrective invalide pour l\'API.');
    }
    const current = await this.getById(id);
    const existing = current?.correctiveActions.find(action => action.id === actionId);
    if (!existing) throw new Error('Action corrective introuvable.');
    // The API's PATCH DTO requires all mandatory fields, so merge the patch.
    const body = {
      description: patch.description ?? existing.description,
      assignedToId: patch.assignedToId ?? existing.assignedToId,
      dueDate: patch.dueDate ?? existing.dueDate,
      status: patch.status ?? existing.status,
    };
    const raw = await apiRequest<Record<string, unknown>>(
      `/incidents/${id}/corrective-actions/${actionId}`,
      { method: 'PATCH', body },
    );
    return mapApiIncident(raw);
  },

  /** No delete route for actions: fail explicitly instead of pretending. */
  async deleteCorrectiveAction(_id: string, _actionId: string): Promise<Incident> {
    throw new Error('Suppression d\'action corrective indisponible via l\'API.');
  },

  /** Derived from real API rows; no mock alerts and no role-based push. */
  async getOverdueAlerts(): Promise<IncidentOverdueAlert[]> {
    const incidents: Incident[] = [];
    let pageNumber = 1;
    while (true) {
      const result = await this.list({ page: pageNumber, pageSize: 100 });
      incidents.push(...result.data);
      if (pageNumber >= (result.totalPages || 1)) break;
      pageNumber += 1;
    }
    const now = Date.now();
    return incidents.flatMap(incident =>
      incident.correctiveActions.filter(isOverdue).map(action => ({
        incidentId: incident.id,
        incidentReference: incident.reference,
        incidentTitle: incident.title,
        actionId: action.id,
        description: action.description,
        dueDate: action.dueDate,
        assignedToId: action.assignedToId,
        daysLate: Math.max(1, Math.ceil((now - new Date(action.dueDate).getTime()) / 86_400_000)),
      })),
    ).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  },

  /** Returning the derived alerts keeps the UI informed without mock pushes. */
  async notifyOverdueAlerts(): Promise<IncidentOverdueAlert[]> {
    return this.getOverdueAlerts();
  },

  async getStats(): Promise<{
    total: number; open: number; critical: number; investigating: number;
    resolved: number; totalInjuries: number; overdue: number;
  }> {
    const [rawAlerts, stats] = await Promise.all([
      this.getOverdueAlerts(),
      apiRequest<ApiIncidentStats>('/incidents/stats'),
    ]);
    const byStatus = stats?.byStatus ?? {};
    const bySeverity = stats?.bySeverity ?? {};
    return {
      total: asNumber(stats?.total),
      open: asNumber(byStatus.open),
      critical: asNumber(bySeverity.critical),
      investigating: asNumber(byStatus.investigating),
      resolved: asNumber(byStatus.resolved) + asNumber(byStatus.closed),
      totalInjuries: asNumber(stats?.injuries),
      overdue: rawAlerts.length,
    };
  },
};
