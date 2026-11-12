import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { objectIdArray } from '../../common/utils/mongo.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { EMPLOYEE_MODEL, type Employee } from '../employees/schemas/employee.schema.js';
import { ProjectsService } from '../projects/projects.service.js';
import type {
  CreateTaskCommentDto,
  CreateTaskDto,
  ListTasksQueryDto,
  TransitionTaskDto,
  UpdateTaskDto,
} from './dto/tasks.dto.js';
import { TASK_MODEL, type Task, type TaskStatus } from './schemas/task.schema.js';

const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  TODO: ['IN_PROGRESS', 'BLOCKED', 'CANCELLED'],
  IN_PROGRESS: ['REVIEW', 'DONE', 'BLOCKED', 'CANCELLED'],
  REVIEW: ['DONE', 'IN_PROGRESS', 'BLOCKED', 'CANCELLED'],
  DONE: ['IN_PROGRESS'],
  BLOCKED: ['IN_PROGRESS', 'CANCELLED'],
  CANCELLED: ['TODO'],
};

@Injectable()
export class TasksService {
  constructor(
    @InjectModel(TASK_MODEL) private readonly taskModel: Model<Task>,
    @InjectModel(EMPLOYEE_MODEL) private readonly employeeModel: Model<Employee>,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListTasksQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<Task> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    if (query.projectId) filter.projectId = new Types.ObjectId(query.projectId);
    if (query.status) filter.status = query.status;
    if (query.priority) filter.priority = query.priority;
    if (query.assigneeId) filter.assigneeIds = new Types.ObjectId(query.assigneeId);
    if (query.teamId) filter.teamId = new Types.ObjectId(query.teamId);
    if (query.parentTaskId) filter.parentTaskId = new Types.ObjectId(query.parentTaskId);
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { tags: regex }];
    }
    const page = await paginate(this.taskModel, filter, query, {
      sort: { dueDate: 1, createdAt: -1 },
      allowedSortFields: ['createdAt', 'dueDate', 'startDate', 'priority', 'status', 'progress'],
      transform: (doc) => this.toApi(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async myTasks(user: AuthenticatedUser) {
    if (!user.employeeId) return [];
    const docs = await this.taskModel
      .find({
        deletedAt: null,
        assigneeIds: new Types.ObjectId(user.employeeId),
        status: { $nin: ['DONE', 'CANCELLED'] },
      })
      .sort({ dueDate: 1 })
      .limit(200)
      .lean();
    return docs.map((doc) => this.toApi(doc));
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const task = await this.taskModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!task) throw BusinessException.notFound('Tâche');
    await this.projects.assertProjectAccess(user, task.projectId.toString());
    return this.toApi(task);
  }

  async stats(user: AuthenticatedUser) {
    const match: QueryFilter<Task> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) match.projectId = { $in: accessible };
    const [byStatus, overdue, total] = await Promise.all([
      this.taskModel.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.taskModel.countDocuments({
        ...match,
        status: { $nin: ['DONE', 'CANCELLED'] },
        dueDate: { $lt: new Date() },
      }),
      this.taskModel.countDocuments(match),
    ]);
    return {
      total,
      overdue,
      byStatus: Object.fromEntries(byStatus.map((row) => [row._id, row.count])),
    };
  }

  async create(dto: CreateTaskDto, actor: AuthenticatedUser) {
    await this.projects.assertProjectAccess(actor, dto.projectId);
    this.assertDates(dto.startDate, dto.dueDate);
    await this.assertAssignees(dto.assigneeIds);
    const dependencies = await this.validateDependencies(
      undefined,
      dto.projectId,
      dto.dependencies ?? [],
    );
    if (dto.parentTaskId) {
      const parent = await this.taskModel.findOne({
        _id: dto.parentTaskId,
        deletedAt: null,
      });
      if (!parent) throw BusinessException.notFound('Tâche parente');
      if (parent.projectId.toString() !== dto.projectId) {
        throw BusinessException.business('La tâche parente doit appartenir au même projet.');
      }
    }

    const status = dto.status ?? 'TODO';
    const progress = status === 'DONE' ? 100 : (dto.progress ?? 0);
    const task = await this.taskModel.create({
      ...dto,
      title: dto.title.trim(),
      projectId: new Types.ObjectId(dto.projectId),
      parentTaskId: dto.parentTaskId ? new Types.ObjectId(dto.parentTaskId) : undefined,
      status,
      priority: dto.priority ?? 'MEDIUM',
      assigneeIds: objectIdArray(dto.assigneeIds),
      teamId: dto.teamId ? new Types.ObjectId(dto.teamId) : undefined,
      startDate: new Date(dto.startDate),
      dueDate: new Date(dto.dueDate),
      completedAt: status === 'DONE' ? new Date() : undefined,
      progress,
      dependencies,
      tags: dto.tags ?? [],
      comments: [],
      createdBy: new Types.ObjectId(actor.id),
    });
    await this.syncProjectProgress(dto.projectId);
    return this.toApi(task.toObject());
  }

  async update(id: string, dto: UpdateTaskDto, actor: AuthenticatedUser) {
    const task = await this.taskModel.findOne({ _id: id, deletedAt: null });
    if (!task) throw BusinessException.notFound('Tâche');
    await this.projects.assertProjectAccess(actor, task.projectId.toString());
    if (dto.projectId) await this.projects.assertProjectAccess(actor, dto.projectId);
    const projectId = dto.projectId ?? task.projectId.toString();
    if (dto.startDate || dto.dueDate) {
      this.assertDates(dto.startDate ?? task.startDate.toISOString(), dto.dueDate ?? task.dueDate.toISOString());
    }
    if (dto.assigneeIds) await this.assertAssignees(dto.assigneeIds);

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    if (dto.projectId) update.projectId = new Types.ObjectId(dto.projectId);
    if (dto.teamId !== undefined) {
      update.teamId = dto.teamId ? new Types.ObjectId(dto.teamId) : null;
    }
    if (dto.parentTaskId !== undefined) {
      update.parentTaskId = dto.parentTaskId ? new Types.ObjectId(dto.parentTaskId) : null;
    }
    if (dto.assigneeIds) update.assigneeIds = objectIdArray(dto.assigneeIds);
    if (dto.startDate) update.startDate = new Date(dto.startDate);
    if (dto.dueDate) update.dueDate = new Date(dto.dueDate);
    if (dto.title) update.title = dto.title.trim();
    if (dto.dependencies) {
      update.dependencies = await this.validateDependencies(id, projectId, dto.dependencies);
    }

    if (dto.status && dto.status !== task.status) {
      this.assertTransition(task.status, dto.status);
      if (dto.status === 'DONE') {
        await this.assertDependenciesCompleted(id, task.dependencies);
        update.progress = 100;
        update.completedAt = new Date();
      } else {
        update.completedAt = null;
      }
    }
    if (dto.progress !== undefined && dto.status !== 'DONE') {
      update.progress = Math.max(0, Math.min(100, dto.progress));
    }

    const updated = await this.taskModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw BusinessException.notFound('Tâche');
    await this.syncProjectProgress(projectId);
    return this.toApi(updated.toObject());
  }

  async transition(id: string, dto: TransitionTaskDto, actor: AuthenticatedUser) {
    return this.update(id, { status: dto.status }, actor);
  }

  async addComment(id: string, dto: CreateTaskCommentDto, actor: AuthenticatedUser) {
    const task = await this.taskModel.findOne({ _id: id, deletedAt: null });
    if (!task) throw BusinessException.notFound('Tâche');
    await this.projects.assertProjectAccess(actor, task.projectId.toString());
    const updated = await this.taskModel.findByIdAndUpdate(
      id,
      {
        $push: {
          comments: {
            userId: new Types.ObjectId(actor.id),
            content: dto.content.trim(),
            createdAt: new Date(),
          },
        },
      },
      { returnDocument: 'after' },
    );
    return this.toApi(updated!.toObject());
  }

  async listComments(id: string, user: AuthenticatedUser) {
    const task = await this.taskModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!task) throw BusinessException.notFound('Tâche');
    await this.projects.assertProjectAccess(user, task.projectId.toString());
    const view = this.toApi(task);
    return view.comments;
  }

  async removeComment(id: string, commentId: string, actor: AuthenticatedUser) {
    const task = await this.taskModel.findOne({ _id: id, deletedAt: null });
    if (!task) throw BusinessException.notFound('Tâche');
    await this.projects.assertProjectAccess(actor, task.projectId.toString());
    const comment = task.comments.find((entry) => entry._id.toString() === commentId);
    if (!comment) throw BusinessException.notFound('Commentaire');
    const canModerate = (actor.permissions ?? []).includes('tasks.update');
    if (comment.userId.toString() !== actor.id && !canModerate) {
      throw BusinessException.forbidden('Vous ne pouvez supprimer que vos propres commentaires.');
    }
    await this.taskModel.updateOne(
      { _id: id },
      { $pull: { comments: { _id: new Types.ObjectId(commentId) } } },
    );
    return { id: commentId, deleted: true };
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const task = await this.taskModel.findOne({ _id: id, deletedAt: null });
    if (!task) throw BusinessException.notFound('Tâche');
    await this.projects.assertProjectAccess(actor, task.projectId.toString());
    await this.taskModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.id) } },
    );
    await this.syncProjectProgress(task.projectId.toString());
    return { id, deleted: true };
  }

  /** Average progress of active tasks (single source of truth for project progress). */
  async syncProjectProgress(projectId: string): Promise<void> {
    const [row] = await this.taskModel.aggregate<{ progress: number }>([
      {
        $match: {
          projectId: new Types.ObjectId(projectId),
          deletedAt: null,
          status: { $ne: 'CANCELLED' },
        },
      },
      { $group: { _id: null, progress: { $avg: '$progress' } } },
    ]);
    await this.projects.setProgress(projectId, row?.progress ?? 0);
  }

  private async validateDependencies(
    taskId: string | undefined,
    projectId: string,
    dependencyIds: string[],
  ): Promise<Types.ObjectId[]> {
    if (taskId && dependencyIds.includes(taskId)) {
      throw BusinessException.business('Une tâche ne peut pas dépendre d’elle-même.');
    }
    if (dependencyIds.length === 0) return [];
    const ids = [...new Set(dependencyIds)];
    const deps = await this.taskModel
      .find({ _id: { $in: ids.map((value) => new Types.ObjectId(value)) }, deletedAt: null })
      .select('_id projectId dependencies')
      .lean();
    if (deps.length !== ids.length) {
      throw BusinessException.business('Une ou plusieurs tâches de dépendance sont introuvables.');
    }
    if (deps.some((dep) => dep.projectId.toString() !== projectId)) {
      throw BusinessException.business(
        'Les tâches de dépendance doivent appartenir au même projet.',
      );
    }
    if (taskId) {
      const all = await this.taskModel
        .find({ projectId: new Types.ObjectId(projectId), deletedAt: null })
        .select('_id dependencies')
        .lean();
      const graph = new Map<string, string[]>();
      for (const row of all) {
        graph.set(
          row._id.toString(),
          (row.dependencies ?? []).map((value) => value.toString()),
        );
      }
      graph.set(taskId, ids);
      const visiting = new Set<string>();
      const visited = new Set<string>();
      const hasCycle = (node: string): boolean => {
        if (visiting.has(node)) return true;
        if (visited.has(node)) return false;
        visiting.add(node);
        for (const next of graph.get(node) ?? []) {
          if (hasCycle(next)) return true;
        }
        visiting.delete(node);
        visited.add(node);
        return false;
      };
      if (hasCycle(taskId)) {
        throw BusinessException.business('Cette dépendance créerait une boucle entre les tâches.');
      }
    }
    return ids.map((value) => new Types.ObjectId(value));
  }

  private async assertDependenciesCompleted(
    taskId: string,
    dependencyIds: Types.ObjectId[],
  ): Promise<void> {
    if (!dependencyIds || dependencyIds.length === 0) return;
    const pending = await this.taskModel.countDocuments({
      _id: { $in: dependencyIds },
      status: { $ne: 'DONE' },
    });
    if (pending > 0) {
      throw BusinessException.business(
        `Impossible de terminer cette tâche : ${pending} dépendance(s) ne sont pas terminées.`,
      );
    }
  }

  private async assertAssignees(ids?: string[]): Promise<void> {
    if (!ids || ids.length === 0) return;
    const unique = [...new Set(ids)];
    const count = await this.employeeModel.countDocuments({
      _id: { $in: unique.map((value) => new Types.ObjectId(value)) },
      deletedAt: null,
    });
    if (count !== unique.length) {
      throw BusinessException.business('Un ou plusieurs employés assignés sont introuvables.');
    }
  }

  private assertDates(start: string, due: string): void {
    const startDate = new Date(start);
    const dueDate = new Date(due);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(dueDate.getTime())) {
      throw BusinessException.business('Dates invalides.');
    }
    if (dueDate < startDate) {
      throw BusinessException.business('La date d’échéance doit être postérieure à la date de début.');
    }
  }

  private assertTransition(from: TaskStatus, to: TaskStatus): void {
    if (!(TASK_TRANSITIONS[from] ?? []).includes(to)) {
      throw BusinessException.invalidTransition(from, to);
    }
  }

  private toApi(doc: unknown): Record<string, unknown> {
    const view = serialize(doc);
    const id = view.id;
    const comments = Array.isArray(view.comments) ? view.comments : [];
    return {
      ...view,
      comments: comments.map((comment) => {
        const value = comment as Record<string, unknown>;
        return { ...value, id: value.id, taskId: id };
      }),
    };
  }
}
