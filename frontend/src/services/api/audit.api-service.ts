// ============================================================
// SmartSite AI – NestJS audit-log adapter
// ============================================================
// The backend exposes read-only `/audit-logs` and `/audit-logs/modules`.
// Audit records created by business mutations are written server-side; this
// adapter never invents a local record. Mongo actor ids stay opaque strings,
// and actorEmail is used as the display id when actorId is absent.
// ============================================================
import { apiRequest } from '@/lib/api';
import { toPaginated } from './pagination';
import type { AuditAction, AuditLog, PaginatedResult } from '@/types';
import type { AuditQuery } from '@/services/mock/audit.mock-service';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
type Raw = Record<string, unknown>;

const AUDIT_ACTIONS = new Set<AuditAction>([
  'CREATE', 'READ', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'APPROVE',
  'REJECT', 'EXPORT', 'RECEIVE', 'TRANSFER', 'ADJUST', 'CANCEL', 'ASSIGN', 'VALIDATE',
]);

function asDate(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function str(value: unknown, fallback = ''): string {
  return value == null ? fallback : String(value);
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function mapApiAuditLog(raw: Raw): AuditLog {
  const actorId = raw.userId ?? raw.actorId;
  const actorEmail = str(raw.actorEmail, str(raw.email));
  const action = str(raw.action);
  const severity = str(raw.severity);
  return {
    id: str(raw.id),
    // Backend compatibility alias `userId` is null for email-only actors.
    userId: typeof actorId === 'string' && OBJECT_ID.test(actorId)
      ? actorId
      : actorEmail || str(actorId),
    action: (AUDIT_ACTIONS.has(action as AuditAction) ? action : action || 'READ') as AuditAction,
    module: str(raw.module),
    ...(str(raw.resourceId) ? { resourceId: str(raw.resourceId) } : {}),
    ...(str(raw.resourceType) ? { resourceType: str(raw.resourceType) } : {}),
    description: str(raw.description),
    ...(str(raw.ipAddress) ? { ipAddress: str(raw.ipAddress) } : {}),
    ...(record(raw.before) ? { before: record(raw.before) } : {}),
    ...(record(raw.after) ? { after: record(raw.after) } : {}),
    severity: (severity === 'warning' || severity === 'critical' ? severity : 'info') as AuditLog['severity'],
    createdAt: asDate(raw.createdAt ?? raw.timestamp) ?? new Date(0).toISOString(),
  };
}

function queryString(q: AuditQuery): string {
  const query = new URLSearchParams();
  const page = q.page ?? 1;
  const pageSize = q.pageSize ?? 20;
  query.set('page', String(page));
  query.set('pageSize', String(pageSize));
  if (q.search) query.set('search', q.search);
  if (q.module) query.set('module', q.module);
  if (q.action) query.set('action', q.action);
  if (q.severity) query.set('severity', q.severity);
  // Invalid demo ids must never be interpreted as real user ids.
  if (q.userId && OBJECT_ID.test(q.userId)) query.set('userId', q.userId);
  if (q.from) query.set('from', q.from);
  if (q.to) query.set('to', q.to);
  return query.toString();
}

export const auditApiService = {
  async list(q: AuditQuery = {}): Promise<PaginatedResult<AuditLog>> {
    const page = await apiRequest<{ data: Raw[]; meta?: Record<string, unknown> }>(
      `/audit-logs?${queryString(q)}`,
    );
    const mapped = toPaginated(page, q.pageSize ?? 20);
    return { ...mapped, data: mapped.data.map(mapApiAuditLog) };
  },

  async modules(): Promise<string[]> {
    const rows = await apiRequest<unknown>('/audit-logs/modules');
    return Array.isArray(rows)
      ? rows.filter((value): value is string => typeof value === 'string').sort()
      : [];
  },

  toCsv(logs: AuditLog[]): string {
    const headers = ['Date', 'Utilisateur', 'Action', 'Module', 'Ressource', 'Description', 'IP', 'Sévérité'];
    const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = logs.map((log) => [
      log.createdAt,
      log.userId,
      log.action,
      log.module,
      `${log.resourceType ?? ''} ${log.resourceId ?? ''}`.trim(),
      log.description,
      log.ipAddress ?? '',
      log.severity,
    ].map(escape).join(','));
    return [headers.map(escape).join(','), ...rows].join('\n');
  },

  /** No backend audit POST: mutation audits are written by business routes. */
  async log(): Promise<AuditLog> {
    throw new Error('Les écritures d’audit sont effectuées par le serveur en mode API.');
  },

  logSync(): AuditLog {
    throw new Error('Les écritures d’audit sont effectuées par le serveur en mode API.');
  },

  peek(): AuditLog[] {
    return [];
  },

  resetToDefaults(): void {
    // No localStorage mutations in API mode.
  },
};
