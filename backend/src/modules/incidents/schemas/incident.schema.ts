import { Schema, type HydratedDocument, type Types } from 'mongoose';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  type IncidentCategory,
  type IncidentSeverity,
  type IncidentStatus,
} from '../../../common/constants/enums.js';

export const INCIDENT_MODEL = 'Incident';
export const CORRECTIVE_ACTION_STATUSES = ['pending', 'in_progress', 'completed'] as const;
export type CorrectiveActionStatus = (typeof CORRECTIVE_ACTION_STATUSES)[number];

export interface CorrectiveAction {
  _id: Types.ObjectId;
  description: string;
  assignedToId: Types.ObjectId;
  dueDate: Date;
  status: CorrectiveActionStatus;
  completedAt?: Date;
}

export interface Incident {
  reference: string;
  title: string;
  description: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  projectId: Types.ObjectId;
  location: string;
  reportedById: Types.ObjectId;
  reportedAt: Date;
  injuryCount: number;
  damageEstimate?: number;
  correctiveActions: CorrectiveAction[];
  photos: string[];
  resolvedAt?: Date;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type IncidentDocument = HydratedDocument<Incident>;

const CorrectiveActionSchema = new Schema<CorrectiveAction>(
  {
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    assignedToId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: CORRECTIVE_ACTION_STATUSES, default: 'pending' },
    completedAt: { type: Date },
  },
  { _id: true },
);

export const IncidentSchema = new Schema<Incident>(
  {
    reference: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    category: { type: String, enum: INCIDENT_CATEGORIES, required: true, index: true },
    severity: { type: String, enum: INCIDENT_SEVERITIES, required: true, index: true },
    status: { type: String, enum: INCIDENT_STATUSES, default: 'open', index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    location: { type: String, trim: true, maxlength: 300, default: '' },
    reportedById: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reportedAt: { type: Date, required: true, index: true },
    injuryCount: { type: Number, default: 0, min: 0 },
    damageEstimate: { type: Number, min: 0 },
    correctiveActions: { type: [CorrectiveActionSchema], default: [] },
    photos: [{ type: String, maxlength: 1000 }],
    resolvedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'incidents', versionKey: false },
);

IncidentSchema.index({ reference: 1 }, { unique: true });
IncidentSchema.index({ projectId: 1, status: 1, deletedAt: 1 });
IncidentSchema.index({ severity: 1, reportedAt: -1 });
IncidentSchema.index({ title: 'text', description: 'text', location: 'text' });
