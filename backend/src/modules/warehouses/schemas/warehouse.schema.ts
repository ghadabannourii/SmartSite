import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const WAREHOUSE_MODEL = 'Warehouse';
export const WAREHOUSE_STATUSES = ['active', 'inactive', 'full'] as const;
export type WarehouseStatus = (typeof WAREHOUSE_STATUSES)[number];

export interface Warehouse {
  name: string;
  location: string;
  address: string;
  latitude?: number;
  longitude?: number;
  capacity: number;
  currentUsage: number;
  projectId?: Types.ObjectId;
  managerId?: Types.ObjectId;
  status: WarehouseStatus;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type WarehouseDocument = HydratedDocument<Warehouse>;

export const WarehouseSchema = new Schema<Warehouse>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    capacity: { type: Number, default: 0, min: 0 },
    currentUsage: { type: Number, default: 0, min: 0 },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    managerId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    status: { type: String, enum: WAREHOUSE_STATUSES, default: 'active', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'warehouses', versionKey: false },
);

WarehouseSchema.index({ name: 'text', location: 'text' });
WarehouseSchema.index({ status: 1, deletedAt: 1 });
