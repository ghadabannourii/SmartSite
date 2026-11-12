import { Schema, type HydratedDocument, type Types } from 'mongoose';
import {
  MATERIAL_CATEGORIES,
  MATERIAL_UNITS,
  type MaterialCategory,
  type MaterialUnit,
} from '../../../common/constants/enums.js';

export const MATERIAL_MODEL = 'Material';

export interface Material {
  code: string;
  name: string;
  description: string;
  category: MaterialCategory;
  unit: MaterialUnit;
  unitPrice: number;
  currentStock: number;
  reservedStock: number;
  minimumStock: number;
  maximumStock: number;
  supplierId?: Types.ObjectId;
  warehouseId?: Types.ObjectId;
  specifications?: string;
  expirationDate?: Date;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type MaterialDocument = HydratedDocument<Material>;

export const MaterialSchema = new Schema<Material>(
  {
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    category: { type: String, enum: MATERIAL_CATEGORIES, default: 'concrete', index: true },
    unit: { type: String, enum: MATERIAL_UNITS, default: 'unit' },
    unitPrice: { type: Number, default: 0, min: 0 },
    currentStock: { type: Number, default: 0, min: 0 },
    reservedStock: { type: Number, default: 0, min: 0 },
    minimumStock: { type: Number, default: 0, min: 0 },
    maximumStock: { type: Number, default: 0, min: 0 },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', index: true },
    specifications: { type: String, maxlength: 2000 },
    expirationDate: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'materials', versionKey: false },
);

MaterialSchema.index({ code: 1 }, { unique: true });
MaterialSchema.index({ category: 1, deletedAt: 1 });
MaterialSchema.index({ name: 'text', code: 'text', description: 'text' });
