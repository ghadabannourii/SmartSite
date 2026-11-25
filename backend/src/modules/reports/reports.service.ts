import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { INCIDENT_MODEL, type Incident } from '../incidents/schemas/incident.schema.js';
import { INVENTORY_MODEL, type Inventory } from '../inventory/schemas/inventory.schema.js';
import {
  MATERIAL_REQUEST_MODEL,
  type MaterialRequest,
} from '../material-requests/schemas/material-request.schema.js';
import { MATERIAL_MODEL, type Material } from '../materials/schemas/material.schema.js';
import { PROJECT_MODEL, type Project } from '../projects/schemas/project.schema.js';
import { ProjectsService } from '../projects/projects.service.js';
import {
  PURCHASE_ORDER_MODEL,
  type PurchaseOrder,
} from '../purchase-orders/schemas/purchase-order.schema.js';
import { TASK_MODEL, type Task } from '../tasks/schemas/task.schema.js';
import type { DashboardQueryDto, ReportQueryDto } from './dto/reports.dto.js';

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(PROJECT_MODEL) private readonly projectModel: Model<Project>,
    @InjectModel(TASK_MODEL) private readonly taskModel: Model<Task>,
    @InjectModel(INCIDENT_MODEL) private readonly incidentModel: Model<Incident>,
    @InjectModel(MATERIAL_MODEL) private readonly materialModel: Model<Material>,
    @InjectModel(INVENTORY_MODEL) private readonly inventoryModel: Model<Inventory>,
    @InjectModel(PURCHASE_ORDER_MODEL) private readonly poModel: Model<PurchaseOrder>,
    @InjectModel(MATERIAL_REQUEST_MODEL) private readonly mrModel: Model<MaterialRequest>,
    private readonly projectsService: ProjectsService,
  ) {}

  // ─── Dashboard ───────────────────────────────────────────────────────────────

  /** Role-aware dashboard: each role gets its own relevant KPIs. */
  async dashboard(query: DashboardQueryDto, user: AuthenticatedUser) {
    const projectScope = await this.resolveProjectScope(user, query.projectId);

    switch (user.role) {
      case 'SUPER_ADMIN':
      case 'DIRECTOR':
        return this.directorDashboard(projectScope);
      case 'PROJECT_MANAGER':
        return this.projectManagerDashboard(user, projectScope);
      case 'SITE_MANAGER':
        return this.siteManagerDashboard(user, projectScope);
      case 'PROCUREMENT_MANAGER':
        return this.procurementDashboard(projectScope);
      case 'QHSE_MANAGER':
        return this.qhseDashboard(projectScope);
      case 'CLIENT':
        return this.clientDashboard(user);
      default:
        return this.directorDashboard(projectScope);
    }
  }

  // ─── Director / Super Admin ──────────────────────────────────────────────────

  private async directorDashboard(scope: Types.ObjectId[] | null) {
    const projectFilter = this.projectFilter(scope);
    const incidentFilter = this.scopedFilter(scope, 'projectId');
    const poFilter: QueryFilter<PurchaseOrder> = { deletedAt: null };

    const [
      projectStats,
      taskStats,
      incidentStats,
      poStats,
      stockAlerts,
      requestStats,
    ] = await Promise.all([
      this.projectAggregation(projectFilter),
      this.taskAggregation(scope),
      this.incidentAggregation(incidentFilter),
      this.poAggregation(poFilter),
      this.stockAlertCount(),
      this.mrAggregation(scope),
    ]);

    return {
      projects: projectStats,
      tasks: taskStats,
      incidents: incidentStats,
      procurement: { ...poStats, pendingRequests: requestStats.pendingApproval },
      stockAlerts,
    };
  }

  // ─── Project Manager ─────────────────────────────────────────────────────────

  private async projectManagerDashboard(user: AuthenticatedUser, scope: Types.ObjectId[] | null) {
    // For PROJECT_MANAGER: only projects they manage
    const managedFilter: QueryFilter<Project> = {
      deletedAt: null,
      $or: [
        { projectManagerId: new Types.ObjectId(user.id) },
        { siteManagerId: new Types.ObjectId(user.id) },
      ],
    };
    if (scope) managedFilter._id = { $in: scope };

    const managedProjects = await this.projectModel
      .find(managedFilter)
      .select('_id')
      .lean();
    const managedIds = managedProjects.map((p) => p._id);

    const [projectStats, taskStats, incidentStats, requestStats] = await Promise.all([
      this.projectAggregation(managedFilter),
      this.taskAggregation(managedIds.length > 0 ? managedIds : null),
      this.incidentAggregation(this.scopedFilter(managedIds, 'projectId')),
      this.mrAggregation(managedIds.length > 0 ? managedIds : null),
    ]);

    return {
      projects: projectStats,
      tasks: taskStats,
      incidents: incidentStats,
      materialRequests: requestStats,
    };
  }

  // ─── Site Manager ────────────────────────────────────────────────────────────

  private async siteManagerDashboard(user: AuthenticatedUser, scope: Types.ObjectId[] | null) {
    const siteFilter: QueryFilter<Project> = {
      deletedAt: null,
      siteManagerId: new Types.ObjectId(user.id),
    };
    if (scope) siteFilter._id = { $in: scope };

    const siteProjects = await this.projectModel.find(siteFilter).select('_id').lean();
    const siteIds = siteProjects.map((p) => p._id);

    const [projectStats, taskStats, incidentStats, stockAlerts, requestStats] = await Promise.all([
      this.projectAggregation(siteFilter),
      this.taskAggregation(siteIds.length > 0 ? siteIds : null),
      this.incidentAggregation(this.scopedFilter(siteIds, 'projectId')),
      this.stockAlertCount(),
      this.mrAggregation(siteIds.length > 0 ? siteIds : null),
    ]);

    return {
      projects: projectStats,
      tasks: taskStats,
      incidents: incidentStats,
      stockAlerts,
      materialRequests: requestStats,
    };
  }

  // ─── Procurement Manager ─────────────────────────────────────────────────────

  private async procurementDashboard(scope: Types.ObjectId[] | null) {
    const poFilter: QueryFilter<PurchaseOrder> = { deletedAt: null };
    const [poStats, requestStats, stockAlerts] = await Promise.all([
      this.poAggregation(poFilter),
      this.mrAggregation(scope),
      this.stockAlertCount(),
    ]);
    return { procurement: poStats, materialRequests: requestStats, stockAlerts };
  }

  // ─── QHSE Manager ────────────────────────────────────────────────────────────

  private async qhseDashboard(scope: Types.ObjectId[] | null) {
    const incidentFilter = this.scopedFilter(scope, 'projectId');
    const incidentStats = await this.incidentAggregation(incidentFilter);
    const correctiveStats = await this.correctiveActionStats(scope);
    return { incidents: incidentStats, correctiveActions: correctiveStats };
  }

  // ─── Client ──────────────────────────────────────────────────────────────────

  private async clientDashboard(user: AuthenticatedUser) {
    if (!user.clientId) {
      return { projects: { total: 0, active: 0, completed: 0 }, tasks: { total: 0, done: 0 } };
    }
    const clientFilter: QueryFilter<Project> = {
      clientId: new Types.ObjectId(user.clientId),
      deletedAt: null,
    };
    const clientProjects = await this.projectModel.find(clientFilter).select('_id').lean();
    const projectIds = clientProjects.map((p) => p._id);

    const [projectStats, taskStats] = await Promise.all([
      this.projectAggregation(clientFilter),
      // A CLIENT with no project must see zero tasks, never the global count:
      // an empty array keeps `projectId: { $in: [] }` fail-closed.
      this.taskAggregation(projectIds),
    ]);
    return { projects: projectStats, tasks: taskStats };
  }

  // ─── Analytics Endpoints ─────────────────────────────────────────────────────

  async projectProgressTimeSeries(query: ReportQueryDto, user: AuthenticatedUser) {
    const { from, to } = this.dateRange(query);
    const scope = await this.resolveProjectScope(user, query.projectId);
    const match: QueryFilter<Project> = { deletedAt: null, createdAt: { $gte: from, $lte: to } };
    if (scope) match._id = { $in: scope };
    if (query.clientId) match.clientId = new Types.ObjectId(query.clientId);

    const data = await this.projectModel.aggregate<{
      _id: { year: number; month: number };
      avgProgress: number;
      count: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          avgProgress: { $avg: '$progress' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    return data.map((row) => ({
      period: `${row._id.year}-${String(row._id.month).padStart(2, '0')}`,
      avgProgress: Math.round(row.avgProgress),
      count: row.count,
    }));
  }

  async incidentTrend(query: ReportQueryDto, user: AuthenticatedUser) {
    const { from, to } = this.dateRange(query);
    const scope = await this.resolveProjectScope(user, query.projectId);
    const match: QueryFilter<Incident> = {
      deletedAt: null,
      reportedAt: { $gte: from, $lte: to },
    };
    if (scope) match.projectId = { $in: scope };

    return this.incidentModel.aggregate<{
      _id: { year: number; month: number; severity: string };
      count: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: {
            year: { $year: '$reportedAt' },
            month: { $month: '$reportedAt' },
            severity: '$severity',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);
  }

  async budgetConsumption(query: ReportQueryDto, user: AuthenticatedUser) {
    const scope = await this.resolveProjectScope(user, query.projectId);
    const match: QueryFilter<Project> = { deletedAt: null };
    if (scope) match._id = { $in: scope };
    if (query.clientId) match.clientId = new Types.ObjectId(query.clientId);

    return this.projectModel.aggregate<{
      _id: string;
      name: string;
      budget: number;
      spent: number;
      burnRate: number;
    }>([
      { $match: match },
      {
        $project: {
          name: 1,
          budget: '$estimatedBudget',
          spent: '$actualBudget',
          burnRate: {
            $cond: [
              { $gt: ['$estimatedBudget', 0] },
              { $multiply: [{ $divide: ['$actualBudget', '$estimatedBudget'] }, 100] },
              0,
            ],
          },
        },
      },
      { $sort: { burnRate: -1 } },
    ]);
  }

  async procurementByMonth(query: ReportQueryDto, user: AuthenticatedUser) {
    const { from, to } = this.dateRange(query);
    const scope = await this.resolveProjectScope(user, query.projectId);
    const match: QueryFilter<PurchaseOrder> = {
      deletedAt: null,
      createdAt: { $gte: from, $lte: to },
    };
    // A CLIENT must only ever see purchase orders attached to its own projects.
    // Orders without a projectId are internal and are excluded (fail closed).
    if (scope) match.projectId = { $in: scope };

    return this.poModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            status: '$status',
          },
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);
  }

  async stockAlerts(user: AuthenticatedUser) {
    // Stock alerts are internal supply-chain data. In the current schema a
    // Material is not project-scoped (only an optional warehouseId), so there
    // is no reliable per-client subset. Fail closed instead of leaking global
    // stock levels to a CLIENT (who still holds `reports.read`).
    if (user.role === 'CLIENT') return [];

    // Materials where currentStock <= minimumStock
    return this.materialModel
      .find({
        deletedAt: null,
        $expr: { $lte: ['$currentStock', '$minimumStock'] },
      })
      .select('code name category unit currentStock minimumStock unitPrice')
      .lean();
  }

  async projectStatusDistribution(user: AuthenticatedUser) {
    const scope = await this.resolveProjectScope(user);
    const match: QueryFilter<Project> = { deletedAt: null };
    if (scope) match._id = { $in: scope };

    const rows = await this.projectModel.aggregate<{ _id: string; count: number }>([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    return Object.fromEntries(rows.map((r) => [r._id, r.count]));
  }

  // ─── Private helpers ─────────────────────────────────────────────────────────

  private async resolveProjectScope(
    user: AuthenticatedUser,
    projectId?: string,
  ): Promise<Types.ObjectId[] | null> {
    if (user.role === 'CLIENT') {
      const ids = await this.projectsService.accessibleProjectIds(user);
      if (!ids) return null;
      if (projectId) {
        const oid = new Types.ObjectId(projectId);
        return ids.filter((id) => id.equals(oid));
      }
      return ids;
    }
    if (projectId) return [new Types.ObjectId(projectId)];
    return null; // unrestricted
  }

  private projectFilter(scope: Types.ObjectId[] | null): QueryFilter<Project> {
    const filter: QueryFilter<Project> = { deletedAt: null };
    if (scope) filter._id = { $in: scope };
    return filter;
  }

  private scopedFilter<T>(
    scope: Types.ObjectId[] | null,
    field: string,
  ): QueryFilter<T> {
    const filter: QueryFilter<T> = { deletedAt: null } as QueryFilter<T>;
    if (scope) (filter as Record<string, unknown>)[field] = { $in: scope };
    return filter;
  }

  private async projectAggregation(filter: QueryFilter<Project>) {
    const [byStatus, budget] = await Promise.all([
      this.projectModel.aggregate<{ _id: string; count: number }>([
        { $match: filter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.projectModel.aggregate<{ budget: number; spent: number; avgProgress: number }>([
        { $match: filter },
        {
          $group: {
            _id: null,
            budget: { $sum: '$estimatedBudget' },
            spent: { $sum: '$actualBudget' },
            avgProgress: { $avg: '$progress' },
          },
        },
      ]),
    ]);
    const statusMap = Object.fromEntries(byStatus.map((r) => [r._id, r.count]));
    const total = byStatus.reduce((sum, r) => sum + r.count, 0);
    return {
      total,
      active: (statusMap.active ?? 0) + (statusMap['on-track'] ?? 0),
      atRisk: statusMap['at-risk'] ?? 0,
      delayed: statusMap.delayed ?? 0,
      completed: statusMap.completed ?? 0,
      planning: statusMap.planning ?? 0,
      totalBudget: budget[0]?.budget ?? 0,
      totalSpent: budget[0]?.spent ?? 0,
      avgProgress: Math.round(budget[0]?.avgProgress ?? 0),
    };
  }

  private async taskAggregation(scope: Types.ObjectId[] | null) {
    const match: QueryFilter<Task> = { deletedAt: null };
    if (scope) match.projectId = { $in: scope };
    const rows = await this.taskModel.aggregate<{ _id: string; count: number }>([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const m = Object.fromEntries(rows.map((r) => [r._id, r.count]));
    const now = new Date();
    const overdue = await this.taskModel.countDocuments({
      ...match,
      dueDate: { $lt: now },
      status: { $nin: ['DONE', 'CANCELLED'] },
    });
    return {
      total: rows.reduce((s, r) => s + r.count, 0),
      todo: m.TODO ?? 0,
      inProgress: m.IN_PROGRESS ?? 0,
      review: m.REVIEW ?? 0,
      done: m.DONE ?? 0,
      blocked: m.BLOCKED ?? 0,
      cancelled: m.CANCELLED ?? 0,
      overdue,
    };
  }

  private async incidentAggregation(filter: QueryFilter<Incident>) {
    const [byStatus, bySeverity, totals] = await Promise.all([
      this.incidentModel.aggregate<{ _id: string; count: number }>([
        { $match: filter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.incidentModel.aggregate<{ _id: string; count: number }>([
        { $match: filter },
        { $group: { _id: '$severity', count: { $sum: 1 } } },
      ]),
      this.incidentModel.aggregate<{ total: number; injuries: number; damage: number }>([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            injuries: { $sum: '$injuryCount' },
            damage: { $sum: { $ifNull: ['$damageEstimate', 0] } },
          },
        },
      ]),
    ]);
    const sm = Object.fromEntries(byStatus.map((r) => [r._id, r.count]));
    const vm = Object.fromEntries(bySeverity.map((r) => [r._id, r.count]));
    return {
      total: totals[0]?.total ?? 0,
      open: (sm.open ?? 0) + (sm.investigating ?? 0),
      resolved: sm.resolved ?? 0,
      closed: sm.closed ?? 0,
      critical: vm.critical ?? 0,
      high: vm.high ?? 0,
      injuries: totals[0]?.injuries ?? 0,
      damageEstimate: totals[0]?.damage ?? 0,
    };
  }

  private async poAggregation(filter: QueryFilter<PurchaseOrder>) {
    const [byStatus, totals] = await Promise.all([
      this.poModel.aggregate<{ _id: string; count: number; value: number }>([
        { $match: filter },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            value: { $sum: '$totalAmount' },
          },
        },
      ]),
      this.poModel.aggregate<{ total: number; totalValue: number }>([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            totalValue: { $sum: '$totalAmount' },
          },
        },
      ]),
    ]);
    const sm = Object.fromEntries(byStatus.map((r) => [r._id, r.count]));
    const vm = Object.fromEntries(byStatus.map((r) => [r._id, r.value]));
    return {
      total: totals[0]?.total ?? 0,
      totalValue: totals[0]?.totalValue ?? 0,
      pendingApproval: sm.PENDING_APPROVAL ?? 0,
      approved: sm.APPROVED ?? 0,
      delivered: sm.DELIVERED ?? 0,
      cancelled: sm.CANCELLED ?? 0,
      pendingValue: vm.PENDING_APPROVAL ?? 0,
    };
  }

  private async mrAggregation(scope: Types.ObjectId[] | null) {
    const match: QueryFilter<MaterialRequest> = { deletedAt: null };
    if (scope) match.projectId = { $in: scope };
    const rows = await this.mrModel.aggregate<{ _id: string; count: number }>([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const m = Object.fromEntries(rows.map((r) => [r._id, r.count]));
    return {
      total: rows.reduce((s, r) => s + r.count, 0),
      draft: m.DRAFT ?? 0,
      pendingApproval: m.SUBMITTED ?? 0,
      approved: m.APPROVED ?? 0,
      rejected: m.REJECTED ?? 0,
      closed: m.CLOSED ?? 0,
    };
  }

  private async stockAlertCount(): Promise<number> {
    return this.materialModel.countDocuments({
      deletedAt: null,
      $expr: { $lte: ['$currentStock', '$minimumStock'] },
    });
  }

  private async correctiveActionStats(scope: Types.ObjectId[] | null) {
    const match: QueryFilter<Incident> = { deletedAt: null };
    if (scope) match.projectId = { $in: scope };
    const rows = await this.incidentModel.aggregate<{
      total: number;
      pending: number;
      inProgress: number;
      completed: number;
    }>([
      { $match: match },
      { $unwind: { path: '$correctiveActions', preserveNullAndEmptyArrays: false } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: {
            $sum: { $cond: [{ $eq: ['$correctiveActions.status', 'pending'] }, 1, 0] },
          },
          inProgress: {
            $sum: { $cond: [{ $eq: ['$correctiveActions.status', 'in_progress'] }, 1, 0] },
          },
          completed: {
            $sum: { $cond: [{ $eq: ['$correctiveActions.status', 'completed'] }, 1, 0] },
          },
        },
      },
    ]);
    return rows[0] ?? { total: 0, pending: 0, inProgress: 0, completed: 0 };
  }

  private dateRange(query: ReportQueryDto): { from: Date; to: Date } {
    const to = query.to ? new Date(query.to) : new Date();
    // `from`/`to` are sent as date-only strings by the frontend. `new Date('YYYY-MM-DD')`
    // means midnight UTC, which silently excludes every record created on the last
    // day of the requested range. Keep full ISO timestamps exact, but make a
    // date-only upper bound inclusive of the whole day.
    if (/^\d{4}-\d{2}-\d{2}$/.test(query.to ?? '') && Number.isFinite(to.getTime())) {
      to.setUTCHours(23, 59, 59, 999);
    }
    let from: Date;
    if (query.from) {
      from = new Date(query.from);
    } else {
      from = new Date(to);
      switch (query.period ?? 'month') {
        case 'day': from.setUTCDate(from.getUTCDate() - 1); break;
        case 'week': from.setUTCDate(from.getUTCDate() - 7); break;
        case 'month': from.setUTCMonth(from.getUTCMonth() - 1); break;
        case 'quarter': from.setUTCMonth(from.getUTCMonth() - 3); break;
        case 'year': from.setUTCFullYear(from.getUTCFullYear() - 1); break;
      }
    }
    return { from, to };
  }
}
