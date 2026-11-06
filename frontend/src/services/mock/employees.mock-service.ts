import type { Employee, Team, PaginatedResult } from '@/types';
import { MOCK_EMPLOYEES, MOCK_TEAMS } from '@/mocks/employees.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const EMP_KEY = 'employees';
const TEAM_KEY = 'teams';

function getEmployees(): Employee[] { return storageGet<Employee[]>(EMP_KEY, MOCK_EMPLOYEES); }
function saveEmployees(data: Employee[]): void { storageSet(EMP_KEY, data); }
function getTeams(): Team[] { return storageGet<Team[]>(TEAM_KEY, MOCK_TEAMS); }
function saveTeams(data: Team[]): void { storageSet(TEAM_KEY, data); }

export const employeesMockService = {
  async list(params?: {
    page?: number; pageSize?: number; search?: string; status?: string; department?: string; projectId?: string;
  }): Promise<PaginatedResult<Employee>> {
    await sleep();
    let data = getEmployees();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(e =>
        e.firstName.toLowerCase().includes(q) ||
        e.lastName.toLowerCase().includes(q) ||
        e.position.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
      );
    }
    if (params?.status) data = data.filter(e => e.status === params.status);
    if (params?.department) data = data.filter(e => e.department === params.department);
    if (params?.projectId) data = data.filter(e => e.projectIds.includes(params.projectId!));

    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getAll(): Promise<Employee[]> {
    await sleep(200);
    return getEmployees();
  },

  async getById(id: string): Promise<Employee | null> {
    await sleep();
    return getEmployees().find(e => e.id === id) ?? null;
  },

  async create(payload: Omit<Employee, 'id' | 'createdAt'>): Promise<Employee> {
    await sleep(500);
    const employees = getEmployees();
    if (payload.email && employees.some(e => e.email.toLowerCase() === payload.email.toLowerCase())) {
      throw new Error('Un employé avec cet email existe déjà.');
    }
    const newEmp: Employee = { ...payload, id: generateId('e'), createdAt: new Date().toISOString() };
    saveEmployees([...employees, newEmp]);
    return newEmp;
  },

  async update(id: string, updates: Partial<Employee>): Promise<Employee> {
    await sleep(400);
    const employees = getEmployees();
    const idx = employees.findIndex(e => e.id === id);
    if (idx === -1) throw new Error('Employé introuvable.');
    if (updates.email && employees.some(e => e.id !== id && e.email.toLowerCase() === updates.email!.toLowerCase())) {
      throw new Error('Un employé avec cet email existe déjà.');
    }
    const updated: Employee = { ...employees[idx], ...updates, id };
    employees[idx] = updated;
    saveEmployees(employees);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    saveEmployees(getEmployees().filter(e => e.id !== id));
  },

  async toggleStatus(id: string): Promise<Employee> {
    await sleep(300);
    const emp = getEmployees().find(e => e.id === id);
    if (!emp) throw new Error('Employé introuvable.');
    const reactivated = emp.status !== 'inactive';
    return this.update(id, { status: reactivated ? 'inactive' : 'available', availability: reactivated });
  },

  async getStats(): Promise<{ total: number; available: number; assigned: number; onLeave: number }> {
    await sleep(200);
    const emps = getEmployees();
    return {
      total: emps.length,
      available: emps.filter(e => e.status === 'available').length,
      assigned: emps.filter(e => e.status === 'assigned').length,
      onLeave: emps.filter(e => e.status === 'on-leave').length,
    };
  },

  // Teams
  async listTeams(projectId?: string): Promise<Team[]> {
    await sleep();
    const teams = getTeams();
    return projectId ? teams.filter(t => t.projectId === projectId) : teams;
  },

  async createTeam(payload: Omit<Team, 'id' | 'createdAt'>): Promise<Team> {
    await sleep(400);
    const teams = getTeams();
    const newTeam: Team = { ...payload, id: generateId('t'), createdAt: new Date().toISOString() };
    saveTeams([...teams, newTeam]);
    return newTeam;
  },

  async updateTeam(id: string, updates: Partial<Team>): Promise<Team> {
    await sleep(400);
    const teams = getTeams();
    const idx = teams.findIndex(t => t.id === id);
    if (idx === -1) throw new Error('Équipe introuvable.');
    const updated: Team = { ...teams[idx], ...updates, id };
    teams[idx] = updated;
    saveTeams(teams);
    return updated;
  },

  resetToDefaults(): void {
    storageSet(EMP_KEY, MOCK_EMPLOYEES);
    storageSet(TEAM_KEY, MOCK_TEAMS);
  },
};
