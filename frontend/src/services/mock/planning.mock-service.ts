import type { Task, PaginatedResult, ProgressUpdate } from '@/types';
import { MOCK_TASKS } from '@/mocks/tasks.mock';
import { MOCK_PROGRESS_UPDATES } from '@/mocks/progress.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'tasks';
const PROGRESS_KEY = 'progress_updates';

function getTasks(): Task[] { return storageGet<Task[]>(KEY, MOCK_TASKS); }
function save(d: Task[]): void { storageSet(KEY, d); }
function getProgress(): ProgressUpdate[] { return storageGet<ProgressUpdate[]>(PROGRESS_KEY, MOCK_PROGRESS_UPDATES); }
function saveProgress(d: ProgressUpdate[]): void { storageSet(PROGRESS_KEY, d); }

export const planningMockService = {
  async list(params?: {
    page?: number; pageSize?: number; projectId?: string; status?: string;
    assigneeId?: string; priority?: string;
  }): Promise<PaginatedResult<Task>> {
    await sleep();
    let data = getTasks();
    if (params?.projectId) data = data.filter(t => t.projectId === params.projectId);
    if (params?.status) data = data.filter(t => t.status === params.status);
    if (params?.assigneeId) data = data.filter(t => t.assigneeIds.includes(params.assigneeId!));
    if (params?.priority) data = data.filter(t => t.priority === params.priority);
    data = data.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 20;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(projectId?: string): Promise<Task[]> {
    await sleep(200);
    const data = getTasks();
    return projectId ? data.filter(t => t.projectId === projectId) : data;
  },

  async getById(id: string): Promise<Task | null> {
    await sleep();
    return getTasks().find(t => t.id === id) ?? null;
  },

  async create(payload: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): Promise<Task> {
    await sleep(500);
    const newTask: Task = {
      ...payload,
      id: generateId('tk'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    save([...getTasks(), newTask]);
    return newTask;
  },

  async update(id: string, updates: Partial<Task>): Promise<Task> {
    await sleep(400);
    const tasks = getTasks();
    const idx = tasks.findIndex(t => t.id === id);
    if (idx === -1) throw new Error('Tâche introuvable.');
    const updated: Task = { ...tasks[idx], ...updates, id, updatedAt: new Date().toISOString() };
    if (updates.status === 'DONE' && !updated.completedAt) {
      updated.completedAt = new Date().toISOString();
      updated.progress = 100;
    }
    tasks[idx] = updated;
    save(tasks);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    save(getTasks().filter(t => t.id !== id));
  },

  async addComment(taskId: string, userId: string, content: string): Promise<Task> {
    await sleep(300);
    const tasks = getTasks();
    const idx = tasks.findIndex(t => t.id === taskId);
    if (idx === -1) throw new Error('Tâche introuvable.');
    const comment = { id: generateId('cm'), taskId, userId, content, createdAt: new Date().toISOString() };
    const updated = { ...tasks[idx], comments: [...tasks[idx].comments, comment], updatedAt: new Date().toISOString() };
    tasks[idx] = updated;
    save(tasks);
    return updated;
  },

  async getStats(projectId?: string): Promise<{
    total: number; todo: number; inProgress: number; done: number; blocked: number; overdue: number;
  }> {
    await sleep(200);
    let tasks = getTasks();
    if (projectId) tasks = tasks.filter(t => t.projectId === projectId);
    const now = new Date();
    return {
      total: tasks.length,
      todo: tasks.filter(t => t.status === 'TODO').length,
      inProgress: tasks.filter(t => t.status === 'IN_PROGRESS').length,
      done: tasks.filter(t => t.status === 'DONE').length,
      blocked: tasks.filter(t => t.status === 'BLOCKED').length,
      overdue: tasks.filter(t => t.status !== 'DONE' && t.status !== 'CANCELLED' && new Date(t.dueDate) < now).length,
    };
  },

  // ── Progress reports ───────────────────────────────────────
  async listProgress(projectId?: string): Promise<ProgressUpdate[]> {
    await sleep(200);
    const data = getProgress();
    const filtered = projectId ? data.filter(p => p.projectId === projectId) : data;
    return filtered.sort((a, b) => new Date(b.reportDate).getTime() - new Date(a.reportDate).getTime());
  },

  async createProgress(payload: Omit<ProgressUpdate, 'id' | 'createdAt'>): Promise<ProgressUpdate> {
    await sleep(500);
    const record: ProgressUpdate = { ...payload, id: generateId('pr'), createdAt: new Date().toISOString() };
    saveProgress([...getProgress(), record]);
    return record;
  },

  async validateProgress(id: string, validatedById: string): Promise<ProgressUpdate> {
    await sleep(400);
    const rows = getProgress();
    const idx = rows.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Relevé introuvable.');
    const updated: ProgressUpdate = { ...rows[idx], validated: true, validatedById };
    rows[idx] = updated;
    saveProgress(rows);
    return updated;
  },

  async deleteProgress(id: string): Promise<void> {
    await sleep(300);
    saveProgress(getProgress().filter(p => p.id !== id));
  },

  resetToDefaults(): void {
    storageSet(KEY, MOCK_TASKS);
    storageSet(PROGRESS_KEY, MOCK_PROGRESS_UPDATES);
  },
};