import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { DeliveryStatus } from '../../common/constants/enums.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { nextReference } from '../../common/utils/reference.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { ProjectsService } from '../projects/projects.service.js';
import { StockMovementsService } from '../stock-movements/stock-movements.service.js';
import { WAREHOUSE_MODEL, type Warehouse } from '../warehouses/schemas/warehouse.schema.js';
import type {
  CreateDeliveryDto,
  ListDeliveriesQueryDto,
  ReceiveDeliveryDto,
  TransitionDeliveryDto,
} from './dto/deliveries.dto.js';
import { DELIVERY_MODEL, type Delivery, type DeliveryItem } from './schemas/delivery.schema.js';
import {
  PURCHASE_ORDER_MODEL,
  type PurchaseOrder,
} from '../purchase-orders/schemas/purchase-order.schema.js';

export const DELIVERY_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  SCHEDULED: ['IN_TRANSIT', 'REJECTED'],
  IN_TRANSIT: ['INSPECTION_PENDING', 'REJECTED'],
  INSPECTION_PENDING: ['REJECTED'],
  PARTIALLY_DELIVERED: [],
  DELIVERED: [],
  REJECTED: [],
};

@Injectable()
export class DeliveriesService {
  constructor(
    @InjectModel(DELIVERY_MODEL) private readonly deliveryModel: Model<Delivery>,
    @InjectModel(PURCHASE_ORDER_MODEL) private readonly orderModel: Model<PurchaseOrder>,
    @InjectModel(WAREHOUSE_MODEL) private readonly warehouseModel: Model<Warehouse>,
    @InjectConnection() private readonly connection: Connection,
    private readonly movements: StockMovementsService,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListDeliveriesQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<Delivery> = { deletedAt: null };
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
    if (query.purchaseOrderId) filter.purchaseOrderId = new Types.ObjectId(query.purchaseOrderId);
    if (query.supplierId) filter.supplierId = new Types.ObjectId(query.supplierId);
    if (query.warehouseId) filter.warehouseId = new Types.ObjectId(query.warehouseId);
    if (query.search) {
      filter.reference = new RegExp(escapeRegex(query.search), 'i');
    }
    const page = await paginate(this.deliveryModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'deliveryDate', 'status', 'reference'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const delivery = await this.deliveryModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!delivery) throw BusinessException.notFound('Livraison');
    if (delivery.projectId) {
      await this.projects.assertProjectAccess(user, delivery.projectId.toString());
    }
    return serialize(delivery);
  }

  async stats(user: AuthenticatedUser) {
    const filter: QueryFilter<Delivery> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    const rows = await this.deliveryModel.aggregate<{ _id: string; count: number }>([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    return {
      total: rows.reduce((sum, row) => sum + row.count, 0),
      byStatus: Object.fromEntries(rows.map((row) => [row._id, row.count])),
    };
  }

  async create(dto: CreateDeliveryDto, actor: AuthenticatedUser) {
    const order = await this.orderModel.findOne({ _id: dto.purchaseOrderId, deletedAt: null });
    if (!order) throw BusinessException.notFound('Bon de commande');
    if (['DRAFT', 'PENDING_APPROVAL', 'CANCELLED', 'CLOSED', 'REJECTED', 'DELIVERED'].includes(order.status)) {
      throw BusinessException.business(
        `Impossible de créer une livraison pour un bon de commande au statut ${order.status}.`,
      );
    }
    if (order.projectId) {
      await this.projects.assertProjectAccess(actor, order.projectId.toString());
    }
    const warehouse = await this.warehouseModel.findOne({ _id: dto.warehouseId, deletedAt: null });
    if (!warehouse) throw BusinessException.notFound('Entrepôt');

    const ids = dto.items.map((item) => item.materialId);
    if (new Set(ids).size !== ids.length) {
      throw BusinessException.business('Un matériau ne peut apparaître qu’une seule fois.');
    }
    const orderItems = new Map(order.items.map((item) => [item.materialId.toString(), item]));
    const items: DeliveryItem[] = dto.items.map((item) => {
      const orderItem = orderItems.get(item.materialId);
      if (!orderItem) {
        throw BusinessException.business('Un matériau livré ne fait pas partie du bon de commande.');
      }
      const remaining = Math.max(0, orderItem.quantity - orderItem.deliveredQuantity);
      if (remaining <= 0) {
        throw BusinessException.business('Cet article est déjà entièrement livré.');
      }
      if (item.deliveredQuantity > remaining) {
        throw BusinessException.business(
          `La quantité livrée dépasse le reste à livrer (${remaining}).`,
        );
      }
      return {
        materialId: orderItem.materialId,
        orderedQuantity: remaining,
        deliveredQuantity: item.deliveredQuantity,
        acceptedQuantity: 0,
        rejectedQuantity: 0,
        damagedQuantity: 0,
      };
    });

    const reference = await nextReference(this.connection, 'delivery', 'DL');
    const now = new Date();
    const delivery = await this.deliveryModel.create({
      reference,
      purchaseOrderId: order._id,
      supplierId: order.supplierId,
      warehouseId: new Types.ObjectId(dto.warehouseId),
      projectId: order.projectId,
      status: 'SCHEDULED',
      items,
      deliveryDate: new Date(dto.deliveryDate),
      notes: dto.notes,
      receiptInProgress: false,
      statusHistory: [
        { status: 'SCHEDULED', changedById: new Types.ObjectId(actor.id), changedAt: now },
      ],
      createdBy: new Types.ObjectId(actor.id),
    });
    return serialize(delivery.toObject());
  }

  async transition(id: string, dto: TransitionDeliveryDto, actor: AuthenticatedUser) {
    const delivery = await this.deliveryModel.findOne({ _id: id, deletedAt: null });
    if (!delivery) throw BusinessException.notFound('Livraison');
    if (delivery.projectId) {
      await this.projects.assertProjectAccess(actor, delivery.projectId.toString());
    }
    const allowed = DELIVERY_TRANSITIONS[delivery.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw BusinessException.invalidTransition(delivery.status, dto.status);
    }
    if (dto.status === 'DELIVERED' || dto.status === 'PARTIALLY_DELIVERED') {
      throw BusinessException.business(
        'La réception officielle doit être enregistrée via l’endpoint /receive.',
      );
    }
    const updated = await this.deliveryModel.findByIdAndUpdate(
      id,
      {
        $set: { status: dto.status, updatedBy: new Types.ObjectId(actor.id) },
        $push: {
          statusHistory: {
            status: dto.status,
            changedById: new Types.ObjectId(actor.id),
            changedAt: new Date(),
            note: dto.note,
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    );
    return serialize(updated!.toObject());
  }

  async receive(id: string, dto: ReceiveDeliveryDto, actor: AuthenticatedUser) {
    const claimed = await this.deliveryModel.findOneAndUpdate(
      {
        _id: id,
        deletedAt: null,
        status: 'INSPECTION_PENDING',
        receiptInProgress: { $ne: true },
      },
      { $set: { receiptInProgress: true } },
      { returnDocument: 'after' },
    );
    if (!claimed) {
      const existing = await this.deliveryModel.findOne({ _id: id, deletedAt: null }).lean();
      if (!existing) throw BusinessException.notFound('Livraison');
      if (existing.receiptInProgress) {
        throw BusinessException.conflict('Une réception est déjà en cours pour cette livraison.');
      }
      if (['DELIVERED', 'PARTIALLY_DELIVERED'].includes(existing.status)) {
        throw BusinessException.conflict('Cette livraison a déjà été réceptionnée.');
      }
      throw BusinessException.business(
        'La livraison doit être au statut INSPECTION_PENDING avant réception.',
      );
    }

    try {
      const delivery = claimed;
      if (delivery.projectId) {
        await this.projects.assertProjectAccess(actor, delivery.projectId.toString());
      }
      const order = await this.orderModel.findOne({
        _id: delivery.purchaseOrderId,
        deletedAt: null,
      });
      if (!order) throw BusinessException.notFound('Bon de commande');
      if (['DRAFT', 'PENDING_APPROVAL', 'CANCELLED', 'CLOSED', 'REJECTED'].includes(order.status)) {
        throw BusinessException.business(
          `Réception impossible : le bon de commande est au statut ${order.status}.`,
        );
      }
      if (order.status === 'DELIVERED') {
        throw BusinessException.business('Le bon de commande est déjà entièrement livré.');
      }

      const ids = dto.items.map((item) => item.materialId);
      if (new Set(ids).size !== ids.length) {
        throw BusinessException.business('Un matériau ne peut apparaître qu’une seule fois.');
      }
      const deliveryItems = new Map(delivery.items.map((item) => [item.materialId.toString(), item]));
      const orderItems = new Map(order.items.map((item) => [item.materialId.toString(), item]));

      const normalized = dto.items.map((item) => {
        const deliveryItem = deliveryItems.get(item.materialId);
        if (!deliveryItem) {
          throw BusinessException.business(
            'Un matériau réceptionné ne fait pas partie de cette livraison.',
          );
        }
        const rejected = item.rejectedQuantity ?? 0;
        const damaged = item.damagedQuantity ?? 0;
        const total = item.acceptedQuantity + rejected + damaged;
        if (total > deliveryItem.deliveredQuantity) {
          throw BusinessException.business(
            'Les quantités acceptées, rejetées et endommagées dépassent la quantité livrée.',
          );
        }
        const orderItem = orderItems.get(item.materialId)!;
        if (orderItem.deliveredQuantity + item.acceptedQuantity > orderItem.quantity) {
          throw BusinessException.business('La réception dépasserait la quantité commandée.');
        }
        return { ...item, rejected, damaged };
      });

      // Claim the ordered quantities atomically before touching stock.
      const claimedQuantities: { materialId: string; accepted: number }[] = [];
      try {
        for (const item of normalized) {
          if (item.acceptedQuantity <= 0) continue;
          const orderItem = orderItems.get(item.materialId)!;
          const result = await this.orderModel.updateOne(
            {
              _id: order._id,
              items: {
                $elemMatch: {
                  materialId: orderItem.materialId,
                  deliveredQuantity: { $lte: orderItem.quantity - item.acceptedQuantity },
                },
              },
            },
            { $inc: { 'items.$.deliveredQuantity': item.acceptedQuantity } },
          );
          if (result.modifiedCount === 0) {
            throw BusinessException.business(
              'La réception dépasserait la quantité commandée (réception concurrente détectée).',
            );
          }
          claimedQuantities.push({
            materialId: item.materialId,
            accepted: item.acceptedQuantity,
          });
        }
      } catch (error) {
        await this.rollbackOrderQuantities(order._id, claimedQuantities);
        throw error;
      }

      try {
        for (const item of claimedQuantities) {
          await this.movements.record(
            {
              materialId: item.materialId,
              warehouseId: delivery.warehouseId.toString(),
              movementType: 'IN',
              quantity: item.accepted,
              purchaseOrderId: order._id.toString(),
              deliveryId: delivery._id.toString(),
              projectId: delivery.projectId?.toString(),
              reason: `Réception de la livraison ${delivery.reference}`,
              reference: delivery.reference,
              idempotencyKey: dto.idempotencyKey
                ? `${dto.idempotencyKey}:${item.materialId}`
                : `delivery:${delivery._id.toString()}:${item.materialId}`,
            },
            actor,
          );
        }
      } catch (error) {
        await this.rollbackOrderQuantities(order._id, claimedQuantities);
        throw error;
      }

      const refreshed = await this.orderModel.findById(order._id);
      if (!refreshed) throw BusinessException.notFound('Bon de commande');
      const fullyDelivered = refreshed.items.every(
        (item) => item.deliveredQuantity >= item.quantity,
      );
      const orderStatus = fullyDelivered ? 'DELIVERED' : 'PARTIALLY_DELIVERED';
      if (refreshed.status !== orderStatus) {
        await this.orderModel.updateOne(
          { _id: refreshed._id },
          {
            $set: {
              status: orderStatus,
              ...(fullyDelivered ? { actualDeliveryDate: new Date() } : {}),
            },
            $push: {
              statusHistory: {
                status: orderStatus,
                changedById: new Types.ObjectId(actor.id),
                changedAt: new Date(),
                note: `Réception ${delivery.reference}`,
              },
            },
          },
        );
      }

      const receivedMap = new Map(
        normalized.map((item) => [item.materialId, item]),
      );
      const updatedItems = delivery.items.map((item) => {
        const received = receivedMap.get(item.materialId.toString());
        if (!received) return item;
        return {
          materialId: item.materialId,
          orderedQuantity: item.orderedQuantity,
          deliveredQuantity: item.deliveredQuantity,
          acceptedQuantity: received.acceptedQuantity,
          rejectedQuantity: received.rejected,
          damagedQuantity: received.damaged,
        };
      });
      const deliveryStatus: DeliveryStatus = fullyDelivered ? 'DELIVERED' : 'PARTIALLY_DELIVERED';

      const updated = await this.deliveryModel.findByIdAndUpdate(
        delivery._id,
        {
          $set: {
            items: updatedItems,
            status: deliveryStatus,
            receivedById: new Types.ObjectId(actor.id),
            inspectedById: new Types.ObjectId(actor.id),
            receiptInProgress: false,
            updatedBy: new Types.ObjectId(actor.id),
            ...(dto.notes ? { notes: dto.notes } : {}),
          },
          $push: {
            statusHistory: {
              status: deliveryStatus,
              changedById: new Types.ObjectId(actor.id),
              changedAt: new Date(),
              note: dto.notes,
            },
          },
        },
        { returnDocument: 'after', runValidators: true },
      );

      return serialize(updated!.toObject());
    } catch (error) {
      await this.deliveryModel.updateOne(
        { _id: id, status: 'INSPECTION_PENDING' },
        { $set: { receiptInProgress: false } },
      );
      throw error;
    }
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const delivery = await this.deliveryModel.findOne({ _id: id, deletedAt: null });
    if (!delivery) throw BusinessException.notFound('Livraison');
    if (delivery.projectId) {
      await this.projects.assertProjectAccess(actor, delivery.projectId.toString());
    }
    if (!['SCHEDULED', 'REJECTED'].includes(delivery.status)) {
      throw BusinessException.business('Une livraison engagée ne peut pas être supprimée.');
    }
    await this.deliveryModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.id) } },
    );
    return { id, deleted: true };
  }

  private async rollbackOrderQuantities(
    orderId: Types.ObjectId,
    claimed: { materialId: string; accepted: number }[],
  ): Promise<void> {
    for (const item of claimed) {
      await this.orderModel.updateOne(
        { _id: orderId },
        { $inc: { 'items.$[item].deliveredQuantity': -item.accepted } },
        {
          arrayFilters: [{ 'item.materialId': new Types.ObjectId(item.materialId) }],
        },
      );
    }
  }
}
