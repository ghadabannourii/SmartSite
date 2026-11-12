import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { DELIVERY_STATUSES, type DeliveryStatus } from '../../../common/constants/enums.js';

export const DELIVERY_MODEL = 'Delivery';

export interface DeliveryItem {
  materialId: Types.ObjectId;
  orderedQuantity: number;
  deliveredQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  damagedQuantity: number;
}

export interface DeliveryHistoryEntry {
  status: DeliveryStatus;
  changedById: Types.ObjectId;
  changedAt: Date;
  note?: string;
}

export interface Delivery {
  reference: string;
  purchaseOrderId: Types.ObjectId;
  supplierId: Types.ObjectId;
  warehouseId: Types.ObjectId;
  projectId?: Types.ObjectId;
  status: DeliveryStatus;
  items: DeliveryItem[];
  deliveryDate: Date;
  receivedById?: Types.ObjectId;
  inspectedById?: Types.ObjectId;
  notes?: string;
  receiptInProgress: boolean;
  statusHistory: DeliveryHistoryEntry[];
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type DeliveryDocument = HydratedDocument<Delivery>;

const DeliveryItemSchema = new Schema<DeliveryItem>(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true },
    orderedQuantity: { type: Number, required: true, min: 0 },
    deliveredQuantity: { type: Number, required: true, min: 0 },
    acceptedQuantity: { type: Number, default: 0, min: 0 },
    rejectedQuantity: { type: Number, default: 0, min: 0 },
    damagedQuantity: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const DeliveryHistorySchema = new Schema<DeliveryHistoryEntry>(
  {
    status: { type: String, enum: DELIVERY_STATUSES, required: true },
    changedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedAt: { type: Date, required: true },
    note: { type: String, maxlength: 500 },
  },
  { _id: false },
);

export const DeliverySchema = new Schema<Delivery>(
  {
    reference: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    purchaseOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      required: true,
      index: true,
    },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    status: { type: String, enum: DELIVERY_STATUSES, default: 'SCHEDULED', index: true },
    items: {
      type: [DeliveryItemSchema],
      validate: [(v: unknown[]) => v.length > 0, 'Au moins un article est requis.'],
    },
    deliveryDate: { type: Date, required: true },
    receivedById: { type: Schema.Types.ObjectId, ref: 'User' },
    inspectedById: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, maxlength: 2000 },
    receiptInProgress: { type: Boolean, default: false },
    statusHistory: { type: [DeliveryHistorySchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'deliveries', versionKey: false },
);

DeliverySchema.index({ reference: 1 }, { unique: true });
DeliverySchema.index({ purchaseOrderId: 1, status: 1 });
DeliverySchema.index({ createdAt: -1 });
