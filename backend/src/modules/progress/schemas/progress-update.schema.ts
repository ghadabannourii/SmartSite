import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const PROGRESS_UPDATE_MODEL = 'ProgressUpdate';

export interface ProgressUpdate {
  projectId: Types.ObjectId;
  taskId?: Types.ObjectId;
  reportedById: Types.ObjectId;
  progressPercent: number;
  description: string;
  photos: string[];
  reportDate: Date;
  validated: boolean;
  validatedById?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ProgressUpdateDocument = HydratedDocument<ProgressUpdate>;

export const ProgressUpdateSchema = new Schema<ProgressUpdate>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', index: true },
    reportedById: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    progressPercent: { type: Number, required: true, min: 0, max: 100 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    photos: [{ type: String, maxlength: 1000 }],
    reportDate: { type: Date, required: true, index: true },
    validated: { type: Boolean, default: false, index: true },
    validatedById: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'progress_updates', versionKey: false },
);

ProgressUpdateSchema.index({ projectId: 1, reportDate: -1 });
ProgressUpdateSchema.index({ taskId: 1, reportDate: -1 });
