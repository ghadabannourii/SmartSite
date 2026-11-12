import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type {
  CreateSupplierDto,
  ListSuppliersQueryDto,
  NearbySuppliersQueryDto,
  UpdateSupplierDto,
} from './dto/suppliers.dto.js';
import { SUPPLIER_MODEL, type Supplier } from './schemas/supplier.schema.js';

@Injectable()
export class SuppliersService {
  constructor(@InjectModel(SUPPLIER_MODEL) private readonly supplierModel: Model<Supplier>) {}

  async list(query: ListSuppliersQueryDto) {
    const filter: QueryFilter<Supplier> = { deletedAt: null };
    if (query.category) {
      filter.$or = [{ category: query.category }, { categories: query.category }];
    }
    if (query.status) filter.status = query.status as Supplier['status'];
    if (query.city) filter.city = new RegExp(escapeRegex(query.city), 'i');
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        {
          $or: [
            { name: regex },
            { contactPerson: regex },
            { email: regex },
            { city: regex },
            { taxId: regex },
          ],
        },
      ];
    }
    const page = await paginate(this.supplierModel, filter, query, {
      sort: { name: 1 },
      allowedSortFields: ['name', 'rating', 'createdAt', 'deliveryTime', 'status'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findAll() {
    const docs = await this.supplierModel.find({ deletedAt: null }).sort({ name: 1 }).lean();
    return docs.map((doc) => serialize(doc));
  }

  async findOne(id: string) {
    const supplier = await this.supplierModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!supplier) throw BusinessException.notFound('Fournisseur');
    return serialize(supplier);
  }

  async stats() {
    const [total, active, inactive, blacklisted, aggregates] = await Promise.all([
      this.supplierModel.countDocuments({ deletedAt: null }),
      this.supplierModel.countDocuments({ deletedAt: null, status: 'active' }),
      this.supplierModel.countDocuments({ deletedAt: null, status: 'inactive' }),
      this.supplierModel.countDocuments({ deletedAt: null, status: 'blacklisted' }),
      this.supplierModel.aggregate<{ avgRating: number; avgReliability: number }>([
        { $match: { deletedAt: null } },
        {
          $group: {
            _id: null,
            avgRating: { $avg: '$rating' },
            avgReliability: { $avg: '$reliabilityScore' },
          },
        },
      ]),
    ]);
    return {
      total,
      active,
      inactive,
      blacklisted,
      averageRating: Math.round((aggregates[0]?.avgRating ?? 0) * 100) / 100,
      averageReliability: Math.round((aggregates[0]?.avgReliability ?? 0) * 100) / 100,
    };
  }

  async nearby(query: NearbySuppliersQueryDto) {
    const docs = await this.supplierModel
      .find({ deletedAt: null, status: 'active', latitude: { $ne: null }, longitude: { $ne: null } })
      .limit(500)
      .lean();
    return docs
      .map((doc) => ({
        ...serialize(doc),
        distanceKm: this.distanceKm(query.latitude, query.longitude, doc.latitude, doc.longitude),
      }))
      .filter((doc) => doc.distanceKm !== null)
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
      .slice(0, query.limit ?? 20);
  }

  async create(dto: CreateSupplierDto, actor: AuthenticatedUser) {
    await this.assertEmailAvailable(dto.email);
    const supplier = await this.supplierModel.create({
      ...dto,
      email: dto.email.toLowerCase(),
      categories: dto.categories ?? (dto.category ? [dto.category] : []),
      createdBy: new Types.ObjectId(actor.id),
    });
    return serialize(supplier.toObject());
  }

  async update(id: string, dto: UpdateSupplierDto, actor: AuthenticatedUser) {
    const current = await this.supplierModel.findOne({ _id: id, deletedAt: null });
    if (!current) throw BusinessException.notFound('Fournisseur');
    if (dto.email && dto.email.toLowerCase() !== current.email) {
      await this.assertEmailAvailable(dto.email, id);
    }
    if (current.status === 'blacklisted' && dto.status === 'active') {
      throw BusinessException.business(
        'Un fournisseur sur liste noire ne peut pas être réactivé sans validation de la direction.',
      );
    }

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    if (dto.email) update.email = dto.email.toLowerCase();
    if (dto.categories) update.categories = dto.categories;

    const supplier = await this.supplierModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!supplier) throw BusinessException.notFound('Fournisseur');
    return serialize(supplier.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const result = await this.supplierModel.updateOne(
      { _id: id, deletedAt: null },
      {
        $set: {
          deletedAt: new Date(),
          status: 'inactive',
          updatedBy: new Types.ObjectId(actor.id),
        },
      },
    );
    if (result.matchedCount === 0) throw BusinessException.notFound('Fournisseur');
    return { id, deleted: true };
  }

  private async assertEmailAvailable(email: string, excludeId?: string): Promise<void> {
    const filter: QueryFilter<Supplier> = { email: email.toLowerCase(), deletedAt: null };
    if (excludeId) filter._id = { $ne: new Types.ObjectId(excludeId) };
    const existing = await this.supplierModel.findOne(filter);
    if (existing) throw BusinessException.conflict('Un fournisseur avec cet email existe déjà.');
  }

  private distanceKm(
    fromLat: number,
    fromLng: number,
    toLat?: number,
    toLng?: number,
  ): number | null {
    if (typeof toLat !== 'number' || typeof toLng !== 'number') return null;
    const radius = 6371;
    const dLat = this.toRadians(toLat - fromLat);
    const dLng = this.toRadians(toLng - fromLng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(this.toRadians(fromLat)) *
        Math.cos(this.toRadians(toLat)) *
        Math.sin(dLng / 2) ** 2;
    return Math.round(radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  }

  private toRadians(value: number): number {
    return (value * Math.PI) / 180;
  }
}
