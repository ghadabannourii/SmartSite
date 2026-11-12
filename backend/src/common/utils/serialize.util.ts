import { Types } from 'mongoose';

const SENSITIVE_KEYS = new Set([
  'passwordHash',
  'password',
  'codeHash',
  'tokenHash',
  'ticketHash',
  'secret',
  'tokenVersion',
  'failedLoginAttempts',
  'lockedUntil',
  'deletedAt',
  '__v',
]);

/**
 * Converts a Mongoose lean document (or any nested value) into an API-safe
 * plain object: `_id` -> `id`, Dates -> ISO strings, ObjectId -> hex string,
 * and sensitive keys removed recursively.
 *
 * Raw Mongoose documents are never returned by controllers.
 */
export function serialize<T = Record<string, unknown>>(value: unknown): T {
  if (value === null || value === undefined) return value as T;
  if (value instanceof Types.ObjectId) return value.toString() as T;
  if (value instanceof Date) return value.toISOString() as T;
  if (Buffer.isBuffer(value)) return undefined as T;
  if (Array.isArray(value)) return value.map((item) => serialize(item)) as T;
  if (typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(source)) {
      if (SENSITIVE_KEYS.has(key)) continue;
      if (key === '_id') {
        output.id = serialize(item);
        continue;
      }
      output[key] = serialize(item);
    }
    return output as T;
  }
  return value as T;
}

/** Masks an email for public responses (never reveals whether an account exists). */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}
