import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import {
  MATERIAL_REQUEST_TRANSITIONS,
  type MaterialRequestStatus,
} from '../../common/constants/enums.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { nextReference } from '../../common/utils/reference.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { MATERIAL_MODEL, type Material } from '../materials/schemas/material.schema.js';
import { ProjectsService } from '../projects/projects.service.js';
import type {
  CreateMaterialRequestDto,
  ListMaterialRequestsQueryDto,
  MaterialRequestItemDto,
  TransitionMaterialRequestDto,
  UpdateMaterialRequestDto,
} from './dto/material-requests.dto.js';
import {
  MATERIAL_REQUEST_MODEL,
  type MaterialRequest,
} from './schemas/material-request.schema.js';

@Injectable()
export class MaterialRequestsService {
  constructor(
    @InjectModel(MATERIAL_REQUEST_MODEL)
    private readonly requestModel: Model<MaterialRequest>,
    @InjectModel(MATERIAL_MODEL) private readonly materialModel: Model<Material>,
    @InjectConnection() private readonly connection: Connection,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListMaterialRequestsQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<MaterialRequest> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    if (query.projectId) filter.projectId = new Types.ObjectId(query.projectId);
    if (query.status) filter.status = query.status;
    if (query.requestedById) filter.requestedById = new Types.ObjectId(query.requestedById);
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = new Date(query.from);
      if (query.to) range.$lte = new Date(query.to);
      filter.createdAt = range;
    }
    if (query.search) {
      filter.reference = new RegExp(escapeRegex(query.search), 'i');
    }
    const page = await paginate(this.requestModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'requiredDate', 'status', 'reference'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const request = await this.requestModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!request) throw BusinessException.notFound('Demande de matériaux');
    await this.projects.assertProjectAccess(user, request.projectId.toString());
    return serialize(request);
  }

  async stats(user: AuthenticatedUser) {
    const filter: QueryFilter<MaterialRequest> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    const rows = await this.requestModel.aggregate<{ _id: string; count: number }>([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    const byStatus = Object.fromEntries(rows.map((row) => [row._id, row.count]));
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    return {
      total,
      byStatus,
      pending: byStatus.SUBMITTED ?? 0,
      approved: byStatus.APPROVED ?? 0,
      rejected: byStatus.REJECTED ?? 0,
      closed: byStatus.CLOSED ?? 0,
    };
  }

  async create(dto: CreateMaterialRequestDto, actor: AuthenticatedUser) {
    await this.projects.assertProjectAccess(actor, dto.projectId);
    const items = await this.normalizeItems(dto.items);
    const reference = await nextReference(this.connection, 'material_request', 'MR');
    const now = new Date();
    const request = await this.requestModel.create({
      reference,
      projectId: new Types.ObjectId(dto.projectId),
      requestedById: new Types.ObjectId(actor.id),
      status: 'DRAFT',
      items,
      requiredDate: new Date(dto.requiredDate),
      justification: dto.justification.trim(),
      statusHistory: [
        { status: 'DRAFT', changedById: new Types.ObjectId(actor.id), changedAt: now },
      ],
      createdBy: new Types.ObjectId(actor.id),
    });
    return serialize(request.toObject());
  }

  async update(id: string, dto: UpdateMaterialRequestDto, actor: AuthenticatedUser) {
    const request = await this.requestModel.findOne({ _id: id, deletedAt: null });
    if (!request) throw BusinessException.notFound('Demande de matériaux');
    await this.projects.assertProjectAccess(actor, request.projectId.toString());
    if (request.status !== 'DRAFT' && request.status !== 'REJECTED') {
      throw BusinessException.business(
        'Seules les demandes en brouillon ou rejetées peuvent être modifiées.',
      );
    }
    if (dto.projectId) await this.projects.assertProjectAccess(actor, dto.projectId);

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    delete update.status;
    if (dto.items) update.items = await this.normalizeItems(dto.items);
    if (dto.projectId) update.projectId = new Types.ObjectId(dto.projectId);
    if (dto.requiredDate) update.requiredDate = new Date(dto.requiredDate);
    if (dto.justification) update.justification = dto.justification.trim();
    if (request.status === 'REJECTED') {
      update.status = 'DRAFT';
      update.rejectionReason = null;
    }

    const updated = await this.requestModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw BusinessException.notFound('Demande de matériaux');
    return serialize(updated.toObject());
  }

  async transition(
    id: string,
    dto: TransitionMaterialRequestDto,
    actor: AuthenticatedUser,
  ) {
    const request = await this.requestModel.findOne({ _id: id, deletedAt: null });
    if (!request) throw BusinessException.notFound('Demande de matériaux');
    await this.projects.assertProjectAccess(actor, request.projectId.toString());

    const from = request.status;
    const to = dto.status;
    this.assertTransition(from, to);
    this.assertTransitionPermission(actor, to);

    if (to === 'REJECTED' && !dto.rejectionReason?.trim() && !request.rejectionReason) {
      throw BusinessException.business('Un motif de rejet est requis.');
    }

    const update: Record<string, unknown> = {
      status: to,
      updatedBy: new Types.ObjectId(actor.id),
      $push: {
        statusHistory: {
          status: to,
          changedById: new Types.ObjectId(actor.id),
          changedAt: new Date(),
          note: dto.note,
        },
      },
    };
    if (to === 'APPROVED') {
      update.approvedById = new Types.ObjectId(actor.id);
      update.approvedAt = new Date();
    }
    if (to === 'REJECTED') {
      update.approvedById = new Types.ObjectId(actor.id);
      update.approvedAt = new Date();
      update.rejectionReason = dto.rejectionReason?.trim() ?? dto.note;
    }
    if (to === 'DRAFT') {
      update.rejectionReason = null;
      update.approvedById = null;
      update.approvedAt = null;
    }

    const updated = await this.requestModel.findByIdAndUpdate(
      id,
      update,
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw BusinessException.notFound('Demande de matériaux');
    return serialize(updated.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const request = await this.requestModel.findOne({ _id: id, deletedAt: null });
    if (!request) throw BusinessException.notFound('Demande de matériaux');
    await this.projects.assertProjectAccess(actor, request.projectId.toString());
    if (!['DRAFT', 'REJECTED', 'CANCELLED'].includes(request.status)) {
      throw BusinessException.business(
        'Une demande engagée dans le processus ne peut pas être supprimée.',
      );
    }
    await this.requestModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.id) } },
    );
    return { id, deleted: true };
  }

  private async normalizeItems(items: MaterialRequestItemDto[]) {
    const ids = items.map((item) => item.materialId);
    if (new Set(ids).size !== ids.length) {
      throw BusinessException.business('Un matériau ne peut apparaître qu’une seule fois.');
    }
    const found = await this.materialModel
      .find({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) }, deletedAt: null })
      .select('_id')
      .lean();
    if (found.length !== ids.length) {
      throw BusinessException.business('Un ou plusieurs matériaux sont introuvables.');
    }
    return items.map((item) => ({
      materialId: new Types.ObjectId(item.materialId),
      quantity: item.quantity,
      notes: item.notes,
    }));
  }

  private assertTransition(from: MaterialRequestStatus, to: MaterialRequestStatus): void {
    const allowed = MATERIAL_REQUEST_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) throw BusinessException.invalidTransition(from, to);
  }

  private assertTransitionPermission(actor: AuthenticatedUser, to: MaterialRequestStatus): void {
    if (actor.role === 'SUPER_ADMIN') return;
    const permissions = actor.permissions ?? [];
    if ((to === 'APPROVED' || to === 'REJECTED') && !permissions.includes('materials.approve')) {
      throw BusinessException.forbidden('Vous ne pouvez pas approuver ou rejeter cette demande.');
    }
    if (to === 'CANCELLED' && !permissions.includes('materials.update')) {
      throw BusinessException.forbidden('Vous ne pouvez pas annuler cette demande.');
    }
  }
}
