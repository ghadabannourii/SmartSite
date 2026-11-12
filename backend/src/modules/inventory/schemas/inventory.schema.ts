import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const INVENTORY_MODEL = 'Inventory';

export interface Inventory {
  materialId: Types.ObjectId;
  warehouseId: Types.ObjectId;
  quantityOnHand: number;
  quantityReserved: number;
  minimumStock: number;
  maximumStock: number;
  lastMovementAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type InventoryDocument = HydratedDocument<Inventory>;

export const InventorySchema = new Schema<Inventory>(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    quantityOnHand: { type: Number, default: 0, min: 0 },
    quantityReserved: { type: Number, default: 0, min: 0 },
    minimumStock: { type: Number, default: 0, min: 0 },
    maximumStock: { type: Number, default: 0, min: 0 },
    lastMovementAt: { type: Date },
  },
  { timestamps: true, collection: 'inventory', versionKey: false },
);

InventorySchema.index({ materialId: 1, warehouseId: 1 }, { unique: true });
InventorySchema.index({ quantityOnHand: 1 });
