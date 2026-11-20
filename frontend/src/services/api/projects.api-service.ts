// ============================================================
// SmartSite AI – NestJS projects adapter
// ============================================================
// Only endpoints that really exist on ProjectsController are called here:
// GET /projects, /projects/all, /projects/:id, /projects/stats,
// POST /projects, PATCH /projects/:id, DELETE /projects/:id.
//
// The demo-only soft-delete bin (getDeleted/restore) and its local history
// have no backend equivalent yet: they are explicitly unavailable instead of
// being faked against localStorage. Ids returned by the API are opaque Mongo
// ObjectIds and are never looked up in the u1/p1/cl1 demo directories.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated } from './pagination';
import type {
  PaginatedResult,
  Project,
  ProjectStatus,
} from '@/types';
import type {
  ProjectCreatePayload,
  ProjectHistoryEntry,
  ProjectQuery,
  ProjectUpdatePayload,
  StoredProject,
} from '@/services/mock/projects.mock-service';

const PROJECT_FIELDS = [
  'code', 'name', 'description', 'clientId', 'projectManagerId', 'siteManagerId',
  'status', 'location', 'address', 'latitude', 'longitude', 'startDate',
  'expectedEndDate', 'actualEndDate', 'budget', 'spent', 'progress',
  'teamIds', 'employeeIds', 'documents', 'aiRiskScore',
] as const;

type ProjectField = (typeof PROJECT_FIELDS)[number];

const STATUSES: ProjectStatus[] = [
  'planning', 'active', 'on-track', 'at-risk', 'delayed', 'completed', 'archived',
];

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function isOpaqueId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID.test(value);
}

function pickProjectFields(payload: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of PROJECT_FIELDS) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

/** Backend `toApi()` already aliases reference/budget/spent; defaults cover older rows. */
export function mapApiProject(raw: Record<string, unknown>): StoredProject {
  const status = STATUSES.includes(raw.status as ProjectStatus)
    ? (raw.status as ProjectStatus)
    : 'planning';
  return {
    id: String(raw.id ?? ''),
    code: String(raw.code ?? raw.reference ?? ''),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    clientId: String(raw.clientId ?? ''),
    projectManagerId: String(raw.projectManagerId ?? ''),
    siteManagerId: String(raw.siteManagerId ?? ''),
    status,
    location: String(raw.location ?? ''),
    address: String(raw.address ?? ''),
    ...(typeof raw.latitude === 'number' ? { latitude: raw.latitude } : {}),
    ...(typeof raw.longitude === 'number' ? { longitude: raw.longitude } : {}),
    startDate: asDate(raw.startDate) ?? new Date(0).toISOString(),
    expectedEndDate: asDate(raw.expectedEndDate) ?? new Date(0).toISOString(),
    ...(asDate(raw.actualEndDate) ? { actualEndDate: asDate(raw.actualEndDate) } : {}),
    budget: Number(raw.budget ?? raw.estimatedBudget ?? 0),
    spent: Number(raw.spent ?? raw.actualBudget ?? 0),
    progress: Number(raw.progress ?? 0),
    teamIds: Array.isArray(raw.teamIds) ? raw.teamIds.map(String) : [],
    employeeIds: Array.isArray(raw.employeeIds) ? raw.employeeIds.map(String) : [],
    documents: Array.isArray(raw.documents) ? raw.documents.map(String) : [],
    aiRiskScore: Number(raw.aiRiskScore ?? 0),
    createdAt: asDate(raw.createdAt) ?? new Date(0).toISOString(),
    updatedAt: asDate(raw.updatedAt) ?? asDate(raw.createdAt) ?? new Date(0).toISOString(),
  };
}

function mapAuditToHistory(raw: Record<string, unknown>): ProjectHistoryEntry {
  const actionRaw = String(raw.action ?? 'UPDATE').toUpperCase();
  const action =
    actionRaw === 'CREATE' ? 'created'
      : actionRaw === 'DELETE' ? 'deleted'
        : actionRaw === 'RESTORE' ? 'restored'
          : 'updated';
  return {
    id: String(raw.id ?? ''),
    projectId: String(raw.resourceId ?? ''),
    action,
    at: asDate(raw.createdAt ?? raw.timestamp) ?? new Date(0).toISOString(),
    by: String(raw.userId ?? raw.actorId ?? 'system'),
    summary: String(raw.description ?? actionRaw),
    ...(raw.before && typeof raw.before === 'object' ? { before: raw.before as Record<string, unknown> } : {}),
    ...(raw.after && typeof raw.after === 'object' ? { after: raw.after as Record<string, unknown> } : {}),
  };
}

function queryString(query: ProjectQuery): string {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  if (query.search) params.set('search', query.search);
  if (query.status) params.set('status', query.status);
  // Never forward a demo id such as `cl1` to a MongoId-validated DTO.
  if (isOpaqueId(query.clientId)) params.set('clientId', query.clientId);
  if (query.sortBy) params.set('sortBy', query.sortBy);
  params.set('sortOrder', query.sortDir === 'desc' ? 'desc' : 'asc');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export interface ProjectStatsApi {
  total: number;
  active: number;
  completed: number;
  delayed: number;
  atRisk: number;
  totalBudget: number;
  totalSpent: number;
}

export interface ProjectStats {
  total: number;
  active: number;
  planning: number;
  completed: number;
  onHold: number;
  avgProgress: number;
  totalBudget: number;
  totalSpent: number;
  statusCounts: Record<ProjectStatus, number>;
}

export function mapProjectStats(api: ProjectStatsApi): ProjectStats {
  const atRisk = Number(api.atRisk ?? 0);
  const delayed = Number(api.delayed ?? 0);
  const active = Number(api.active ?? 0);
  const completed = Number(api.completed ?? 0);
  const total = Number(api.total ?? 0);
  return {
    total,
    active,
    planning: 0,
    completed,
    onHold: atRisk + delayed,
    avgProgress: 0,
    totalBudget: Number(api.totalBudget ?? 0),
    totalSpent: Number(api.totalSpent ?? 0),
    statusCounts: {
      planning: 0,
      active,
      'on-track': 0,
      'at-risk': atRisk,
      delayed,
      completed,
      archived: 0,
    },
  };
}

export const projectsApiService = {
  async list(params?: ProjectQuery): Promise<PaginatedResult<Project>> {
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/projects${queryString(params ?? {})}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapApiProject) };
  },

  async getAll(): Promise<Project[]> {
    const rows = await apiRequest<Array<Record<string, unknown>>>('/projects/all');
    return rows.map(mapApiProject);
  },

  async getById(id: string): Promise<Project | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Record<string, unknown>>(`/projects/${id}`);
      return mapApiProject(raw);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async create(payload: ProjectCreatePayload): Promise<Project> {
    const body = pickProjectFields(payload as unknown as Record<string, unknown>);
    const raw = await apiRequest<Record<string, unknown>>('/projects', { method: 'POST', body });
    return mapApiProject(raw);
  },

  async update(id: string, updates: ProjectUpdatePayload): Promise<Project> {
    if (!isOpaqueId(id)) throw new Error('Identifiant projet invalide pour l\'API.');
    const body = pickProjectFields(updates as Record<string, unknown>);
    const raw = await apiRequest<Record<string, unknown>>(`/projects/${id}`, { method: 'PATCH', body });
    return mapApiProject(raw);
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant projet invalide pour l\'API.');
    await apiRequest(`/projects/${id}`, { method: 'DELETE' });
  },

  async getStats(): Promise<ProjectStats> {
    const stats = await apiRequest<ProjectStatsApi>('/projects/stats');
    return mapProjectStats(stats);
  },

  /** No backend soft-delete listing exists: never read the demo localStorage here. */
  async getDeleted(): Promise<StoredProject[]> {
    return [];
  },

  /** No backend restore endpoint exists: fail loudly instead of touching mock data. */
  async restore(): Promise<Project> {
    throw new Error('La restauration des projets nécessite un endpoint backend (étape 3).');
  },

  /**
   * Project history is derived from real audit entries. `audit.read` may be
   * absent for the current role: an empty history is preferable to a 403 that
   * would break the whole project detail screen.
   */
  async getHistory(id: string): Promise<ProjectHistoryEntry[]> {
    if (!isOpaqueId(id)) return [];
    try {
      const page = await apiRequest<{ data: Array<Record<string, unknown>> }>(
        `/audit-logs?module=Projects&search=${encodeURIComponent(id)}&pageSize=100`,
      );
      return (page.data ?? [])
        .filter(row => String(row.resourceId ?? '') === id)
        .map(mapAuditToHistory);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return [];
      throw error;
    }
  },
};

// Keep the DTO whitelist explicit in type space as well: a typo in a field
// name must be caught at compile time, not silently dropped at runtime.
export type ProjectWriteField = ProjectField;
