import { Schema, type HydratedDocument, type Types } from 'mongoose';
import {
  SUPPLIER_CATEGORIES,
  SUPPLIER_STATUSES,
  type SupplierCategory,
} from '../../../common/constants/enums.js';

export const SUPPLIER_MODEL = 'Supplier';

export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

export interface Supplier {
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  taxId: string;
  category: SupplierCategory;
  categories: SupplierCategory[];
  rating: number;
  reliabilityScore: number;
  qualityScore: number;
  deliveryTime: number;
  paymentTerms: string;
  certifications: string[];
  status: SupplierStatus;
  notes?: string;
  latitude?: number;
  longitude?: number;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type SupplierDocument = HydratedDocument<Supplier>;

export const SupplierSchema = new Schema<Supplier>(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    contactPerson: { type: String, trim: true, maxlength: 160, default: '' },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    city: { type: String, trim: true, maxlength: 120, default: '' },
    country: { type: String, trim: true, maxlength: 120, default: '' },
    taxId: { type: String, trim: true, maxlength: 60, default: '' },
    category: { type: String, enum: SUPPLIER_CATEGORIES, default: 'general', index: true },
    categories: [{ type: String, enum: SUPPLIER_CATEGORIES }],
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reliabilityScore: { type: Number, default: 0, min: 0, max: 100 },
    qualityScore: { type: Number, default: 0, min: 0, max: 100 },
    deliveryTime: { type: Number, default: 0, min: 0 },
    paymentTerms: { type: String, trim: true, maxlength: 200, default: '' },
    certifications: [{ type: String, maxlength: 160 }],
    status: { type: String, enum: SUPPLIER_STATUSES, default: 'active', index: true },
    notes: { type: String, maxlength: 2000 },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'suppliers', versionKey: false },
);

SupplierSchema.index({ email: 1 });
SupplierSchema.index({ status: 1, category: 1, deletedAt: 1 });
SupplierSchema.index({ name: 'text', city: 'text', contactPerson: 'text' });
