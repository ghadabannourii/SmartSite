import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { ProjectsService } from '../projects/projects.service.js';
import { INVENTORY_MODEL, type Inventory } from '../inventory/schemas/inventory.schema.js';
import type {
  CreateWarehouseDto,
  ListWarehousesQueryDto,
  UpdateWarehouseDto,
} from './dto/warehouses.dto.js';
import { WAREHOUSE_MODEL, type Warehouse } from './schemas/warehouse.schema.js';

@Injectable()
export class WarehousesService {
  constructor(
    @InjectModel(WAREHOUSE_MODEL) private readonly warehouseModel: Model<Warehouse>,
    @InjectModel(INVENTORY_MODEL) private readonly inventoryModel: Model<Inventory>,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListWarehousesQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<Warehouse> = { deletedAt: null };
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
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: regex }, { location: regex }, { address: regex }];
    }
    const page = await paginate(this.warehouseModel, filter, query, {
      sort: { name: 1 },
      allowedSortFields: ['name', 'createdAt', 'capacity', 'status'],
      transform: (doc) => serialize(doc),
    });
    const data = await this.withUsage(page.data as Record<string, unknown>[]);
    return { data, meta: page.meta };
  }

  async findAll(user: AuthenticatedUser, projectId?: string) {
    const filter: QueryFilter<Warehouse> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    const requestedId = projectId ? new Types.ObjectId(projectId) : null;
    if (accessible) {
      filter.projectId = {
        $in: requestedId ? accessible.filter((id) => id.equals(requestedId)) : accessible,
      };
    } else if (requestedId) {
      filter.projectId = requestedId;
    }
    const docs = await this.warehouseModel.find(filter).sort({ name: 1 }).lean();
    return this.withUsage(docs.map((doc) => serialize(doc)));
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const warehouse = await this.warehouseModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!warehouse) throw BusinessException.notFound('Entrepôt');
    if (warehouse.projectId) {
      await this.projects.assertProjectAccess(user, warehouse.projectId.toString());
    }
    const [view] = await this.withUsage([serialize(warehouse)]);
    return view;
  }

  async stats(user: AuthenticatedUser) {
    const filter: QueryFilter<Warehouse> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    const [total, active, inactive, full, aggregates] = await Promise.all([
      this.warehouseModel.countDocuments(filter),
      this.warehouseModel.countDocuments({ ...filter, status: 'active' }),
      this.warehouseModel.countDocuments({ ...filter, status: 'inactive' }),
      this.warehouseModel.countDocuments({ ...filter, status: 'full' }),
      this.warehouseModel.aggregate<{ capacity: number }>([
        { $match: filter },
        { $group: { _id: null, capacity: { $sum: '$capacity' } } },
      ]),
    ]);
    return { total, active, inactive, full, totalCapacity: aggregates[0]?.capacity ?? 0 };
  }

  async create(dto: CreateWarehouseDto, actor: AuthenticatedUser) {
    if (dto.projectId) await this.projects.assertProjectAccess(actor, dto.projectId);
    const warehouse = await this.warehouseModel.create({
      ...dto,
      projectId: dto.projectId ? new Types.ObjectId(dto.projectId) : undefined,
      managerId: dto.managerId ? new Types.ObjectId(dto.managerId) : undefined,
      createdBy: new Types.ObjectId(actor.id),
    });
    return serialize(warehouse.toObject());
  }

  async update(id: string, dto: UpdateWarehouseDto, actor: AuthenticatedUser) {
    const current = await this.warehouseModel.findOne({ _id: id, deletedAt: null });
    if (!current) throw BusinessException.notFound('Entrepôt');
    if (dto.projectId) await this.projects.assertProjectAccess(actor, dto.projectId);

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    if (dto.projectId !== undefined) {
      update.projectId = dto.projectId ? new Types.ObjectId(dto.projectId) : null;
    }
    if (dto.managerId !== undefined) {
      update.managerId = dto.managerId ? new Types.ObjectId(dto.managerId) : null;
    }
    const warehouse = await this.warehouseModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!warehouse) throw BusinessException.notFound('Entrepôt');
    return serialize(warehouse.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const stock = await this.inventoryModel.countDocuments({
      warehouseId: new Types.ObjectId(id),
      quantityOnHand: { $gt: 0 },
    });
    if (stock > 0) {
      throw BusinessException.business(
        "Impossible de supprimer un entrepôt contenant du stock. Transférez ou ajustez le stock d'abord.",
      );
    }
    const result = await this.warehouseModel.updateOne(
      { _id: id, deletedAt: null },
      {
        $set: {
          deletedAt: new Date(),
          status: 'inactive',
          updatedBy: new Types.ObjectId(actor.id),
        },
      },
    );
    if (result.matchedCount === 0) throw BusinessException.notFound('Entrepôt');
    return { id, deleted: true };
  }

  /** Adds the live utilisation computed from inventory (never trusts a stale counter). */
  private async withUsage<T extends Record<string, unknown>>(warehouses: T[]): Promise<T[]> {
    if (warehouses.length === 0) return [];
    const ids = warehouses
      .map((warehouse) => warehouse.id)
      .filter((value): value is string => typeof value === 'string' && Types.ObjectId.isValid(value))
      .map((value) => new Types.ObjectId(value));
    if (ids.length === 0) return warehouses;
    const usage = await this.inventoryModel.aggregate<{ _id: Types.ObjectId; usage: number }>([
      { $match: { warehouseId: { $in: ids } } },
      { $group: { _id: '$warehouseId', usage: { $sum: '$quantityOnHand' } } },
    ]);
    const byWarehouse = new Map(usage.map((row) => [row._id.toString(), row.usage]));
    return warehouses.map((warehouse) => {
      const usage = byWarehouse.get(String(warehouse.id)) ?? 0;
      return { ...warehouse, currentUsage: usage };
    });
  }
}
