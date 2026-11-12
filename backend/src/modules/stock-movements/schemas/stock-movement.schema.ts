import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { STOCK_MOVEMENT_TYPES, type StockMovementType } from '../../../common/constants/enums.js';

export const STOCK_MOVEMENT_MODEL = 'StockMovement';

export interface StockMovement {
  materialId: Types.ObjectId;
  warehouseId: Types.ObjectId;
  movementType: StockMovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  destinationWarehouseId?: Types.ObjectId;
  projectId?: Types.ObjectId;
  taskId?: Types.ObjectId;
  materialRequestId?: Types.ObjectId;
  purchaseOrderId?: Types.ObjectId;
  deliveryId?: Types.ObjectId;
  userId: Types.ObjectId;
  reason: string;
  reference?: string;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type StockMovementDocument = HydratedDocument<StockMovement>;

export const StockMovementSchema = new Schema<StockMovement>(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    movementType: { type: String, enum: STOCK_MOVEMENT_TYPES, required: true, index: true },
    quantity: { type: Number, required: true },
    previousStock: { type: Number, required: true, min: 0 },
    newStock: { type: Number, required: true, min: 0 },
    destinationWarehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse' },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task' },
    materialRequestId: { type: Schema.Types.ObjectId, ref: 'MaterialRequest' },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder' },
    deliveryId: { type: Schema.Types.ObjectId, ref: 'Delivery' },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    reference: { type: String, trim: true, maxlength: 80 },
    idempotencyKey: { type: String, trim: true, maxlength: 120 },
  },
  { timestamps: true, collection: 'stock_movements', versionKey: false },
);

StockMovementSchema.index({ materialId: 1, createdAt: -1 });
StockMovementSchema.index({ warehouseId: 1, createdAt: -1 });
StockMovementSchema.index({ createdAt: -1 });
StockMovementSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);
