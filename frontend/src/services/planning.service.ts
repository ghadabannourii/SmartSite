// ============================================================
// SmartSite AI – Planning (tasks) service facade
// ============================================================
// Demo mode keeps the complete localStorage workflow. API mode delegates to
// the real NestJS tasks endpoints, including the three /tasks/:id/comments
// routes; progress reports (relevés d'avancement) are a separate backend
// domain and stay on the mock service, so they are deliberately NOT exposed
// here as if they were real.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { tasksApiService } from './api/tasks.api-service';
import { planningMockService } from './mock/planning.mock-service';
import type { StoredTask } from './mock/planning.mock-service';
import type { TaskComment } from '@/types';

export type {
  StoredTask,
  StoredProgressUpdate,
  ProgressCreatePayload,
  ProgressHistoryEntry,
} from './mock/planning.mock-service';

type TaskListParams = Parameters<typeof planningMockService.list>[0];
type TaskCreatePayload = Parameters<typeof planningMockService.create>[0];
type TaskUpdatePayload = Parameters<typeof planningMockService.update>[1];

export const planningService = {
  list: (params?: TaskListParams) =>
    isApiMode() ? tasksApiService.list(params) : planningMockService.list(params),
  getAll: (projectId?: string): Promise<StoredTask[]> =>
    isApiMode() ? tasksApiService.getAll(projectId) : planningMockService.getAll(projectId),
  getById: (id: string) =>
    isApiMode() ? tasksApiService.getById(id) : planningMockService.getById(id),
  create: (payload: TaskCreatePayload) =>
    isApiMode() ? tasksApiService.create(payload) : planningMockService.create(payload),
  update: (id: string, updates: TaskUpdatePayload) =>
    isApiMode() ? tasksApiService.update(id, updates) : planningMockService.update(id, updates),
  /** Dedicated transition endpoint in API mode, plain update in demo mode. */
  transition: (id: string, status: Parameters<typeof tasksApiService.transition>[1]) =>
    isApiMode()
      ? tasksApiService.transition(id, status)
      : planningMockService.update(id, { status }),
  reopen: (id: string) =>
    isApiMode() ? tasksApiService.reopen(id) : planningMockService.reopen(id),
  delete: (id: string) =>
    isApiMode() ? tasksApiService.delete(id) : planningMockService.delete(id),
  getStats: () =>
    isApiMode() ? tasksApiService.getStats() : planningMockService.getStats(),

  /**
   * Task comments. In API mode the author is derived by the backend from the
   * signed JWT, so `userId` is accepted only to keep the demo signature stable.
   */
  async listComments(taskId: string): Promise<TaskComment[]> {
    if (isApiMode()) return tasksApiService.listComments(taskId);
    const task = await planningMockService.getById(taskId);
    return task?.comments ?? [];
  },
  addComment(taskId: string, userId: string, content: string): Promise<StoredTask> {
    return isApiMode()
      ? tasksApiService.addComment(taskId, content)
      : planningMockService.addComment(taskId, userId, content);
  },
  async removeComment(taskId: string, commentId: string): Promise<void> {
    if (isApiMode()) {
      await tasksApiService.removeComment(taskId, commentId);
      return;
    }
    const task = await planningMockService.getById(taskId);
    if (!task) throw new Error('Tâche introuvable.');
    await planningMockService.update(taskId, {
      comments: (task.comments ?? []).filter(comment => comment.id !== commentId),
    });
  },
};

export type PlanningTaskStats = Awaited<ReturnType<typeof planningService.getStats>>;
