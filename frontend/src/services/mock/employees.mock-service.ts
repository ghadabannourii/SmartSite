import type { Employee, EmployeeStatus, PaginatedResult, Project, Team } from '@/types';
import { MOCK_EMPLOYEES, MOCK_TEAMS } from '@/mocks/employees.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { auditMockService } from './audit.mock-service';
import { currentUserId } from './current-user';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const EMP_KEY = 'employees';
const TEAM_KEY = 'teams';
const PROJECT_KEY = 'projects';
const HISTORY_KEY = 'employee_history';

export interface EmployeeHistoryEntry {
  id: string;
  employeeId: string;
  action: 'created' | 'updated' | 'deleted' | 'assigned' | 'reactivated';
  at: string;
  by: string;
  summary: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

function getEmployees(): Employee[] { return storageGet<Employee[]>(EMP_KEY, MOCK_EMPLOYEES, value => Array.isArray(value)); }
function saveEmployees(data: Employee[]): void { storageSet(EMP_KEY, data); }
function getTeams(): Team[] { return storageGet<Team[]>(TEAM_KEY, MOCK_TEAMS, value => Array.isArray(value)); }
function saveTeams(data: Team[]): void { storageSet(TEAM_KEY, data); }
function getProjects(): Project[] { return storageGet<Project[]>(PROJECT_KEY, MOCK_PROJECTS, value => Array.isArray(value)); }
function saveProjects(data: Project[]): void { storageSet(PROJECT_KEY, data); }
function getHistoryEntries(): EmployeeHistoryEntry[] {
  return storageGet<EmployeeHistoryEntry[]>(HISTORY_KEY, [], value => Array.isArray(value));
}
function saveHistory(data: EmployeeHistoryEntry[]): void { storageSet(HISTORY_KEY, data); }

function unique(values: string[]): string[] { return Array.from(new Set(values.filter(Boolean))); }
function fullName(employee: Employee): string { return `${employee.firstName} ${employee.lastName}`.trim(); }

function validateEmployee(employee: Employee, employees: Employee[]): void {
  if (!employee.firstName?.trim() || !employee.lastName?.trim()) throw new Error('Le prénom et le nom sont requis.');
  if (!employee.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(employee.email)) {
    throw new Error('Une adresse email valide est requise.');
  }
  if (employees.some(e => e.id !== employee.id && e.email.toLowerCase() === employee.email.toLowerCase())) {
    throw new Error('Un employé avec cet email existe déjà.');
  }
  if (!employee.phone?.trim()) throw new Error('Le numéro de téléphone est requis.');
  if (!employee.position?.trim()) throw new Error('Le poste est requis.');
  if (!employee.department?.trim()) throw new Error('Le département est requis.');
  if (!employee.hireDate) throw new Error('La date d\'embauche est requise.');
  if (!Array.isArray(employee.skills) || !Array.isArray(employee.certifications) || !Array.isArray(employee.projectIds)) {
    throw new Error('Les compétences, certifications et affectations doivent être valides.');
  }
}

/** Deux chantiers éloignés dont les périodes se chevauchent sont incompatibles. */
function findAssignmentConflicts(employee: Employee, nextProjectIds: string[]): string[] {
  if (employee.status === 'inactive' || employee.status === 'on-leave') {
    return [`${fullName(employee)} n'est pas disponible pour une nouvelle affectation.`];
  }
  const projects = getProjects();
  const targets = nextProjectIds.map(id => projects.find(p => p.id === id)).filter((p): p is Project => !!p);
  const retainedIds = employee.projectIds.filter(id => nextProjectIds.includes(id));
  const conflicts: string[] = [];
  for (const target of targets) {
    for (const retainedId of retainedIds) {
      const other = projects.find(p => p.id === retainedId);
      if (!other || other.id === target.id) continue;
      const overlap = new Date(target.startDate).getTime() <= new Date(other.expectedEndDate).getTime() &&
        new Date(other.startDate).getTime() <= new Date(target.expectedEndDate).getTime();
      if (!overlap) continue;
      const distance = distanceKm(target, other);
      if (distance !== null && distance > 50) {
        conflicts.push(`${fullName(employee)} : chantier éloigné « ${other.name} » (${Math.round(distance)} km) sur la même période.`);
      } else if (distance === null && target.location !== other.location) {
        conflicts.push(`${fullName(employee)} : autre chantier « ${other.name} » sur la même période.`);
      }
    }
  }
  return unique(conflicts);
}

function assertNoIncompatibleOverlap(employee: Employee, nextProjectIds: string[]): void {
  const conflicts = findAssignmentConflicts(employee, nextProjectIds);
  if (conflicts.length > 0) throw new Error(`Affectation incompatible : ${conflicts[0]}`);
}

/** Conflits visibles pour une équipe : indisponibilité et doubles affectations incompatibles. */
function findTeamConflicts(team: Team): string[] {
  const employees = getEmployees();
  const messages: string[] = [];
  for (const memberId of team.memberIds) {
    const employee = employees.find(e => e.id === memberId);
    if (!employee) {
      messages.push(`Membre introuvable (${memberId}).`);
      continue;
    }
    messages.push(...findAssignmentConflicts(employee, unique([...employee.projectIds, team.projectId])));
  }
  return unique(messages);
}

function distanceKm(a: Project, b: Project): number | null {
  if (typeof a.latitude !== 'number' || typeof a.longitude !== 'number' ||
      typeof b.latitude !== 'number' || typeof b.longitude !== 'number') return null;
  const toRad = (value: number) => value * Math.PI / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Met à jour projets et équipes pour refléter exactement les affectations de l'employé. */
function syncEmployeeAssignments(employee: Employee): void {
  const teams = getTeams();
  const teamIds = teams.filter(t => t.memberIds.includes(employee.id)).map(t => t.id);
  const now = new Date().toISOString();
  const projects = getProjects().map(project => {
    const assigned = employee.projectIds.includes(project.id);
    const employeeIds = assigned
      ? unique([...project.employeeIds, employee.id])
      : project.employeeIds.filter(id => id !== employee.id);
    const linkedTeamIds = teams.filter(t => t.memberIds.includes(employee.id)).map(t => t.id);
    const nextTeamIds = assigned
      ? unique([...project.teamIds, ...linkedTeamIds])
      : project.teamIds.filter(id => !linkedTeamIds.includes(id));
    return { ...project, employeeIds, teamIds: nextTeamIds, updatedAt: now };
  });
  saveProjects(projects);
  saveTeams(teams.map(team => {
    if (!team.memberIds.includes(employee.id)) return team;
    return { ...team, projectId: team.projectId || employee.projectIds[0] || '' };
  }));
  if (teamIds.length > 0 && !teamIds.includes(employee.teamId ?? '')) {
    saveEmployees(getEmployees().map(e => e.id === employee.id ? { ...e, teamId: teamIds[0] } : e));
  }
}

function snapshot(employee: Employee): Record<string, unknown> {
  return {
    name: fullName(employee), email: employee.email, position: employee.position,
    department: employee.department, status: employee.status, availability: employee.availability,
    projectIds: employee.projectIds, teamId: employee.teamId ?? null,
  };
}

function addHistory(entry: Omit<EmployeeHistoryEntry, 'id'>): void {
  saveHistory([{ ...entry, id: generateId('eh') }, ...getHistoryEntries()]);
}

function logEmployee(action: 'CREATE' | 'UPDATE' | 'DELETE', employee: Employee, description: string,
  before?: Record<string, unknown>, after?: Record<string, unknown>): void {
  auditMockService.logSync({
    userId: currentUserId(),
    action,
    module: 'Employees',
    resourceId: employee.id,
    resourceType: 'employee',
    description,
    severity: action === 'CREATE' ? 'info' : 'warning',
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
  });
}

function validateTeam(team: Team, teams: Team[]): void {
  if (!team.name?.trim()) throw new Error('Le nom de l\'équipe est requis.');
  if (teams.some(t => t.id !== team.id && t.name.trim().toLowerCase() === team.name.trim().toLowerCase())) {
    throw new Error('Une équipe avec ce nom existe déjà.');
  }
  if (!team.projectId || !getProjects().some(p => p.id === team.projectId)) {
    throw new Error('Le projet de l\'équipe est requis et doit exister.');
  }
  if (team.status !== 'active' && team.status !== 'inactive') {
    throw new Error('Le statut de l\'équipe est invalide.');
  }
  const memberIds = unique(team.memberIds ?? []);
  if (memberIds.length !== (team.memberIds ?? []).length) {
    throw new Error('Un employé ne peut pas être ajouté deux fois à la même équipe.');
  }
  if (memberIds.some(id => !getEmployees().some(e => e.id === id))) {
    throw new Error('Les membres de l\'équipe doivent être des employés existants.');
  }
  if (team.leadId && !memberIds.includes(team.leadId)) {
    throw new Error('Le responsable d\'équipe doit faire partie des membres.');
  }
  const conflicts = findTeamConflicts({ ...team, memberIds });
  if (conflicts.length > 0) throw new Error(conflicts[0]);
}

function syncTeam(team: Team): void {
  const projects = getProjects().map(project => ({
    ...project,
    teamIds: project.id === team.projectId
      ? unique([...project.teamIds, team.id])
      : project.teamIds.filter(id => id !== team.id),
  }));
  saveProjects(projects);
  saveEmployees(getEmployees().map(employee => {
    if (team.memberIds.includes(employee.id)) {
      return {
        ...employee,
        teamId: team.id,
        projectIds: unique([...employee.projectIds, team.projectId]),
        status: employee.status === 'available' ? 'assigned' as EmployeeStatus : employee.status,
      };
    }
    if (employee.teamId === team.id) return { ...employee, teamId: undefined };
    return employee;
  }));
}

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

  async getHistory(id: string): Promise<EmployeeHistoryEntry[]> {
    await sleep(200);
    return getHistoryEntries().filter(h => h.employeeId === id);
  },

  async create(payload: Omit<Employee, 'id' | 'createdAt'>): Promise<Employee> {
    await sleep(500);
    const employees = getEmployees();
    const employee: Employee = {
      ...payload,
      id: generateId('e'),
      skills: payload.skills ?? [],
      certifications: payload.certifications ?? [],
      projectIds: unique(payload.projectIds ?? []).filter(id => getProjects().some(p => p.id === id)),
      createdAt: new Date().toISOString(),
    };
    validateEmployee(employee, employees);
    assertNoIncompatibleOverlap(employee, employee.projectIds);
    if (employee.projectIds.length > 0) {
      employee.status = employee.status === 'available' ? 'assigned' : employee.status;
      employee.availability = false;
    }
    saveEmployees([...employees, employee]);
    syncEmployeeAssignments(employee);
    addHistory({ employeeId: employee.id, action: 'created', at: new Date().toISOString(), by: currentUserId(), summary: `${fullName(employee)} créé`, after: snapshot(employee) });
    logEmployee('CREATE', employee, `Création de l'employé ${fullName(employee)}`, undefined, snapshot(employee));
    return employee;
  },

  async update(id: string, updates: Partial<Employee>): Promise<Employee> {
    await sleep(400);
    const employees = getEmployees();
    const idx = employees.findIndex(e => e.id === id);
    if (idx === -1) throw new Error('Employé introuvable.');
    const before = employees[idx];
    const merged: Employee = { ...before, ...updates, id };
    validateEmployee(merged, employees);
    const nextProjectIds = unique(merged.projectIds ?? []).filter(pid => getProjects().some(p => p.id === pid));
    assertNoIncompatibleOverlap({ ...before, status: merged.status }, nextProjectIds);
    merged.projectIds = nextProjectIds;
    if (nextProjectIds.length > 0 && merged.status === 'available') merged.status = 'assigned';
    if (nextProjectIds.length === 0 && merged.status === 'assigned') merged.status = 'available';
    merged.availability = nextProjectIds.length === 0 && merged.status !== 'inactive';
    employees[idx] = merged;
    saveEmployees(employees);
    syncEmployeeAssignments(merged);
    const action: EmployeeHistoryEntry['action'] = before.projectIds.join(',') !== nextProjectIds.join(',') ? 'assigned' : 'updated';
    addHistory({
      employeeId: id,
      action,
      at: new Date().toISOString(),
      by: currentUserId(),
      summary: action === 'assigned' ? `Affectations de ${fullName(merged)} mises à jour` : `Mise à jour de ${fullName(merged)}`,
      before: snapshot(before),
      after: snapshot(merged),
    });
    logEmployee('UPDATE', merged, `Mise à jour de l'employé ${fullName(merged)}`, snapshot(before), snapshot(merged));
    return merged;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    const employees = getEmployees();
    const employee = employees.find(e => e.id === id);
    if (!employee) throw new Error('Employé introuvable.');
    saveEmployees(employees.filter(e => e.id !== id));
    saveProjects(getProjects().map(p => ({
      ...p,
      employeeIds: p.employeeIds.filter(eid => eid !== id),
    })));
    saveTeams(getTeams().map(t => ({
      ...t,
      memberIds: t.memberIds.filter(eid => eid !== id),
      leadId: t.leadId === id ? '' : t.leadId,
    })));
    addHistory({ employeeId: id, action: 'deleted', at: new Date().toISOString(), by: currentUserId(), summary: `${fullName(employee)} supprimé`, before: snapshot(employee) });
    logEmployee('DELETE', employee, `Suppression de l'employé ${fullName(employee)}`, snapshot(employee));
  },

  async toggleStatus(id: string): Promise<Employee> {
    await sleep(300);
    const employee = getEmployees().find(e => e.id === id);
    if (!employee) throw new Error('Employé introuvable.');
    const deactivate = employee.status !== 'inactive';
    if (deactivate && employee.projectIds.length > 0) {
      throw new Error('Retirez l\'employé de ses projets avant de le désactiver.');
    }
    const status: EmployeeStatus = deactivate ? 'inactive' : 'available';
    const updated = await this.update(id, { status, availability: !deactivate, projectIds: deactivate ? [] : employee.projectIds });
    addHistory({
      employeeId: id,
      action: deactivate ? 'updated' : 'reactivated',
      at: new Date().toISOString(),
      by: currentUserId(),
      summary: deactivate ? `${fullName(employee)} désactivé` : `${fullName(employee)} réactivé`,
    });
    return updated;
  },

  async getStats(): Promise<{ total: number; available: number; assigned: number; onLeave: number; teams: number }> {
    await sleep(200);
    const emps = getEmployees();
    return {
      total: emps.length,
      available: emps.filter(e => e.status === 'available').length,
      assigned: emps.filter(e => e.status === 'assigned').length,
      onLeave: emps.filter(e => e.status === 'on-leave').length,
      teams: getTeams().length,
    };
  },

  // ─── Équipes ────────────────────────────────────────────────
  async listTeams(projectId?: string): Promise<Team[]> {
    await sleep();
    const teams = getTeams();
    return projectId ? teams.filter(t => t.projectId === projectId) : teams;
  },

  async getTeamById(id: string): Promise<Team | null> {
    await sleep();
    return getTeams().find(t => t.id === id) ?? null;
  },

  getTeamConflicts(id: string): string[] {
    const team = getTeams().find(t => t.id === id);
    return team ? findTeamConflicts(team) : [];
  },

  async toggleTeamStatus(id: string): Promise<Team> {
    await sleep(300);
    const teams = getTeams();
    const team = teams.find(t => t.id === id);
    if (!team) throw new Error('Équipe introuvable.');
    const updated: Team = { ...team, status: team.status === 'active' ? 'inactive' : 'active' };
    saveTeams(teams.map(t => t.id === id ? updated : t));
    auditMockService.logSync({
      userId: currentUserId(), action: 'UPDATE', module: 'Employees', resourceId: id,
      resourceType: 'team', description: `${updated.status === 'active' ? 'Activation' : 'Désactivation'} de l'équipe ${updated.name}`,
      severity: 'warning',
      before: { status: team.status }, after: { status: updated.status },
    });
    return updated;
  },

  async createTeam(payload: Omit<Team, 'id' | 'createdAt'>): Promise<Team> {
    await sleep(400);
    const teams = getTeams();
    const rawMembers = payload.memberIds ?? [];
    if (new Set(rawMembers).size !== rawMembers.length) {
      throw new Error('Un employé ne peut pas être ajouté deux fois à la même équipe.');
    }
    const team: Team = {
      ...payload,
      id: generateId('t'),
      memberIds: unique(rawMembers),
      createdAt: new Date().toISOString(),
    };
    validateTeam(team, teams);
    saveTeams([...teams, team]);
    syncTeam(team);
    auditMockService.logSync({
      userId: currentUserId(), action: 'CREATE', module: 'Employees', resourceId: team.id,
      resourceType: 'team', description: `Création de l'équipe ${team.name}`, severity: 'info',
    });
    return team;
  },

  async updateTeam(id: string, updates: Partial<Team>): Promise<Team> {
    await sleep(400);
    const teams = getTeams();
    const idx = teams.findIndex(t => t.id === id);
    if (idx === -1) throw new Error('Équipe introuvable.');
    const rawMembers = updates.memberIds ?? teams[idx].memberIds;
    if (new Set(rawMembers).size !== rawMembers.length) {
      throw new Error('Un employé ne peut pas être ajouté deux fois à la même équipe.');
    }
    const updated: Team = { ...teams[idx], ...updates, id, memberIds: unique(rawMembers) };
    validateTeam(updated, teams);
    teams[idx] = updated;
    saveTeams(teams);
    syncTeam(updated);
    auditMockService.logSync({
      userId: currentUserId(), action: 'UPDATE', module: 'Employees', resourceId: id,
      resourceType: 'team', description: `Mise à jour de l'équipe ${updated.name}`, severity: 'warning',
    });
    return updated;
  },

  async deleteTeam(id: string): Promise<void> {
    await sleep(400);
    const team = getTeams().find(t => t.id === id);
    if (!team) throw new Error('Équipe introuvable.');
    saveTeams(getTeams().filter(t => t.id !== id));
    saveProjects(getProjects().map(p => ({ ...p, teamIds: p.teamIds.filter(tid => tid !== id) })));
    saveEmployees(getEmployees().map(e => e.teamId === id ? { ...e, teamId: undefined } : e));
    auditMockService.logSync({
      userId: currentUserId(), action: 'DELETE', module: 'Employees', resourceId: id,
      resourceType: 'team', description: `Suppression de l'équipe ${team.name}`, severity: 'warning',
    });
  },

  resetToDefaults(): void {
    storageSet(EMP_KEY, MOCK_EMPLOYEES);
    storageSet(TEAM_KEY, MOCK_TEAMS);
    storageSet(HISTORY_KEY, []);
  },
};
