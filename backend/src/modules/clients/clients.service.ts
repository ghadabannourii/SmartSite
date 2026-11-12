import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import type { PaginatedResponse } from '../../common/dto/pagination.dto.js';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { objectIdArray } from '../../common/utils/mongo.util.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type { CreateClientDto, ListClientsQueryDto, UpdateClientDto } from './dto/clients.dto.js';
import { CLIENT_MODEL, type Client } from './schemas/client.schema.js';

@Injectable()
export class ClientsService {
  constructor(@InjectModel(CLIENT_MODEL) private readonly clientModel: Model<Client>) {}

  async list(query: ListClientsQueryDto): Promise<PaginatedResponse<unknown>> {
    const filter: QueryFilter<Client> = { deletedAt: null };
    if (query.status) filter.status = query.status;
    if (query.city) filter.city = query.city;
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [
        { companyName: regex },
        { contactPerson: regex },
        { email: regex },
        { taxId: regex },
      ];
    }
    return paginate(this.clientModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'companyName', 'city', 'status'],
      transform: (doc) => serialize(doc),
    });
  }

  async findAll() {
    const docs = await this.clientModel.find({ deletedAt: null }).sort({ companyName: 1 }).lean();
    return docs.map((doc) => serialize(doc));
  }

  async findOne(id: string) {
    const client = await this.clientModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!client) throw BusinessException.notFound('Client');
    return serialize(client);
  }

  async stats() {
    const [total, active, inactive] = await Promise.all([
      this.clientModel.countDocuments({ deletedAt: null }),
      this.clientModel.countDocuments({ deletedAt: null, status: 'active' }),
      this.clientModel.countDocuments({ deletedAt: null, status: 'inactive' }),
    ]);
    return { total, active, inactive };
  }

  async create(dto: CreateClientDto, actor: AuthenticatedUser) {
    await this.assertEmailAvailable(dto.email);
    const client = await this.clientModel.create({
      ...dto,
      email: dto.email.toLowerCase(),
      projectIds: objectIdArray(dto.projectIds),
      createdBy: new Types.ObjectId(actor.id),
    });
    return serialize(client.toObject());
  }

  async update(id: string, dto: UpdateClientDto, actor: AuthenticatedUser) {
    if (dto.email) {
      const clash = await this.clientModel.findOne({
        email: dto.email.toLowerCase(),
        _id: { $ne: id },
        deletedAt: null,
      });
      if (clash) throw BusinessException.conflict('Un client avec cet email existe déjà.');
    }

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    if (dto.email) update.email = dto.email.toLowerCase();
    if (dto.projectIds) update.projectIds = objectIdArray(dto.projectIds);

    const client = await this.clientModel.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!client) throw BusinessException.notFound('Client');
    return serialize(client.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const activeProjects = await this.clientModel.db
      .collection('projects')
      .countDocuments({ clientId: new Types.ObjectId(id), deletedAt: null });
    if (activeProjects > 0) {
      throw BusinessException.business(
        'Ce client possède des projets actifs. Archivez-les avant de le supprimer.',
      );
    }
    const result = await this.clientModel.updateOne(
      { _id: id, deletedAt: null },
      { $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.id) } },
    );
    if (result.matchedCount === 0) throw BusinessException.notFound('Client');
    return { id, deleted: true };
  }

  private async assertEmailAvailable(email: string): Promise<void> {
    const existing = await this.clientModel.findOne({ email: email.toLowerCase(), deletedAt: null });
    if (existing) throw BusinessException.conflict('Un client avec cet email existe déjà.');
  }
}
