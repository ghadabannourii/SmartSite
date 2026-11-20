// ============================================================
// SmartSite AI – Shared pagination mapping for API adapters
// ============================================================
// The NestJS envelope exposes `{ data, meta }` where meta uses both `limit`
// and `pageSize`. The React services historically return `PaginatedResult`,
// so every adapter funnels its response through this helper instead of
// re-implementing the conversion (and drifting) per domain.
// ============================================================
import type { PaginatedResult } from '@/types';

export interface ApiPageMeta {
  page?: number;
  limit?: number;
  pageSize?: number;
  total?: number;
  totalPages?: number;
}

export interface ApiPage<T> {
  data: T[];
  meta?: ApiPageMeta;
}

export function toPaginated<T>(page: ApiPage<T>, fallbackPageSize = 20): PaginatedResult<T> {
  const meta = page.meta ?? {};
  const pageSize = Number(meta.pageSize ?? meta.limit ?? fallbackPageSize) || fallbackPageSize;
  const total = Number(meta.total ?? page.data.length) || 0;
  const pageNumber = Number(meta.page ?? 1) || 1;
  const totalPages = Number(meta.totalPages ?? Math.ceil(total / pageSize)) || 0;
  return {
    data: Array.isArray(page.data) ? page.data : [],
    total,
    page: pageNumber,
    pageSize,
    totalPages,
  };
}
