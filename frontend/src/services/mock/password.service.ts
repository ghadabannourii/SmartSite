// ============================================================
// SmartSite AI – Demo-only password hashing
// No real credentials are ever stored in clear text in the browser.
// A future NestJS/JWT integration replaces this service entirely.
// ============================================================
import { storageGet, storageSet, storageRemove } from './storage.service';

const CREDENTIALS_KEY = 'credentials';

export interface StoredCredential {
  salt: string;
  hash: string;
  algorithm: 'SHA-256' | 'demo-fallback';
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/** Deterministic fallback for test runtimes without Web Crypto; never plaintext. */
function fallbackHash(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0').repeat(8);
}

async function digest(value: string): Promise<{ hash: string; algorithm: StoredCredential['algorithm'] }> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(value);
    const result = await crypto.subtle.digest('SHA-256', bytes);
    return {
      hash: Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, '0')).join(''),
      algorithm: 'SHA-256',
    };
  }
  return { hash: fallbackHash(value), algorithm: 'demo-fallback' };
}

function all(): Record<string, StoredCredential> {
  // Drop the legacy clear-text store if an old demo build left it behind.
  storageRemove('passwords');
  const value = storageGet<Record<string, StoredCredential>>(CREDENTIALS_KEY, {}, v =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
  );
  return value;
}

export const demoCredentials = {
  async set(email: string, password: string): Promise<void> {
    const salt = randomSalt();
    const { hash, algorithm } = await digest(`${salt}:${password}`);
    storageSet(CREDENTIALS_KEY, {
      ...all(),
      [email.trim().toLowerCase()]: { salt, hash, algorithm },
    });
  },

  async verify(email: string, password: string): Promise<boolean> {
    const record = all()[email.trim().toLowerCase()];
    if (!record) return false;
    const { hash } = await digest(`${record.salt}:${password}`);
    return hash === record.hash;
  },

  has(email: string): boolean {
    return Boolean(all()[email.trim().toLowerCase()]);
  },
};
