// ============================================================
// SmartSite AI – Notifications facade (demo / NestJS API)
// ============================================================
// Demo keeps the localStorage notification centre untouched. API mode
// delegates to the real /notifications endpoints; the `userId` argument is
// kept for call-site compatibility but is never sent, because the backend
// scopes every row to the authenticated recipient (no u1/u2 ObjectId mixing).
//
// Preferences remain a demo-only feature in this batch: the backend has no
// user-preferences route wired on the frontend yet. In API mode the facade
// returns in-memory defaults instead of reading/writing the demo map with an
// ObjectId key.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { notificationsApiService } from './api/notifications.api-service';
import { notificationsMockService } from './mock/notifications.mock-service';
import {
  DEFAULT_PREFERENCES,
  settingsMockService,
  type UserPreferences,
} from './mock/settings.mock-service';
import type { Notification } from '@/types';

export type { NotificationListParams } from './api/notifications.api-service';

function defaultPreferences(userId: string): UserPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    quietHours: { ...DEFAULT_PREFERENCES.quietHours },
    userId,
    updatedAt: '',
  };
}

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

  /** Defaults in API mode: preferences are not persisted by the backend yet. */
  getPreferences: (userId: string): Promise<UserPreferences> =>
    isApiMode()
      ? Promise.resolve(defaultPreferences(userId))
      : settingsMockService.getPreferences(userId),
};
