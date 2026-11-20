// ============================================================
// SmartSite AI – Employees / teams service facade
// ============================================================
// Read paths are wired to the real NestJS endpoints so project forms only
// offer ids from the same Mongo namespace as the project they edit. Demo-only
// write/history helpers remain available in demo mode and fail explicitly in
// API mode until their own adapter lot is implemented.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { employeesApiService } from './api/employees.api-service';
import { employeesMockService } from './mock/employees.mock-service';

export type { EmployeeHistoryEntry } from './mock/employees.mock-service';

type ListParams = Parameters<typeof employeesMockService.list>[0];

function apiUnsupported<T>(operation: string): Promise<T> {
  return Promise.reject(new Error(`${operation} n'est pas encore disponible via l'API (étape 3).`));
}

export const employeesService = {
  getAll: () =>
    isApiMode() ? employeesApiService.getAll() : employeesMockService.getAll(),
  list: (params?: ListParams) =>
    isApiMode() ? employeesApiService.list(params) : employeesMockService.list(params),
  listTeams: (projectId?: string) =>
    isApiMode() ? employeesApiService.listTeams(projectId) : employeesMockService.listTeams(),
  getById: (id: string) =>
    isApiMode() ? apiUnsupported('La fiche employé') : employeesMockService.getById(id),
  create: (payload: Parameters<typeof employeesMockService.create>[0]) =>
    isApiMode() ? apiUnsupported('La création d\'employé') : employeesMockService.create(payload),
  update: (id: string, updates: Parameters<typeof employeesMockService.update>[1]) =>
    isApiMode() ? apiUnsupported('La modification d\'employé') : employeesMockService.update(id, updates),
  delete: (id: string) =>
    isApiMode() ? apiUnsupported('La suppression d\'employé') : employeesMockService.delete(id),
  getHistory: (id: string) =>
    isApiMode() ? apiUnsupported('L\'historique employé') : employeesMockService.getHistory(id),
  resetToDefaults: () => employeesMockService.resetToDefaults(),
};
