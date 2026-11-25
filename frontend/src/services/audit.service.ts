// ============================================================
// SmartSite AI – Audit service facade
// ============================================================
// Demo mode keeps localStorage audit rows. API mode reads real `/audit-logs`
// entries; there is no audit POST, so client-side writes are suppressed
// instead of fabricating a row.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { auditApiService } from '@/services/api/audit.api-service';
import { auditMockService, type AuditQuery } from '@/services/mock/audit.mock-service';
import type { AuditLog } from '@/types';

export type { AuditQuery } from '@/services/mock/audit.mock-service';

type LogEntry = Parameters<typeof auditMockService.log>[0];

export const auditService = {
  peek: (count?: number) =>
    isApiMode() ? auditApiService.peek() : auditMockService.peek(count),
  list: (q?: AuditQuery) =>
    isApiMode() ? auditApiService.list(q) : auditMockService.list(q),
  modules: () =>
    isApiMode() ? auditApiService.modules() : auditMockService.modules(),
  log: (entry: LogEntry): Promise<AuditLog> =>
    isApiMode() ? auditApiService.log() : auditMockService.log(entry),
  logSync: (entry: LogEntry): AuditLog =>
    isApiMode() ? auditApiService.logSync() : auditMockService.logSync(entry),
  toCsv: (logs: AuditLog[]) =>
    isApiMode() ? auditApiService.toCsv(logs) : auditMockService.toCsv(logs),
  resetToDefaults: () =>
    isApiMode() ? auditApiService.resetToDefaults() : auditMockService.resetToDefaults(),
};
