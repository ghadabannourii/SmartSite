import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { ProjectsService } from '../projects/projects.service.js';
import { TASK_MODEL, type Task } from '../tasks/schemas/task.schema.js';
import { TasksService } from '../tasks/tasks.service.js';
import type { CreateProgressUpdateDto, ListProgressQueryDto } from './dto/progress.dto.js';
import {
  PROGRESS_UPDATE_MODEL,
  type ProgressUpdate,
} from './schemas/progress-update.schema.js';

@Injectable()
export class ProgressService {
  constructor(
    @InjectModel(PROGRESS_UPDATE_MODEL)
    private readonly progressModel: Model<ProgressUpdate>,
    @InjectModel(TASK_MODEL) private readonly taskModel: Model<Task>,
    private readonly projects: ProjectsService,
    private readonly tasks: TasksService,
  ) {}

  async list(query: ListProgressQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<ProgressUpdate> = {};
    const requestedId = query.projectId ? new Types.ObjectId(query.projectId) : null;
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) {
      // Intersect the CLIENT scope with the requested project instead of
      // overwriting it: an arbitrary projectId must never widen the filter.
      filter.projectId = {
        $in: requestedId ? accessible.filter((id) => id.equals(requestedId)) : accessible,
      };
    } else if (requestedId) {
      filter.projectId = requestedId;
    }
    if (query.taskId) filter.taskId = new Types.ObjectId(query.taskId);
    if (query.validated !== undefined) filter.validated = query.validated === 'true';
    if (query.search) {
      filter.description = new RegExp(escapeRegex(query.search), 'i');
    }
    const page = await paginate(this.progressModel, filter, query, {
      sort: { reportDate: -1, createdAt: -1 },
      allowedSortFields: ['reportDate', 'progressPercent', 'createdAt'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const update = await this.progressModel.findById(id).lean();
    if (!update) throw BusinessException.notFound('Mise à jour d’avancement');
    await this.projects.assertProjectAccess(user, update.projectId.toString());
    return serialize(update);
  }

  async stats(user: AuthenticatedUser, projectId?: string) {
    const match: QueryFilter<ProgressUpdate> = {};
    const requestedId = projectId ? new Types.ObjectId(projectId) : null;
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) {
      match.projectId = {
        $in: requestedId ? accessible.filter((id) => id.equals(requestedId)) : accessible,
      };
    } else if (requestedId) {
      match.projectId = requestedId;
    }
    const [aggregates] = await this.progressModel.aggregate<{
      total: number;
      validated: number;
      pending: number;
      averageProgress: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          validated: { $sum: { $cond: ['$validated', 1, 0] } },
          pending: { $sum: { $cond: ['$validated', 0, 1] } },
          averageProgress: { $avg: '$progressPercent' },
        },
      },
    ]);
    return (
      aggregates ?? { total: 0, validated: 0, pending: 0, averageProgress: 0 }
    );
  }

  async create(dto: CreateProgressUpdateDto, actor: AuthenticatedUser) {
    await this.projects.assertProjectAccess(actor, dto.projectId);
    if (dto.taskId) {
      const task = await this.taskModel.findOne({
        _id: dto.taskId,
        projectId: new Types.ObjectId(dto.projectId),
        deletedAt: null,
      });
      if (!task) {
        throw BusinessException.business('La tâche doit appartenir au projet sélectionné.');
      }
    }
    const update = await this.progressModel.create({
      projectId: new Types.ObjectId(dto.projectId),
      taskId: dto.taskId ? new Types.ObjectId(dto.taskId) : undefined,
      reportedById: new Types.ObjectId(actor.id),
      progressPercent: dto.progressPercent,
      description: dto.description.trim(),
      photos: dto.photos ?? [],
      reportDate: dto.reportDate ? new Date(dto.reportDate) : new Date(),
      validated: false,
    });
    return serialize(update.toObject());
  }

  async validate(id: string, actor: AuthenticatedUser) {
    const existing = await this.progressModel.findById(id);
    if (!existing) throw BusinessException.notFound('Mise à jour d’avancement');
    await this.projects.assertProjectAccess(actor, existing.projectId.toString());
    if (existing.validated) {
      throw BusinessException.conflict('Cette mise à jour d’avancement est déjà validée.');
    }
    const update = await this.progressModel.findOneAndUpdate(
      { _id: id, validated: false },
      { $set: { validated: true, validatedById: new Types.ObjectId(actor.id) } },
      { returnDocument: 'after' },
    );
    if (!update) {
      throw BusinessException.conflict('Cette mise à jour d’avancement est déjà validée.');
    }

    if (update.taskId) {
      await this.taskModel.updateOne(
        { _id: update.taskId },
        {
          $set: {
            progress: update.progressPercent,
            ...(update.progressPercent >= 100
              ? { status: 'DONE', completedAt: new Date() }
              : {}),
          },
        },
      );
      await this.tasks.syncProjectProgress(update.projectId.toString());
    } else {
      await this.projects.setProgress(update.projectId.toString(), update.progressPercent);
    }
    return serialize(update.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const existing = await this.progressModel.findById(id);
    if (!existing) throw BusinessException.notFound('Mise à jour d’avancement');
    await this.projects.assertProjectAccess(actor, existing.projectId.toString());
    if (existing.validated) {
      throw BusinessException.business(
        'Une mise à jour validée ne peut pas être supprimée (traçabilité).',
      );
    }
    const canModerate = (actor.permissions ?? []).includes('tasks.update');
    if (existing.reportedById.toString() !== actor.id && !canModerate) {
      throw BusinessException.forbidden('Vous ne pouvez supprimer que vos propres rapports.');
    }
    await this.progressModel.deleteOne({ _id: id });
    return { id, deleted: true };
  }
}
