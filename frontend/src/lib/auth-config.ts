/**
 * Step 2 configuration for the real NestJS auth integration.
 *
 * `VITE_*` values are public by design: this file contains no secret. The demo
 * provider remains the default, and tests always run in demo mode so the
 * existing u1/u10 mock ecosystem and its 44 tests stay untouched.
 */
export type AuthMode = 'demo' | 'api';

export function authMode(): AuthMode {
  const configured = String(import.meta.env.VITE_AUTH_MODE ?? '')
    .trim()
    .toLowerCase();
  return configured === 'api' ? 'api' : 'demo';
}

export function isApiMode(): boolean {
  // Vitest sets MODE to 'test'; never let an ambient env var switch the suite
  // onto a real HTTP backend.
  return authMode() === 'api' && import.meta.env.MODE !== 'test';
}

export function apiBaseUrl(): string {
  const configured = String(
    import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1',
  ).trim();
  return (configured || 'http://localhost:3000/api/v1').replace(/\/+$/, '');
}

export function recaptchaSiteKey(): string {
  return String(import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? '').trim();
}
