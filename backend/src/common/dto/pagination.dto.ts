import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { Model, QueryFilter, SortOrder } from 'mongoose';
import { serialize } from '../utils/serialize.util.js';
import { buildSort } from '../utils/query.util.js';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  /** Standard API parameter. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  /** Frontend-compatible alias of `limit`. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sortBy?: string;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

export interface PageMeta {
  page: number;
  limit: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PageMeta;
}

export function pageParams(query: PaginationQueryDto): { page: number; limit: number } {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? query.pageSize ?? 20));
  return { page, limit };
}

interface PaginateOptions<T> {
  sort?: Record<string, SortOrder>;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  allowedSortFields?: readonly string[];
  select?: string;
  populate?: string | string[];
  transform?: (doc: unknown) => unknown;
}

/**
 * Shared pagination helper. Executes exactly two queries (data + count) and
 * applies the standard envelope meta shape.
 */
export async function paginate<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  query: PaginationQueryDto,
  options: PaginateOptions<T> = {},
): Promise<PaginatedResponse<unknown>> {
  const { page, limit } = pageParams(query);
  const sort =
    options.sortBy && options.allowedSortFields
      ? buildSort(options.sortBy, options.sortOrder, options.allowedSortFields, options.sort ?? {})
      : (options.sort ?? {});

  const base = model
    .find(filter)
    .sort(sort as Record<string, SortOrder>)
    .skip((page - 1) * limit)
    .limit(limit);

  if (options.select) base.select(options.select);
  if (options.populate) {
    const paths = Array.isArray(options.populate) ? options.populate : [options.populate];
    for (const path of paths) base.populate(path);
  }

  const [docs, total] = await Promise.all([base.lean().exec(), model.countDocuments(filter)]);
  const data = docs.map((doc) => (options.transform ? options.transform(doc) : serialize(doc)));

  return {
    data,
    meta: {
      page,
      limit,
      pageSize: limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/** Builds a scope filter with `$in` on a set of ids; empty array means no access. */
export function scopedIdFilter(ids: string[] | null): Record<string, unknown> | null {
  if (ids === null) return {};
  if (ids.length === 0) return { _id: { $in: [] } };
  return { _id: { $in: ids } };
}
