import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { nextReference } from '../../common/utils/reference.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type {
  CreateMaterialDto,
  ListMaterialsQueryDto,
  UpdateMaterialDto,
} from './dto/materials.dto.js';
import { INVENTORY_MODEL, type Inventory } from '../inventory/schemas/inventory.schema.js';
import {
  STOCK_MOVEMENT_MODEL,
  type StockMovement,
} from '../stock-movements/schemas/stock-movement.schema.js';
import { MATERIAL_MODEL, type Material } from './schemas/material.schema.js';

@Injectable()
export class MaterialsService {
  constructor(
    @InjectModel(MATERIAL_MODEL) private readonly materialModel: Model<Material>,
    @InjectModel(INVENTORY_MODEL) private readonly inventoryModel: Model<Inventory>,
    @InjectModel(STOCK_MOVEMENT_MODEL) private readonly movementModel: Model<StockMovement>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async list(query: ListMaterialsQueryDto) {
    const filter: QueryFilter<Material> = { deletedAt: null };
    if (query.category) filter.category = query.category;
    if (query.warehouseId) filter.warehouseId = new Types.ObjectId(query.warehouseId);
    if (query.supplierId) filter.supplierId = new Types.ObjectId(query.supplierId);
    if (query.lowStock === 'true') {
      filter.$expr = {
        $and: [
          { $gt: ['$minimumStock', 0] },
          { $lte: ['$currentStock', { $multiply: ['$minimumStock', 1.2] }] },
        ],
      };
    }
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: regex }, { code: regex }, { description: regex }];
    }
    const page = await paginate(this.materialModel, filter, query, {
      sort: { name: 1 },
      allowedSortFields: ['name', 'code', 'currentStock', 'unitPrice', 'createdAt', 'category'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findAll() {
    const docs = await this.materialModel.find({ deletedAt: null }).sort({ name: 1 }).lean();
    return docs.map((doc) => serialize(doc));
  }

  async lowStock() {
    const docs = await this.materialModel
      .find({
        deletedAt: null,
        $expr: {
          $and: [
            { $gt: ['$minimumStock', 0] },
            { $lte: ['$currentStock', { $multiply: ['$minimumStock', 1.2] }] },
          ],
        },
      })
      .sort({ currentStock: 1 })
      .limit(100)
      .lean();
    return docs.map((doc) => serialize(doc));
  }

  async findOne(id: string) {
    const material = await this.materialModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!material) throw BusinessException.notFound('Matériau');
    return serialize(material);
  }

  async stats() {
    const [aggregates] = await this.materialModel.aggregate<{
      totalItems: number;
      totalValue: number;
      lowStockCount: number;
      criticalCount: number;
      outOfStockCount: number;
    }>([
      { $match: { deletedAt: null } },
      {
        $group: {
          _id: null,
          totalItems: { $sum: 1 },
          totalValue: { $sum: { $multiply: ['$currentStock', '$unitPrice'] } },
          lowStockCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: ['$currentStock', 0] },
                    { $gt: ['$minimumStock', 0] },
                    { $lte: ['$currentStock', { $multiply: ['$minimumStock', 1.2] }] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          criticalCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: ['$minimumStock', 0] },
                    { $lte: ['$currentStock', '$minimumStock'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          outOfStockCount: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$currentStock', 0] }, { $gt: ['$minimumStock', 0] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);
    return (
      aggregates ?? {
        totalItems: 0,
        totalValue: 0,
        lowStockCount: 0,
        criticalCount: 0,
        outOfStockCount: 0,
      }
    );
  }

  async create(dto: CreateMaterialDto, actor: AuthenticatedUser) {
    const code = dto.code?.trim().toUpperCase() || (await nextReference(this.connection, 'material', 'MAT'));
    const existing = await this.materialModel.findOne({ code });
    if (existing) throw BusinessException.conflict('Un matériau avec ce code existe déjà.');

    const initialStock = dto.currentStock ?? 0;
    if (initialStock > 0 && !dto.warehouseId) {
      throw BusinessException.business(
        "Un entrepôt est requis pour enregistrer le stock initial d'un matériau.",
      );
    }

    const material = await this.materialModel.create({
      code,
      name: dto.name.trim(),
      description: dto.description ?? '',
      category: dto.category ?? 'concrete',
      unit: dto.unit ?? 'unit',
      unitPrice: dto.unitPrice ?? 0,
      currentStock: initialStock,
      reservedStock: 0,
      minimumStock: dto.minimumStock ?? 0,
      maximumStock: dto.maximumStock ?? 0,
      supplierId: dto.supplierId ? new Types.ObjectId(dto.supplierId) : undefined,
      warehouseId: dto.warehouseId ? new Types.ObjectId(dto.warehouseId) : undefined,
      specifications: dto.specifications,
      expirationDate: dto.expirationDate ? new Date(dto.expirationDate) : undefined,
      createdBy: new Types.ObjectId(actor.id),
    });

    if (dto.warehouseId) {
      await this.inventoryModel.updateOne(
        {
          materialId: material._id,
          warehouseId: new Types.ObjectId(dto.warehouseId),
        },
        {
          $setOnInsert: {
            quantityOnHand: initialStock,
            quantityReserved: 0,
            minimumStock: dto.minimumStock ?? 0,
            maximumStock: dto.maximumStock ?? 0,
            lastMovementAt: initialStock > 0 ? new Date() : undefined,
          },
        },
        { upsert: true },
      );
    }

    if (initialStock > 0 && dto.warehouseId) {
      await this.movementModel.create({
        materialId: material._id,
        warehouseId: new Types.ObjectId(dto.warehouseId),
        movementType: 'ADJUSTMENT',
        quantity: initialStock,
        previousStock: 0,
        newStock: initialStock,
        userId: new Types.ObjectId(actor.id),
        reason: 'Stock initial à la création du matériau',
        reference: code,
      });
    }

    return serialize(material.toObject());
  }

  async update(id: string, dto: UpdateMaterialDto, actor: AuthenticatedUser) {
    const current = await this.materialModel.findOne({ _id: id, deletedAt: null });
    if (!current) throw BusinessException.notFound('Matériau');

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    // Stock is only mutable through audited stock movements.
    delete update.currentStock;
    delete update.reservedStock;

    if (dto.code) {
      const code = dto.code.trim().toUpperCase();
      if (code !== current.code) {
        const clash = await this.materialModel.findOne({ code, deletedAt: null, _id: { $ne: id } });
        if (clash) throw BusinessException.conflict('Un matériau avec ce code existe déjà.');
      }
      update.code = code;
    }
    if (dto.name) update.name = dto.name.trim();
    if (dto.supplierId !== undefined) {
      update.supplierId = dto.supplierId ? new Types.ObjectId(dto.supplierId) : null;
    }
    if (dto.warehouseId !== undefined) {
      if (current.currentStock > 0 && dto.warehouseId !== current.warehouseId?.toString()) {
        throw BusinessException.business(
          "Impossible de changer l'entrepôt principal d'un matériau qui possède du stock.",
        );
      }
      update.warehouseId = dto.warehouseId ? new Types.ObjectId(dto.warehouseId) : null;
    }
    if (dto.expirationDate !== undefined) {
      update.expirationDate = dto.expirationDate ? new Date(dto.expirationDate) : null;
    }

    const material = await this.materialModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!material) throw BusinessException.notFound('Matériau');

    const stockUpdate: Record<string, unknown> = {};
    if (dto.minimumStock !== undefined) stockUpdate.minimumStock = dto.minimumStock;
    if (dto.maximumStock !== undefined) stockUpdate.maximumStock = dto.maximumStock;
    if (Object.keys(stockUpdate).length > 0) {
      await this.inventoryModel.updateMany({ materialId: material._id }, { $set: stockUpdate });
    }
    return serialize(material.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const material = await this.materialModel.findOne({ _id: id, deletedAt: null });
    if (!material) throw BusinessException.notFound('Matériau');
    if (material.currentStock > 0 || material.reservedStock > 0) {
      throw BusinessException.business(
        'Impossible de supprimer un matériau qui possède encore du stock ou des réservations.',
      );
    }
    await this.materialModel.updateOne(
      { _id: id },
      {
        $set: {
          deletedAt: new Date(),
          updatedBy: new Types.ObjectId(actor.id),
        },
      },
    );
    return { id, deleted: true };
  }
}
