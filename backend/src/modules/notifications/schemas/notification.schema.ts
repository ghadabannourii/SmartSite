import { Schema, type HydratedDocument, type Types } from 'mongoose';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_PRIORITIES,
  type NotificationCategory,
} from '../../../common/constants/enums.js';

export const NOTIFICATION_MODEL = 'Notification';

export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface Notification {
  title: string;
  message: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  read: boolean;
  readAt?: Date;
  recipientId: Types.ObjectId;
  actorId?: Types.ObjectId;
  link?: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;

export const NotificationSchema = new Schema<Notification>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true, index: true },
    priority: {
      type: String,
      enum: NOTIFICATION_PRIORITIES,
      default: 'medium',
      index: true,
    },
    read: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    link: { type: String, trim: true, maxlength: 500 },
    resourceType: { type: String, maxlength: 80 },
    resourceId: { type: String, maxlength: 120 },
    metadata: { type: Schema.Types.Mixed },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'notifications', versionKey: false },
);

NotificationSchema.index({ recipientId: 1, read: 1, createdAt: -1 });
NotificationSchema.index({ recipientId: 1, deletedAt: 1, createdAt: -1 });
NotificationSchema.index({ category: 1, createdAt: -1 });
// Auto-delete notifications older than 90 days
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });
