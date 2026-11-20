// ============================================================
// SmartSite AI – Employees / teams service facade
// ============================================================
// Demo mode keeps every localStorage workflow unchanged. API mode delegates
// to the real NestJS employees/teams endpoints; the two features with no
// backend route (team conflicts and status toggles) are derived explicitly
// from API-loaded rows or expressed as a PATCH, never faked locally.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { employeesApiService } from './api/employees.api-service';
import { deriveTeamConflicts } from './api/team-conflicts';
import { employeesMockService } from './mock/employees.mock-service';
import type { Employee, Project, Team } from '@/types';

export type { EmployeeHistoryEntry } from './mock/employees.mock-service';

type ListParams = Parameters<typeof employeesMockService.list>[0];
type EmployeeCreatePayload = Parameters<typeof employeesMockService.create>[0];
type EmployeeUpdatePayload = Parameters<typeof employeesMockService.update>[1];
type TeamCreatePayload = Parameters<typeof employeesMockService.createTeam>[0];
type TeamUpdatePayload = Parameters<typeof employeesMockService.updateTeam>[1];

export const employeesService = {
  getAll: () =>
    isApiMode() ? employeesApiService.getAll() : employeesMockService.getAll(),
  list: (params?: ListParams) =>
    isApiMode() ? employeesApiService.list(params) : employeesMockService.list(params),
  listTeams: (projectId?: string) =>
    isApiMode() ? employeesApiService.listTeams(projectId) : employeesMockService.listTeams(),
  getById: (id: string) =>
    isApiMode() ? employeesApiService.getById(id) : employeesMockService.getById(id),
  create: (payload: EmployeeCreatePayload) =>
    isApiMode() ? employeesApiService.create(payload) : employeesMockService.create(payload),
  update: (id: string, updates: EmployeeUpdatePayload) =>
    isApiMode() ? employeesApiService.update(id, updates) : employeesMockService.update(id, updates),
  delete: (id: string) =>
    isApiMode() ? employeesApiService.delete(id) : employeesMockService.delete(id),
  toggleStatus: (id: string) =>
    isApiMode() ? employeesApiService.toggleStatus(id) : employeesMockService.toggleStatus(id),
  getHistory: (id: string) =>
    isApiMode() ? employeesApiService.getHistory(id) : employeesMockService.getHistory(id),
  getTeamById: (id: string) =>
    isApiMode() ? employeesApiService.getTeamById(id) : employeesMockService.getTeamById(id),
  getTeamConflicts: (team: Team, employees: Employee[], projects: Project[]) =>
    isApiMode()
      ? deriveTeamConflicts(team, employees, projects)
      : employeesMockService.getTeamConflicts(team.id),
  createTeam: (payload: TeamCreatePayload) =>
    isApiMode() ? employeesApiService.createTeam(payload) : employeesMockService.createTeam(payload),
  updateTeam: (id: string, updates: TeamUpdatePayload) =>
    isApiMode() ? employeesApiService.updateTeam(id, updates) : employeesMockService.updateTeam(id, updates),
  deleteTeam: (id: string) =>
    isApiMode() ? employeesApiService.deleteTeam(id) : employeesMockService.deleteTeam(id),
  toggleTeamStatus: (id: string) =>
    isApiMode() ? employeesApiService.toggleTeamStatus(id) : employeesMockService.toggleTeamStatus(id),
  resetToDefaults: () => employeesMockService.resetToDefaults(),
};
