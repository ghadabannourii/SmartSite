import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import {
  PURCHASE_ORDER_TRANSITIONS,
  type PurchaseOrderStatus,
} from '../../common/constants/enums.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { nextReference } from '../../common/utils/reference.util.js';
import { round2 } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { MATERIAL_MODEL, type Material } from '../materials/schemas/material.schema.js';
import { MATERIAL_REQUEST_MODEL, type MaterialRequest } from '../material-requests/schemas/material-request.schema.js';
import { ProjectsService } from '../projects/projects.service.js';
import {
  SUPPLIER_MODEL,
  type Supplier,
} from '../suppliers/schemas/supplier.schema.js';
import { DELIVERY_MODEL, type Delivery } from '../deliveries/schemas/delivery.schema.js';
import type {
  CreatePurchaseOrderDto,
  ListPurchaseOrdersQueryDto,
  PurchaseOrderItemDto,
  TransitionPurchaseOrderDto,
  UpdatePurchaseOrderDto,
} from './dto/purchase-orders.dto.js';
import {
  PURCHASE_ORDER_MODEL,
  type PurchaseOrder,
} from './schemas/purchase-order.schema.js';

@Injectable()
export class PurchaseOrdersService {
  constructor(
    @InjectModel(PURCHASE_ORDER_MODEL)
    private readonly orderModel: Model<PurchaseOrder>,
    @InjectModel(MATERIAL_MODEL) private readonly materialModel: Model<Material>,
    @InjectModel(SUPPLIER_MODEL) private readonly supplierModel: Model<Supplier>,
    @InjectModel(MATERIAL_REQUEST_MODEL)
    private readonly requestModel: Model<MaterialRequest>,
    @InjectModel(DELIVERY_MODEL) private readonly deliveryModel: Model<Delivery>,
    @InjectConnection() private readonly connection: Connection,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListPurchaseOrdersQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<PurchaseOrder> = { deletedAt: null };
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
    if (query.supplierId) filter.supplierId = new Types.ObjectId(query.supplierId);
    if (query.materialRequestId) {
      filter.materialRequestId = new Types.ObjectId(query.materialRequestId);
    }
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = new Date(query.from);
      if (query.to) range.$lte = new Date(query.to);
      filter.createdAt = range;
    }
    if (query.search) {
      filter.reference = new RegExp(escapeRegex(query.search), 'i');
    }
    const page = await paginate(this.orderModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'expectedDeliveryDate', 'totalAmount', 'status', 'reference'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const order = await this.orderModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!order) throw BusinessException.notFound('Bon de commande');
    if (order.projectId) await this.projects.assertProjectAccess(user, order.projectId.toString());
    return serialize(order);
  }

  async stats(user: AuthenticatedUser) {
    const filter: QueryFilter<PurchaseOrder> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    const [rows] = await this.orderModel.aggregate<{
      total: number;
      totalAmount: number;
    }>([
      { $match: filter },
      { $group: { _id: null, total: { $sum: 1 }, totalAmount: { $sum: '$totalAmount' } } },
    ]);
    const byStatus = await this.orderModel.aggregate<{ _id: string; count: number }>([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    return {
      total: rows?.total ?? 0,
      totalAmount: round2(rows?.totalAmount ?? 0),
      byStatus: Object.fromEntries(byStatus.map((row) => [row._id, row.count])),
    };
  }

  async create(dto: CreatePurchaseOrderDto, actor: AuthenticatedUser) {
    const supplier = await this.supplierModel.findOne({
      _id: dto.supplierId,
      deletedAt: null,
    });
    if (!supplier) throw BusinessException.notFound('Fournisseur');
    if (supplier.status === 'blacklisted') {
      throw BusinessException.business('Impossible de commander auprès d’un fournisseur sur liste noire.');
    }

    let projectId = dto.projectId;
    let request: (MaterialRequest & { _id: Types.ObjectId }) | null = null;
    if (dto.materialRequestId) {
      request = await this.requestModel.findOne({
        _id: dto.materialRequestId,
        deletedAt: null,
      });
      if (!request) throw BusinessException.notFound('Demande de matériaux');
      if (['CANCELLED', 'CLOSED', 'REJECTED'].includes(request.status)) {
        throw BusinessException.business('Cette demande ne peut plus être commandée.');
      }
      projectId = projectId ?? request.projectId.toString();
    }
    if (projectId) await this.projects.assertProjectAccess(actor, projectId);

    const totals = await this.computeTotals(dto.items, dto.taxRate ?? 0);
    const reference = await nextReference(this.connection, 'purchase_order', 'PO');
    const now = new Date();
    const order = await this.orderModel.create({
      reference,
      supplierId: new Types.ObjectId(dto.supplierId),
      materialRequestId: dto.materialRequestId ? new Types.ObjectId(dto.materialRequestId) : undefined,
      projectId: projectId ? new Types.ObjectId(projectId) : undefined,
      status: 'DRAFT',
      items: totals.items,
      subtotal: totals.subtotal,
      taxRate: dto.taxRate ?? 0,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      expectedDeliveryDate: new Date(dto.expectedDeliveryDate),
      notes: dto.notes,
      statusHistory: [
        { status: 'DRAFT', changedById: new Types.ObjectId(actor.id), changedAt: now },
      ],
      createdBy: new Types.ObjectId(actor.id),
    });

    if (request) {
      const update: Record<string, unknown> = { purchaseOrderId: order._id };
      if (request.status === 'PROCUREMENT') {
        update.status = 'PURCHASE_ORDER';
        update.$push = {
          statusHistory: {
            status: 'PURCHASE_ORDER',
            changedById: new Types.ObjectId(actor.id),
            changedAt: now,
            note: `Bon de commande ${reference}`,
          },
        };
      }
      await this.requestModel.updateOne({ _id: request._id }, update);
    }

    return serialize(order.toObject());
  }

  async update(id: string, dto: UpdatePurchaseOrderDto, actor: AuthenticatedUser) {
    const order = await this.orderModel.findOne({ _id: id, deletedAt: null });
    if (!order) throw BusinessException.notFound('Bon de commande');
    if (order.status !== 'DRAFT') {
      throw BusinessException.business(
        'Un bon de commande approuvé ou engagé ne peut plus être modifié.',
      );
    }
    if (dto.projectId) await this.projects.assertProjectAccess(actor, dto.projectId);
    if (dto.supplierId) {
      const supplier = await this.supplierModel.findOne({ _id: dto.supplierId, deletedAt: null });
      if (!supplier) throw BusinessException.notFound('Fournisseur');
      if (supplier.status === 'blacklisted') {
        throw BusinessException.business('Fournisseur sur liste noire.');
      }
    }

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    delete update.status;
    delete update.items;
    delete update.subtotal;
    delete update.taxAmount;
    delete update.totalAmount;

    if (dto.items || dto.taxRate !== undefined) {
      const totals = await this.computeTotals(dto.items ?? [], dto.taxRate ?? order.taxRate, order);
      update.items = totals.items;
      update.subtotal = totals.subtotal;
      update.taxAmount = totals.taxAmount;
      update.totalAmount = totals.totalAmount;
      update.taxRate = dto.taxRate ?? order.taxRate;
    }
    if (dto.supplierId) update.supplierId = new Types.ObjectId(dto.supplierId);
    if (dto.materialRequestId !== undefined) {
      update.materialRequestId = dto.materialRequestId
        ? new Types.ObjectId(dto.materialRequestId)
        : null;
    }
    if (dto.projectId !== undefined) {
      update.projectId = dto.projectId ? new Types.ObjectId(dto.projectId) : null;
    }
    if (dto.expectedDeliveryDate) update.expectedDeliveryDate = new Date(dto.expectedDeliveryDate);

    const updated = await this.orderModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw BusinessException.notFound('Bon de commande');
    return serialize(updated.toObject());
  }

  async transition(id: string, dto: TransitionPurchaseOrderDto, actor: AuthenticatedUser) {
    const order = await this.orderModel.findOne({ _id: id, deletedAt: null });
    if (!order) throw BusinessException.notFound('Bon de commande');
    if (order.projectId) await this.projects.assertProjectAccess(actor, order.projectId.toString());

    const from = order.status;
    const to = dto.status;
    const allowed = PURCHASE_ORDER_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) throw BusinessException.invalidTransition(from, to);
    if (['PARTIALLY_DELIVERED', 'DELIVERED'].includes(to)) {
      throw BusinessException.business(
        'Les statuts de livraison sont calculés automatiquement à la réception des livraisons.',
      );
    }
    this.assertTransitionPermission(actor, to);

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
    if (to === 'CLOSED' || to === 'CANCELLED') {
      update.actualDeliveryDate = order.actualDeliveryDate;
    }
    if (to === 'DRAFT') {
      update.approvedById = null;
      update.approvedAt = null;
    }

    const updated = await this.orderModel.findByIdAndUpdate(id, update, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!updated) throw BusinessException.notFound('Bon de commande');
    return serialize(updated.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const order = await this.orderModel.findOne({ _id: id, deletedAt: null });
    if (!order) throw BusinessException.notFound('Bon de commande');
    if (!['DRAFT', 'REJECTED', 'CANCELLED'].includes(order.status)) {
      throw BusinessException.business(
        'Un bon de commande engagé ne peut pas être supprimé. Annulez-le d’abord.',
      );
    }
    const deliveries = await this.deliveryModel.countDocuments({
      purchaseOrderId: order._id,
      deletedAt: null,
      status: { $ne: 'REJECTED' },
    });
    if (deliveries > 0) {
      throw BusinessException.business(
        'Ce bon de commande possède des livraisons et ne peut pas être supprimé.',
      );
    }
    await this.orderModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date(), updatedBy: new Types.ObjectId(actor.id) } },
    );
    return { id, deleted: true };
  }

  private async computeTotals(
    items: PurchaseOrderItemDto[],
    taxRate: number,
    existing?: PurchaseOrder,
  ) {
    if (items.length === 0) {
      if (existing) {
        items = existing.items.map((item) => ({
          materialId: item.materialId.toString(),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        }));
      } else {
        throw BusinessException.business('Au moins un article est requis.');
      }
    }
    const ids = items.map((item) => item.materialId);
    if (new Set(ids).size !== ids.length) {
      throw BusinessException.business('Un matériau ne peut apparaître qu’une seule fois.');
    }
    const materials = await this.materialModel
      .find({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) }, deletedAt: null })
      .lean();
    const byId = new Map(materials.map((material) => [material._id.toString(), material]));
    if (materials.length !== ids.length) {
      throw BusinessException.business('Un ou plusieurs matériaux sont introuvables.');
    }

    const existingByMaterial = new Map(
      (existing?.items ?? []).map((item) => [item.materialId.toString(), item]),
    );
    const computed = items.map((item) => {
      const material = byId.get(item.materialId)!;
      const unitPrice = item.unitPrice ?? material.unitPrice;
      const previousDelivered = existingByMaterial.get(item.materialId)?.deliveredQuantity ?? 0;
      return {
        materialId: new Types.ObjectId(item.materialId),
        quantity: item.quantity,
        unitPrice: round2(unitPrice),
        totalPrice: round2(item.quantity * unitPrice),
        deliveredQuantity: Math.min(previousDelivered, item.quantity),
      };
    });
    const subtotal = round2(computed.reduce((sum, item) => sum + item.totalPrice, 0));
    const taxAmount = round2((subtotal * taxRate) / 100);
    return { items: computed, subtotal, taxAmount, totalAmount: round2(subtotal + taxAmount) };
  }

  private assertTransitionPermission(actor: AuthenticatedUser, to: PurchaseOrderStatus): void {
    if (actor.role === 'SUPER_ADMIN') return;
    const permissions = actor.permissions ?? [];
    if ((to === 'APPROVED' || to === 'REJECTED') && !permissions.includes('orders.approve')) {
      throw BusinessException.forbidden('Vous ne pouvez pas approuver ce bon de commande.');
    }
    if (to === 'CANCELLED' && !permissions.includes('orders.cancel')) {
      throw BusinessException.forbidden('Vous ne pouvez pas annuler ce bon de commande.');
    }
  }
}
