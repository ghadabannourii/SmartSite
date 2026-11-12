import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { MATERIAL_MODEL, type Material } from '../materials/schemas/material.schema.js';
import type { ListInventoryQueryDto } from './dto/inventory.dto.js';
import { INVENTORY_MODEL, type Inventory } from './schemas/inventory.schema.js';

@Injectable()
export class InventoryService {
  constructor(
    @InjectModel(INVENTORY_MODEL) private readonly inventoryModel: Model<Inventory>,
    @InjectModel(MATERIAL_MODEL) private readonly materialModel: Model<Material>,
  ) {}

  async list(query: ListInventoryQueryDto) {
    const filter: QueryFilter<Inventory> = {};
    if (query.materialId) filter.materialId = new Types.ObjectId(query.materialId);
    if (query.warehouseId) filter.warehouseId = new Types.ObjectId(query.warehouseId);
    if (query.lowStock === 'true') {
      filter.$expr = {
        $and: [
          { $gt: ['$minimumStock', 0] },
          { $lte: ['$quantityOnHand', { $multiply: ['$minimumStock', 1.2] }] },
        ],
      };
    }
    const page = await paginate(this.inventoryModel, filter, query, {
      sort: { updatedAt: -1 },
      allowedSortFields: ['quantityOnHand', 'quantityReserved', 'updatedAt'],
      populate: ['materialId', 'warehouseId'],
      transform: (doc) => this.toApi(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async byMaterial(materialId: string) {
    const rows = await this.inventoryModel
      .find({ materialId: new Types.ObjectId(materialId) })
      .populate('warehouseId')
      .sort({ updatedAt: -1 })
      .lean();
    return rows.map((row) => this.toApi(row));
  }

  async byWarehouse(warehouseId: string) {
    const rows = await this.inventoryModel
      .find({ warehouseId: new Types.ObjectId(warehouseId) })
      .populate('materialId')
      .sort({ updatedAt: -1 })
      .lean();
    return rows.map((row) => this.toApi(row));
  }

  async findOne(id: string) {
    const row = await this.inventoryModel
      .findById(id)
      .populate(['materialId', 'warehouseId'])
      .lean();
    if (!row) throw BusinessException.notFound('Ligne d’inventaire');
    return this.toApi(row);
  }

  async stats() {
    const [rows] = await this.materialModel.aggregate<{
      totalItems: number;
      totalValue: number;
      totalOnHand: number;
      totalReserved: number;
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
          totalOnHand: { $sum: '$currentStock' },
          totalReserved: { $sum: '$reservedStock' },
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
      rows ?? {
        totalItems: 0,
        totalValue: 0,
        totalOnHand: 0,
        totalReserved: 0,
        lowStockCount: 0,
        criticalCount: 0,
        outOfStockCount: 0,
      }
    );
  }

  async lowStock() {
    const rows = await this.inventoryModel
      .find({
        $expr: {
          $and: [
            { $gt: ['$minimumStock', 0] },
            { $lte: ['$quantityOnHand', { $multiply: ['$minimumStock', 1.2] }] },
          ],
        },
      })
      .populate(['materialId', 'warehouseId'])
      .sort({ quantityOnHand: 1 })
      .limit(100)
      .lean();
    return rows.map((row) => this.toApi(row));
  }

  private toApi(doc: unknown): Record<string, unknown> {
    const view = serialize(doc);
    const onHand = typeof view.quantityOnHand === 'number' ? view.quantityOnHand : 0;
    const reserved = typeof view.quantityReserved === 'number' ? view.quantityReserved : 0;
    return {
      ...view,
      quantityAvailable: Math.max(0, onHand - reserved),
    };
  }
}
