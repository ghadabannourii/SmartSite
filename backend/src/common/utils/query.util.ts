import type { SortOrder } from 'mongoose';

/** Escapes user input before building a RegExp (ReDoS / injection safety). */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function searchRegex(value?: string): RegExp | undefined {
  if (!value || !value.trim()) return undefined;
  return new RegExp(escapeRegex(value.trim()), 'i');
}

export function buildSort(
  sortBy: string | undefined,
  sortOrder: 'asc' | 'desc' | undefined,
  allowed: readonly string[],
  fallback: Record<string, SortOrder>,
): Record<string, SortOrder> {
  const field = sortBy && allowed.includes(sortBy) ? sortBy : undefined;
  if (!field) return fallback;
  return { [field]: sortOrder === 'asc' ? 1 : -1 };
}

export function toDateOrUndefined(value?: string | Date | null): Date | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
