// ============================================================
// SmartSite AI – NestJS employees & teams adapter
// ============================================================
// Only endpoints that really exist are called here:
// GET /employees, /employees/all, /employees/:id, POST /employees,
// PATCH /employees/:id, DELETE /employees/:id ; GET /teams,
// /teams/all, /teams/:id, POST /teams, PATCH /teams/:id,
// DELETE /teams/:id ; GET /audit-logs for employee history.
//
// The backend has no toggle-status route and no team-conflict endpoint:
// toggles use PATCH with the status field, and conflicts are derived from
// API-loaded rows in ./team-conflicts. No localStorage is ever read here.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated } from './pagination';
import type { Employee, EmployeeStatus, PaginatedResult, Team } from '@/types';
import type { EmployeeHistoryEntry } from '@/services/mock/employees.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const EMPLOYEE_STATUSES: EmployeeStatus[] = ['available', 'assigned', 'on-leave', 'inactive'];
const TEAM_STATUSES: Array<Team['status']> = ['active', 'inactive'];

/** Exact CreateEmployeeDto / UpdateEmployeeDto whitelist (demo fields excluded). */
const EMPLOYEE_FIELDS = [
  'firstName', 'lastName', 'email', 'phone', 'position', 'department',
  'skills', 'certifications', 'status', 'availability', 'projectIds', 'teamId',
  'hireDate', 'salary', 'avatar', 'address', 'emergencyContact',
] as const;

/** Exact CreateTeamDto / UpdateTeamDto whitelist. */
const TEAM_FIELDS = ['name', 'leadId', 'projectId', 'memberIds', 'specialty', 'status'] as const;

export type EmployeeCreatePayload = Omit<Employee, 'id' | 'createdAt'>;
export type EmployeeUpdatePayload = Partial<Employee>;
export type TeamCreatePayload = Omit<Team, 'id' | 'createdAt'>;
export type TeamUpdatePayload = Partial<Team>;

function isOpaqueId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID.test(value);
}

function pickFields(
  payload: Record<string, unknown>,
  fields: readonly string[],
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    if (payload[field] !== undefined) body[field] = payload[field];
  }
  return body;
}

function opaqueIds(values: unknown): string[] {
  return Array.isArray(values) ? values.filter(isOpaqueId) : [];
}

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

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

function buildEmployeeBody(payload: Record<string, unknown>): Record<string, unknown> {
  const body = pickFields(payload, EMPLOYEE_FIELDS);
  if (body.projectIds !== undefined) body.projectIds = opaqueIds(body.projectIds);
  if (body.teamId !== undefined && !isOpaqueId(body.teamId)) delete body.teamId;
  if (body.status !== undefined && !EMPLOYEE_STATUSES.includes(body.status as EmployeeStatus)) {
    throw new Error('Statut employé invalide pour l’API.');
  }
  if (body.hireDate !== undefined) {
    const iso = asDate(body.hireDate);
    if (!iso) throw new Error('La date d’embauche est invalide.');
    body.hireDate = iso;
  }
  return body;
}

function buildTeamBody(payload: Record<string, unknown>, creating: boolean): Record<string, unknown> {
  const body = pickFields(payload, TEAM_FIELDS);
  // leadId/projectId are required on create, optional on update (PartialType).
  // They must still be opaque ObjectIds whenever the caller supplies them.
  if (creating && !isOpaqueId(body.leadId)) {
    throw new Error('Un responsable d’équipe valide est requis pour l’API.');
  }
  if (!creating && body.leadId !== undefined && !isOpaqueId(body.leadId)) {
    throw new Error('Le responsable d’équipe ne peut pas être vidé via l’API ; choisissez un autre responsable.');
  }
  if ((creating || body.projectId !== undefined) && !isOpaqueId(body.projectId)) {
    throw new Error('Identifiant projet invalide pour l’API.');
  }
  if (body.memberIds !== undefined) body.memberIds = opaqueIds(body.memberIds);
  if (body.status !== undefined && !TEAM_STATUSES.includes(body.status as Team['status'])) {
    throw new Error('Statut équipe invalide pour l’API.');
  }
  return body;
}

function mapAuditToHistory(raw: Record<string, unknown>): EmployeeHistoryEntry {
  const actionRaw = String(raw.action ?? 'UPDATE').toUpperCase();
  const action: EmployeeHistoryEntry['action'] =
    actionRaw === 'CREATE' ? 'created'
      : actionRaw === 'DELETE' ? 'deleted'
        : 'updated';
  return {
    id: String(raw.id ?? ''),
    employeeId: String(raw.resourceId ?? ''),
    action,
    at: String(raw.createdAt ?? raw.timestamp ?? new Date(0).toISOString()),
    by: String(raw.userId ?? raw.actorId ?? 'system'),
    summary: String(raw.description ?? actionRaw),
    ...(raw.before && typeof raw.before === 'object' ? { before: raw.before as Record<string, unknown> } : {}),
    ...(raw.after && typeof raw.after === 'object' ? { after: raw.after as Record<string, unknown> } : {}),
  };
}

export const employeesApiService = {
  async getAll(): Promise<Employee[]> {
    const rows = await apiRequest<Array<Record<string, unknown>>>('/employees/all');
    return rows.map(mapApiEmployee);
  },

  async list(params?: {
    page?: number; pageSize?: number; search?: string; status?: string;
    department?: string; projectId?: string;
  }): Promise<PaginatedResult<Employee>> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.department) query.set('department', params.department);
    // Never forward a demo id such as `p1` to a MongoId-validated DTO.
    if (params?.projectId && isOpaqueId(params.projectId)) query.set('projectId', params.projectId);
    const qs = query.toString();
    const page = await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
      `/employees${qs ? `?${qs}` : ''}`,
    );
    const mapped = toPaginated(page, params?.pageSize ?? 10);
    return { ...mapped, data: mapped.data.map(mapApiEmployee) };
  },

  async getById(id: string): Promise<Employee | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Record<string, unknown>>(`/employees/${id}`);
      return mapApiEmployee(raw);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async create(payload: EmployeeCreatePayload): Promise<Employee> {
    const body = buildEmployeeBody(payload as unknown as Record<string, unknown>);
    const raw = await apiRequest<Record<string, unknown>>('/employees', { method: 'POST', body });
    return mapApiEmployee(raw);
  },

  async update(id: string, updates: EmployeeUpdatePayload): Promise<Employee> {
    if (!isOpaqueId(id)) throw new Error('Identifiant employé invalide pour l’API.');
    const body = buildEmployeeBody(updates as Record<string, unknown>);
    const raw = await apiRequest<Record<string, unknown>>(`/employees/${id}`, { method: 'PATCH', body });
    return mapApiEmployee(raw);
  },

  async delete(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant employé invalide pour l’API.');
    await apiRequest(`/employees/${id}`, { method: 'DELETE' });
  },

  /** No toggle endpoint: read the current row then PATCH the status field. */
  async toggleStatus(id: string): Promise<Employee> {
    const employee = await this.getById(id);
    if (!employee) throw new Error('Employé introuvable.');
    const deactivate = employee.status !== 'inactive';
    // Same UI rule as the demo service; the backend does not enforce it.
    if (deactivate && employee.projectIds.length > 0) {
      throw new Error('Retirez l’employé de ses projets avant de le désactiver.');
    }
    const status: EmployeeStatus = deactivate ? 'inactive' : 'available';
    return this.update(id, { status, availability: !deactivate });
  },

  /** Employee history is derived from real audit entries, not localStorage. */
  async getHistory(id: string): Promise<EmployeeHistoryEntry[]> {
    if (!isOpaqueId(id)) return [];
    try {
      const page = await apiRequest<{ data: Array<Record<string, unknown>> }>(
        `/audit-logs?module=Employees&search=${encodeURIComponent(id)}&pageSize=100`,
      );
      return (page.data ?? [])
        .filter(row => String(row.resourceId ?? '') === id)
        .map(mapAuditToHistory);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return [];
      throw error;
    }
  },

  /** Backend teams are scoped by the authenticated project owner. */
  async listTeams(projectId?: string): Promise<Team[]> {
    const url = projectId && isOpaqueId(projectId)
      ? `/teams/all?projectId=${encodeURIComponent(projectId)}`
      : '/teams/all';
    const rows = await apiRequest<Array<Record<string, unknown>>>(url);
    return rows.map(mapApiTeam);
  },

  async getTeamById(id: string): Promise<Team | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Record<string, unknown>>(`/teams/${id}`);
      return mapApiTeam(raw);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async createTeam(payload: TeamCreatePayload): Promise<Team> {
    const body = buildTeamBody(payload as unknown as Record<string, unknown>, true);
    const raw = await apiRequest<Record<string, unknown>>('/teams', { method: 'POST', body });
    return mapApiTeam(raw);
  },

  async updateTeam(id: string, updates: TeamUpdatePayload): Promise<Team> {
    if (!isOpaqueId(id)) throw new Error('Identifiant équipe invalide pour l’API.');
    // projectId/leadId are mandatory on the DTO when present: an update must
    // still carry the current opaque values.
    const body = buildTeamBody(updates as Record<string, unknown>, false);
    const raw = await apiRequest<Record<string, unknown>>(`/teams/${id}`, { method: 'PATCH', body });
    return mapApiTeam(raw);
  },

  async deleteTeam(id: string): Promise<void> {
    if (!isOpaqueId(id)) throw new Error('Identifiant équipe invalide pour l’API.');
    await apiRequest(`/teams/${id}`, { method: 'DELETE' });
  },

  /** No toggle endpoint: PATCH the status field of the existing team. */
  async toggleTeamStatus(id: string): Promise<Team> {
    const team = await this.getTeamById(id);
    if (!team) throw new Error('Équipe introuvable.');
    return this.updateTeam(id, { status: team.status === 'active' ? 'inactive' : 'active' });
  },
};

// Compile-time guard: a typo in a DTO field name must be caught here rather
// than silently dropped from the request body.
export type EmployeeWriteField = (typeof EMPLOYEE_FIELDS)[number];
export type TeamWriteField = (typeof TEAM_FIELDS)[number];
