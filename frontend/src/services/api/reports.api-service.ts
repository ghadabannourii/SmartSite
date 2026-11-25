// ============================================================
// SmartSite AI – NestJS reports / dashboard adapter
// ============================================================
// Every analytics value comes from `/reports/*` (or a real supporting
// endpoint). Where the backend has no equivalent for a mock-only series the
// adapter returns an empty array/zero; demo rows are never used as a fallback.
// ============================================================
import { apiRequest } from '@/lib/api';
import type {
  IncidentCategoryPoint,
  ReportDataset,
  ReportGroupBy,
  ReportKpis,
  ReportRow,
  PeriodPoint,
} from '@/services/mock/reports.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const DAY = 86_400_000;
type Raw = Record<string, unknown>;

const STATUS_META: Record<string, { label: string; color: string }> = {
  planning: { label: 'Planification', color: '#8b5cf6' },
  active: { label: 'En cours', color: '#22c55e' },
  'on-track': { label: 'Conforme', color: '#06b6d4' },
  'at-risk': { label: 'À risque', color: '#f97316' },
  delayed: { label: 'En retard', color: '#ef4444' },
  completed: { label: 'Terminé', color: '#14b8a6' },
  archived: { label: 'Archivé', color: '#64748b' },
};

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(value: unknown, fallback = ''): string {
  return value == null ? fallback : String(value);
}

function rows(value: unknown): Raw[] {
  return Array.isArray(value)
    ? value.filter((row): row is Raw => !!row && typeof row === 'object')
    : [];
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function monthKey(value: unknown): string | null {
  if (value && typeof value === 'object') {
    const group = value as Raw;
    const year = num(group.year, NaN);
    const month = num(group.month, NaN);
    if (Number.isFinite(year) && Number.isFinite(month) && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}`;
    }
  }
  const text = str(value);
  return /^\d{4}-\d{2}/.test(text) ? text.slice(0, 7) : null;
}

function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, (month || 1) - 1, 1).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
}

function monthRange(key: string): { from: string; to: string } {
  const [year, month] = key.split('-').map(Number);
  const start = new Date(Date.UTC(year, (month || 1) - 1, 1));
  const end = new Date(Date.UTC(year, month || 1, 0));
  return { from: isoDate(start), to: isoDate(end) };
}

function granularityFor(from: string, to: string): ReportDataset['granularity'] {
  const span = Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY));
  return span <= 14 ? 'day' : span <= 100 ? 'week' : 'month';
}

function reportQuery(params: { from?: string; to?: string; projectIds?: string[] }): string {
  const query = new URLSearchParams();
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const projectId = params.projectIds?.[0];
  if (projectId && OBJECT_ID.test(projectId)) query.set('projectId', projectId);
  const encoded = query.toString();
  return encoded ? `?${encoded}` : '';
}

function emptyKpis(): ReportKpis {
  return {
    projectsInScope: 0,
    budget: 0,
    spent: 0,
    avgProgress: 0,
    tasksInPeriod: 0,
    tasksDoneInPeriod: 0,
    tasksOverdueInPeriod: 0,
    incidentsInPeriod: 0,
    criticalIncidentsInPeriod: 0,
    ordersInPeriod: 0,
    ordersValueInPeriod: 0,
    ordersLateInPeriod: 0,
  };
}

function emptyRow(key: string, label: string, sublabel: string): ReportRow {
  return {
    key, label, sublabel,
    progress: 0, plannedProgress: 0, budget: 0, spent: 0, burnRate: 0,
    tasks: 0, tasksDone: 0, tasksOverdue: 0, incidents: 0, incidentsCritical: 0,
    injuries: 0, orders: 0, ordersValue: 0, ordersLate: 0, riskScore: 0,
  };
}

export interface ProcurementSeriesPoint {
  period: string;
  key: string;
  orders: number;
  amount: number;
  pending: number;
  delivered: number;
}

async function fetchProcurement(params: {
  from?: string; to?: string; projectIds?: string[];
}): Promise<{ points: ProcurementSeriesPoint[]; orders: number; value: number }> {
  const data = rows(await apiRequest<unknown>(`/reports/procurement${reportQuery(params)}`));
  const byMonth = new Map<string, ProcurementSeriesPoint>();
  for (const raw of data) {
    const key = monthKey(raw._id);
    if (!key) continue;
    const point = byMonth.get(key) ?? {
      period: monthLabel(key),
      key,
      orders: 0,
      amount: 0,
      pending: 0,
      delivered: 0,
    };
    const count = num(raw.count);
    point.orders += count;
    point.amount += num(raw.totalAmount);
    const group = raw._id && typeof raw._id === 'object' ? (raw._id as Raw) : {};
    if (str(group.status) === 'PENDING_APPROVAL') point.pending += count;
    if (str(group.status) === 'DELIVERED') point.delivered += count;
    byMonth.set(key, point);
  }
  const points = [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, point]) => point);
  return {
    points,
    orders: points.reduce((sum, point) => sum + point.orders, 0),
    value: points.reduce((sum, point) => sum + point.amount, 0),
  };
}

async function fetchIncidents(params: {
  from?: string; to?: string; projectIds?: string[];
}): Promise<{ total: number; critical: number }> {
  const data = rows(await apiRequest<unknown>(`/reports/incident-trend${reportQuery(params)}`));
  return {
    total: data.reduce((sum, row) => sum + num(row.count), 0),
    critical: data.reduce((sum, row) => {
      const group = row._id && typeof row._id === 'object' ? (row._id as Raw) : {};
      return sum + (str(group.severity) === 'critical' ? num(row.count) : 0);
    }, 0),
  };
}

export const reportsApiService = {
  /** Legacy dashboard shape, derived from role-aware `/reports/dashboard`. */
  async getDashboardStats() {
    const [dashboardRaw, materialStats, materials, employeeStats, teamStats] = await Promise.all([
      apiRequest<Raw>('/reports/dashboard'),
      apiRequest<Raw>('/materials/stats').catch(() => ({}) as Raw),
      apiRequest<Raw[]>('/materials/all').catch(() => [] as Raw[]),
      apiRequest<Raw>('/employees/stats').catch(() => ({}) as Raw),
      apiRequest<Raw>('/teams/stats').catch(() => ({}) as Raw),
    ]);
    const projects = (dashboardRaw?.projects ?? {}) as Raw;
    const tasks = (dashboardRaw?.tasks ?? {}) as Raw;
    const incidents = (dashboardRaw?.incidents ?? {}) as Raw;
    const procurement = (dashboardRaw?.procurement ?? {}) as Raw;
    const materialRows = rows(materials);

    return {
      projStats: {
        total: num(projects.total),
        active: num(projects.active),
        planning: num(projects.planning),
        completed: num(projects.completed),
        onHold: num(projects.atRisk) + num(projects.delayed),
        avgProgress: num(projects.avgProgress),
        totalBudget: num(projects.totalBudget),
        totalSpent: num(projects.totalSpent),
        statusCounts: {
          planning: num(projects.planning),
          active: num(projects.active),
          'on-track': num(projects.active),
          'at-risk': num(projects.atRisk),
          delayed: num(projects.delayed),
          completed: num(projects.completed),
          archived: 0,
        },
      },
      matStats: {
        totalItems: num(materialStats.totalItems),
        totalValue: num(materialStats.totalValue),
        availableValue: materialRows.reduce(
          (sum, material) => sum + Math.max(0, num(material.currentStock) - num(material.reservedStock)) * num(material.unitPrice),
          0,
        ),
        lowStockCount: num(materialStats.lowStockCount),
        criticalCount: num(materialStats.criticalCount),
        outOfStockCount: num(materialStats.outOfStockCount),
      },
      incStats: {
        total: num(incidents.total),
        open: num(incidents.open),
        critical: num(incidents.critical),
        investigating: 0,
        resolved: num(incidents.resolved) + num(incidents.closed),
        totalInjuries: num(incidents.injuries),
        overdue: 0,
      },
      empStats: {
        total: num(employeeStats.total),
        available: num(employeeStats.available),
        assigned: num(employeeStats.assigned),
        onLeave: num(employeeStats.onLeave),
        teams: num(teamStats.total),
      },
      poStats: {
        totalOrders: num(procurement.total),
        pendingApproval: num(procurement.pendingApproval),
        totalValue: num(procurement.totalValue),
        delivered: num(procurement.delivered),
        partiallyDelivered: 0,
      },
    };
  },

  async getMonthlyProgressData() {
    const to = new Date();
    const from = new Date(to.getTime() - 180 * DAY);
    const data = rows(await apiRequest<unknown>(
      `/reports/project-progress${reportQuery({ from: isoDate(from), to: isoDate(to) })}`,
    ));
    return data.slice(-6).map((row) => {
      const actual = num(row.avgProgress);
      return { month: str(row.period), planned: actual, actual };
    });
  },

  async getMonthlyCostData(): Promise<Array<{ month: string; budget: number; actual: number }>> {
    // No backend series for planned-vs-actual monthly cost; never fake one.
    return [];
  },

  async getProjectStatusDistribution(projectIds?: string[]) {
    const raw = await apiRequest<Raw>('/reports/project-status-distribution');
    const allowed = projectIds ? new Set(projectIds) : null;
    return Object.entries(raw ?? {})
      .filter(([status]) => !allowed || allowed.has(status))
      .map(([status, value]) => ({
        name: STATUS_META[status]?.label ?? status,
        value: num(value),
        color: STATUS_META[status]?.color ?? '#64748b',
      }));
  },

  async getIncidentTrend(): Promise<Array<Record<string, string | number>>> {
    // The backend trend groups by severity, not the mock's category labels.
    return [];
  },

  async getMaterialConsumptionByProject(): Promise<Array<Record<string, string | number>>> {
    return [];
  },

  async getProcurementByMonth() {
    const series = await fetchProcurement({});
    return series.points.map((point) => ({
      month: point.period,
      commandes: point.orders,
      montant: point.amount,
    }));
  },

  async getReportDataset(params: {
    from: string; to: string; groupBy: ReportGroupBy; preset?: string; projectIds?: string[];
  }): Promise<ReportDataset> {
    const [budgetRaw, progressRaw, statusRaw, procurement, incidents] = await Promise.all([
      apiRequest<Raw[]>(`/reports/budget-consumption${reportQuery(params)}`),
      apiRequest<Raw[]>(`/reports/project-progress${reportQuery(params)}`),
      apiRequest<Raw>('/reports/project-status-distribution'),
      fetchProcurement(params),
      fetchIncidents(params).catch(() => ({ total: 0, critical: 0 })),
    ]);

    const budgetRows = rows(budgetRaw);
    const progressRows = rows(progressRaw);
    const projectRows: ReportRow[] = budgetRows.map((raw) => {
      const row = emptyRow(str(raw._id), str(raw.name), str(raw._id));
      row.budget = num(raw.budget);
      row.spent = num(raw.spent);
      row.burnRate = num(raw.burnRate);
      return row;
    });

    const periodPoints: PeriodPoint[] = progressRows.map((raw) => {
      const period = str(raw.period);
      const { from, to } = monthRange(period);
      const actual = num(raw.avgProgress);
      return {
        period: monthLabel(period),
        from,
        to,
        planned: actual,
        actual,
        incidents: 0,
        orders: 0,
        ordersValue: 0,
        tasksDone: 0,
        tasksOverdue: 0,
      };
    });
    const procurementByKey = new Map<string, ProcurementSeriesPoint>();
    for (const point of procurement.points) procurementByKey.set(point.key, point);
    progressRows.forEach((raw, index) => {
      const point = periodPoints[index];
      if (!point) return;
      const key = monthKey(raw.period);
      const match = key ? procurementByKey.get(key) : undefined;
      if (match) {
        point.orders = match.orders;
        point.ordersValue = match.amount;
      }
    });

    const statusDist = Object.entries(statusRaw ?? {}).map(([status, value]) => ({
      name: STATUS_META[status]?.label ?? status,
      value: num(value),
      color: STATUS_META[status]?.color ?? '#64748b',
    }));

    const kpis: ReportKpis = {
      ...emptyKpis(),
      projectsInScope: projectRows.length,
      budget: projectRows.reduce((sum, row) => sum + row.budget, 0),
      spent: projectRows.reduce((sum, row) => sum + row.spent, 0),
      avgProgress: progressRows.length
        ? progressRows.reduce((sum, row) => sum + num(row.avgProgress), 0) / progressRows.length
        : 0,
      incidentsInPeriod: incidents.total,
      criticalIncidentsInPeriod: incidents.critical,
      ordersInPeriod: procurement.orders,
      ordersValueInPeriod: procurement.value,
    };

    const periodRows: ReportRow[] = periodPoints.map((point, index) => {
      const row = emptyRow(`period-${index}`, point.period, 'Période');
      row.orders = point.orders;
      row.ordersValue = point.ordersValue;
      return row;
    });

    return {
      rows: params.groupBy === 'project' ? projectRows : params.groupBy === 'period' ? periodRows : [],
      periods: periodPoints,
      granularity: granularityFor(params.from, params.to),
      statusDist,
      // No backend equivalent for these mock-only breakdowns.
      materialsByProject: [] as ReportDataset['materialsByProject'],
      incidentsByCategory: [] as IncidentCategoryPoint[],
      incidentsByProject: [] as ReportDataset['incidentsByProject'],
      kpis,
    };
  },

  async getIncidentsByCategorySeries(from: string, to: string) {
    void from;
    void to;
    // Categories are not part of the backend trend; return an empty series.
    return { rows: [] as IncidentCategoryPoint[], byProject: [] as ReportDataset['incidentsByProject'] };
  },

  async getProcurementSeries(from: string, to: string, projectIds?: string[]) {
    const series = await fetchProcurement({ from, to, projectIds });
    return {
      rows: series.points,
      // Supplier/project breakdowns are not exposed by the reports endpoint.
      bySupplier: [] as Array<{
        supplierId: string; supplier: string; orders: number; amount: number; late: number;
      }>,
      byProject: [] as Array<{ project: string; amount: number }>,
    };
  },
};
