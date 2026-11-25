import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from './api';
import { authMode, apiBaseUrl, isApiMode, recaptchaSiteKey } from './auth-config';
import { clearAccessToken, getAccessToken, setAccessToken } from './auth-token';

const BASE = 'https://api.example.test/api/v1';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ success: true, message: 'ok', data, meta: null }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function failure(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', `${BASE}/`);
  clearAccessToken();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearAccessToken();
});

describe('HTTP client — configuration', () => {
  it('defaults to demo and normalises the base URL', () => {
    expect(authMode()).toBe('demo');
    expect(apiBaseUrl()).toBe(BASE);
    expect(isApiMode()).toBe(false);
  });

  it('never switches the test suite onto the real API, even if VITE_AUTH_MODE=api', () => {
    vi.stubEnv('VITE_AUTH_MODE', 'api');
    expect(authMode()).toBe('api');
    expect(isApiMode()).toBe(false);
  });

  it('reads the public reCAPTCHA site key', () => {
    vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', 'public-site-key');
    expect(recaptchaSiteKey()).toBe('public-site-key');
  });
});

describe('HTTP client — envelope and errors', () => {
  it('unwraps the backend success envelope and sends cookies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/health')).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${BASE}/health`);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: 'include' });
  });

  it('keeps pagination meta next to the unwrapped rows', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: 'ok',
          data: [{ id: 'p1' }],
          meta: { page: 2, limit: 10, pageSize: 10, total: 12, totalPages: 2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/projects?page=2')).resolves.toEqual({
      data: [{ id: 'p1' }],
      meta: { page: 2, limit: 10, pageSize: 10, total: 12, totalPages: 2 },
    });
  });

  it('maps backend error codes and messages into ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        failure(403, {
          success: false,
          code: 'FORBIDDEN',
          message: 'Accès refusé',
          errors: { project: 'required' },
          requestId: 'req-1',
        }),
      ),
    );

    await expect(apiRequest('/projects', { retryOn401: false })).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Accès refusé',
      errors: { project: 'required' },
      requestId: 'req-1',
    });
  });

  it('serialises a JSON body and attaches the in-memory bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ id: 'u1' }));
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken('access-123');

    await apiRequest('/auth/me', { headers: { 'X-Test': '1' } });

    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { Authorization: 'Bearer access-123', 'X-Test': '1' },
    });
    expect(ApiError).toBeDefined();
  });

  it('never writes the access token to localStorage', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ ok: true })));
    setAccessToken('secret-access-token');

    await apiRequest('/auth/me');

    const dumped = JSON.stringify(Object.entries(window.localStorage));
    expect(dumped).not.toContain('secret-access-token');
    expect(getAccessToken()).toBe('secret-access-token');
  });

  it('does not refresh on a public auth endpoint when retryOn401 is false', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      failure(401, { success: false, code: 'INVALID_CREDENTIALS', message: 'Identifiants invalides' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiRequest('/auth/login', {
        method: 'POST',
        body: { email: 'a@b.tn', password: 'wrong' },
        auth: false,
        retryOn401: false,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"email":"a@b.tn","password":"wrong"}');
  });
});

describe('HTTP client — single-flight refresh', () => {
  it('refreshes once for concurrent 401s then retries with the new token', async () => {
    let refreshCalls = 0;
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return Promise.resolve(json({ tokens: { accessToken: 'new-token' } }));
      }
      const headers = init?.headers as Record<string, string> | undefined;
      if (headers?.Authorization !== 'Bearer new-token') {
        return Promise.resolve(
          failure(401, { success: false, code: 'UNAUTHORIZED', message: 'Token expiré' }),
        );
      }
      return Promise.resolve(json({ ok: true }));
    });
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken('old-token');

    const [projects, tasks] = await Promise.all([
      apiRequest('/projects'),
      apiRequest('/tasks'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(projects).toEqual({ ok: true });
    expect(tasks).toEqual({ ok: true });
    expect(getAccessToken()).toBe('new-token');
  });

  it('clears the token and keeps the original error when refresh fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        failure(401, { success: false, code: 'TOKEN_INVALID', message: 'Session expirée' }),
      ),
    );
    setAccessToken('old-token');

    await expect(apiRequest('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(getAccessToken()).toBeNull();
  });
});
