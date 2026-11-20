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
  return serializeValue(value, new WeakSet<object>()) as T;
}

function serializeValue(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Types.ObjectId) return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return undefined;
  if (Array.isArray(value)) return value.map((item) => serializeValue(item, seen));
  if (typeof value === 'object') {
    const source = value as Record<string, unknown>;

    // Hydrated Mongoose documents carry circular internals (`$__`); convert
    // them to a plain object before walking their properties.
    const maybeDocument = source as { toObject?: unknown; $__?: unknown };
    if (typeof maybeDocument.toObject === 'function' && maybeDocument.$__ !== undefined) {
      return serializeValue((maybeDocument.toObject as () => unknown)(), seen);
    }

    if (seen.has(source)) return undefined;
    seen.add(source);

    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(source)) {
      if (SENSITIVE_KEYS.has(key) || key.startsWith('$')) continue;
      if (key === '_id') {
        output.id = serializeValue(item, seen);
        continue;
      }
      output[key] = serializeValue(item, seen);
    }

    seen.delete(source);
    return output;
  }
  return value;
}

/** Masks an email for public responses (never reveals whether an account exists). */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}
