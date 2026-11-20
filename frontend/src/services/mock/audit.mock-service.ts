// ============================================================
// SmartSite AI – Audit log mock service
// Persists to localStorage; every mutating mock service writes here.
// ============================================================
import type { AuditLog, AuditAction, PaginatedResult } from '@/types';
import { MOCK_AUDIT_LOGS } from '@/mocks/audit-logs.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';
import { currentUserId } from './current-user';

const KEY = 'audit_logs';

function getLogs(): AuditLog[] {
  return storageGet<AuditLog[]>(KEY, MOCK_AUDIT_LOGS, value => Array.isArray(value));
}
function saveLogs(logs: AuditLog[]): void { storageSet(KEY, logs); }

/** Never attribute an event to a hard-coded demo account or an invented IP. */
function withDefaults(entry: Omit<AuditLog, 'id' | 'createdAt'>): Omit<AuditLog, 'id' | 'createdAt'> {
  return {
    ...entry,
    userId: entry.userId || currentUserId(),
    ipAddress: entry.ipAddress || 'demo-local',
  };
}

export interface AuditQuery {
  userId?: string;
  module?: string;
  action?: AuditAction | string;
  severity?: AuditLog['severity'];
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

function matches(log: AuditLog, q: AuditQuery): boolean {
  if (q.userId && log.userId !== q.userId) return false;
  if (q.module && log.module !== q.module) return false;
  if (q.action && log.action !== q.action) return false;
  if (q.severity && log.severity !== q.severity) return false;
  if (q.from && new Date(log.createdAt) < new Date(q.from)) return false;
  if (q.to && new Date(log.createdAt) > new Date(`${q.to}T23:59:59`)) return false;
  if (q.search) {
    const needle = q.search.toLowerCase();
    const haystack = `${log.description} ${log.module} ${log.resourceId ?? ''} ${log.ipAddress}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

function sortDesc(logs: AuditLog[]): AuditLog[] {
  return [...logs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export const auditMockService = {
  /** Non-pending read for widgets that cannot await (headers, badges). */
  peek(count = 5): AuditLog[] {
    return sortDesc(getLogs()).slice(0, count);
  },

  async list(q: AuditQuery = {}): Promise<PaginatedResult<AuditLog>> {
    await sleep(200);
    const filtered = sortDesc(getLogs().filter(log => matches(log, q)));
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    return {
      data: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    };
  },

  async modules(): Promise<string[]> {
    return Array.from(new Set(getLogs().map(l => l.module))).sort();
  },

  async log(entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    const record: AuditLog = { ...withDefaults(entry), id: generateId('al'), createdAt: new Date().toISOString() };
    saveLogs([record, ...getLogs()]);
    return record;
  },

  /** Synchronous write for fire-and-forget traces inside other services. */
  logSync(entry: Omit<AuditLog, 'id' | 'createdAt'>): AuditLog {
    const record: AuditLog = { ...withDefaults(entry), id: generateId('al'), createdAt: new Date().toISOString() };
    saveLogs([record, ...getLogs()]);
    return record;
  },

  toCsv(logs: AuditLog[]): string {
    const headers = ['Date', 'Utilisateur', 'Action', 'Module', 'Ressource', 'Description', 'IP', 'Sévérité'];
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = logs.map(l => [
      l.createdAt, l.userId, l.action, l.module, `${l.resourceType ?? ''} ${l.resourceId ?? ''}`.trim(),
      l.description, l.ipAddress, l.severity,
    ].map(escape).join(','));
    return [headers.map(escape).join(','), ...rows].join('\n');
  },

  resetToDefaults(): void {
    saveLogs(MOCK_AUDIT_LOGS);
  },
};
