import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/types';

const api = vi.hoisted(() => ({
  login: vi.fn(),
  verifyLoginOtp: vi.fn(),
  resendLoginOtp: vi.fn(),
  register: vi.fn(),
  requestPasswordReset: vi.fn(),
  verifyResetOtp: vi.fn(),
  resetPassword: vi.fn(),
  changePassword: vi.fn(),
  me: vi.fn(),
  logoutAsync: vi.fn(),
  loginAsRole: vi.fn(),
  usersUpdate: vi.fn(),
}));

vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, authMode: () => 'api' as const, isApiMode: () => true };
});
vi.mock('@/services/api/auth.api-service', () => ({ authApiService: api }));
vi.mock('@/services/api/users.api-service', () => ({
  usersApiService: {
    update: api.usersUpdate,
    list: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    toggleStatus: vi.fn(),
    delete: vi.fn(),
    peekAll: () => [],
    peekByEmail: () => null,
  },
}));

import { useAuthStore } from '@/stores/auth-store';
import { usersMockService } from '@/services/mock/users.mock-service';

const backendUser: User = {
  id: '65f0c3a2b9d4e8f1a2b3c4d5',
  firstName: 'Sara',
  lastName: 'Benali',
  email: 'sara@smartsite.tn',
  phone: '+216 12 345 678',
  role: 'SUPER_ADMIN',
  status: 'active',
  assignedProjects: [],
  // Deliberately narrow: the local SUPER_ADMIN matrix grants all 54 rights.
  permissions: ['projects.read'],
  createdAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    expiresAt: undefined,
    isRestoring: false,
    loginChallenge: null,
    resetChallenge: null,
  });
});

describe('auth store — API mode login', () => {
  it('opens an OTP challenge instead of authenticating immediately', async () => {
    api.login.mockResolvedValue({
      success: true,
      challenge: {
        challengeId: '65f0c3a2b9d4e8f1a2b3c4d5',
        expiresIn: 300,
        resendCooldown: 60,
        email: 's***@smartsite.tn',
      },
    });

    const result = await useAuthStore.getState().login('sara@smartsite.tn', 'Strong@2026!');

    expect(result).toMatchObject({ success: true, otpRequired: true });
    expect(api.login).toHaveBeenCalledWith('sara@smartsite.tn', 'Strong@2026!');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().loginChallenge).toMatchObject({
      challengeId: '65f0c3a2b9d4e8f1a2b3c4d5',
      email: 's***@smartsite.tn',
    });
  });

  it('verifies the OTP and uses server permissions, not the editable local matrix', async () => {
    useAuthStore.setState({
      loginChallenge: {
        challengeId: '65f0c3a2b9d4e8f1a2b3c4d5',
        expiresIn: 300,
        resendCooldown: 60,
        email: 's***@smartsite.tn',
      },
    });
    api.verifyLoginOtp.mockResolvedValue({ success: true, user: backendUser });

    const result = await useAuthStore.getState().verifyLoginOtp('123456');

    expect(result).toEqual({ success: true });
    expect(api.verifyLoginOtp).toHaveBeenCalledWith('65f0c3a2b9d4e8f1a2b3c4d5', '123456');
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user?.id).toBe('65f0c3a2b9d4e8f1a2b3c4d5');
    expect(state.user?.permissions).toEqual(['projects.read']);
    expect(state.loginChallenge).toBeNull();
    expect(state.hasPermission('projects.read')).toBe(true);
    expect(state.hasPermission('projects.delete')).toBe(false);
    expect(state.hasAnyPermission(['users.delete', 'projects.read'])).toBe(true);
  });

  it('refreshes the challenge countdown and can cancel it', async () => {
    useAuthStore.setState({
      loginChallenge: {
        challengeId: '65f0c3a2b9d4e8f1a2b3c4d5',
        expiresIn: 300,
        resendCooldown: 60,
        email: 's***@smartsite.tn',
      },
    });
    api.resendLoginOtp.mockResolvedValue({
      success: true,
      expiresIn: 300,
      resendCooldown: 90,
      resendsRemaining: 2,
    });

    const result = await useAuthStore.getState().resendLoginOtp();

    expect(result).toEqual({
      success: true,
      resendCooldown: 90,
      resendsRemaining: 2,
    });
    expect(useAuthStore.getState().loginChallenge?.resendCooldown).toBe(90);
    useAuthStore.getState().cancelLoginOtp();
    expect(useAuthStore.getState().loginChallenge).toBeNull();
  });
});

describe('auth store — API mode session lifecycle', () => {
  it('registers without opening a session', async () => {
    api.register.mockResolvedValue({ success: true, message: 'Vérifiez votre email.' });

    const result = await useAuthStore.getState().register({
      firstName: 'Sara',
      lastName: 'Benali',
      email: 'sara@smartsite.tn',
      password: 'Strong@2026!',
    });

    expect(result).toEqual({ success: true, message: 'Vérifiez votre email.' });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('restores the session from /auth/me and clears it on failure', async () => {
    api.me.mockResolvedValueOnce(backendUser);
    expect(await useAuthStore.getState().restoreSession()).toBe(true);
    expect(useAuthStore.getState().user?.id).toBe(backendUser.id);
    expect(useAuthStore.getState().isRestoring).toBe(false);

    api.me.mockRejectedValueOnce(new Error('Session expirée'));
    expect(await useAuthStore.getState().restoreSession()).toBe(false);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('disables demo role shortcuts and updates the profile through /users only', async () => {
    expect(await useAuthStore.getState().loginAsRole('SUPER_ADMIN')).toBe(false);
    expect(api.loginAsRole).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    useAuthStore.setState({ user: backendUser, isAuthenticated: true });
    const updateSpy = vi.spyOn(usersMockService, 'update');
    api.usersUpdate.mockResolvedValueOnce({ ...backendUser, firstName: 'Autre' });

    await useAuthStore.getState().updateUser({ firstName: 'Autre' });

    expect(api.usersUpdate).toHaveBeenCalledWith(backendUser.id, { firstName: 'Autre' });
    expect(updateSpy).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user?.firstName).toBe('Autre');
    updateSpy.mockRestore();
  });

  it('revokes the HTTP session and clears local state on logout', async () => {
    useAuthStore.setState({ user: backendUser, isAuthenticated: true });
    api.logoutAsync.mockResolvedValue(undefined);

    await useAuthStore.getState().logout();

    expect(api.logoutAsync).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      isAuthenticated: false,
      loginChallenge: null,
      resetChallenge: null,
    });
  });
});

describe('auth store — password reset', () => {
  it('records the generic request and never invents a challengeId', async () => {
    api.requestPasswordReset.mockResolvedValue({
      success: true,
      message: 'Si un compte existe avec cet email, un code a été envoyé.',
    });

    const result = await useAuthStore.getState().requestPasswordReset('sara@smartsite.tn');

    expect(result.success).toBe(true);
    expect(useAuthStore.getState().resetChallenge).toEqual({ email: 'sara@smartsite.tn' });
    // #F7: no reference in the API response and none stored by the client.
    expect(useAuthStore.getState().resetChallenge).not.toHaveProperty('challengeId');
    expect(
      (await useAuthStore.getState().verifyResetOtp('123456', '')).success,
    ).toBe(false);
    expect(api.verifyResetOtp).not.toHaveBeenCalled();
  });

  it('exchanges the reference typed from the email, then submits the ticket', async () => {
    const reference = '65f0c3a2b9d4e8f1a2b3c4d5';
    useAuthStore.setState({ resetChallenge: { email: 'sara@smartsite.tn' } });
    api.verifyResetOtp.mockResolvedValue({
      success: true,
      resetTicket: 'reset-ticket-123',
      expiresIn: 600,
    });
    api.resetPassword.mockResolvedValue({ success: true });

    expect((await useAuthStore.getState().verifyResetOtp('654321', reference)).success).toBe(true);
    expect(api.verifyResetOtp).toHaveBeenCalledWith(reference, '654321');
    expect(useAuthStore.getState().resetChallenge?.resetTicket).toBe('reset-ticket-123');
    expect((await useAuthStore.getState().resetPassword('NewStrong@2026!')).success).toBe(true);
    expect(api.resetPassword).toHaveBeenCalledWith('reset-ticket-123', 'NewStrong@2026!');
    expect(useAuthStore.getState().resetChallenge).toBeNull();
  });

  it('rejects a malformed reference without calling the API', async () => {
    expect(
      (await useAuthStore.getState().verifyResetOtp('654321', 'not-an-object-id')).success,
    ).toBe(false);
    expect(api.verifyResetOtp).not.toHaveBeenCalled();
  });
});
