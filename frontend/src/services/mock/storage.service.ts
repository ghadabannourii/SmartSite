// ============================================================
// SmartSite AI – localStorage persistence helpers
// ============================================================

const STORAGE_PREFIX = 'smartsite_';
const DELAY_MS = 350; // simulated API latency

export function sleep(ms = DELAY_MS): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function storageGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function storageSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Silently fail if localStorage is unavailable
  }
}

export function storageRemove(key: string): void {
  localStorage.removeItem(STORAGE_PREFIX + key);
}

export function storageClear(): void {
  Object.keys(localStorage)
    .filter(k => k.startsWith(STORAGE_PREFIX))
    .forEach(k => localStorage.removeItem(k));
}

// Generates a random ID (uuid-lite)
export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
