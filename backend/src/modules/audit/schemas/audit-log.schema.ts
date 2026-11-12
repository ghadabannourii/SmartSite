import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { AUDIT_ACTIONS, AUDIT_SEVERITIES } from '../../../common/constants/enums.js';

export const AUDIT_LOG_MODEL = 'AuditLog';

export interface AuditLog {
  actorId?: Types.ObjectId;
  actorEmail?: string;
  action: string;
  module: string;
  resourceId?: string;
  resourceType?: string;
  description: string;
  ipAddress: string;
  userAgent?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  severity: string;
  timestamp: Date;
}

export type AuditLogDocument = HydratedDocument<AuditLog>;

export const AuditLogSchema = new Schema<AuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorEmail: { type: String, lowercase: true, trim: true },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    module: { type: String, required: true, maxlength: 80 },
    resourceId: { type: String, maxlength: 120 },
    resourceType: { type: String, maxlength: 80 },
    description: { type: String, required: true, maxlength: 1000 },
    ipAddress: { type: String, required: true, maxlength: 80 },
    userAgent: { type: String, maxlength: 500 },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    severity: { type: String, enum: AUDIT_SEVERITIES, default: 'info' },
    timestamp: { type: Date, default: Date.now, required: true },
  },
  { collection: 'audit_logs', versionKey: false },
);

AuditLogSchema.index({ timestamp: -1 });
AuditLogSchema.index({ actorId: 1, timestamp: -1 });
AuditLogSchema.index({ module: 1, action: 1, timestamp: -1 });
AuditLogSchema.index({ severity: 1, timestamp: -1 });
AuditLogSchema.index({ resourceType: 1, resourceId: 1 });
