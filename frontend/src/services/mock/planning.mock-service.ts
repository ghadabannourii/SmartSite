import type {
  AuditAction, Employee, PaginatedResult, ProgressUpdate, Project, StockMovement, Task, TaskStatus, User,
} from '@/types';
import { MOCK_TASKS } from '@/mocks/tasks.mock';
import { MOCK_PROGRESS_UPDATES } from '@/mocks/progress.mock';
import { MOCK_EMPLOYEES } from '@/mocks/employees.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { MOCK_USERS } from '@/mocks/users.mock';
import { auditMockService } from './audit.mock-service';
import { currentUser, currentUserId } from './current-user';
import { notificationsMockService } from './notifications.mock-service';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'tasks';
const PROGRESS_KEY = 'progress_updates';
const PROGRESS_HISTORY_KEY = 'progress_history';
const PROJECT_KEY = 'projects';
const EMPLOYEE_KEY = 'employees';
const USER_KEY = 'users';
const STOCK_KEY = 'stock_movements';

export type StoredTask = Task & Partial<{ isLate: boolean }>;
export type StoredProgressUpdate = ProgressUpdate & Partial<{
  taskIds: string[];
  materialIds: string[];
  history: ProgressHistoryEntry[];
}>;

export interface ProgressHistoryEntry {
  id: string;
  reportId: string;
  action: 'created' | 'updated' | 'validated' | 'deleted';
  at: string;
  by: string;
  summary: string;
}

export type ProgressCreatePayload = Omit<ProgressUpdate, 'id' | 'createdAt'> &
  Partial<Pick<StoredProgressUpdate, 'taskIds' | 'materialIds'>>;

const VALID_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'BLOCKED', 'CANCELLED'];
const VALID_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const PRIVILEGED_ROLES = ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER'];

function getTasks(): StoredTask[] { return storageGet<StoredTask[]>(KEY, MOCK_TASKS, value => Array.isArray(value)); }
function saveTasks(data: StoredTask[]): void { storageSet(KEY, data.map(decorateTask)); }
function getProgress(): StoredProgressUpdate[] {
  return storageGet<StoredProgressUpdate[]>(PROGRESS_KEY, MOCK_PROGRESS_UPDATES, value => Array.isArray(value));
}
function saveProgress(data: StoredProgressUpdate[]): void { storageSet(PROGRESS_KEY, data); }
function getProgressHistory(): ProgressHistoryEntry[] {
  return storageGet<ProgressHistoryEntry[]>(PROGRESS_HISTORY_KEY, [], value => Array.isArray(value));
}
function saveProgressHistory(data: ProgressHistoryEntry[]): void { storageSet(PROGRESS_HISTORY_KEY, data); }
function getProjects(): Project[] { return storageGet<Project[]>(PROJECT_KEY, MOCK_PROJECTS, value => Array.isArray(value)); }
function getEmployees(): Employee[] {
  return storageGet<Employee[]>(EMPLOYEE_KEY, MOCK_EMPLOYEES, value => Array.isArray(value));
}
function getUsers(): User[] { return storageGet<User[]>(USER_KEY, MOCK_USERS, value => Array.isArray(value)); }
function getStockMovements(): StockMovement[] {
  return storageGet<StockMovement[]>(STOCK_KEY, [], value => Array.isArray(value));
}

function unique(values: string[]): string[] { return Array.from(new Set(values.filter(Boolean))); }
function isLate(task: Task): boolean {
  return task.status !== 'DONE' && task.status !== 'CANCELLED' && new Date(task.dueDate).getTime() < Date.now();
}
function decorateTask(task: StoredTask): StoredTask { return { ...task, isLate: isLate(task) }; }
function canValidate(): boolean { return PRIVILEGED_ROLES.includes(currentUser()?.role ?? ''); }

function validateTask(task: StoredTask, tasks: StoredTask[]): void {
  if (!task.title?.trim()) throw new Error('Le titre de la tâche est requis.');
  if (!task.projectId || !getProjects().some(p => p.id === task.projectId)) {
    throw new Error('Le projet de la tâche est requis et doit exister.');
  }
  if (!VALID_STATUSES.includes(task.status)) throw new Error('Le statut de la tâche est invalide.');
  if (!VALID_PRIORITIES.includes(task.priority)) throw new Error('La priorité de la tâche est invalide.');
  if (!task.startDate || !task.dueDate) throw new Error('Les dates de début et d\'échéance sont requises.');
  if (new Date(task.dueDate).getTime() < new Date(task.startDate).getTime()) {
    throw new Error('L\'échéance ne peut pas être antérieure à la date de début.');
  }
  if (!Number.isFinite(task.progress) || task.progress < 0 || task.progress > 100) {
    throw new Error('La progression doit être comprise entre 0 et 100 %.');
  }
  const employeeIds = getEmployees().map(e => e.id);
  if (!Array.isArray(task.assigneeIds) || task.assigneeIds.length === 0 ||
      task.assigneeIds.some(id => !employeeIds.includes(id))) {
    throw new Error('La tâche doit être affectée à au moins un employé existant.');
  }
  if (task.teamId && !storageGet<{ id: string }[]>('teams', [], value => Array.isArray(value)).some(t => t.id === task.teamId)) {
    throw new Error('L\'équipe affectée est introuvable.');
  }
  const dependencies = unique(task.dependencies ?? []);
  if (dependencies.includes(task.id)) throw new Error('Une tâche ne peut pas dépendre d\'elle-même.');
  for (const dependencyId of dependencies) {
    const dependency = tasks.find(t => t.id === dependencyId);
    if (!dependency) throw new Error(`Dépendance introuvable : ${dependencyId}.`);
    if (dependency.projectId !== task.projectId) {
      throw new Error('Une dépendance doit appartenir au même projet que la tâche.');
    }
  }
  if (hasCycle(task.id, dependencies, tasks)) {
    throw new Error('Cette dépendance créerait un cycle dans le planning.');
  }
  task.dependencies = dependencies;
  task.tags = unique(task.tags ?? []);
  task.comments = task.comments ?? [];
}

function hasCycle(taskId: string, dependencies: string[], tasks: StoredTask[]): boolean {
  const graph = new Map(tasks.map(t => [t.id, t.id === taskId ? dependencies : (t.dependencies ?? [])]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function reaches(start: string): boolean {
    if (start === taskId) return true;
    if (visiting.has(start) || visited.has(start)) return false;
    visiting.add(start);
    for (const next of graph.get(start) ?? []) {
      if (reaches(next)) return true;
    }
    visiting.delete(start);
    visited.add(start);
    return false;
  }
  return dependencies.some(dep => reaches(dep));
}

function assertDependenciesDone(task: StoredTask, tasks: StoredTask[]): void {
  const unfinished = (task.dependencies ?? [])
    .map(id => tasks.find(t => t.id === id))
    .filter((dep): dep is StoredTask => !!dep && dep.status !== 'DONE' && dep.status !== 'CANCELLED');
  if (unfinished.length > 0) {
    throw new Error(`Impossible de terminer la tâche : ${unfinished.map(d => `« ${d.title} »`).join(', ')} ${unfinished.length > 1 ? 'sont' : 'est'} encore en cours.`);
  }
}

function syncProjectProgress(projectId: string): void {
  const tasks = getTasks().filter(t => t.projectId === projectId && t.status !== 'CANCELLED');
  const progress = tasks.length ? Math.round(tasks.reduce((sum, t) => sum + t.progress, 0) / tasks.length) : 0;
  const projects = getProjects();
  const idx = projects.findIndex(p => p.id === projectId);
  if (idx === -1) return;
  projects[idx] = { ...projects[idx], progress, updatedAt: new Date().toISOString() };
  storageSet(PROJECT_KEY, projects);
}

function logPlanning(action: AuditAction, resourceType: 'task' | 'progress', resourceId: string,
  description: string, severity: 'info' | 'warning' = 'info',
  before?: Record<string, unknown>, after?: Record<string, unknown>): void {
  auditMockService.logSync({
    userId: currentUserId(), action, module: 'Planning', resourceId, resourceType, description, severity,
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
  });
}

async function notifyAssignees(assigneeIds: string[], title: string, message: string, link: string, priority: 'low' | 'medium' | 'high' = 'medium'): Promise<void> {
  const employeeIds = new Set(assigneeIds);
  const userIds = unique(getEmployees()
    .filter(e => employeeIds.has(e.id))
    .map(e => getUsers().find(u => u.email.toLowerCase() === e.email.toLowerCase())?.id ?? '')
  );
  await Promise.all(userIds.map(userId => notificationsMockService.push({
    title, message, category: 'task', priority, userId, link,
  })));
}

function taskSnapshot(task: StoredTask): Record<string, unknown> {
  return {
    title: task.title, status: task.status, priority: task.priority, progress: task.progress,
    assigneeIds: task.assigneeIds, dependencies: task.dependencies, dueDate: task.dueDate,
  };
}

function linkedMaterialIds(report: StoredProgressUpdate): string[] {
  if (report.materialIds) return report.materialIds;
  const taskIds = getReportTaskIds(report);
  const movements = getStockMovements().filter(m =>
    m.projectId === report.projectId && (taskIds.length === 0 || (m.taskId && taskIds.includes(m.taskId)))
  );
  return unique(movements.map(m => m.materialId));
}

function getReportTaskIds(report: StoredProgressUpdate): string[] {
  if (Array.isArray(report.taskIds) && report.taskIds.length > 0) return report.taskIds;
  return report.taskId ? [report.taskId] : [];
}

function addProgressHistory(reportId: string, action: ProgressHistoryEntry['action'], summary: string): void {
  saveProgressHistory([{
    id: generateId('ph'), reportId, action, at: new Date().toISOString(), by: currentUserId(), summary,
  }, ...getProgressHistory()]);
}

function assertProgressMutable(report: StoredProgressUpdate): void {
  if (!report.validated) return;
  const user = currentUser();
  if (!user || (!PRIVILEGED_ROLES.includes(user.role) && user.id !== report.validatedById)) {
    throw new Error('Ce relevé est validé et verrouillé. Seul un responsable peut le modifier ou le supprimer.');
  }
}

function applyProgressToProject(projectId: string, percent: number): void {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return;
  const projects = getProjects();
  const idx = projects.findIndex(p => p.id === projectId);
  if (idx === -1) return;
  projects[idx] = { ...projects[idx], progress: Math.round(percent), updatedAt: new Date().toISOString() };
  storageSet(PROJECT_KEY, projects);
}

export const planningMockService = {
  async list(params?: {
    page?: number; pageSize?: number; projectId?: string; status?: string;
    assigneeId?: string; priority?: string; lateOnly?: boolean;
  }): Promise<PaginatedResult<Task>> {
    await sleep();
    let data = getTasks().map(decorateTask);
    if (params?.projectId) data = data.filter(t => t.projectId === params.projectId);
    if (params?.status) data = data.filter(t => t.status === params.status);
    if (params?.assigneeId) data = data.filter(t => t.assigneeIds.includes(params.assigneeId!));
    if (params?.priority) data = data.filter(t => t.priority === params.priority);
    if (params?.lateOnly) data = data.filter(t => t.isLate);
    data = data.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 20;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(projectId?: string): Promise<Task[]> {
    await sleep(200);
    const data = getTasks().map(decorateTask);
    return projectId ? data.filter(t => t.projectId === projectId) : data;
  },

  async getById(id: string): Promise<Task | null> {
    await sleep();
    const task = getTasks().find(t => t.id === id);
    return task ? decorateTask(task) : null;
  },

  async create(payload: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): Promise<Task> {
    await sleep(500);
    const now = new Date().toISOString();
    const task: StoredTask = {
      ...payload,
      id: generateId('tk'),
      dependencies: unique(payload.dependencies ?? []),
      assigneeIds: unique(payload.assigneeIds ?? []),
      tags: unique(payload.tags ?? []),
      comments: [],
      createdAt: now,
      updatedAt: now,
    };
    const tasks = [...getTasks(), task];
    validateTask(task, tasks);
    saveTasks(tasks);
    syncProjectProgress(task.projectId);
    logPlanning('CREATE', 'task', task.id, `Création de la tâche ${task.title}`, 'info', undefined, taskSnapshot(task));
    await notifyAssignees(task.assigneeIds, 'Nouvelle tâche affectée', task.title, `/planning?task=${task.id}`);
    return decorateTask(task);
  },

  async update(id: string, updates: Partial<Task>): Promise<Task> {
    await sleep(400);
    const tasks = getTasks();
    const idx = tasks.findIndex(t => t.id === id);
    if (idx === -1) throw new Error('Tâche introuvable.');
    const before = tasks[idx];
    const now = new Date().toISOString();
    const updated: StoredTask = { ...before, ...updates, id, updatedAt: now };
    if (updates.status === 'DONE') {
      assertDependenciesDone(updated, tasks);
      updated.progress = 100;
      updated.completedAt = updates.completedAt ?? now;
    } else if (updates.status) {
      updated.completedAt = undefined;
      if (updated.progress === 100) updated.progress = 99;
    }
    if (updates.assigneeIds) updated.assigneeIds = unique(updates.assigneeIds);
    tasks[idx] = updated;
    validateTask(updated, tasks);
    if (updated.status === 'DONE') assertDependenciesDone(updated, tasks);
    saveTasks(tasks);
    syncProjectProgress(updated.projectId);
    const newlyAssigned = updated.assigneeIds.filter(aid => !before.assigneeIds.includes(aid));
    if (newlyAssigned.length > 0) {
      await notifyAssignees(newlyAssigned, 'Tâche réaffectée', updated.title, `/planning?task=${updated.id}`);
    }
    if (before.status !== 'DONE' && updated.status === 'DONE') {
      logPlanning('VALIDATE', 'task', id, `Tâche terminée : ${updated.title}`, 'info', taskSnapshot(before), taskSnapshot(updated));
      await notifyAssignees(updated.assigneeIds, 'Tâche terminée', updated.title, `/planning?task=${updated.id}`, 'high');
    } else {
      logPlanning('UPDATE', 'task', id, `Mise à jour de la tâche ${updated.title}`, 'warning', taskSnapshot(before), taskSnapshot(updated));
    }
    return decorateTask(updated);
  },

  /** Réouverture explicite d'une tâche terminée. */
  async reopen(id: string): Promise<Task> {
    await sleep(400);
    const tasks = getTasks();
    const idx = tasks.findIndex(t => t.id === id);
    if (idx === -1) throw new Error('Tâche introuvable.');
    const before = tasks[idx];
    if (before.status !== 'DONE') throw new Error('Seule une tâche terminée peut être rouverte.');
    const updated: StoredTask = {
      ...before,
      status: 'TODO',
      progress: Math.min(before.progress, 99),
      completedAt: undefined,
      updatedAt: new Date().toISOString(),
    };
    tasks[idx] = updated;
    saveTasks(tasks);
    syncProjectProgress(updated.projectId);
    logPlanning('UPDATE', 'task', id, `Réouverture de la tâche ${updated.title}`, 'warning', taskSnapshot(before), taskSnapshot(updated));
    await notifyAssignees(updated.assigneeIds, 'Tâche rouverte', updated.title, `/planning?task=${updated.id}`, 'high');
    return decorateTask(updated);
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    const tasks = getTasks();
    const task = tasks.find(t => t.id === id);
    if (!task) throw new Error('Tâche introuvable.');
    const remaining = tasks.filter(t => t.id !== id).map(t => ({
      ...t,
      dependencies: t.dependencies.filter(dep => dep !== id),
    }));
    saveTasks(remaining);
    syncProjectProgress(task.projectId);
    logPlanning('DELETE', 'task', id, `Suppression de la tâche ${task.title}`, 'warning', taskSnapshot(task));
  },

  async addComment(taskId: string, userId: string, content: string): Promise<Task> {
    await sleep(300);
    const tasks = getTasks();
    const idx = tasks.findIndex(t => t.id === taskId);
    if (idx === -1) throw new Error('Tâche introuvable.');
    if (!content.trim()) throw new Error('Le commentaire ne peut pas être vide.');
    const comment = { id: generateId('cm'), taskId, userId: userId || currentUserId(), content: content.trim(), createdAt: new Date().toISOString() };
    const updated = { ...tasks[idx], comments: [...(tasks[idx].comments ?? []), comment], updatedAt: new Date().toISOString() };
    tasks[idx] = updated;
    saveTasks(tasks);
    logPlanning('CREATE', 'task', taskId, `Commentaire ajouté à la tâche ${updated.title}`);
    return decorateTask(updated);
  },

  async getStats(projectId?: string): Promise<{
    total: number; todo: number; inProgress: number; done: number; blocked: number; overdue: number; late: number;
  }> {
    await sleep(200);
    let tasks = getTasks().map(decorateTask);
    if (projectId) tasks = tasks.filter(t => t.projectId === projectId);
    return {
      total: tasks.length,
      todo: tasks.filter(t => t.status === 'TODO').length,
      inProgress: tasks.filter(t => t.status === 'IN_PROGRESS').length,
      done: tasks.filter(t => t.status === 'DONE').length,
      blocked: tasks.filter(t => t.status === 'BLOCKED').length,
      overdue: tasks.filter(t => t.isLate).length,
      late: tasks.filter(t => t.isLate).length,
    };
  },

  // ── Relevés d'avancement ────────────────────────────────────
  async listProgress(projectId?: string): Promise<StoredProgressUpdate[]> {
    await sleep(200);
    const data = getProgress().map(report => ({ ...report, taskIds: getReportTaskIds(report), materialIds: linkedMaterialIds(report) }));
    const filtered = projectId ? data.filter(p => p.projectId === projectId) : data;
    return filtered.sort((a, b) => new Date(b.reportDate).getTime() - new Date(a.reportDate).getTime());
  },

  async getProgressById(id: string): Promise<StoredProgressUpdate | null> {
    await sleep(200);
    const report = getProgress().find(p => p.id === id);
    return report ? { ...report, taskIds: getReportTaskIds(report), materialIds: linkedMaterialIds(report) } : null;
  },

  async getProgressHistory(id: string): Promise<ProgressHistoryEntry[]> {
    await sleep(200);
    return getProgressHistory().filter(h => h.reportId === id);
  },

  async getProgressMaterials(id: string): Promise<StockMovement[]> {
    await sleep(200);
    const report = getProgress().find(p => p.id === id);
    if (!report) return [];
    const taskIds = getReportTaskIds(report);
    return getStockMovements().filter(m =>
      m.projectId === report.projectId && (taskIds.length === 0 || (m.taskId && taskIds.includes(m.taskId)))
    );
  },

  async createProgress(payload: ProgressCreatePayload): Promise<StoredProgressUpdate> {
    await sleep(500);
    if (!payload.projectId || !getProjects().some(p => p.id === payload.projectId)) {
      throw new Error('Le projet du relevé est requis et doit exister.');
    }
    if (!Number.isFinite(payload.progressPercent) || payload.progressPercent < 0 || payload.progressPercent > 100) {
      throw new Error('Le pourcentage d\'avancement doit être compris entre 0 et 100 %.');
    }
    if (!payload.description?.trim()) throw new Error('La description du relevé est requise.');
    if (!payload.reportDate) throw new Error('La date du relevé est requise.');
    const taskIds = unique(payload.taskIds ?? (payload.taskId ? [payload.taskId] : []));
    const tasks = getTasks();
    if (taskIds.some(id => !tasks.some(t => t.id === id && t.projectId === payload.projectId))) {
      throw new Error('Toutes les tâches du relevé doivent appartenir au projet.');
    }
    const now = new Date().toISOString();
    const record: StoredProgressUpdate = {
      ...payload,
      id: generateId('pr'),
      taskIds,
      taskId: taskIds[0],
      materialIds: payload.materialIds ?? linkedMaterialIds({ ...payload, id: '', createdAt: now, taskIds } as StoredProgressUpdate),
      createdAt: now,
    };
    saveProgress([...getProgress(), record]);
    addProgressHistory(record.id, 'created', `Relevé ${record.reportDate} créé`);
    applyProgressToProject(record.projectId, record.progressPercent);
    logPlanning('CREATE', 'progress', record.id, `Relevé d'avancement du ${record.reportDate} créé`);
    return { ...record, materialIds: linkedMaterialIds(record) };
  },

  async updateProgress(id: string, updates: Partial<StoredProgressUpdate>): Promise<StoredProgressUpdate> {
    await sleep(400);
    const rows = getProgress();
    const idx = rows.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Relevé introuvable.');
    const before = rows[idx];
    assertProgressMutable(before);
    const merged: StoredProgressUpdate = { ...before, ...updates, id, createdAt: before.createdAt };
    if (updates.taskIds) {
      merged.taskIds = unique(updates.taskIds);
      merged.taskId = merged.taskIds[0];
    }
    if (updates.progressPercent !== undefined &&
        (!Number.isFinite(updates.progressPercent) || updates.progressPercent < 0 || updates.progressPercent > 100)) {
      throw new Error('Le pourcentage d\'avancement doit être compris entre 0 et 100 %.');
    }
    rows[idx] = merged;
    saveProgress(rows);
    addProgressHistory(id, 'updated', `Relevé ${merged.reportDate} modifié`);
    applyProgressToProject(merged.projectId, merged.progressPercent);
    logPlanning('UPDATE', 'progress', id, `Relevé d'avancement du ${merged.reportDate} modifié`, 'warning');
    return { ...merged, taskIds: getReportTaskIds(merged), materialIds: linkedMaterialIds(merged) };
  },

  async validateProgress(id: string, validatedById: string): Promise<StoredProgressUpdate> {
    await sleep(400);
    if (!canValidate()) throw new Error('Seul un responsable peut valider un relevé d\'avancement.');
    const rows = getProgress();
    const idx = rows.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Relevé introuvable.');
    const updated: StoredProgressUpdate = {
      ...rows[idx], validated: true, validatedById: validatedById || currentUserId(),
    };
    rows[idx] = updated;
    saveProgress(rows);
    addProgressHistory(id, 'validated', `Relevé ${updated.reportDate} validé`);
    applyProgressToProject(updated.projectId, updated.progressPercent);
    logPlanning('VALIDATE', 'progress', id, `Validation du relevé du ${updated.reportDate}`);
    return { ...updated, taskIds: getReportTaskIds(updated), materialIds: linkedMaterialIds(updated) };
  },

  async deleteProgress(id: string): Promise<void> {
    await sleep(300);
    const rows = getProgress();
    const report = rows.find(p => p.id === id);
    if (!report) throw new Error('Relevé introuvable.');
    assertProgressMutable(report);
    saveProgress(rows.filter(p => p.id !== id));
    addProgressHistory(id, 'deleted', `Relevé ${report.reportDate} supprimé`);
    logPlanning('DELETE', 'progress', id, `Suppression du relevé du ${report.reportDate}`, 'warning');
  },

  resetToDefaults(): void {
    storageSet(KEY, MOCK_TASKS);
    storageSet(PROGRESS_KEY, MOCK_PROGRESS_UPDATES);
    storageSet(PROGRESS_HISTORY_KEY, []);
  },
};
