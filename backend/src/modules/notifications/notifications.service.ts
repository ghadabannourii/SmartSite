import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type { NotificationCategory } from '../../common/constants/enums.js';
import type { CreateNotificationDto, ListNotificationsQueryDto } from './dto/notifications.dto.js';
import {
  NOTIFICATION_MODEL,
  type Notification,
  type NotificationPriority,
} from './schemas/notification.schema.js';

export interface PushPayload {
  title: string;
  message: string;
  category: NotificationCategory;
  priority?: NotificationPriority;
  recipientId: string;
  actorId?: string;
  link?: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(NOTIFICATION_MODEL)
    private readonly notifModel: Model<Notification>,
  ) {}

  // ─── Queries ────────────────────────────────────────────────────────────────

  async list(query: ListNotificationsQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<Notification> = {
      recipientId: new Types.ObjectId(user.id),
      deletedAt: null,
    };
    if (query.unreadOnly) filter.read = false;
    if (query.category) filter.category = query.category;
    if (query.priority) filter.priority = query.priority;

    const result = await paginate(this.notifModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'priority', 'category'],
      transform: (doc) => serialize(doc),
    });
    return result;
  }

  async unreadCount(userId: string): Promise<number> {
    return this.notifModel.countDocuments({
      recipientId: new Types.ObjectId(userId),
      read: false,
      deletedAt: null,
    });
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const notif = await this.notifModel.findOne({
      _id: id,
      recipientId: new Types.ObjectId(user.id),
      deletedAt: null,
    }).lean();
    if (!notif) throw BusinessException.notFound('Notification');
    return serialize(notif);
  }

  // ─── Mutations ───────────────────────────────────────────────────────────────

  /** Creates a notification. Used internally by other services and by admin routes. */
  async push(payload: PushPayload): Promise<void> {
    try {
      await this.notifModel.create({
        title: payload.title,
        message: payload.message,
        category: payload.category,
        priority: payload.priority ?? 'medium',
        read: false,
        recipientId: new Types.ObjectId(payload.recipientId),
        actorId: payload.actorId ? new Types.ObjectId(payload.actorId) : undefined,
        link: payload.link,
        resourceType: payload.resourceType,
        resourceId: payload.resourceId,
        metadata: payload.metadata,
      });
    } catch (error) {
      // Notifications must never break the calling operation
      this.logger.error(
        'Failed to push notification',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  /** Push to multiple recipients at once (fan-out). */
  async pushMany(payload: Omit<PushPayload, 'recipientId'>, recipientIds: string[]): Promise<void> {
    if (recipientIds.length === 0) return;
    const docs = recipientIds.map((id) => ({
      title: payload.title,
      message: payload.message,
      category: payload.category,
      priority: payload.priority ?? 'medium',
      read: false,
      recipientId: new Types.ObjectId(id),
      actorId: payload.actorId ? new Types.ObjectId(payload.actorId) : undefined,
      link: payload.link,
      resourceType: payload.resourceType,
      resourceId: payload.resourceId,
      metadata: payload.metadata,
    }));
    try {
      await this.notifModel.insertMany(docs, { ordered: false });
    } catch (error) {
      this.logger.error(
        'Failed to push bulk notifications',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async markRead(ids: string[], user: AuthenticatedUser) {
    if (ids.length === 0) return { updated: 0 };
    const result = await this.notifModel.updateMany(
      {
        _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
        recipientId: new Types.ObjectId(user.id),
        read: false,
      },
      { $set: { read: true, readAt: new Date() } },
    );
    return { updated: result.modifiedCount };
  }

  async markAllRead(user: AuthenticatedUser) {
    const result = await this.notifModel.updateMany(
      { recipientId: new Types.ObjectId(user.id), read: false, deletedAt: null },
      { $set: { read: true, readAt: new Date() } },
    );
    return { updated: result.modifiedCount };
  }

  async markUnread(id: string, user: AuthenticatedUser) {
    const result = await this.notifModel.updateOne(
      { _id: id, recipientId: new Types.ObjectId(user.id), deletedAt: null },
      { $set: { read: false }, $unset: { readAt: '' } },
    );
    if (result.matchedCount === 0) throw BusinessException.notFound('Notification');
    return { updated: result.modifiedCount };
  }

  async remove(id: string, user: AuthenticatedUser) {
    const result = await this.notifModel.updateOne(
      { _id: id, recipientId: new Types.ObjectId(user.id), deletedAt: null },
      { $set: { deletedAt: new Date() } },
    );
    if (result.matchedCount === 0) throw BusinessException.notFound('Notification');
    return { id, deleted: true };
  }

  async removeAll(user: AuthenticatedUser) {
    const result = await this.notifModel.updateMany(
      { recipientId: new Types.ObjectId(user.id), deletedAt: null },
      { $set: { deletedAt: new Date() } },
    );
    return { deleted: result.modifiedCount };
  }

  // ─── Admin ───────────────────────────────────────────────────────────────────

  /** Admin-only: create a notification for any user. */
  async create(dto: CreateNotificationDto) {
    const doc = await this.notifModel.create({
      title: dto.title,
      message: dto.message,
      category: dto.category,
      priority: dto.priority ?? 'medium',
      read: false,
      recipientId: new Types.ObjectId(dto.recipientId),
      actorId: dto.actorId ? new Types.ObjectId(dto.actorId) : undefined,
      link: dto.link,
      resourceType: dto.resourceType,
      resourceId: dto.resourceId,
    });
    return serialize(doc.toObject());
  }
}
