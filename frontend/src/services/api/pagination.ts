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
  // Some endpoints return an empty envelope rather than an empty array.
  data?: T[] | null;
  meta?: ApiPageMeta;
}

export function toPaginated<T>(
  page: ApiPage<T> | T[] | null | undefined,
  fallbackPageSize = 20,
): PaginatedResult<T> {
  const envelope = (Array.isArray(page) ? undefined : page) as ApiPage<T> | null | undefined;
  const rows = Array.isArray(page)
    ? page
    : Array.isArray(envelope?.data)
      ? envelope.data
      : [];
  const meta = envelope?.meta ?? {};
  const pageSize = Number(meta.pageSize ?? meta.limit ?? fallbackPageSize) || fallbackPageSize;
  const total = Number(meta.total ?? rows.length) || 0;
  const pageNumber = Number(meta.page ?? 1) || 1;
  const totalPages = Number(meta.totalPages ?? Math.ceil(total / pageSize)) || 0;
  return {
    data: rows,
    total,
    page: pageNumber,
    pageSize,
    totalPages,
  };
}
