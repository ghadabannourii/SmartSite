// ============================================================
// SmartSite AI – NestJS tasks adapter (planning board)
// ============================================================
// Only endpoints that really exist on TasksController are called here:
// GET /tasks, /tasks/stats, /tasks/:id ; POST /tasks ; PATCH /tasks/:id,
// PATCH /tasks/:id/status ; DELETE /tasks/:id ; and the three comment routes
// GET/POST /tasks/:id/comments + DELETE /tasks/:id/comments/:commentId.
// There is no /tasks/all route, so getAll() pages through the real list
// endpoint (100 per page).
//
// The backend enforces 13 allowed status transitions and validates all
// ObjectId references. Demo-only fields (isLate, comments on write) are
// never sent; isLate is recomputed locally from the API dueDate/status.
// POST /comments accepts only { content }: the author always comes from the
// signed JWT, never from a caller-supplied userId. No localStorage and no
// invented endpoint.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated } from './pagination';
import type { PaginatedResult, TaskComment, TaskPriority, TaskStatus } from '@/types';
import type { StoredTask } from '@/services/mock/planning.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'BLOCKED', 'CANCELLED'];
const PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const MAX_PAGES = 100;

/** Exact CreateTaskDto / UpdateTaskDto whitelist (isLate/comments excluded). */
const TASK_FIELDS = [
  'title', 'description', 'projectId', 'parentTaskId', 'status', 'priority',
  'assigneeIds', 'teamId', 'startDate', 'dueDate', 'progress', 'dependencies', 'tags',
] as const;

function isOpaqueId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID.test(value);
}

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function isLateFrom(raw: Record<string, unknown>): boolean {
  const status = raw.status;
  const due = asDate(raw.dueDate);
  return (status !== 'DONE' && status !== 'CANCELLED') && !!due && new Date(due).getTime() < Date.now();
}

function mapApiComment(raw: Record<string, unknown>, taskId: string): TaskComment {
  return {
    id: String(raw.id ?? ''),
    taskId: String(raw.taskId ?? taskId),
    userId: String(raw.userId ?? ''),
    content: String(raw.content ?? ''),
    createdAt: String(raw.createdAt ?? ''),
  };
}

export function mapApiTask(raw: Record<string, unknown>): StoredTask {
  const status = STATUSES.includes(raw.status as TaskStatus) ? raw.status as TaskStatus : 'TODO';
  const priority = PRIORITIES.includes(raw.priority as TaskPriority)
    ? raw.priority as TaskPriority
    : 'MEDIUM';
  const id = String(raw.id ?? '');
  return {
    id,
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    projectId: String(raw.projectId ?? ''),
    ...(isOpaqueId(raw.parentTaskId) ? { parentTaskId: raw.parentTaskId } : {}),
    status,
    priority,
    assigneeIds: Array.isArray(raw.assigneeIds) ? raw.assigneeIds.map(String) : [],
    ...(isOpaqueId(raw.teamId) ? { teamId: raw.teamId } : {}),
    startDate: String(raw.startDate ?? ''),
    dueDate: String(raw.dueDate ?? ''),
    ...(raw.completedAt ? { completedAt: String(raw.completedAt) } : {}),
    progress: Number(raw.progress ?? 0) || 0,
    dependencies: Array.isArray(raw.dependencies) ? raw.dependencies.map(String) : [],
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    comments: Array.isArray(raw.comments)
      ? raw.comments
          .filter((comment): comment is Record<string, unknown> => !!comment && typeof comment === 'object')
          .map(comment => mapApiComment(comment, id))
      : [],
    createdAt: String(raw.createdAt ?? ''),
    updatedAt: String(raw.updatedAt ?? ''),
    isLate: isLateFrom(raw),
  };
}

function buildTaskBody(payload: Record<string, unknown>, creating: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of TASK_FIELDS) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  // Never forward a demo id (p1/e1/tk1) to an @IsMongoId() validator.
  if (creating && !isOpaqueId(body.projectId)) {
    throw new Error('Identifiant projet invalide pour l’API.');
  }
  if (!creating && body.projectId !== undefined && !isOpaqueId(body.projectId)) {
    throw new Error('Identifiant projet invalide pour l’API.');
  }
  for (const field of ['parentTaskId', 'teamId'] as const) {
    if (body[field] !== undefined && !isOpaqueId(body[field])) delete body[field];
  }
  for (const field of ['assigneeIds', 'dependencies'] as const) {
    if (body[field] !== undefined) {
      body[field] = (Array.isArray(body[field]) ? body[field] : []).filter(isOpaqueId);
    }
  }
  if (body.status !== undefined && !STATUSES.includes(body.status as TaskStatus)) {
    throw new Error('Statut de tâche invalide pour l’API.');
  }
  if (body.priority !== undefined && !PRIORITIES.includes(body.priority as TaskPriority)) {
    throw new Error('Priorité de tâche invalide pour l’API.');
  }
  for (const field of ['startDate', 'dueDate'] as const) {
    if (body[field] !== undefined) {
      const iso = asDate(body[field]);
      if (!iso) throw new Error(`Date ${field} invalide pour l’API.`);
      body[field] = iso;
    }
  }
  if (body.tags !== undefined) {
    body.tags = Array.isArray(body.tags) ? body.tags.map(String) : [];
  }
  return body;
}

function taskQuery(params?: {
  page?: number; pageSize?: number; projectId?: string; status?: string;
  assigneeId?: string; priority?: string; search?: string;
}): string {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(Math.min(100, params.pageSize)));
  if (params?.projectId && isOpaqueId(params.projectId)) query.set('projectId', params.projectId);
  if (params?.status) query.set('status', params.status);
  if (params?.assigneeId && isOpaqueId(params.assigneeId)) query.set('assigneeId', params.assigneeId);
  if (params?.priority) query.set('priority', params.priority);
  if (params?.search) query.set('search', params.search);
  return query.toString();
}

export const tasksApiService = {
  async list(params?: Parameters<typeof taskQuery>[0]): Promise<PaginatedResult<StoredTask>> {
    const qs = taskQuery(params);
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/tasks${qs ? `?${qs}` : ''}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 20);
    return { ...mapped, data: mapped.data.map(mapApiTask) };
  },

  /** No /tasks/all route: page through GET /tasks, 100 rows at a time. */
  async getAll(projectId?: string): Promise<StoredTask[]> {
    const rows: StoredTask[] = [];
    for (let pageNumber = 1; pageNumber <= MAX_PAGES; pageNumber += 1) {
      const qs = taskQuery({ page: pageNumber, pageSize: 100, projectId });
      const response = await apiRequest<{
        data: Array<Record<string, unknown>>;
        meta?: Record<string, unknown>;
      }>(`/tasks?${qs}`);
      const result = toPaginated(response, 100);
      rows.push(...result.data.map(mapApiTask));
      if (result.data.length === 0 || pageNumber >= result.totalPages) break;
    }
    return rows;
  },

  async getById(id: string): Promise<StoredTask | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Record<string, unknown>>(`/tasks/${id}`);
      return mapApiTask(raw);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async create(payload: Record<string, unknown>): Promise<StoredTask> {
    const body = buildTaskBody(payload, true);
    const raw = await apiRequest<Record<string, unknown>>('/tasks', { method: 'POST', body });
    return mapApiTask(raw);
  },

  async update(id: string, updates: Record<string, unknown>): Promise<StoredTask> {
    if (!isOpaqueId(id)) throw new Error('Identifiant tâche invalide pour l’API.');
    const body = buildTaskBody(updates, false);
    const raw = await apiRequest<Record<string, unknown>>(`/tasks/${id}`, { method: 'PATCH', body });
    return mapApiTask(raw);
  },

  /** Backend transition endpoint; its 13 allowed transitions are authoritative. */
  async transition(id: string, status: TaskStatus): Promise<StoredTask> {
    if (!isOpaqueId(id)) throw new Error('Identifiant tâche invalide pour l’API.');
    if (!STATUSES.includes(status)) throw new Error('Statut de tâche invalide pour l’API.');
    const raw = await apiRequest<Record<string, unknown>>(`/tasks/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
    return mapApiTask(raw);
  },

  /**
   * Demo reopen() sets TODO, but the backend only allows DONE → IN_PROGRESS.
   * Use the real transition: the task becomes visible again in the board.
   */
  async reopen(id: string): Promise<StoredTask> {
    return this.transition(id, 'IN_PROGRESS');
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant tâche invalide pour l’API.');
    await apiRequest(`/tasks/${id}`, { method: 'DELETE' });
  },

  /** GET /tasks/:id/comments returns comments only (not the parent task). */
  async listComments(taskId: string): Promise<TaskComment[]> {
    if (!isOpaqueId(taskId)) throw new Error('Identifiant tâche invalide pour l’API.');
    const rows = await apiRequest<Array<Record<string, unknown>>>(
      `/tasks/${taskId}/comments`,
    );
    return (Array.isArray(rows) ? rows : [])
      .filter((comment): comment is Record<string, unknown> => !!comment && typeof comment === 'object')
      .map(comment => mapApiComment(comment, taskId));
  },

  /**
   * POST /tasks/:id/comments takes `{ content }` only. `userId` is deliberately
   * not part of the signature: the backend derives the author from the token.
   * Returns the updated task, matching the mock service's addComment().
   */
  async addComment(taskId: string, content: string): Promise<StoredTask> {
    if (!isOpaqueId(taskId)) throw new Error('Identifiant tâche invalide pour l’API.');
    const trimmed = typeof content === 'string' ? content.trim() : '';
    if (!trimmed) throw new Error('Le commentaire ne peut pas être vide.');
    if (trimmed.length > 2000) throw new Error('Le commentaire ne peut pas dépasser 2000 caractères.');
    const raw = await apiRequest<Record<string, unknown>>(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: { content: trimmed },
    });
    return mapApiTask(raw);
  },

  /** DELETE /tasks/:id/comments/:commentId returns `{ id, deleted: true }`. */
  async removeComment(taskId: string, commentId: string): Promise<void> {
    if (!isOpaqueId(taskId) || !isOpaqueId(commentId)) {
      throw new Error('Identifiant tâche ou commentaire invalide pour l’API.');
    }
    await apiRequest(`/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' });
  },

  /** Backend stats use byStatus; map to the demo counters the UI reads. */
  async getStats(projectId?: string): Promise<{
    total: number; todo: number; inProgress: number; done: number;
    blocked: number; overdue: number; late: number;
  }> {
    const qs = projectId && isOpaqueId(projectId)
      ? `?projectId=${encodeURIComponent(projectId)}`
      : '';
    const raw = await apiRequest<{
      total?: number; overdue?: number; byStatus?: Record<string, number>;
    }>(`/tasks/stats${qs}`);
    const byStatus = raw.byStatus ?? {};
    const count = (status: string) => Number(byStatus[status] ?? 0) || 0;
    const overdue = Number(raw.overdue ?? 0) || 0;
    return {
      total: Number(raw.total ?? 0) || 0,
      todo: count('TODO'),
      inProgress: count('IN_PROGRESS'),
      done: count('DONE'),
      blocked: count('BLOCKED'),
      overdue,
      late: overdue,
    };
  },
};

export type TaskWriteField = (typeof TASK_FIELDS)[number];
