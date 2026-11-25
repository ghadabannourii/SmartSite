// ============================================================
// SmartSite AI – Notifications facade (demo / NestJS API)
// ============================================================
// Demo keeps the localStorage notification centre untouched. API mode
// delegates to the real /notifications endpoints; the `userId` argument is
// kept for call-site compatibility but is never sent, because the backend
// scopes every row to the authenticated recipient (no u1/u2 ObjectId mixing).
//
// Preferences are delegated to the settings facade: real /settings/preferences
// in API mode, untouched localStorage in demo mode.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { notificationsApiService } from './api/notifications.api-service';
import { notificationsMockService } from './mock/notifications.mock-service';
import { settingsService } from './settings.service';
import type { UserPreferences } from './mock/settings.mock-service';
import type { Notification } from '@/types';

export type { NotificationListParams } from './api/notifications.api-service';

type NotificationDraft = Omit<Notification, 'id' | 'read' | 'createdAt'>;

export const notificationsService = {
  list: (userId: string, unreadOnly = false): Promise<Notification[]> =>
    isApiMode()
      ? notificationsApiService.getAll()
      : notificationsMockService.list(userId, unreadOnly),

  getUnreadCount: (userId: string): Promise<number> =>
    isApiMode()
      ? notificationsApiService.getUnreadCount()
      : notificationsMockService.getUnreadCount(userId),

  markAsRead: (id: string, userId?: string): Promise<void> =>
    isApiMode()
      ? notificationsApiService.markAsRead(id)
      : notificationsMockService.markAsRead(id, userId),

  markAsUnread: (id: string, userId?: string): Promise<void> =>
    isApiMode()
      ? notificationsApiService.markAsUnread(id)
      : notificationsMockService.markAsUnread(id, userId),

  markAllAsRead: (userId: string): Promise<void> =>
    isApiMode()
      ? notificationsApiService.markAllAsRead()
      : notificationsMockService.markAllAsRead(userId),

  delete: (id: string, userId?: string): Promise<void> =>
    isApiMode()
      ? notificationsApiService.delete(id)
      : notificationsMockService.delete(id, userId),

  deleteAll: (userId: string): Promise<void> =>
    isApiMode()
      ? notificationsApiService.deleteAll()
      : notificationsMockService.deleteAll(userId),

  /** API mode requires notifications.manage; demo keeps the local push. */
  push: (payload: NotificationDraft): Promise<Notification> =>
    isApiMode()
      ? notificationsApiService.create(payload)
      : notificationsMockService.push(payload),

  /** Real preferences in API mode, demo localStorage otherwise. */
  getPreferences: (userId: string): Promise<UserPreferences> =>
    settingsService.getPreferences(userId),
};
