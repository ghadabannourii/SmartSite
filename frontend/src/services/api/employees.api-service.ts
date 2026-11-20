// ============================================================
// SmartSite AI – NestJS employees & teams adapter (read + lookup)
// ============================================================
// Project forms need selectable employees/teams whose ids come from the same
// Mongo namespace as project ids. This adapter only reads the real endpoints;
// the demo history/localStorage helpers stay in the mock service.
// ============================================================
import { apiRequest } from '@/lib/api';
import { toPaginated } from './pagination';
import type { Employee, PaginatedResult, Team } from '@/types';

export function mapApiEmployee(raw: Record<string, unknown>): Employee {
  const status = raw.status;
  return {
    id: String(raw.id ?? ''),
    firstName: String(raw.firstName ?? ''),
    lastName: String(raw.lastName ?? ''),
    email: String(raw.email ?? ''),
    phone: String(raw.phone ?? ''),
    position: String(raw.position ?? ''),
    department: String(raw.department ?? ''),
    skills: Array.isArray(raw.skills) ? raw.skills.map(String) : [],
    certifications: Array.isArray(raw.certifications) ? raw.certifications.map(String) : [],
    status: status === 'assigned' || status === 'on-leave' || status === 'inactive' ? status : 'available',
    availability: typeof raw.availability === 'boolean' ? raw.availability : status === 'available',
    projectIds: Array.isArray(raw.projectIds) ? raw.projectIds.map(String) : [],
    ...(typeof raw.teamId === 'string' ? { teamId: raw.teamId } : {}),
    hireDate: String(raw.hireDate ?? new Date(0).toISOString()),
    ...(typeof raw.salary === 'number' ? { salary: raw.salary } : {}),
    ...(typeof raw.avatar === 'string' ? { avatar: raw.avatar } : {}),
    ...(typeof raw.address === 'string' ? { address: raw.address } : {}),
    ...(typeof raw.emergencyContact === 'string' ? { emergencyContact: raw.emergencyContact } : {}),
    createdAt: String(raw.createdAt ?? new Date(0).toISOString()),
  };
}

export function mapApiTeam(raw: Record<string, unknown>): Team {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    leadId: String(raw.leadId ?? ''),
    projectId: String(raw.projectId ?? ''),
    memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.map(String) : [],
    specialty: String(raw.specialty ?? ''),
    status: raw.status === 'inactive' ? 'inactive' : 'active',
    createdAt: String(raw.createdAt ?? new Date(0).toISOString()),
  };
}

export const employeesApiService = {
  async getAll(): Promise<Employee[]> {
    const rows = await apiRequest<Array<Record<string, unknown>>>('/employees/all');
    return rows.map(mapApiEmployee);
  },

  async list(params?: { page?: number; pageSize?: number; search?: string; status?: string; projectId?: string }): Promise<PaginatedResult<Employee>> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.projectId && /^[a-f0-9]{24}$/i.test(params.projectId)) query.set('projectId', params.projectId);
    const qs = query.toString();
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/employees${qs ? `?${qs}` : ''}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapApiEmployee) };
  },

  /** Backend teams are scoped by the authenticated project owner. */
  async listTeams(projectId?: string): Promise<Team[]> {
    const url = projectId && /^[a-f0-9]{24}$/i.test(projectId)
      ? `/teams/all?projectId=${encodeURIComponent(projectId)}`
      : '/teams/all';
    const rows = await apiRequest<Array<Record<string, unknown>>>(url);
    return rows.map(mapApiTeam);
  },
};
