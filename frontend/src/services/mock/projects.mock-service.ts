import type { Employee, PaginatedResult, Project, ProjectStatus, Team } from '@/types';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { MOCK_EMPLOYEES, MOCK_TEAMS } from '@/mocks/employees.mock';
import { auditMockService } from './audit.mock-service';
import { currentUser, currentUserId } from './current-user';
import { isProjectAccessibleToCurrentClient, resolveClientContext } from './clients.mock-service';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'projects';
const HISTORY_KEY = 'project_history';
const EMPLOYEES_KEY = 'employees';
const TEAMS_KEY = 'teams';

export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';

export type StoredProject = Project & Partial<{
  priority: ProjectPriority;
  deletedAt: string | null;
  deletedBy: string;
  deleteReason: string;
}>;

export interface ProjectHistoryEntry {
  id: string;
  projectId: string;
  action: 'created' | 'updated' | 'deleted' | 'restored';
  at: string;
  by: string;
  summary: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface ProjectQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  clientId?: string;
  includeDeleted?: boolean;
  sortBy?: 'name' | 'status' | 'progress' | 'budget' | 'startDate';
  sortDir?: 'asc' | 'desc';
}

export type ProjectCreatePayload = Omit<Project, 'id' | 'createdAt' | 'updatedAt'> &
  Partial<Pick<StoredProject, 'priority'>>;
export type ProjectUpdatePayload = Partial<StoredProject>;

function getProjects(): StoredProject[] {
  return storageGet<StoredProject[]>(KEY, MOCK_PROJECTS, value => Array.isArray(value));
}
function saveProjects(data: StoredProject[]): void { storageSet(KEY, data); }
function getHistory(): ProjectHistoryEntry[] {
  return storageGet<ProjectHistoryEntry[]>(HISTORY_KEY, [], value => Array.isArray(value));
}
function saveHistory(data: ProjectHistoryEntry[]): void { storageSet(HISTORY_KEY, data); }
function getEmployees(): Employee[] {
  return storageGet<Employee[]>(EMPLOYEES_KEY, MOCK_EMPLOYEES, value => Array.isArray(value));
}
function getTeams(): Team[] {
  return storageGet<Team[]>(TEAMS_KEY, MOCK_TEAMS, value => Array.isArray(value));
}

function unique(values: string[]): string[] { return Array.from(new Set(values.filter(Boolean))); }

function assertWritable(): void {
  if (currentUser()?.role === 'CLIENT') throw new Error('Accès refusé : les clients ne peuvent pas modifier les projets.');
}

function assertReadable(project: StoredProject | null | undefined): void {
  if (!project) return;
  if (currentUser()?.role === 'CLIENT' && !isProjectAccessibleToCurrentClient(project.id)) {
    throw new Error('Accès refusé : ce projet ne fait pas partie de votre périmètre.');
  }
}

function nextCode(projects: StoredProject[]): string {
  const year = new Date().getFullYear();
  let index = projects.length + 1;
  let code = `PRJ-${year}-${String(index).padStart(3, '0')}`;
  while (projects.some(p => p.code.toLowerCase() === code.toLowerCase())) {
    index += 1;
    code = `PRJ-${year}-${String(index).padStart(3, '0')}`;
  }
  return code;
}

function validateProject(project: StoredProject, projects: StoredProject[]): void {
  if (!project.code?.trim()) throw new Error('Le code/référence du projet est requis.');
  if (projects.some(p => p.id !== project.id && p.code.toLowerCase() === project.code.trim().toLowerCase())) {
    throw new Error('Ce code/référence de projet existe déjà.');
  }
  if (!project.name?.trim()) throw new Error('Le nom du projet est requis.');
  if (!project.clientId) throw new Error('Le client est requis.');
  if (!project.projectManagerId) throw new Error('Le chef de projet est requis.');
  if (!project.siteManagerId) throw new Error('Le responsable de chantier est requis.');
  if (!project.startDate || !project.expectedEndDate) throw new Error('Les dates de début et de fin prévue sont requises.');
  if (new Date(project.expectedEndDate).getTime() < new Date(project.startDate).getTime()) {
    throw new Error('La date de fin prévue ne peut pas être antérieure à la date de début.');
  }
  if (!Number.isFinite(project.budget) || project.budget < 0) throw new Error('Le budget doit être un nombre positif.');
  if (!Number.isFinite(project.spent) || project.spent < 0) throw new Error('Le budget consommé doit être un nombre positif.');
  if (project.spent > project.budget) throw new Error('Le budget consommé ne peut pas dépasser le budget total.');
  if (!Number.isFinite(project.progress) || project.progress < 0 || project.progress > 100) {
    throw new Error('La progression doit être comprise entre 0 et 100 %.');
  }
  if (typeof project.latitude !== 'number' || typeof project.longitude !== 'number' ||
      !Number.isFinite(project.latitude) || !Number.isFinite(project.longitude) ||
      project.latitude < -90 || project.latitude > 90 || project.longitude < -180 || project.longitude > 180) {
    throw new Error('Les coordonnées GPS du chantier sont requises et doivent être valides.');
  }
  if (!Array.isArray(project.teamIds) || !Array.isArray(project.employeeIds)) {
    throw new Error('Les équipes et les employés affectés doivent être valides.');
  }
}

/** Les équipes et les employés affectés restent cohérents dans les deux sens. */
function normalizeAssignments(project: StoredProject): StoredProject {
  const employees = getEmployees();
  const teams = getTeams();
  const teamIds = unique(project.teamIds ?? []).filter(id => teams.some(t => t.id === id));
  const directEmployees = unique(project.employeeIds ?? []).filter(id => employees.some(e => e.id === id));
  const teamMembers = teams.filter(t => teamIds.includes(t.id)).flatMap(t => t.memberIds ?? []);
  const employeeIds = unique([...directEmployees, ...teamMembers]).filter(id => employees.some(e => e.id === id));
  return { ...project, code: project.code.trim().toUpperCase(), teamIds, employeeIds };
}

function syncAssignments(project: StoredProject): void {
  const employees = getEmployees().map(employee => {
    const hasProject = project.employeeIds.includes(employee.id);
    const projectIds = hasProject
      ? unique([...employee.projectIds, project.id])
      : employee.projectIds.filter(id => id !== project.id);
    const status = projectIds.length > 0
      ? (employee.status === 'inactive' || employee.status === 'on-leave' ? employee.status : 'assigned')
      : (employee.status === 'assigned' ? 'available' : employee.status);
    return {
      ...employee,
      projectIds,
      status,
      availability: projectIds.length === 0 ? true : employee.availability,
    };
  });
  storageSet(EMPLOYEES_KEY, employees);

  const teams = getTeams().map(team => {
    if (project.teamIds.includes(team.id)) {
      return { ...team, projectId: project.id, memberIds: unique([...team.memberIds, ...project.employeeIds]) };
    }
    if (team.projectId === project.id) {
      return { ...team, projectId: '', memberIds: team.memberIds.filter(id => !project.employeeIds.includes(id)) };
    }
    return team;
  });
  storageSet(TEAMS_KEY, teams);
}

function addHistory(entry: Omit<ProjectHistoryEntry, 'id'>): void {
  const record: ProjectHistoryEntry = { ...entry, id: generateId('ph') };
  saveHistory([record, ...getHistory()]);
}

function logProject(action: 'CREATE' | 'UPDATE' | 'DELETE', project: StoredProject, description: string,
  before?: Record<string, unknown>, after?: Record<string, unknown>): void {
  auditMockService.logSync({
    userId: currentUserId(),
    action,
    module: 'Projects',
    resourceId: project.id,
    resourceType: 'project',
    description,
    severity: action === 'CREATE' ? 'info' : 'warning',
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
  });
}

function toSnapshot(project: StoredProject): Record<string, unknown> {
  return {
    code: project.code, name: project.name, clientId: project.clientId, status: project.status,
    budget: project.budget, spent: project.spent, progress: project.progress,
    priority: project.priority ?? 'medium', teamIds: project.teamIds, employeeIds: project.employeeIds,
    latitude: project.latitude, longitude: project.longitude, deletedAt: project.deletedAt ?? null,
  };
}

function scopeForCurrentUser(data: StoredProject[]): StoredProject[] {
  if (currentUser()?.role !== 'CLIENT') return data;
  const allowed = new Set(resolveClientContext()?.projectIds ?? []);
  return data.filter(p => allowed.has(p.id));
}

function matches(project: StoredProject, query: ProjectQuery): boolean {
  if (query.clientId && project.clientId !== query.clientId) return false;
  if (query.status && project.status !== query.status) return false;
  if (query.search) {
    const q = query.search.toLowerCase();
    return project.name.toLowerCase().includes(q) || project.code.toLowerCase().includes(q) ||
      project.location.toLowerCase().includes(q);
  }
  return true;
}

function sortProjects(data: StoredProject[], query: ProjectQuery): StoredProject[] {
  const by = query.sortBy ?? 'name';
  const dir = query.sortDir === 'desc' ? -1 : 1;
  return [...data].sort((a, b) => {
    let diff = 0;
    if (by === 'name') diff = a.name.localeCompare(b.name, 'fr');
    else if (by === 'status') diff = a.status.localeCompare(b.status, 'fr');
    else if (by === 'progress') diff = a.progress - b.progress;
    else if (by === 'budget') diff = a.budget - b.budget;
    else if (by === 'startDate') diff = new Date(a.startDate).getTime() - new Date(b.startDate).getTime();
    return diff * dir;
  });
}

export const projectsMockService = {
  async list(params?: ProjectQuery): Promise<PaginatedResult<Project>> {
    await sleep();
    let data = scopeForCurrentUser(getProjects());
    if (!params?.includeDeleted) data = data.filter(p => !p.deletedAt);
    data = data.filter(p => matches(p, params ?? {}));
    data = sortProjects(data, params ?? {});
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(): Promise<Project[]> {
    await sleep(200);
    return scopeForCurrentUser(getProjects()).filter(p => !p.deletedAt);
  },

  async getDeleted(): Promise<Project[]> {
    await sleep(200);
    assertWritable();
    return getProjects().filter(p => p.deletedAt);
  },

  async getById(id: string): Promise<Project | null> {
    await sleep();
    const project = getProjects().find(p => p.id === id) ?? null;
    assertReadable(project);
    return project && !project.deletedAt ? project : null;
  },

  async getHistory(id: string): Promise<ProjectHistoryEntry[]> {
    await sleep(200);
    assertReadable(getProjects().find(p => p.id === id));
    return getHistoryEntries().filter(h => h.projectId === id);
  },

  async create(payload: ProjectCreatePayload): Promise<Project> {
    await sleep(500);
    assertWritable();
    const projects = getProjects();
    const now = new Date().toISOString();
    const project = normalizeAssignments({
      ...payload,
      id: generateId('p'),
      code: payload.code?.trim() || nextCode(projects),
      documents: payload.documents ?? [],
      aiRiskScore: payload.aiRiskScore ?? 0,
      progress: payload.progress ?? 0,
      spent: payload.spent ?? 0,
      priority: payload.priority ?? 'medium',
      createdAt: now,
      updatedAt: now,
    });
    validateProject(project, projects);
    saveProjects([...projects, project]);
    syncAssignments(project);
    addHistory({ projectId: project.id, action: 'created', at: now, by: currentUserId(), summary: `Projet ${project.code} créé`, after: toSnapshot(project) });
    logProject('CREATE', project, `Création du projet ${project.code} – ${project.name}`, undefined, toSnapshot(project));
    return project;
  },

  async update(id: string, updates: ProjectUpdatePayload): Promise<Project> {
    await sleep(400);
    assertWritable();
    const projects = getProjects();
    const idx = projects.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Projet introuvable.');
    const before = projects[idx];
    const now = new Date().toISOString();
    const merged = normalizeAssignments({ ...before, ...updates, id, updatedAt: now });
    validateProject(merged, projects);
    const updated = { ...merged, priority: merged.priority ?? before.priority ?? 'medium' };
    projects[idx] = updated;
    saveProjects(projects);
    syncAssignments(updated);
    addHistory({
      projectId: id,
      action: 'updated',
      at: now,
      by: currentUserId(),
      summary: `Mise à jour du projet ${updated.code}`,
      before: toSnapshot(before),
      after: toSnapshot(updated),
    });
    logProject('UPDATE', updated, `Mise à jour du projet ${updated.code}`, toSnapshot(before), toSnapshot(updated));
    return updated;
  },

  /** Suppression logique : l'historique et les affectations sont conservés. */
  async delete(id: string, reason?: string): Promise<void> {
    await sleep(400);
    assertWritable();
    const projects = getProjects();
    const idx = projects.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Projet introuvable.');
    const before = projects[idx];
    const now = new Date().toISOString();
    const deleted: StoredProject = {
      ...before,
      deletedAt: now,
      deletedBy: currentUserId(),
      deleteReason: reason?.trim() || 'Suppression demandée depuis l\'interface',
      updatedAt: now,
    };
    projects[idx] = deleted;
    saveProjects(projects);
    syncAssignments({ ...deleted, employeeIds: [], teamIds: [] });
    addHistory({ projectId: id, action: 'deleted', at: now, by: currentUserId(), summary: `Projet ${deleted.code} supprimé logiquement (${deleted.deleteReason})`, before: toSnapshot(before) });
    logProject('DELETE', deleted, `Suppression logique du projet ${deleted.code} – ${deleted.deleteReason ?? ''}`, toSnapshot(before));
  },

  async restore(id: string): Promise<Project> {
    await sleep(400);
    assertWritable();
    const projects = getProjects();
    const idx = projects.findIndex(p => p.id === id);
    if (idx === -1 || !projects[idx].deletedAt) throw new Error('Projet supprimé introuvable.');
    const before = projects[idx];
    const now = new Date().toISOString();
    const restored: StoredProject = {
      ...before,
      deletedAt: null,
      deletedBy: undefined,
      deleteReason: undefined,
      updatedAt: now,
    };
    projects[idx] = restored;
    saveProjects(projects);
    syncAssignments(restored);
    addHistory({ projectId: id, action: 'restored', at: now, by: currentUserId(), summary: `Projet ${restored.code} restauré`, after: toSnapshot(restored) });
    logProject('UPDATE', restored, `Restauration du projet ${restored.code}`, toSnapshot(before), toSnapshot(restored));
    return restored;
  },

  async getStats(): Promise<{
    total: number; active: number; planning: number; completed: number; onHold: number;
    avgProgress: number; totalBudget: number; totalSpent: number;
    statusCounts: Record<ProjectStatus, number>;
  }> {
    await sleep(200);
    const data = scopeForCurrentUser(getProjects()).filter(p => !p.deletedAt);
    const statusCounts = data.reduce((acc, p) => {
      acc[p.status] = (acc[p.status] ?? 0) + 1;
      return acc;
    }, {} as Record<ProjectStatus, number>);
    return {
      total: data.length,
      active: data.filter(p => p.status === 'active' || p.status === 'on-track').length,
      planning: data.filter(p => p.status === 'planning').length,
      completed: data.filter(p => p.status === 'completed').length,
      onHold: data.filter(p => p.status === 'at-risk' || p.status === 'delayed').length,
      avgProgress: data.length ? Math.round(data.reduce((sum, p) => sum + p.progress, 0) / data.length) : 0,
      totalBudget: data.reduce((sum, p) => sum + p.budget, 0),
      totalSpent: data.reduce((sum, p) => sum + p.spent, 0),
      statusCounts,
    };
  },

  resetToDefaults(): void {
    storageSet(KEY, MOCK_PROJECTS);
    storageSet(HISTORY_KEY, []);
  },
};

function getHistoryEntries(): ProjectHistoryEntry[] { return getHistory(); }
