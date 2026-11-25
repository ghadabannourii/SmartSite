// ============================================================
// SmartSite AI – NestJS notifications adapter
// ============================================================
// Only routes that really exist on NotificationsController are called:
// GET /notifications, /notifications/count, /notifications/:id ;
// PATCH /notifications/mark-read, /mark-all-read, /:id/mark-unread ;
// DELETE /notifications/all, /notifications/:id.
//
// The backend scopes every read/write to the authenticated recipient, so the
// facade never sends a demo `u1` id. The frontend type uses `userId` where the
// API exposes `recipientId`; that mapping happens here, once.
// Admin-only POST /notifications is exposed through the facade only where the
// UI holds notifications.manage. No localStorage and no invented endpoint.
// ============================================================
import { apiRequest, ApiError } from '@/lib/api';
import { toPaginated } from './pagination';
import type { Notification, NotificationCategory, NotificationPriority } from '@/types';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const MAX_PAGES = 100;
const CATEGORIES: NotificationCategory[] = [
  'project', 'material', 'procurement', 'incident', 'task', 'system',
  'ai', 'quality', 'security', 'stock',
];
const PRIORITIES: NotificationPriority[] = ['low', 'medium', 'high', 'urgent'];

function isOpaqueId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID.test(value);
}

function asDate(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') return new Date(0).toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date(0).toISOString() : parsed.toISOString();
}

export function mapApiNotification(raw: Record<string, unknown>): Notification {
  const category = String(raw.category ?? 'system') as NotificationCategory;
  const priority = String(raw.priority ?? 'medium') as NotificationPriority;
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    message: String(raw.message ?? ''),
    category: CATEGORIES.includes(category) ? category : 'system',
    priority: PRIORITIES.includes(priority) ? priority : 'medium',
    read: raw.read === true,
    // Backend recipientId === frontend userId; never resolve to u1/u2.
    userId: String(raw.recipientId ?? raw.userId ?? ''),
    ...(typeof raw.link === 'string' ? { link: raw.link } : {}),
    createdAt: asDate(raw.createdAt),
  };
}

function ensureOpaqueId(id: string, label: string): void {
  if (!isOpaqueId(id)) throw new Error(`${label} invalide pour l’API.`);
}

export interface NotificationListParams {
  page?: number;
  pageSize?: number;
  unreadOnly?: boolean;
  category?: NotificationCategory;
  priority?: NotificationPriority;
}

function listQuery(params: NotificationListParams = {}): string {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(Math.min(100, params.pageSize)));
  if (params.unreadOnly !== undefined) query.set('unreadOnly', String(params.unreadOnly));
  if (params.category && CATEGORIES.includes(params.category)) query.set('category', params.category);
  if (params.priority && PRIORITIES.includes(params.priority)) query.set('priority', params.priority);
  return query.toString();
}

export const notificationsApiService = {
  async list(params: NotificationListParams = {}) {
    const qs = listQuery(params);
    const page = await apiRequest<{
      data: Array<Record<string, unknown>>;
      meta?: Record<string, unknown>;
    }>(`/notifications${qs ? `?${qs}` : ''}`);
    const mapped = toPaginated(page, params.pageSize ?? 20);
    return { ...mapped, data: mapped.data.map(mapApiNotification) };
  },

  /** No /notifications/all route: page through the real paginated endpoint. */
  async getAll(params: Omit<NotificationListParams, 'page' | 'pageSize'> = {}): Promise<Notification[]> {
    const rows: Notification[] = [];
    for (let pageNumber = 1; pageNumber <= MAX_PAGES; pageNumber += 1) {
      const qs = listQuery({ ...params, page: pageNumber, pageSize: 100 });
      const response = await apiRequest<{
        data: Array<Record<string, unknown>>;
        meta?: Record<string, unknown>;
      }>(`/notifications?${qs}`);
      const result = toPaginated(response, 100);
      rows.push(...result.data.map(mapApiNotification));
      if (result.data.length === 0 || pageNumber >= result.totalPages) break;
    }
    return rows;
  },

  async getUnreadCount(): Promise<number> {
    const result = await apiRequest<{ count?: number }>('/notifications/count');
    return Number(result?.count ?? 0) || 0;
  },

  async markAsRead(id: string): Promise<void> {
    ensureOpaqueId(id, 'Identifiant notification');
    await apiRequest('/notifications/mark-read', {
      method: 'PATCH',
      body: { ids: [id] },
    });
  },

  async markAllAsRead(): Promise<void> {
    await apiRequest('/notifications/mark-all-read', { method: 'PATCH' });
  },

  async markAsUnread(id: string): Promise<void> {
    ensureOpaqueId(id, 'Identifiant notification');
    await apiRequest(`/notifications/${id}/mark-unread`, { method: 'PATCH' });
  },

  async delete(id: string): Promise<void> {
    ensureOpaqueId(id, 'Identifiant notification');
    await apiRequest(`/notifications/${id}`, { method: 'DELETE' });
  },

  async deleteAll(): Promise<void> {
    await apiRequest('/notifications/all', { method: 'DELETE' });
  },

  /** Admin-only POST /notifications; the caller must hold notifications.manage. */
  async create(payload: Omit<Notification, 'id' | 'read' | 'createdAt'>): Promise<Notification> {
    const raw = await apiRequest<Record<string, unknown>>('/notifications', {
      method: 'POST',
      body: {
        title: payload.title,
        message: payload.message,
        category: payload.category,
        priority: payload.priority,
        recipientId: payload.userId,
        ...(payload.link ? { link: payload.link } : {}),
      },
    });
    return mapApiNotification(raw);
  },

  /** A 404 is a normal outcome after a concurrent deletion. */
  async getById(id: string): Promise<Notification | null> {
    if (!isOpaqueId(id)) return null;
    try {
      const raw = await apiRequest<Record<string, unknown>>(`/notifications/${id}`);
      return mapApiNotification(raw);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
};
