import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import {
  INCIDENT_TRANSITIONS,
  type IncidentStatus,
} from '../../common/constants/enums.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { nextReference } from '../../common/utils/reference.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { ProjectsService } from '../projects/projects.service.js';
import type {
  CreateCorrectiveActionDto,
  CreateIncidentDto,
  ListIncidentsQueryDto,
  TransitionIncidentDto,
  UpdateIncidentDto,
} from './dto/incidents.dto.js';
import { INCIDENT_MODEL, type Incident } from './schemas/incident.schema.js';

@Injectable()
export class IncidentsService {
  constructor(
    @InjectModel(INCIDENT_MODEL) private readonly incidentModel: Model<Incident>,
    @InjectConnection() private readonly connection: Connection,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListIncidentsQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<Incident> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    const requestedId = query.projectId ? new Types.ObjectId(query.projectId) : null;
    if (accessible) {
      // Never let a caller-supplied projectId widen the CLIENT scope.
      filter.projectId = {
        $in: requestedId ? accessible.filter((id) => id.equals(requestedId)) : accessible,
      };
    } else if (requestedId) {
      filter.projectId = requestedId;
    }
    if (query.status) filter.status = query.status;
    if (query.category) filter.category = query.category;
    if (query.severity) filter.severity = query.severity;
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = new Date(query.from);
      if (query.to) range.$lte = new Date(query.to);
      filter.reportedAt = range;
    }
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { reference: regex }, { location: regex }];
    }
    const page = await paginate(this.incidentModel, filter, query, {
      sort: { reportedAt: -1 },
      allowedSortFields: ['reportedAt', 'createdAt', 'severity', 'status', 'reference'],
      transform: (doc) => this.toApi(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const incident = await this.incidentModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!incident) throw BusinessException.notFound('Incident');
    await this.projects.assertProjectAccess(user, incident.projectId.toString());
    return this.toApi(incident);
  }

  async stats(user: AuthenticatedUser) {
    const match: QueryFilter<Incident> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) match.projectId = { $in: accessible };
    const [byStatus, bySeverity, totals] = await Promise.all([
      this.incidentModel.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.incidentModel.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: '$severity', count: { $sum: 1 } } },
      ]),
      this.incidentModel.aggregate<{
        total: number;
        injuries: number;
        damage: number;
      }>([
        { $match: match },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            injuries: { $sum: '$injuryCount' },
            damage: { $sum: '$damageEstimate' },
          },
        },
      ]),
    ]);
    return {
      total: totals[0]?.total ?? 0,
      injuries: totals[0]?.injuries ?? 0,
      damageEstimate: totals[0]?.damage ?? 0,
      byStatus: Object.fromEntries(byStatus.map((row) => [row._id, row.count])),
      bySeverity: Object.fromEntries(bySeverity.map((row) => [row._id, row.count])),
      open: (byStatus.find((row) => row._id === 'open')?.count ?? 0) +
        (byStatus.find((row) => row._id === 'investigating')?.count ?? 0),
    };
  }

  async create(dto: CreateIncidentDto, actor: AuthenticatedUser) {
    await this.projects.assertProjectAccess(actor, dto.projectId);
    const reference = await nextReference(this.connection, 'incident', 'INC');
    const incident = await this.incidentModel.create({
      reference,
      title: dto.title.trim(),
      description: dto.description.trim(),
      category: dto.category,
      severity: dto.severity,
      status: 'open',
      projectId: new Types.ObjectId(dto.projectId),
      location: dto.location ?? '',
      reportedById: new Types.ObjectId(actor.id),
      reportedAt: dto.reportedAt ? new Date(dto.reportedAt) : new Date(),
      injuryCount: dto.injuryCount ?? 0,
      damageEstimate: dto.damageEstimate,
      photos: dto.photos ?? [],
      correctiveActions: [],
      createdBy: new Types.ObjectId(actor.id),
    });
    return this.toApi(incident.toObject());
  }

  async update(id: string, dto: UpdateIncidentDto, actor: AuthenticatedUser) {
    const incident = await this.incidentModel.findOne({ _id: id, deletedAt: null });
    if (!incident) throw BusinessException.notFound('Incident');
    await this.projects.assertProjectAccess(actor, incident.projectId.toString());
    if (dto.projectId) await this.projects.assertProjectAccess(actor, dto.projectId);

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    delete update.status;
    delete update.reference;
    if (dto.projectId) update.projectId = new Types.ObjectId(dto.projectId);
    if (dto.reportedAt) update.reportedAt = new Date(dto.reportedAt);
    if (dto.title) update.title = dto.title.trim();
    if (dto.description) update.description = dto.description.trim();

    const updated = await this.incidentModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw BusinessException.notFound('Incident');
    return this.toApi(updated.toObject());
  }

  async transition(id: string, dto: TransitionIncidentDto, actor: AuthenticatedUser) {
    const incident = await this.incidentModel.findOne({ _id: id, deletedAt: null });
    if (!incident) throw BusinessException.notFound('Incident');
    await this.projects.assertProjectAccess(actor, incident.projectId.toString());
    const allowed = INCIDENT_TRANSITIONS[incident.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw BusinessException.invalidTransition(incident.status, dto.status);
    }
    if (dto.status === 'resolved') {
      const pending = incident.correctiveActions.filter((action) => action.status !== 'completed');
      if (pending.length > 0) {
        throw BusinessException.business(
          `${pending.length} action(s) corrective(s) ne sont pas terminées.`,
        );
      }
    }
    const update: Record<string, unknown> = {
      status: dto.status,
      updatedBy: new Types.ObjectId(actor.id),
    };
    if (dto.status === 'resolved') update.resolvedAt = new Date();
    if (dto.status === 'investigating') update.resolvedAt = null;
    const updated = await this.incidentModel.findByIdAndUpdate(id, { $set: update }, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!updated) throw BusinessException.notFound('Incident');
    return this.toApi(updated.toObject());
  }

  async addCorrectiveAction(
    id: string,
    dto: CreateCorrectiveActionDto,
    actor: AuthenticatedUser,
  ) {
    const incident = await this.incidentModel.findOne({ _id: id, deletedAt: null });
    if (!incident) throw BusinessException.notFound('Incident');
    await this.projects.assertProjectAccess(actor, incident.projectId.toString());
    if (incident.status === 'closed') {
      throw BusinessException.business('Impossible de modifier un incident clôturé.');
    }

    const action = {
      description: dto.description.trim(),
      assignedToId: new Types.ObjectId(dto.assignedToId),
      dueDate: new Date(dto.dueDate),
      status: dto.status ?? 'pending',
      completedAt: dto.status === 'completed' ? new Date() : undefined,
    };
    const updated = await this.incidentModel.findByIdAndUpdate(
      id,
      { $push: { correctiveActions: action }, $set: { updatedBy: new Types.ObjectId(actor.id) } },
      { returnDocument: 'after' },
    );
    return this.toApi(updated!.toObject());
  }

  async updateCorrectiveAction(
    id: string,
    actionId: string,
    dto: CreateCorrectiveActionDto,
    actor: AuthenticatedUser,
  ) {
    const incident = await this.incidentModel.findOne({ _id: id, deletedAt: null });
    if (!incident) throw BusinessException.notFound('Incident');
    await this.projects.assertProjectAccess(actor, incident.projectId.toString());
    const action = incident.correctiveActions.find((entry) => entry._id.toString() === actionId);
    if (!action) throw BusinessException.notFound('Action corrective');

    const update: Record<string, unknown> = {
      'correctiveActions.$.description': dto.description.trim(),
      'correctiveActions.$.assignedToId': new Types.ObjectId(dto.assignedToId),
      'correctiveActions.$.dueDate': new Date(dto.dueDate),
      'correctiveActions.$.status': dto.status ?? action.status,
      'correctiveActions.$.completedAt':
        (dto.status ?? action.status) === 'completed' ? action.completedAt ?? new Date() : null,
      updatedBy: new Types.ObjectId(actor.id),
    };
    const updated = await this.incidentModel.findOneAndUpdate(
      { _id: id, 'correctiveActions._id': new Types.ObjectId(actionId) },
      { $set: update },
      { returnDocument: 'after' },
    );
    if (!updated) throw BusinessException.notFound('Incident');
    return this.toApi(updated.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const incident = await this.incidentModel.findOne({ _id: id, deletedAt: null });
    if (!incident) throw BusinessException.notFound('Incident');
    await this.projects.assertProjectAccess(actor, incident.projectId.toString());
    if (incident.status !== 'closed') {
      throw BusinessException.business('Seul un incident clôturé peut être archivé.');
    }
    await this.incidentModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.id) } },
    );
    return { id, deleted: true };
  }

  private toApi(doc: unknown): Record<string, unknown> {
    const view = serialize(doc);
    const id = view.id;
    const actions = Array.isArray(view.correctiveActions) ? view.correctiveActions : [];
    return {
      ...view,
      correctiveActions: actions.map((entry) => {
        const value = entry as Record<string, unknown>;
        return { ...value, id: value.id, incidentId: id };
      }),
    };
  }
}
