// ============================================================
// SmartSite AI – NestJS progress (relevés d'avancement) adapter
// ============================================================
// Only endpoints that really exist on ProgressController are called:
// GET /progress, /progress/stats, /progress/:id ; POST /progress,
// POST /progress/:id/validate ; DELETE /progress/:id. History is derived
// from the real /audit-logs endpoint (module=Progress), the same way the
// project and employee adapters derive theirs.
//
// Differences from the demo service are explicit, never silently faked:
//  - CreateProgressUpdateDto has ONE optional taskId, while demo accepts a
//    taskIds[] selection. API mode sends the first selected task only.
//  - reportedById / validated / materialIds are set by the backend (or do
//    not exist) and are never sent.
//  - validate() takes no validatedById: the actor comes from the token.
//  - No materials-by-report endpoint exists, so that decoration stays empty.
// No localStorage and no invented endpoint.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated } from './pagination';
import type { StockMovement } from '@/types';
import type {
  ProgressHistoryEntry,
  StoredProgressUpdate,
} from '@/services/mock/planning.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const MAX_PAGES = 100;

/** Exact CreateProgressUpdateDto whitelist. */
const PROGRESS_FIELDS = [
  'projectId', 'taskId', 'progressPercent', 'description', 'photos', 'reportDate',
] as const;

function isOpaqueId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID.test(value);
}

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function mapApiProgress(raw: Record<string, unknown>): StoredProgressUpdate {
  const taskId = isOpaqueId(raw.taskId) ? raw.taskId : undefined;
  const id = String(raw.id ?? '');
  return {
    id,
    projectId: String(raw.projectId ?? ''),
    ...(taskId ? { taskId } : {}),
    reportedById: String(raw.reportedById ?? ''),
    progressPercent: Number(raw.progressPercent ?? 0) || 0,
    description: String(raw.description ?? ''),
    photos: Array.isArray(raw.photos) ? raw.photos.map(String) : [],
    reportDate: asDate(raw.reportDate) ?? String(raw.reportDate ?? ''),
    validated: raw.validated === true,
    ...(isOpaqueId(raw.validatedById) ? { validatedById: raw.validatedById } : {}),
    createdAt: asDate(raw.createdAt) ?? String(raw.createdAt ?? ''),
    // Demo-only decorations: derived from the single API taskId; materials
    // have no report-scoped backend endpoint in this batch.
    taskIds: taskId ? [taskId] : [],
    materialIds: [],
  };
}

export function mapAuditToProgressHistory(raw: Record<string, unknown>): ProgressHistoryEntry {
  const actionRaw = String(raw.action ?? 'UPDATE').toUpperCase();
  const action: ProgressHistoryEntry['action'] =
    actionRaw === 'CREATE' ? 'created'
      : actionRaw === 'APPROVE' || actionRaw === 'VALIDATE' ? 'validated'
        : actionRaw === 'DELETE' ? 'deleted'
          : 'updated';
  return {
    id: String(raw.id ?? ''),
    reportId: String(raw.resourceId ?? ''),
    action,
    at: asDate(raw.createdAt ?? raw.timestamp) ?? new Date(0).toISOString(),
    by: String(raw.userId ?? raw.actorId ?? 'system'),
    summary: String(raw.description ?? actionRaw),
  };
}

function buildProgressBody(payload: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of PROGRESS_FIELDS) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  // Demo sends taskIds[]; backend accepts a single taskId. Pick the first
  // selected task instead of dropping the selection entirely.
  if (body.taskId === undefined && Array.isArray(payload.taskIds)) {
    body.taskId = payload.taskIds[0];
  }
  if (!isOpaqueId(body.projectId)) {
    throw new Error('Identifiant projet invalide pour l’API.');
  }
  if (body.taskId !== undefined) {
    if (!isOpaqueId(body.taskId)) delete body.taskId;
  }
  const percent = Number(body.progressPercent);
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new Error('Le pourcentage d’avancement doit être un entier entre 0 et 100.');
  }
  body.progressPercent = percent;
  if (typeof body.description !== 'string'
    || body.description.trim().length < 3
    || body.description.length > 4000) {
    throw new Error('La description du relevé est invalide pour l’API.');
  }
  body.description = body.description.trim();
  if (body.photos !== undefined) {
    body.photos = Array.isArray(body.photos) ? body.photos.map(String) : [];
  }
  if (body.reportDate !== undefined) {
    const iso = asDate(body.reportDate);
    if (!iso) throw new Error('Date du relevé invalide pour l’API.');
    body.reportDate = iso;
  }
  return body;
}

function listQuery(params?: { page?: number; pageSize?: number; projectId?: string; validated?: boolean }): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(Math.min(100, params.pageSize)));
  if (params?.projectId && isOpaqueId(params.projectId)) query.set('projectId', params.projectId);
  if (params?.validated !== undefined) query.set('validated', String(params.validated));
  return query.toString();
}

export const progressApiService = {
  async list(params?: Parameters<typeof listQuery>[0]) {
    const qs = listQuery(params);
    const page = await apiRequest<{
      data: Array<Record<string, unknown>>;
      meta?: Record<string, unknown>;
    }>(`/progress${qs ? `?${qs}` : ''}`);
    const mapped = toPaginated(page, params?.pageSize ?? 20);
    return { ...mapped, data: mapped.data.map(mapApiProgress) };
  },

  /** No /progress/all route: page through the real list endpoint. */
  async getAll(projectId?: string): Promise<StoredProgressUpdate[]> {
    const rows: StoredProgressUpdate[] = [];
    for (let pageNumber = 1; pageNumber <= MAX_PAGES; pageNumber += 1) {
      const qs = listQuery({ page: pageNumber, pageSize: 100, projectId });
      const response = await apiRequest<{
        data: Array<Record<string, unknown>>;
        meta?: Record<string, unknown>;
      }>(`/progress?${qs}`);
      const result = toPaginated(response, 100);
      rows.push(...result.data.map(mapApiProgress));
      if (result.data.length === 0 || pageNumber >= result.totalPages) break;
    }
    return rows;
  },

  async getById(id: string): Promise<StoredProgressUpdate | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Record<string, unknown>>(`/progress/${id}`);
      return mapApiProgress(raw);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  /** Backend stats shape is kept as-is; the UI only reads total/validated. */
  async getStats(projectId?: string): Promise<{
    total: number; validated: number; pending: number; averageProgress: number;
  }> {
    const qs = projectId && isOpaqueId(projectId)
      ? `?projectId=${encodeURIComponent(projectId)}`
      : '';
    return apiRequest<{
      total: number; validated: number; pending: number; averageProgress: number;
    }>(`/progress/stats${qs}`);
  },

  async create(payload: Record<string, unknown>): Promise<StoredProgressUpdate> {
    const body = buildProgressBody(payload);
    const raw = await apiRequest<Record<string, unknown>>('/progress', {
      method: 'POST',
      body,
    });
    return mapApiProgress(raw);
  },

  /** The authenticated actor is the validator; no validatedById is sent. */
  async validate(id: string): Promise<StoredProgressUpdate> {
    if (!isOpaqueId(id)) throw new Error('Identifiant relevé invalide pour l’API.');
    const raw = await apiRequest<Record<string, unknown>>(`/progress/${id}/validate`, {
      method: 'POST',
    });
    return mapApiProgress(raw);
  },

  /** Backend refuses to delete a validated report (traçabilité). */
  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant relevé invalide pour l’API.');
    await apiRequest(`/progress/${id}`, { method: 'DELETE' });
  },

  /**
   * Report history is derived from real audit entries. `audit.read` may be
   * absent for the current role: an empty history is preferable to a 403 that
   * would break the whole detail dialog.
   */
  async getHistory(id: string): Promise<ProgressHistoryEntry[]> {
    if (!isOpaqueId(id)) return [];
    try {
      const page = await apiRequest<{ data: Array<Record<string, unknown>> }>(
        `/audit-logs?module=Progress&search=${encodeURIComponent(id)}&pageSize=100`,
      );
      return (page.data ?? [])
        .filter(row => String(row.resourceId ?? '') === id)
        .map(mapAuditToProgressHistory);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return [];
      throw error;
    }
  },

  /** No report-scoped materials endpoint exists: never invent one. */
  async getMaterials(): Promise<StockMovement[]> {
    return [];
  },
};

export type ProgressWriteField = (typeof PROGRESS_FIELDS)[number];
