import { Schema, type HydratedDocument, type Types } from 'mongoose';
import {
  PURCHASE_ORDER_STATUSES,
  type PurchaseOrderStatus,
} from '../../../common/constants/enums.js';

export const PURCHASE_ORDER_MODEL = 'PurchaseOrder';

export interface PurchaseOrderItem {
  materialId: Types.ObjectId;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  deliveredQuantity: number;
}

export interface PurchaseOrderHistoryEntry {
  status: PurchaseOrderStatus;
  changedById: Types.ObjectId;
  changedAt: Date;
  note?: string;
}

export interface PurchaseOrder {
  reference: string;
  supplierId: Types.ObjectId;
  materialRequestId?: Types.ObjectId;
  projectId?: Types.ObjectId;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  expectedDeliveryDate: Date;
  actualDeliveryDate?: Date;
  approvedById?: Types.ObjectId;
  approvedAt?: Date;
  notes?: string;
  statusHistory: PurchaseOrderHistoryEntry[];
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type PurchaseOrderDocument = HydratedDocument<PurchaseOrder>;

const OrderItemSchema = new Schema<PurchaseOrderItem>(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true },
    quantity: { type: Number, required: true, min: 0.0001 },
    unitPrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    deliveredQuantity: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const OrderHistorySchema = new Schema<PurchaseOrderHistoryEntry>(
  {
    status: { type: String, enum: PURCHASE_ORDER_STATUSES, required: true },
    changedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedAt: { type: Date, required: true },
    note: { type: String, maxlength: 500 },
  },
  { _id: false },
);

export const PurchaseOrderSchema = new Schema<PurchaseOrder>(
  {
    reference: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    materialRequestId: { type: Schema.Types.ObjectId, ref: 'MaterialRequest', index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    status: {
      type: String,
      enum: PURCHASE_ORDER_STATUSES,
      default: 'DRAFT',
      index: true,
    },
    items: {
      type: [OrderItemSchema],
      validate: [(v: unknown[]) => v.length > 0, 'Au moins un article est requis.'],
    },
    subtotal: { type: Number, default: 0, min: 0 },
    taxRate: { type: Number, default: 0, min: 0, max: 100 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, default: 0, min: 0 },
    expectedDeliveryDate: { type: Date, required: true },
    actualDeliveryDate: { type: Date },
    approvedById: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    notes: { type: String, maxlength: 2000 },
    statusHistory: { type: [OrderHistorySchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'purchase_orders', versionKey: false },
);

PurchaseOrderSchema.index({ reference: 1 }, { unique: true });
PurchaseOrderSchema.index({ supplierId: 1, status: 1 });
PurchaseOrderSchema.index({ projectId: 1, status: 1, deletedAt: 1 });
PurchaseOrderSchema.index({ createdAt: -1 });
