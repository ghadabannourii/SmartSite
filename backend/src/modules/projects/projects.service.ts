import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model, type QueryFilter } from 'mongoose';
import type { PaginatedResponse } from '../../common/dto/pagination.dto.js';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { objectIdArray } from '../../common/utils/mongo.util.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { nextReference, slugPrefix } from '../../common/utils/reference.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type {
  CreateProjectDto,
  ListProjectsQueryDto,
  UpdateProjectPatchDto,
} from './dto/projects.dto.js';
import { PROJECT_MODEL, type Project, type ProjectDocument } from './schemas/project.schema.js';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectModel(PROJECT_MODEL) private readonly projectModel: Model<Project>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** `null` means unrestricted; an empty array means the user owns no project. */
  async accessibleProjectIds(user: AuthenticatedUser): Promise<Types.ObjectId[] | null> {
    if (user.role !== 'CLIENT') return null;
    if (!user.clientId) return [];
    const rows = await this.projectModel
      .find({ clientId: new Types.ObjectId(user.clientId), deletedAt: null })
      .select('_id')
      .lean();
    return rows.map((row) => row._id);
  }

  /** Resource-level authorization (anti-IDOR) for every project-scoped module. */
  async assertProjectAccess(user: AuthenticatedUser, projectId: string): Promise<ProjectDocument> {
    if (!Types.ObjectId.isValid(projectId)) throw BusinessException.notFound('Projet');
    const project = await this.projectModel.findOne({ _id: projectId, deletedAt: null });
    if (!project) throw BusinessException.notFound('Projet');
    if (user.role === 'CLIENT' && project.clientId.toString() !== user.clientId) {
      throw BusinessException.forbidden("Vous n'avez pas accès à ce projet.");
    }
    return project;
  }

  async list(
    query: ListProjectsQueryDto,
    user: AuthenticatedUser,
  ): Promise<PaginatedResponse<Record<string, unknown>>> {
    const filter: QueryFilter<Project> = { deletedAt: null };

    if (user.role === 'CLIENT') {
      if (!user.clientId) return { data: [], meta: this.emptyMeta(query) };
      filter.clientId = new Types.ObjectId(user.clientId);
    } else if (query.clientId) {
      filter.clientId = new Types.ObjectId(query.clientId);
    }

    if (query.status) filter.status = query.status;
    if (query.managerId) {
      const manager = new Types.ObjectId(query.managerId);
      filter.$or = [{ projectManagerId: manager }, { siteManagerId: manager }];
    }
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        { $or: [{ name: regex }, { reference: regex }, { location: regex }] },
      ];
    }

    const result = await paginate(this.projectModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'name', 'reference', 'startDate', 'expectedEndDate'],
      transform: (doc) => this.toApi(doc),
    });
    return { data: result.data as Record<string, unknown>[], meta: result.meta };
  }

  async findAll(user: AuthenticatedUser) {
    const filter: QueryFilter<Project> = { deletedAt: null };
    if (user.role === 'CLIENT') {
      if (!user.clientId) return [];
      filter.clientId = new Types.ObjectId(user.clientId);
    }
    const docs = await this.projectModel.find(filter).sort({ name: 1 }).lean();
    return docs.map((doc) => this.toApi(doc));
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const project = await this.assertProjectAccess(user, id);
    return this.toApi(project);
  }

  /**
   * Keeps the denormalised project/team/employee links consistent.
   * Called by TeamsService (single source of truth remains the team document).
   */
  async syncTeamLinks(projectId: string, teamId: string): Promise<void> {
    if (!Types.ObjectId.isValid(projectId)) return;
    const pid = new Types.ObjectId(projectId);
    await this.projectModel.updateOne(
      { _id: pid, deletedAt: null },
      { $addToSet: { teamIds: new Types.ObjectId(teamId) } },
    );
    await this.recomputeProjectEmployees(pid);
  }

  async removeTeamLinks(projectId: string, teamId: string): Promise<void> {
    if (!Types.ObjectId.isValid(projectId)) return;
    const pid = new Types.ObjectId(projectId);
    await this.projectModel.updateOne(
      { _id: pid, deletedAt: null },
      { $pull: { teamIds: new Types.ObjectId(teamId) } },
    );
    await this.recomputeProjectEmployees(pid);
  }

  /** Called by task/progress modules to keep project progress in sync. */
  async setProgress(projectId: string, progress: number): Promise<void> {
    if (!Types.ObjectId.isValid(projectId)) return;
    const value = Math.max(0, Math.min(100, Math.round(progress)));
    await this.projectModel.updateOne(
      { _id: new Types.ObjectId(projectId), deletedAt: null },
      { $set: { progress: value } },
    );
  }

  private async recomputeProjectEmployees(projectId: Types.ObjectId): Promise<void> {
    const employeeIds = await this.connection
      .collection('employees')
      .distinct('_id', { projectIds: projectId, deletedAt: null });
    await this.projectModel.updateOne(
      { _id: projectId, deletedAt: null },
      { $set: { employeeIds } },
    );
  }

  async create(dto: CreateProjectDto, actor: AuthenticatedUser) {
    const reference =
      dto.code?.trim().toUpperCase() ||
      (await nextReference(this.connection, 'project', 'PRJ'));

    const existing = await this.projectModel.findOne({ reference });
    if (existing) throw BusinessException.conflict('Un projet avec ce code existe déjà.');

    const project = await this.projectModel.create({
      reference,
      name: dto.name.trim(),
      description: dto.description ?? '',
      clientId: new Types.ObjectId(dto.clientId),
      projectManagerId: new Types.ObjectId(dto.projectManagerId),
      siteManagerId: new Types.ObjectId(dto.siteManagerId),
      status: dto.status ?? 'planning',
      location: dto.location.trim(),
      address: dto.address ?? '',
      latitude: dto.latitude,
      longitude: dto.longitude,
      startDate: new Date(dto.startDate),
      expectedEndDate: new Date(dto.expectedEndDate),
      actualEndDate: dto.actualEndDate ? new Date(dto.actualEndDate) : undefined,
      estimatedBudget: dto.budget,
      actualBudget: dto.spent ?? 0,
      progress: dto.progress ?? 0,
      teamIds: objectIdArray(dto.teamIds),
      employeeIds: objectIdArray(dto.employeeIds),
      documents: dto.documents ?? [],
      aiRiskScore: dto.aiRiskScore ?? 0,
      createdBy: new Types.ObjectId(actor.id),
    });

    return this.toApi(project);
  }

  async update(id: string, dto: UpdateProjectPatchDto, actor: AuthenticatedUser) {
    await this.assertProjectAccess(actor, id);
    const update: Record<string, unknown> = {
      updatedBy: new Types.ObjectId(actor.id),
    };

    if (dto.code !== undefined) update.reference = dto.code.trim().toUpperCase();
    if (dto.name !== undefined) update.name = dto.name.trim();
    if (dto.description !== undefined) update.description = dto.description;
    if (dto.clientId !== undefined) update.clientId = new Types.ObjectId(dto.clientId);
    if (dto.projectManagerId !== undefined) {
      update.projectManagerId = new Types.ObjectId(dto.projectManagerId);
    }
    if (dto.siteManagerId !== undefined) {
      update.siteManagerId = new Types.ObjectId(dto.siteManagerId);
    }
    if (dto.status !== undefined) update.status = dto.status;
    if (dto.location !== undefined) update.location = dto.location;
    if (dto.address !== undefined) update.address = dto.address;
    if (dto.latitude !== undefined) update.latitude = dto.latitude;
    if (dto.longitude !== undefined) update.longitude = dto.longitude;
    if (dto.startDate !== undefined) update.startDate = new Date(dto.startDate);
    if (dto.expectedEndDate !== undefined) update.expectedEndDate = new Date(dto.expectedEndDate);
    if (dto.actualEndDate !== undefined) update.actualEndDate = new Date(dto.actualEndDate);
    if (dto.budget !== undefined) update.estimatedBudget = dto.budget;
    if (dto.spent !== undefined) update.actualBudget = dto.spent;
    if (dto.progress !== undefined) update.progress = dto.progress;
    if (dto.teamIds !== undefined) update.teamIds = objectIdArray(dto.teamIds);
    if (dto.employeeIds !== undefined) update.employeeIds = objectIdArray(dto.employeeIds);
    if (dto.documents !== undefined) update.documents = dto.documents;
    if (dto.aiRiskScore !== undefined) update.aiRiskScore = dto.aiRiskScore;

    const project = await this.projectModel.findByIdAndUpdate(id, { $set: update }, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!project) throw BusinessException.notFound('Projet');
    return this.toApi(project);
  }

  async remove(id: string, actor: AuthenticatedUser) {
    await this.assertProjectAccess(actor, id);
    const result = await this.projectModel.updateOne(
      { _id: id, deletedAt: null },
      { $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.id) } },
    );
    if (result.matchedCount === 0) throw BusinessException.notFound('Projet');
    return { id, deleted: true };
  }

  async stats(user: AuthenticatedUser) {
    const base: QueryFilter<Project> = { deletedAt: null };
    if (user.role === 'CLIENT') {
      if (!user.clientId) {
        return {
          total: 0,
          active: 0,
          completed: 0,
          delayed: 0,
          atRisk: 0,
          totalBudget: 0,
          totalSpent: 0,
        };
      }
      base.clientId = new Types.ObjectId(user.clientId);
    }

    const [total, active, completed, delayed, atRisk, budget] = await Promise.all([
      this.projectModel.countDocuments(base),
      this.projectModel.countDocuments({ ...base, status: { $in: ['active', 'on-track'] } }),
      this.projectModel.countDocuments({ ...base, status: 'completed' }),
      this.projectModel.countDocuments({ ...base, status: 'delayed' }),
      this.projectModel.countDocuments({ ...base, status: 'at-risk' }),
      this.projectModel.aggregate<{ budget: number; spent: number }>([
        { $match: base },
        { $group: { _id: null, budget: { $sum: '$estimatedBudget' }, spent: { $sum: '$actualBudget' } } },
      ]),
    ]);

    return {
      total,
      active,
      completed,
      delayed,
      atRisk,
      totalBudget: budget[0]?.budget ?? 0,
      totalSpent: budget[0]?.spent ?? 0,
    };
  }

  /** Recomputes the project progress from its task tree (used by tasks module). */
  async syncProgress(projectId: string): Promise<number> {
    const tasks = this.connection.collection('tasks');
    const rows = await tasks
      .aggregate<{ average: number }>([
        {
          $match: {
            projectId: new Types.ObjectId(projectId),
            deletedAt: null,
            status: { $nin: ['CANCELLED'] },
          },
        },
        { $group: { _id: null, average: { $avg: '$progress' } } },
      ])
      .toArray();
    const progress = Math.round(rows[0]?.average ?? 0);
    await this.projectModel.updateOne({ _id: projectId }, { $set: { progress } });
    return progress;
  }

  private emptyMeta(query: ListProjectsQueryDto) {
    const limit = query.limit ?? query.pageSize ?? 20;
    return { page: query.page ?? 1, limit, pageSize: limit, total: 0, totalPages: 0 };
  }

  private toApi(doc: unknown): Record<string, unknown> {
    const base = serialize<Record<string, unknown>>(doc);
    const code = base.reference ?? base.code;
    const budget = base.estimatedBudget ?? base.budget;
    const spent = base.actualBudget ?? base.spent;
    delete base.reference;
    delete base.estimatedBudget;
    delete base.actualBudget;
    return { ...base, code, budget, spent };
  }
}

/** Builds a project prefix from a human name (used by reference generators). */
export function projectPrefix(name: string): string {
  return slugPrefix(name) || 'PRJ';
}
