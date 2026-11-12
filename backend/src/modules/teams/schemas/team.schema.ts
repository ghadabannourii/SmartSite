import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const TEAM_MODEL = 'Team';

export const TEAM_STATUSES = ['active', 'inactive'] as const;
export type TeamStatus = (typeof TEAM_STATUSES)[number];

export interface Team {
  name: string;
  leadId: Types.ObjectId;
  projectId: Types.ObjectId;
  memberIds: Types.ObjectId[];
  specialty: string;
  status: TeamStatus;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type TeamDocument = HydratedDocument<Team>;

export const TeamSchema = new Schema<Team>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    leadId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    memberIds: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
    specialty: { type: String, trim: true, maxlength: 160, default: '' },
    status: { type: String, enum: TEAM_STATUSES, default: 'active', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'teams', versionKey: false },
);

TeamSchema.index({ projectId: 1, status: 1, deletedAt: 1 });
TeamSchema.index({ name: 'text', specialty: 'text' });
