// ============================================================
// SmartSite AI – localStorage persistence helpers
// ============================================================

const STORAGE_PREFIX = 'smartsite_';
const DELAY_MS = 350; // simulated API latency

export function sleep(ms = DELAY_MS): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Reads a persisted value. Corrupted JSON *and* values whose shape does not
 * match the caller's expectation both fall back to the provided default.
 */
export function storageGet<T>(key: string, fallback: T, isValid?: (value: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (isValid && !isValid(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function storageSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch (error) {
    // Quota errors must be visible: silently dropping business data is worse.
    console.warn(`[SmartSite AI] Unable to persist "${key}":`, error);
  }
}

export function storageRemove(key: string): void {
  try {
    localStorage.removeItem(STORAGE_PREFIX + key);
  } catch (error) {
    console.warn(`[SmartSite AI] Unable to remove "${key}":`, error);
  }
}

function prefixedKeys(): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
  } catch (error) {
    console.warn('[SmartSite AI] Unable to enumerate localStorage:', error);
  }
  return keys;
}

/** Removes every `smartsite_*` key except the ones explicitly preserved. */
export function storageClear(preserve: string[] = []): void {
  const kept = new Set(preserve.map(key => key.startsWith(STORAGE_PREFIX) ? key : STORAGE_PREFIX + key));
  prefixedKeys()
    .filter(key => !kept.has(key))
    .forEach(key => storageRemove(key.slice(STORAGE_PREFIX.length)));
}

// Generates a random ID (uuid-lite)
export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
