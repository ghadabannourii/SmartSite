import { Schema, type HydratedDocument, type Types } from 'mongoose';
import {
  MATERIAL_REQUEST_STATUSES,
  type MaterialRequestStatus,
} from '../../../common/constants/enums.js';

export const MATERIAL_REQUEST_MODEL = 'MaterialRequest';

export interface MaterialRequestItem {
  materialId: Types.ObjectId;
  quantity: number;
  notes?: string;
}

export interface MaterialRequestHistoryEntry {
  status: MaterialRequestStatus;
  changedById: Types.ObjectId;
  changedAt: Date;
  note?: string;
}

export interface MaterialRequest {
  reference: string;
  projectId: Types.ObjectId;
  requestedById: Types.ObjectId;
  status: MaterialRequestStatus;
  items: MaterialRequestItem[];
  requiredDate: Date;
  justification: string;
  approvedById?: Types.ObjectId;
  approvedAt?: Date;
  rejectionReason?: string;
  purchaseOrderId?: Types.ObjectId;
  statusHistory: MaterialRequestHistoryEntry[];
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type MaterialRequestDocument = HydratedDocument<MaterialRequest>;

const RequestItemSchema = new Schema<MaterialRequestItem>(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true },
    quantity: { type: Number, required: true, min: 0.0001 },
    notes: { type: String, maxlength: 500 },
  },
  { _id: false },
);

const HistorySchema = new Schema<MaterialRequestHistoryEntry>(
  {
    status: { type: String, enum: MATERIAL_REQUEST_STATUSES, required: true },
    changedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedAt: { type: Date, required: true },
    note: { type: String, maxlength: 500 },
  },
  { _id: false },
);

export const MaterialRequestSchema = new Schema<MaterialRequest>(
  {
    reference: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    requestedById: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: MATERIAL_REQUEST_STATUSES,
      default: 'DRAFT',
      index: true,
    },
    items: { type: [RequestItemSchema], validate: [(v: unknown[]) => v.length > 0, 'Au moins un article est requis.'] },
    requiredDate: { type: Date, required: true },
    justification: { type: String, required: true, trim: true, maxlength: 2000 },
    approvedById: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    rejectionReason: { type: String, maxlength: 1000 },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder' },
    statusHistory: { type: [HistorySchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'material_requests', versionKey: false },
);

MaterialRequestSchema.index({ reference: 1 }, { unique: true });
MaterialRequestSchema.index({ projectId: 1, status: 1, deletedAt: 1 });
MaterialRequestSchema.index({ requestedById: 1, createdAt: -1 });
