import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { PROJECT_STATUSES, type ProjectStatus } from '../../../common/constants/enums.js';

export const PROJECT_MODEL = 'Project';

export interface Project {
  reference: string;
  name: string;
  description: string;
  clientId: Types.ObjectId;
  projectManagerId: Types.ObjectId;
  siteManagerId: Types.ObjectId;
  status: ProjectStatus;
  location: string;
  address: string;
  latitude?: number;
  longitude?: number;
  startDate: Date;
  expectedEndDate: Date;
  actualEndDate?: Date;
  estimatedBudget: number;
  actualBudget: number;
  progress: number;
  teamIds: Types.ObjectId[];
  employeeIds: Types.ObjectId[];
  documents: string[];
  aiRiskScore: number;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type ProjectDocument = HydratedDocument<Project>;

export const ProjectSchema = new Schema<Project>(
  {
    reference: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    projectManagerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    siteManagerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: PROJECT_STATUSES, default: 'planning', index: true },
    location: { type: String, trim: true, maxlength: 200, default: '' },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    startDate: { type: Date, required: true },
    expectedEndDate: { type: Date, required: true },
    actualEndDate: { type: Date },
    estimatedBudget: { type: Number, required: true, min: 0 },
    actualBudget: { type: Number, default: 0, min: 0 },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    teamIds: [{ type: Schema.Types.ObjectId, ref: 'Team' }],
    employeeIds: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
    documents: [{ type: String }],
    aiRiskScore: { type: Number, default: 0, min: 0, max: 100 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'projects', versionKey: false },
);

ProjectSchema.index({ reference: 1 }, { unique: true });
ProjectSchema.index({ status: 1, deletedAt: 1 });
ProjectSchema.index({ name: 'text', description: 'text', location: 'text' });
