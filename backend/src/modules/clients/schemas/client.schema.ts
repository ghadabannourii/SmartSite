import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const CLIENT_MODEL = 'Client';

export interface Client {
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  taxId: string;
  projectIds: Types.ObjectId[];
  status: 'active' | 'inactive';
  notes?: string;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type ClientDocument = HydratedDocument<Client>;

export const ClientSchema = new Schema<Client>(
  {
    companyName: { type: String, required: true, trim: true, maxlength: 200 },
    contactPerson: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    city: { type: String, trim: true, maxlength: 100, default: '' },
    country: { type: String, trim: true, maxlength: 100, default: '' },
    taxId: { type: String, trim: true, maxlength: 60, default: '' },
    projectIds: [{ type: Schema.Types.ObjectId, ref: 'Project' }],
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    notes: { type: String, maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'clients', versionKey: false },
);

ClientSchema.index({ companyName: 1 });
ClientSchema.index({ email: 1 });
ClientSchema.index({ deletedAt: 1 });
