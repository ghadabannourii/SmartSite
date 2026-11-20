import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '@/types';
import { authApiService, mapPublicUser, type ApiPublicUser } from './auth.api-service';
import { clearAccessToken, getAccessToken } from '@/lib/auth-token';

const BASE = 'https://api.example.test/api/v1';
const AUTH_SESSION_KEY = 'auth_session';

function ok(data: unknown): Response {
  return new Response(JSON.stringify({ success: true, message: 'ok', data, meta: null }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fail(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ success: false, code, message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const apiUser: ApiPublicUser = {
  id: '65f0c3a2b9d4e8f1a2b3c4d5',
  firstName: 'Sara',
  lastName: 'Benali',
  email: 'sara@smartsite.tn',
  phone: '+216 12 345 678',
  role: 'PROJECT_MANAGER' as UserRole,
  status: 'active',
  assignedProjects: ['65f0c3a2b9d4e8f1a2b3c4e6'],
  clientId: '65f0c3a2b9d4e8f1a2b3c4e7',
  employeeId: '65f0c3a2b9d4e8f1a2b3c4e8',
  emailVerified: true,
  mustChangePassword: false,
  lastLogin: '2026-11-20T10:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  permissions: ['projects.read', 'tasks.read'],
};

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', BASE);
  vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', 'public-site-key');
  window.grecaptcha = {
    ready: (callback) => callback(),
    execute: vi.fn().mockResolvedValue('captcha-token'),
  };
  clearAccessToken();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearAccessToken();
  delete window.grecaptcha;
});

describe('API auth provider — login and OTP', () => {
  it('starts login with a challenge and never stores a user or token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({
        otpRequired: true,
        challengeId: '65f0c3a2b9d4e8f1a2b3c4d5',
        expiresIn: 300,
        resendCooldown: 60,
        email: 's***@smartsite.tn',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authApiService.login('sara@smartsite.tn', 'Strong@2026!');

    expect(result.success).toBe(true);
    expect(result.challenge).toEqual({
      challengeId: '65f0c3a2b9d4e8f1a2b3c4d5',
      expiresIn: 300,
      resendCooldown: 60,
      email: 's***@smartsite.tn',
    });
    expect(result.user).toBeUndefined();
    expect(getAccessToken()).toBeNull();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${BASE}/auth/login`);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toContain('"email":"sara@smartsite.tn"');
    expect(window.grecaptcha?.execute).toHaveBeenCalledWith('public-site-key', { action: 'login' });
  });

  it('turns a 401 invalid-credentials response into a form error without refreshing', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      fail(401, 'INVALID_CREDENTIALS', 'Email ou mot de passe incorrect.'),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authApiService.login('sara@smartsite.tn', 'wrong');

    expect(result).toEqual({
      success: false,
      error: 'Email ou mot de passe incorrect.',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stores the access token and maps the backend profile on OTP verification', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({
        user: apiUser,
        tokens: { accessToken: 'access-123', tokenType: 'Bearer', accessExpiresIn: 900 },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authApiService.verifyLoginOtp('65f0c3a2b9d4e8f1a2b3c4d5', '123456');

    expect(result.success).toBe(true);
    expect(getAccessToken()).toBe('access-123');
    expect(result.user).toMatchObject({
      id: '65f0c3a2b9d4e8f1a2b3c4d5',
      email: 'sara@smartsite.tn',
      permissions: ['projects.read', 'tasks.read'],
      status: 'active',
    });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      '{"challengeId":"65f0c3a2b9d4e8f1a2b3c4d5","code":"123456"}',
    );
    expect(window.localStorage.getItem('smartsite_auth')).toBeNull();
  });

  it('resends a login code and returns the new cooldown', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        ok({ sent: true, expiresIn: 300, resendCooldown: 90, resendsRemaining: 2 }),
      ),
    );

    await expect(authApiService.resendLoginOtp('65f0c3a2b9d4e8f1a2b3c4d5')).resolves.toEqual({
      success: true,
      sent: true,
      expiresIn: 300,
      resendCooldown: 90,
      resendsRemaining: 2,
    });
  });
});

describe('API auth provider — registration and password reset', () => {
  it('registers without signing in and uses the register CAPTCHA action', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({ registered: true, message: 'Si les informations sont valides, un email a été envoyé.', email: 's***@smartsite.tn' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authApiService.register({
      firstName: 'Sara',
      lastName: 'Benali',
      email: 'sara@smartsite.tn',
      password: 'Strong@2026!',
      phone: '+216 12 345 678',
    });

    expect(result.success).toBe(true);
    expect(result.user).toBeUndefined();
    expect(result.message).toContain('email');
    expect(getAccessToken()).toBeNull();
    expect(window.grecaptcha?.execute).toHaveBeenCalledWith('public-site-key', { action: 'register' });
  });

  it('requests a reset with the forgot_password action and no challenge reference', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({ sent: true, message: 'Si un compte existe avec cet email, un code a été envoyé.' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authApiService.requestPasswordReset('sara@smartsite.tn');

    expect(result.success).toBe(true);
    expect(result.message).toContain('Si un compte existe');
    expect(fetchMock.mock.calls[0]?.[1]?.body).not.toContain('challengeId');
    expect(window.grecaptcha?.execute).toHaveBeenCalledWith('public-site-key', {
      action: 'forgot_password',
    });
  });

  it('exchanges a reset OTP for a ticket then submits it with the new password', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(ok({ resetTicket: 'reset-ticket-123', expiresIn: 600 }))
      .mockResolvedValueOnce(ok({ reset: true }));
    vi.stubGlobal('fetch', fetchMock);

    const verified = await authApiService.verifyResetOtp('65f0c3a2b9d4e8f1a2b3c4d5', '654321');
    expect(verified).toEqual({
      success: true,
      resetTicket: 'reset-ticket-123',
      expiresIn: 600,
    });

    await expect(authApiService.resetPassword('reset-ticket-123', 'NewStrong@2026!')).resolves.toEqual({
      success: true,
    });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      '{"challengeId":"65f0c3a2b9d4e8f1a2b3c4d5","code":"654321"}',
    );
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string)).toMatchObject({
      resetTicket: 'reset-ticket-123',
      password: 'NewStrong@2026!',
    });
  });
});

describe('API auth provider — session lifecycle', () => {
  it('changes the password from the bearer session, ignoring the passed id', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ changed: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      authApiService.changePassword('u1', 'Old@2026!', 'New@2026!'),
    ).resolves.toEqual({ success: true });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${BASE}/auth/change-password`);
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)).toEqual({
      currentPassword: 'Old@2026!',
      newPassword: 'New@2026!',
      confirm: 'New@2026!',
    });
  });

  it('reads the profile from /auth/me without consulting the demo matrix', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok({ user: apiUser, permissions: apiUser.permissions, activeSessions: 1 })));

    const user = await authApiService.me();

    expect(user.id).toBe('65f0c3a2b9d4e8f1a2b3c4d5');
    expect(user.permissions).toEqual(['projects.read', 'tasks.read']);
    expect(user.permissions.length).toBeLessThan(54);
  });

  it('clears the token after logout even if the HTTP call fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fail(401, 'TOKEN_INVALID', 'expiré')));

    await authApiService.logoutAsync();

    expect(getAccessToken()).toBeNull();
  });

  it('keeps demo-only contract members inert in API mode', async () => {
    expect(await authApiService.loginAsRole('SUPER_ADMIN')).toBeNull();
    expect(authApiService.getSession()).toBeNull();
    expect(authApiService.startSession(mapPublicUser(apiUser)).token).toBe('');
    expect(window.localStorage.getItem(AUTH_SESSION_KEY)).toBeNull();
  });
});
