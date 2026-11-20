// ============================================================
// SmartSite AI – Progress reports (relevés d'avancement) facade
// ============================================================
// Demo mode keeps the complete localStorage workflow. API mode delegates to
// the real NestJS /progress endpoints. Materials linked to a report have no
// backend endpoint in this batch, so they are deliberately empty in API mode
// rather than silently populated from the demo catalogue.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { progressApiService } from './api/progress.api-service';
import { planningMockService } from './mock/planning.mock-service';
import type {
  ProgressCreatePayload,
  ProgressHistoryEntry,
  StoredProgressUpdate,
} from './mock/planning.mock-service';
import type { StockMovement } from '@/types';

export type {
  StoredProgressUpdate,
  ProgressCreatePayload,
  ProgressHistoryEntry,
} from './mock/planning.mock-service';

export interface ProgressStats {
  total: number;
  validated: number;
  pending: number;
  averageProgress: number;
}

async function demoStats(): Promise<ProgressStats> {
  const rows = await planningMockService.listProgress();
  return {
    total: rows.length,
    validated: rows.filter(row => row.validated).length,
    pending: rows.filter(row => !row.validated).length,
    averageProgress: rows.length
      ? Math.round(rows.reduce((sum, row) => sum + row.progressPercent, 0) / rows.length)
      : 0,
  };
}

export const progressService = {
  listProgress: (projectId?: string): Promise<StoredProgressUpdate[]> =>
    isApiMode()
      ? progressApiService.getAll(projectId)
      : planningMockService.listProgress(projectId),

  getProgressById: (id: string): Promise<StoredProgressUpdate | null> =>
    isApiMode()
      ? progressApiService.getById(id)
      : planningMockService.getProgressById(id),

  getProgressHistory: (id: string): Promise<ProgressHistoryEntry[]> =>
    isApiMode()
      ? progressApiService.getHistory(id)
      : planningMockService.getProgressHistory(id),

  /** Empty in API mode: no report-scoped materials endpoint exists. */
  getProgressMaterials: (id: string): Promise<StockMovement[]> =>
    isApiMode()
      ? progressApiService.getMaterials()
      : planningMockService.getProgressMaterials(id),

  createProgress: (payload: ProgressCreatePayload): Promise<StoredProgressUpdate> =>
    isApiMode()
      ? progressApiService.create(payload)
      : planningMockService.createProgress(payload),

  /** validatedById is only meaningful in demo mode; API uses the token actor. */
  validateProgress: (id: string, validatedById?: string): Promise<StoredProgressUpdate> =>
    isApiMode()
      ? progressApiService.validate(id)
      : planningMockService.validateProgress(id, validatedById ?? ''),

  deleteProgress: (id: string): Promise<void> =>
    isApiMode()
      ? progressApiService.delete(id)
      : planningMockService.deleteProgress(id),

  getStats: (): Promise<ProgressStats> =>
    isApiMode() ? progressApiService.getStats() : demoStats(),
};
