import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { Permission } from '../../common/constants/permissions.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { ProjectsService } from '../projects/projects.service.js';
import { INVENTORY_MODEL, type Inventory } from '../inventory/schemas/inventory.schema.js';
import { MATERIAL_MODEL, type Material } from '../materials/schemas/material.schema.js';
import { WAREHOUSE_MODEL, type Warehouse } from '../warehouses/schemas/warehouse.schema.js';
import type {
  CreateStockMovementDto,
  ListStockMovementsQueryDto,
} from './dto/stock-movements.dto.js';
import {
  STOCK_MOVEMENT_MODEL,
  type StockMovement,
} from './schemas/stock-movement.schema.js';

@Injectable()
export class StockMovementsService {
  constructor(
    @InjectModel(STOCK_MOVEMENT_MODEL) private readonly movementModel: Model<StockMovement>,
    @InjectModel(MATERIAL_MODEL) private readonly materialModel: Model<Material>,
    @InjectModel(INVENTORY_MODEL) private readonly inventoryModel: Model<Inventory>,
    @InjectModel(WAREHOUSE_MODEL) private readonly warehouseModel: Model<Warehouse>,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListStockMovementsQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<StockMovement> = {};
    if (query.materialId) filter.materialId = new Types.ObjectId(query.materialId);
    if (query.warehouseId) filter.warehouseId = new Types.ObjectId(query.warehouseId);
    if (query.projectId) filter.projectId = new Types.ObjectId(query.projectId);
    if (query.movementType) filter.movementType = query.movementType;
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    if (query.search) {
      filter.reason = new RegExp(escapeRegex(query.search), 'i');
    }
    const page = await paginate(this.movementModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'quantity', 'movementType'],
      transform: (doc) => this.toApi(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findOne(id: string) {
    const movement = await this.movementModel.findById(id).lean();
    if (!movement) throw BusinessException.notFound('Mouvement de stock');
    return this.toApi(movement);
  }

  async stats(user: AuthenticatedUser) {
    const accessible = await this.projects.accessibleProjectIds(user);
    const match: QueryFilter<StockMovement> = {};
    if (accessible) match.projectId = { $in: accessible };
    const rows = await this.movementModel.aggregate<{ _id: string; count: number; quantity: number }>([
      { $match: match },
      { $group: { _id: '$movementType', count: { $sum: 1 }, quantity: { $sum: '$quantity' } } },
      { $sort: { _id: 1 } },
    ]);
    const byType = Object.fromEntries(
      rows.map((row) => [this.normalizeType(row._id), { count: row.count, quantity: row.quantity }]),
    );
    return { total: rows.reduce((sum, row) => sum + row.count, 0), byType };
  }

  async record(dto: CreateStockMovementDto, actor: AuthenticatedUser) {
    if (dto.idempotencyKey) {
      const existing = await this.movementModel.findOne({ idempotencyKey: dto.idempotencyKey }).lean();
      if (existing) return this.toApi(existing);
    }

    const type = this.normalizeType(dto.movementType);
    this.assertPermission(actor, type);
    const quantity = this.validatedQuantity(type, dto.quantity);

    const material = await this.materialModel.findOne({ _id: dto.materialId, deletedAt: null });
    if (!material) throw BusinessException.notFound('Matériau');
    const warehouse = await this.warehouseModel.findOne({ _id: dto.warehouseId, deletedAt: null }).lean();
    if (!warehouse) throw BusinessException.notFound('Entrepôt');

    let previousStock = material.currentStock;
    let newStock = material.currentStock;
    let destinationWarehouseId: Types.ObjectId | undefined;

    switch (type) {
      case 'IN':
      case 'RETURN': {
        const result = await this.credit(material, dto.warehouseId, quantity);
        previousStock = result.previousStock;
        newStock = result.newStock;
        break;
      }
      case 'OUT':
      case 'DAMAGE': {
        const result = await this.debit(material, dto.warehouseId, quantity);
        previousStock = result.previousStock;
        newStock = result.newStock;
        break;
      }
      case 'RESERVE': {
        const result = await this.reserve(material, dto.warehouseId, quantity);
        previousStock = result.previousStock;
        newStock = result.newStock;
        break;
      }
      case 'RELEASE': {
        const result = await this.release(material, dto.warehouseId, quantity);
        previousStock = result.previousStock;
        newStock = result.newStock;
        break;
      }
      case 'ADJUSTMENT': {
        const result =
          quantity > 0
            ? await this.credit(material, dto.warehouseId, quantity)
            : await this.debit(material, dto.warehouseId, Math.abs(quantity));
        previousStock = result.previousStock;
        newStock = result.newStock;
        break;
      }
      case 'TRANSFER': {
        if (!dto.destinationWarehouseId) {
          throw BusinessException.business("L'entrepôt de destination est requis pour un transfert.");
        }
        if (dto.destinationWarehouseId === dto.warehouseId) {
          throw BusinessException.business(
            "L'entrepôt de destination doit être différent de l'entrepôt source.",
          );
        }
        destinationWarehouseId = new Types.ObjectId(dto.destinationWarehouseId);
        const destination = await this.warehouseModel
          .findOne({ _id: destinationWarehouseId, deletedAt: null })
          .lean();
        if (!destination) throw BusinessException.notFound('Entrepôt de destination');

        const debit = await this.debit(material, dto.warehouseId, quantity);
        previousStock = debit.previousStock;
        newStock = debit.newStock;
        try {
          await this.credit(material, dto.destinationWarehouseId, quantity);
        } catch (error) {
          await this.rollbackDebit(material._id, dto.warehouseId, quantity);
          throw error;
        }
        break;
      }
      default:
        throw BusinessException.business('Type de mouvement de stock non supporté.');
    }

    let movement;
    try {
      movement = await this.movementModel.create({
        materialId: material._id,
        warehouseId: new Types.ObjectId(dto.warehouseId),
        movementType: type,
        quantity,
        previousStock,
        newStock,
        destinationWarehouseId,
        projectId: dto.projectId ? new Types.ObjectId(dto.projectId) : undefined,
        taskId: dto.taskId ? new Types.ObjectId(dto.taskId) : undefined,
        materialRequestId: dto.materialRequestId
          ? new Types.ObjectId(dto.materialRequestId)
          : undefined,
        purchaseOrderId: dto.purchaseOrderId
          ? new Types.ObjectId(dto.purchaseOrderId)
          : undefined,
        deliveryId: dto.deliveryId ? new Types.ObjectId(dto.deliveryId) : undefined,
        userId: new Types.ObjectId(actor.id),
        reason: dto.reason.trim(),
        reference: dto.reference,
        idempotencyKey: dto.idempotencyKey,
      });
    } catch (error) {
      // Idempotency unique index race: return the movement created by the winner.
      if (dto.idempotencyKey && this.isDuplicateKey(error)) {
        const existing = await this.movementModel.findOne({ idempotencyKey: dto.idempotencyKey }).lean();
        if (existing) return this.toApi(existing);
      }
      throw error;
    }
    return this.toApi(movement.toObject());
  }

  private async credit(
    material: Material & { _id: Types.ObjectId },
    warehouseId: string,
    quantity: number,
  ): Promise<{ previousStock: number; newStock: number }> {
    const before = await this.materialModel.findOneAndUpdate(
      { _id: material._id, deletedAt: null },
      { $inc: { currentStock: quantity } },
      { returnDocument: 'before' },
    );
    if (!before) throw BusinessException.notFound('Matériau');

    try {
      await this.inventoryModel.updateOne(
        { materialId: material._id, warehouseId: new Types.ObjectId(warehouseId) },
        {
          $inc: { quantityOnHand: quantity },
          $set: { lastMovementAt: new Date() },
          $setOnInsert: {
            quantityReserved: 0,
            minimumStock: material.minimumStock,
            maximumStock: material.maximumStock,
          },
        },
        { upsert: true },
      );
    } catch (error) {
      await this.materialModel.updateOne(
        { _id: material._id },
        { $inc: { currentStock: -quantity } },
      );
      throw error;
    }

    return { previousStock: before.currentStock, newStock: before.currentStock + quantity };
  }

  private async debit(
    material: Material & { _id: Types.ObjectId },
    warehouseId: string,
    quantity: number,
  ): Promise<{ previousStock: number; newStock: number }> {
    const before = await this.materialModel.findOneAndUpdate(
      { _id: material._id, deletedAt: null, currentStock: { $gte: quantity } },
      { $inc: { currentStock: -quantity } },
      { returnDocument: 'before' },
    );
    if (!before) throw this.insufficientStock();

    const inventory = await this.inventoryModel.findOneAndUpdate(
      {
        materialId: material._id,
        warehouseId: new Types.ObjectId(warehouseId),
        quantityOnHand: { $gte: quantity },
      },
      { $inc: { quantityOnHand: -quantity }, $set: { lastMovementAt: new Date() } },
      { returnDocument: 'before' },
    );
    if (!inventory) {
      await this.materialModel.updateOne(
        { _id: material._id },
        { $inc: { currentStock: quantity } },
      );
      throw this.insufficientStock();
    }

    const release = Math.min(inventory.quantityReserved, before.reservedStock, quantity);
    if (release > 0) {
      await this.consumeReservation(material._id, warehouseId, release);
    }

    return { previousStock: before.currentStock, newStock: before.currentStock - quantity };
  }

  private async reserve(
    material: Material & { _id: Types.ObjectId },
    warehouseId: string,
    quantity: number,
  ): Promise<{ previousStock: number; newStock: number }> {
    const before = await this.materialModel.findOneAndUpdate(
      {
        _id: material._id,
        deletedAt: null,
        $expr: {
          $gte: [{ $subtract: ['$currentStock', '$reservedStock'] }, quantity],
        },
      },
      { $inc: { reservedStock: quantity } },
      { returnDocument: 'before' },
    );
    if (!before) {
      throw BusinessException.business('Stock disponible insuffisant pour cette réservation.', {
        code: 'INSUFFICIENT_STOCK',
      });
    }

    const inventory = await this.inventoryModel.findOneAndUpdate(
      {
        materialId: material._id,
        warehouseId: new Types.ObjectId(warehouseId),
        $expr: { $gte: [{ $subtract: ['$quantityOnHand', '$quantityReserved'] }, quantity] },
      },
      { $inc: { quantityReserved: quantity }, $set: { lastMovementAt: new Date() } },
    );
    if (!inventory) {
      await this.materialModel.updateOne(
        { _id: material._id },
        { $inc: { reservedStock: -quantity } },
      );
      throw BusinessException.business('Stock disponible insuffisant pour cette réservation.', {
        code: 'INSUFFICIENT_STOCK',
      });
    }

    return { previousStock: before.currentStock, newStock: before.currentStock };
  }

  private async release(
    material: Material & { _id: Types.ObjectId },
    warehouseId: string,
    quantity: number,
  ): Promise<{ previousStock: number; newStock: number }> {
    const before = await this.materialModel.findOneAndUpdate(
      { _id: material._id, deletedAt: null, reservedStock: { $gte: quantity } },
      { $inc: { reservedStock: -quantity } },
      { returnDocument: 'before' },
    );
    if (!before) {
      throw BusinessException.business('La quantité à libérer dépasse le stock réservé.');
    }

    const inventory = await this.inventoryModel.findOneAndUpdate(
      {
        materialId: material._id,
        warehouseId: new Types.ObjectId(warehouseId),
        quantityReserved: { $gte: quantity },
      },
      { $inc: { quantityReserved: -quantity }, $set: { lastMovementAt: new Date() } },
    );
    if (!inventory) {
      await this.materialModel.updateOne(
        { _id: material._id },
        { $inc: { reservedStock: quantity } },
      );
      throw BusinessException.business('La quantité à libérer dépasse le stock réservé.');
    }

    return { previousStock: before.currentStock, newStock: before.currentStock };
  }

  private async consumeReservation(
    materialId: Types.ObjectId,
    warehouseId: string,
    quantity: number,
  ): Promise<void> {
    await this.materialModel.updateOne(
      { _id: materialId, reservedStock: { $gte: quantity } },
      { $inc: { reservedStock: -quantity } },
    );
    await this.inventoryModel.updateOne(
      {
        materialId,
        warehouseId: new Types.ObjectId(warehouseId),
        quantityReserved: { $gte: quantity },
      },
      { $inc: { quantityReserved: -quantity } },
    );
  }

  private async rollbackDebit(
    materialId: Types.ObjectId,
    warehouseId: string,
    quantity: number,
  ): Promise<void> {
    await this.materialModel.updateOne({ _id: materialId }, { $inc: { currentStock: quantity } });
    await this.inventoryModel.updateOne(
      { materialId, warehouseId: new Types.ObjectId(warehouseId) },
      { $inc: { quantityOnHand: quantity } },
    );
  }

  private validatedQuantity(type: string, raw: number): number {
    if (!Number.isFinite(raw)) throw BusinessException.business('Quantité invalide.');
    if (type === 'ADJUSTMENT') {
      if (raw === 0) throw BusinessException.business("La quantité d'ajustement ne peut pas être nulle.");
      return raw;
    }
    if (raw <= 0) throw BusinessException.business('La quantité doit être strictement positive.');
    return raw;
  }

  private normalizeType(type: string): StockMovement['movementType'] {
    if (type === 'RELEASE_RESERVATION') return 'RELEASE';
    if (type === 'CONSUMPTION') return 'OUT';
    return type as StockMovement['movementType'];
  }

  private assertPermission(actor: AuthenticatedUser, type: string): void {
    const required: Record<string, Permission[]> = {
      IN: ['materials.receive', 'inventory.adjust', 'deliveries.receive'],
      RETURN: ['materials.receive', 'inventory.adjust', 'deliveries.receive'],
      ADJUSTMENT: ['inventory.adjust'],
      OUT: ['materials.update', 'inventory.adjust'],
      DAMAGE: ['materials.update', 'inventory.adjust'],
      RESERVE: ['materials.transfer', 'inventory.adjust'],
      RELEASE: ['materials.transfer', 'inventory.adjust'],
      TRANSFER: ['materials.transfer', 'inventory.adjust'],
    };
    const allowed = required[type] ?? ['inventory.adjust'];
    const granted = actor.permissions ?? [];
    if (actor.role === 'SUPER_ADMIN') return;
    if (!allowed.some((permission) => granted.includes(permission))) {
      throw BusinessException.forbidden("Vous n'êtes pas autorisé à effectuer ce mouvement de stock.");
    }
  }

  private insufficientStock(): BusinessException {
    return new BusinessException('INSUFFICIENT_STOCK', 'Stock insuffisant pour cette opération.', 409);
  }

  private isDuplicateKey(error: unknown): boolean {
    return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
  }

  private toApi(doc: unknown): Record<string, unknown> {
    const view = serialize(doc);
    if (view.movementType === 'RELEASE_RESERVATION') view.movementType = 'RELEASE';
    if (view.movementType === 'CONSUMPTION') view.movementType = 'OUT';
    return view;
  }
}
