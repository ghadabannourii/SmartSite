/**
 * Throttle presets shared by the global guard and the auth decorators.
 *
 * `@Throttle()` is evaluated when the module is imported, so the presets are
 * read from the environment at startup. This keeps `THROTTLE_AUTH_LIMIT` and
 * `THROTTLE_LIMIT` meaningful instead of silently falling back to hardcoded
 * values (which broke the FastAPI session introspection burst).
 */

export function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function ttlMs(): number {
  return positiveInt(process.env.THROTTLE_TTL_SECONDS, 60) * 1000;
}

export function authThrottle() {
  return { default: { limit: positiveInt(process.env.THROTTLE_AUTH_LIMIT, 10), ttl: ttlMs() } };
}

/** Sensitive public routes stay stricter than login, even when QA raises limits. */
export function strictThrottle() {
  return {
    default: {
      limit: Math.max(1, Math.floor(authThrottle().default.limit / 2)),
      ttl: ttlMs(),
    },
  };
}

export function refreshThrottle() {
  return { default: { limit: authThrottle().default.limit * 3, ttl: ttlMs() } };
}

/**
 * Service-to-service introspection is called once per FastAPI request and must
 * follow the global API limit, not the public login limit.
 */
export function internalThrottle() {
  return { default: { limit: positiveInt(process.env.THROTTLE_LIMIT, 120), ttl: ttlMs() } };
}
