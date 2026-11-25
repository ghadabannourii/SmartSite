// ============================================================
// SmartSite AI – Client portal API adapter (read-only)
// ============================================================
// Everything here is reachable with the CLIENT permission set
// (projects.read, reports.read, notifications.read): /clients/:id is
// self-scoped server-side, plus /projects, /files and /reports/*. Task, progress and incident figures
// come from the real /reports aggregates, not from browser demo rows.
// There is deliberately no mock fallback in this module: demo mode stays
// on the existing localStorage code path inside ClientPortal.tsx.
// ============================================================
import { apiRequest } from '@/lib/api';
import { apiBaseUrl } from '@/lib/auth-config';
import { getAccessToken } from '@/lib/auth-token';
import { clientsApiService } from './clients.api-service';
import { projectsApiService } from './projects.api-service';
import { toPaginated } from './pagination';
import type { Client, Project } from '@/types';
import type {
  ClientProgressReport,
  PortalDocument,
  PortalDocumentKind,
} from '@/services/mock/reports.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const DAY = 86_400_000;
const MAX_PAGES = 100;

const isOpaqueId = (value: unknown): value is string =>
  typeof value === 'string' && OBJECT_ID.test(value);

const clampPercent = (value: number): number =>
  Math.max(0, Math.min(100, Number.isFinite(value) ? Math.round(value) : 0));

const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

function monthEnd(period: string): Date {
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0, 23, 59, 59));
}

/** Linear contractual progress at a point in time, from real project dates. */
function expectedProgressAt(project: Project, at: Date): number {
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.expectedEndDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return clampPercent(Number(project.progress) || 0);
  }
  return clampPercent(((at.getTime() - start) / (end - start)) * 100);
}

export interface PortalApiContext {
  client: Client;
  clientId: string;
  projects: Project[];
  projectIds: string[];
}

export interface PortalProgressPoint {
  period: string;
  planned: number;
  actual: number;
}

interface ReportPoint {
  period: string;
  avgProgress: number;
  count: number;
}

interface BudgetPoint {
  id: string;
  budget: number;
  spent: number;
  burnRate: number;
}

interface DashboardAggregate {
  projects?: { total?: number; active?: number; completed?: number; avgProgress?: number };
  tasks?: {
    total?: number; todo?: number; inProgress?: number; review?: number;
    done?: number; blocked?: number; cancelled?: number; overdue?: number;
  };
}

/** GET /clients/:id + GET /projects?clientId=… — never another client's rows. */
export async function resolveApiPortalContext(
  clientId: string | null | undefined,
): Promise<PortalApiContext | null> {
  if (!isOpaqueId(clientId)) return null;

  const projects: Project[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await projectsApiService.list({
      page,
      pageSize: 100,
      clientId,
      sortBy: 'startDate',
      sortDir: 'asc',
    });
    projects.push(...result.data.filter(project => project.clientId === clientId));
    if (result.data.length === 0 || page >= result.totalPages) break;
  }

  const client = await clientsApiService.getById(clientId);
  if (!client || projects.length === 0) return null;
  return { client, clientId, projects, projectIds: projects.map(project => project.id) };
}

function query(from: string, to: string, projectId?: string, clientId?: string): string {
  const params = new URLSearchParams({ period: 'month', from, to });
  if (projectId) params.set('projectId', projectId);
  if (clientId) params.set('clientId', clientId);
  return params.toString();
}

async function fetchProjectProgress(
  from: string,
  to: string,
  projectId?: string,
  clientId?: string,
): Promise<ReportPoint[]> {
  const rows = await apiRequest<Array<Record<string, unknown>>>(
    `/reports/project-progress?${query(from, to, projectId, clientId)}`,
  );
  return (Array.isArray(rows) ? rows : [])
    .filter(row => /^\d{4}-\d{2}$/.test(String(row.period ?? '')))
    .map(row => ({
      period: String(row.period),
      avgProgress: Number(row.avgProgress ?? 0) || 0,
      count: Number(row.count ?? 0) || 0,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/** Incident trend is served by reports.read (the CLIENT role has no incidents.read). */
async function fetchIncidentCount(
  from: string,
  to: string,
  projectId?: string,
  clientId?: string,
): Promise<number> {
  const rows = await apiRequest<Array<Record<string, unknown>>>(
    `/reports/incident-trend?${query(from, to, projectId, clientId)}`,
  );
  return (Array.isArray(rows) ? rows : []).reduce(
    (sum, row) => sum + (Number(row.count ?? 0) || 0),
    0,
  );
}

async function fetchDashboard(): Promise<DashboardAggregate> {
  return apiRequest<DashboardAggregate>('/reports/dashboard');
}

async function fetchBudgetConsumption(): Promise<Map<string, BudgetPoint>> {
  const rows = await apiRequest<Array<Record<string, unknown>>>('/reports/budget-consumption');
  const map = new Map<string, BudgetPoint>();
  (Array.isArray(rows) ? rows : []).forEach(row => {
    const raw = row._id;
    const id = typeof raw === 'object' && raw !== null ? String((raw as { toString(): string }).toString()) : String(raw ?? '');
    if (!id) return;
    map.set(id, {
      id,
      budget: Number(row.budget ?? 0) || 0,
      spent: Number(row.spent ?? 0) || 0,
      burnRate: Number(row.burnRate ?? 0) || 0,
    });
  });
  return map;
}

/** Real progress curve: /reports/project-progress actual + contractual dates planned. */
export async function getApiPortalProgress(
  projects: Project[],
  rangeDays: number,
  clientId?: string,
): Promise<{ series: PortalProgressPoint[]; dashboard: DashboardAggregate; incidents: number }> {
  const now = new Date();
  const rangeStart = now.getTime() - rangeDays * DAY;
  const earliest = projects.reduce((min, project) => {
    // /reports/project-progress buckets projects by their creation month.
    const created = new Date(project.createdAt).getTime();
    const started = new Date(project.startDate).getTime();
    return [created, started].reduce(
      (current, date) => (Number.isFinite(date) ? Math.min(current, date) : current),
      min,
    );
  }, rangeStart);
  const from = isoDay(new Date(Math.min(rangeStart, earliest)));
  const to = isoDay(now);

  const [points, incidents, dashboard] = await Promise.all([
    fetchProjectProgress(from, to, undefined, clientId),
    fetchIncidentCount(from, to, undefined, clientId),
    fetchDashboard(),
  ]);

  const series = points.map(point => ({
    period: point.period,
    actual: clampPercent(point.avgProgress),
    planned: projects.length
      ? clampPercent(
          projects.reduce((sum, project) => sum + expectedProgressAt(project, monthEnd(point.period)), 0)
            / projects.length,
        )
      : 0,
  }));
  return { series, dashboard, incidents };
}

/** One report per real project, built only from API aggregates. */
export async function getApiPortalReports(
  projects: Project[],
  clientId: string,
): Promise<ClientProgressReport[]> {
  const scoped = projects.filter(project => project.clientId === clientId);
  if (scoped.length === 0) return [];

  const now = new Date();
  const to = isoDay(now);
  const from = isoDay(new Date(now.getTime() - 365 * DAY));
  const [dashboard, budgets] = await Promise.all([fetchDashboard(), fetchBudgetConsumption()]);
  const taskTotal = Number(dashboard.tasks?.total ?? 0) || 0;
  const taskDone = Number(dashboard.tasks?.done ?? 0) || 0;

  const reports: ClientProgressReport[] = await Promise.all(scoped.map(async project => {
    const [points, incidents] = await Promise.all([
      fetchProjectProgress(from, to, project.id, clientId),
      fetchIncidentCount(from, to, project.id, clientId),
    ]);
    const budget = budgets.get(project.id);
    const latest = points.length > 0 ? points[points.length - 1] : null;
    const progress = latest ? clampPercent(latest.avgProgress) : clampPercent(Number(project.progress) || 0);
    const budgetValue = Number(budget?.budget ?? project.budget ?? 0);
    const spentValue = Number(budget?.spent ?? project.spent ?? 0);

    return {
      id: `api-report-${project.id}`,
      reference: `AV-${project.code || project.id.slice(-6)}`,
      title: `Rapport d'avancement – ${project.name}`,
      type: 'avancement',
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      clientId,
      periodStart: from,
      periodEnd: to,
      progress,
      plannedProgress: expectedProgressAt(project, now),
      budget: budgetValue,
      spent: spentValue,
      tasksDone: taskDone,
      tasksTotal: taskTotal,
      incidentsReported: incidents,
      status: 'approved',
      approvedBy: 'Direction de projet (données API)',
      approvedAt: project.updatedAt || now.toISOString(),
      createdAt: project.createdAt,
      highlights: [
        `Avancement moyen du projet sur la période : ${progress} %.`,
        `${taskDone}/${taskTotal} tâches soldées sur l'ensemble de votre portefeuille.`,
        `${incidents} incident(s) déclaré(s) sur ce projet pendant la période.`,
        `Consommation budgétaire : ${Math.round((spentValue / Math.max(1, budgetValue)) * 100)} %.`,
      ],
      downloads: 0,
    };
  }));

  return reports.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
}

/** GET /files rows, restricted client-side to the resolved project ids. */
export async function getApiPortalDocuments(
  projects: Project[],
  clientId: string,
): Promise<PortalDocument[]> {
  const scoped = projects.filter(project => project.clientId === clientId);
  const projectIds = scoped.map(project => project.id);
  const names = new Map(scoped.map(project => [project.id, project.name]));
  const rows: Array<Record<string, unknown>> = [];

  for (const projectId of projectIds) {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const params = new URLSearchParams({ projectId, page: String(page), pageSize: '100' });
      const result = toPaginated(
        await apiRequest<{ data: Array<Record<string, unknown>>; meta?: Record<string, unknown> }>(
          `/files?${params.toString()}`,
        ),
        100,
      );
      rows.push(...result.data);
      if (result.data.length === 0 || page >= result.totalPages) break;
    }
  }

  return rows
    .filter(row => projectIds.includes(String(row.projectId ?? '')))
    .map(row => mapApiFile(row, clientId, names));
}

function fileKind(mime: string, extension: string, entityType: string, name: string): PortalDocumentKind {
  const haystack = `${entityType} ${name}`.toLowerCase();
  if (/contrat|contract|avenant/.test(haystack)) return 'contrat';
  if (/factur|invoice|devis|situation/.test(haystack)) return 'facturation';
  if (/qhse|incident|securite|safety/.test(haystack)) return 'qhse';
  if (/avancement|report|rapport|progress/.test(haystack)) return 'avancement';
  if (mime.startsWith('image/') || ['pdf', 'docx', 'xlsx', 'doc', 'xls'].includes(extension)) return 'technique';
  return 'technique';
}

function mapApiFile(
  raw: Record<string, unknown>,
  clientId: string,
  projectNames: Map<string, string>,
): PortalDocument {
  const id = String(raw.id ?? '');
  const name = String(raw.originalName ?? 'Fichier');
  const projectId = String(raw.projectId ?? '');
  const mime = String(raw.mimeType ?? 'application/octet-stream');
  const extension = name.includes('.') ? (name.split('.').pop() ?? 'bin').toLowerCase() : 'bin';
  const entityType = String(raw.entityType ?? 'general');
  const description = typeof raw.description === 'string' && raw.description.trim()
    ? raw.description
    : `Fichier réel déposé dans la GED (${entityType}).`;

  return {
    id,
    name,
    kind: fileKind(mime, extension, entityType, name),
    folder: entityType === 'general' ? 'Documents projet' : entityType,
    projectId,
    projectName: projectNames.get(projectId),
    clientId,
    version: '1.0',
    size: Number(raw.size ?? 0) || 0,
    mime,
    extension,
    uploadedAt: String(raw.createdAt ?? raw.updatedAt ?? new Date().toISOString()),
    // The GED has no approval workflow: an accessible real file is available.
    approved: true,
    description,
    content: '',
  };
}

/** Streams the real file from GET /files/:id/download (binary, not an envelope). */
export async function downloadApiFile(id: string, filename: string): Promise<void> {
  if (!isOpaqueId(id)) throw new Error('Identifiant de fichier invalide pour l’API.');
  const token = getAccessToken();
  const response = await fetch(`${apiBaseUrl()}/files/${encodeURIComponent(id)}/download`, {
    credentials: 'include',
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  });
  if (!response.ok) {
    throw new Error(response.status === 403
      ? 'Accès refusé à ce fichier.'
      : 'Téléchargement impossible.');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
