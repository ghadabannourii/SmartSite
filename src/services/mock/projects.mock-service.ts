import type { Project, PaginatedResult } from '@/types';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'projects';

function getProjects(): Project[] {
  return storageGet<Project[]>(KEY, MOCK_PROJECTS);
}
function save(data: Project[]): void {
  storageSet(KEY, data);
}

export const projectsMockService = {
  async list(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
    clientId?: string;
    managerId?: string;
  }): Promise<PaginatedResult<Project>> {
    await sleep();
    let data = getProjects();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
      );
    }
    if (params?.status) data = data.filter(p => p.status === params.status);
    if (params?.clientId) data = data.filter(p => p.clientId === params.clientId);
    if (params?.managerId) data = data.filter(p => p.projectManagerId === params.managerId || p.siteManagerId === params.managerId);

    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    const sliced = data.slice((page - 1) * pageSize, page * pageSize);

    return { data: sliced, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(): Promise<Project[]> {
    await sleep(200);
    return getProjects();
  },

  async getById(id: string): Promise<Project | null> {
    await sleep();
    return getProjects().find(p => p.id === id) ?? null;
  },

  async create(payload: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>): Promise<Project> {
    await sleep(500);
    const projects = getProjects();
    const newProject: Project = {
      ...payload,
      id: generateId('p'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    save([...projects, newProject]);
    return newProject;
  },

  async update(id: string, updates: Partial<Project>): Promise<Project> {
    await sleep(400);
    const projects = getProjects();
    const idx = projects.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Projet introuvable.');
    const updated: Project = { ...projects[idx], ...updates, id, updatedAt: new Date().toISOString() };
    projects[idx] = updated;
    save(projects);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    save(getProjects().filter(p => p.id !== id));
  },

  async getStats(): Promise<{
    total: number;
    active: number;
    completed: number;
    delayed: number;
    atRisk: number;
    totalBudget: number;
    totalSpent: number;
  }> {
    await sleep(200);
    const projects = getProjects();
    return {
      total: projects.length,
      active: projects.filter(p => p.status === 'active' || p.status === 'on-track').length,
      completed: projects.filter(p => p.status === 'completed').length,
      delayed: projects.filter(p => p.status === 'delayed').length,
      atRisk: projects.filter(p => p.status === 'at-risk').length,
      totalBudget: projects.reduce((s, p) => s + p.budget, 0),
      totalSpent: projects.reduce((s, p) => s + p.spent, 0),
    };
  },

  resetToDefaults(): void {
    storageSet(KEY, MOCK_PROJECTS);
  },
};
