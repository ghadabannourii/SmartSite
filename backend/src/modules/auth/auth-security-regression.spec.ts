import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';
import { hashOtp } from '../../common/utils/crypto.util.js';
import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from './auth.service.js';
import { CAPTCHA_ACTIONS, CaptchaService } from './captcha.service.js';
import { OtpService } from './otp.service.js';
import { TokenService } from './token.service.js';

const USER_ID = '507f1f77bcf86cd799439001';
const CHALLENGE_ID = '507f1f77bcf86cd799439002';
const EMAIL = 'alice@example.com';
const PASSWORD = 'StrongPass@2026!';
const OTP_SECRET = 'test-otp-secret';
const CTX = { ip: '127.0.0.1', userAgent: 'vitest' };

async function expectBusinessError(
  promise: Promise<unknown>,
  code: string,
  status: number,
): Promise<void> {
  try {
    await promise;
    expect.fail('La promesse aurait dû être rejetée.');
  } catch (error) {
    expect(error).toBeInstanceOf(BusinessException);
    expect((error as BusinessException).code).toBe(code);
    expect((error as BusinessException).getStatus()).toBe(status);
  }
}

// ─── #B1 / #B3 / #B5 — AuthService ───────────────────────────────────────────

interface AuthOverrides {
  existingUser?: unknown;
  currentPasswordMatches?: boolean;
  resetRecord?: unknown;
  resetClaimed?: unknown;
}

function makeAuthService(overrides: AuthOverrides = {}) {
  const users = {
    findByEmail: vi.fn().mockResolvedValue(overrides.existingUser ?? null),
    createRegistered: vi
      .fn()
      .mockResolvedValue({ id: USER_ID, email: EMAIL, firstName: 'Alice' }),
    findById: vi.fn().mockResolvedValue({
      id: USER_ID,
      _id: new Types.ObjectId(USER_ID),
      email: EMAIL,
      firstName: 'Alice',
      status: 'active',
      passwordHash: 'stored-hash',
    }),
    setPassword: vi.fn().mockResolvedValue(undefined),
    markLogin: vi.fn().mockResolvedValue(undefined),
    profile: vi.fn().mockResolvedValue({ id: USER_ID }),
  };
  const passwords = {
    verifyDummy: vi.fn().mockResolvedValue(true),
    verify: vi.fn().mockResolvedValue(overrides.currentPasswordMatches ?? false),
    hash: vi.fn().mockResolvedValue('new-hash'),
  };
  const captcha = { assertValid: vi.fn().mockResolvedValue(undefined) };
  const throttle = {
    assertIpNotLocked: vi.fn(),
    assertAccountNotLocked: vi.fn(),
    registerFailure: vi.fn().mockResolvedValue(undefined),
    registerSuccess: vi.fn().mockResolvedValue(undefined),
  };
  const otp = {
    create: vi.fn().mockResolvedValue({ challenge: { id: CHALLENGE_ID }, code: '123456' }),
    verify: vi.fn().mockResolvedValue({ userId: new Types.ObjectId(USER_ID) }),
    findById: vi.fn().mockResolvedValue({
      userId: new Types.ObjectId(USER_ID),
      purpose: 'password_reset',
      resends: 0,
    }),
    resend: vi.fn().mockResolvedValue({
      challenge: { id: CHALLENGE_ID, purpose: 'password_reset', resends: 1 },
      code: '654321',
    }),
    maxResends: vi.fn().mockReturnValue(3),
    expiresInSeconds: vi.fn().mockReturnValue(300),
    resendCooldownSeconds: vi.fn().mockReturnValue(60),
  };
  const tokens = { createSession: vi.fn().mockResolvedValue({ accessToken: 'a' }) };
  const mail = { send: vi.fn().mockResolvedValue(undefined) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const config = { get: vi.fn().mockReturnValue(600) };
  const resetModel = {
    updateMany: vi.fn().mockResolvedValue({}),
    findOne: vi
      .fn()
      .mockResolvedValue(
        overrides.resetRecord === undefined
          ? { _id: 'ticket-1', userId: new Types.ObjectId(USER_ID) }
          : overrides.resetRecord,
      ),
    findOneAndUpdate: vi
      .fn()
      .mockResolvedValue(overrides.resetClaimed === undefined ? { _id: 'ticket-1' } : overrides.resetClaimed),
    create: vi.fn(),
  };
  const service = new AuthService(
    config as never,
    users as never,
    passwords as never,
    {} as never,
    tokens as never,
    otp as never,
    captcha as never,
    throttle as never,
    mail as never,
    audit as never,
    resetModel as never,
  );

  return { service, users, passwords, captcha, otp, tokens, mail, audit, config, resetModel };
}

const REGISTER_DTO = {
  firstName: 'Bob',
  lastName: 'Test',
  email: EMAIL,
  phone: '0612345678',
  password: PASSWORD,
};

describe('#B1 — account enumeration at registration', () => {
  it('returns the exact same response for a new and an existing account', async () => {
    const fresh = makeAuthService();
    const duplicate = makeAuthService({ existingUser: { id: USER_ID, email: EMAIL } });

    const created = await fresh.service.register(REGISTER_DTO as never, CTX);
    const existing = await duplicate.service.register(REGISTER_DTO as never, CTX);

    expect(existing).toEqual(created);
    expect(existing.registered).toBe(true);
    expect(existing.email).toContain('@example.com');
    expect(existing.email).not.toBe(EMAIL);
    expect(duplicate.users.createRegistered).not.toHaveBeenCalled();
    expect(duplicate.passwords.verifyDummy).toHaveBeenCalledTimes(1);
  });

  it('also keeps the identical response when account creation races with a conflict', async () => {
    const fresh = makeAuthService();
    const racing = makeAuthService();
    racing.users.createRegistered.mockRejectedValue(
      new BusinessException(ERROR_CODES.CONFLICT, 'Conflit', 409),
    );

    const created = await fresh.service.register(REGISTER_DTO as never, CTX);
    const conflict = await racing.service.register(REGISTER_DTO as never, CTX);

    expect(conflict).toEqual(created);
  });
});

describe('#B5 — reCAPTCHA action binding', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('passes the endpoint-specific action from AuthService', async () => {
    const h = makeAuthService({ existingUser: { id: USER_ID, status: 'active' } });

    await h.service.register(REGISTER_DTO as never, CTX);
    await h.service.login({ email: EMAIL, password: PASSWORD } as never, CTX).catch(() => undefined);
    await h.service.forgotPassword({ email: EMAIL } as never, CTX);

    expect(h.captcha.assertValid.mock.calls.map((call) => call[2])).toEqual([
      CAPTCHA_ACTIONS.register,
      CAPTCHA_ACTIONS.login,
      CAPTCHA_ACTIONS.forgotPassword,
    ]);
  });

  function captchaWith(payload: Record<string, unknown>): CaptchaService {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ json: async () => ({ success: true, ...payload }) }),
    );
    const config = {
      get: vi.fn((key: string) => {
        if (key === 'recaptcha.enabled') return true;
        if (key === 'recaptcha.secretKey') return 'secret';
        if (key === 'recaptcha.verifyUrl') return 'https://example.test/verify';
        if (key === 'recaptcha.minScore') return 0.5;
        return undefined;
      }),
    };
    return new CaptchaService(config as never);
  }

  it('rejects a v3 token minted for another action', async () => {
    const service = captchaWith({ score: 0.9, action: 'register' });

    await expectBusinessError(
      service.assertValid('token', CTX.ip, CAPTCHA_ACTIONS.login),
      ERROR_CODES.CAPTCHA_FAILED,
      400,
    );
  });

  it('accepts a v3 token minted for the expected action', async () => {
    const service = captchaWith({ score: 0.9, action: CAPTCHA_ACTIONS.login });

    await expect(service.assertValid('token', CTX.ip, CAPTCHA_ACTIONS.login)).resolves.toBeUndefined();
  });

  it('still accepts a v2 checkbox token (no score and no action)', async () => {
    const service = captchaWith({});

    await expect(service.assertValid('token', CTX.ip, CAPTCHA_ACTIONS.login)).resolves.toBeUndefined();
  });
});

describe('#B3 — reset ticket consumed after validation', () => {
  it('does not burn the ticket when the new password is too weak', async () => {
    const h = makeAuthService();

    await expectBusinessError(
      h.service.resetPassword({ resetTicket: 'ticket', password: 'short' } as never, CTX),
      ERROR_CODES.VALIDATION_ERROR,
      400,
    );
    expect(h.resetModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(h.users.setPassword).not.toHaveBeenCalled();
  });

  it('does not burn the ticket when the password is unchanged', async () => {
    const h = makeAuthService({ currentPasswordMatches: true });

    await expect(
      h.service.resetPassword({ resetTicket: 'ticket', password: PASSWORD } as never, CTX),
    ).rejects.toThrow();
    expect(h.resetModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(h.users.setPassword).not.toHaveBeenCalled();
  });

  it('claims the ticket atomically before writing the new password', async () => {
    const h = makeAuthService();

    await expect(
      h.service.resetPassword({ resetTicket: 'ticket', password: PASSWORD } as never, CTX),
    ).resolves.toEqual({ reset: true });

    expect(h.resetModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(h.resetModel.findOneAndUpdate.mock.calls[0]![0]).toMatchObject({
      _id: 'ticket-1',
      usedAt: null,
      expiresAt: { $gt: expect.any(Date) },
    });
    expect(h.users.setPassword).toHaveBeenCalledTimes(1);
    expect(h.resetModel.findOneAndUpdate.mock.invocationCallOrder[0]!).toBeLessThan(
      h.users.setPassword.mock.invocationCallOrder[0]!,
    );
  });

  it('refuses a concurrent claim without changing the password', async () => {
    const h = makeAuthService({ resetClaimed: null });

    await expectBusinessError(
      h.service.resetPassword({ resetTicket: 'ticket', password: PASSWORD } as never, CTX),
      ERROR_CODES.TOKEN_INVALID,
      400,
    );
    expect(h.users.setPassword).not.toHaveBeenCalled();
  });
});

// ─── #B2 — OtpService ────────────────────────────────────────────────────────

interface OtpChallengeOverrides {
  attempts?: number;
  maxAttempts?: number;
  resends?: number;
  lastSentAt?: Date;
  consumedAt?: Date;
}

function otpChallenge(overrides: OtpChallengeOverrides = {}) {
  return {
    _id: new Types.ObjectId(),
    purpose: 'login',
    codeHash: hashOtp('123456', OTP_SECRET),
    attempts: overrides.attempts ?? 0,
    maxAttempts: overrides.maxAttempts ?? 5,
    resends: overrides.resends ?? 0,
    lastSentAt: overrides.lastSentAt ?? new Date(Date.now() - 120_000),
    expiresAt: new Date(Date.now() + 300_000),
    ...(overrides.consumedAt ? { consumedAt: overrides.consumedAt } : {}),
  };
}

function makeOtpService() {
  const config = {
    get: vi.fn((key: string) => {
      const values: Record<string, number> = {
        'otp.ttlSeconds': 300,
        'otp.length': 6,
        'otp.maxAttempts': 5,
        'otp.resendCooldownSeconds': 60,
        'otp.maxResends': 3,
      };
      return values[key];
    }),
    getOrThrow: vi.fn().mockReturnValue(OTP_SECRET),
  };
  const model = {
    updateMany: vi.fn().mockResolvedValue({}),
    create: vi.fn(),
    findById: vi.fn(),
    findOneAndUpdate: vi.fn(),
  };
  return { service: new OtpService(config as never, model as never), model };
}

describe('#B2 — atomic OTP attempt limit', () => {
  it('puts the attempt cap inside the atomic counter update', async () => {
    const { service, model } = makeOtpService();
    model.findById.mockResolvedValueOnce(otpChallenge({ attempts: 0 }));
    model.findOneAndUpdate
      .mockResolvedValueOnce(otpChallenge({ attempts: 1 }))
      .mockResolvedValueOnce(otpChallenge({ attempts: 1, consumedAt: new Date() }));

    await expect(service.verify(CHALLENGE_ID, '123456', 'login')).resolves.toBeDefined();

    expect(model.findOneAndUpdate.mock.calls[0]![0]).toMatchObject({
      consumedAt: { $exists: false },
      attempts: { $lt: 5 },
    });
  });

  it('returns a 429 when a concurrent request already exhausted the attempts', async () => {
    const { service, model } = makeOtpService();
    model.findById
      .mockResolvedValueOnce(otpChallenge({ attempts: 4 }))
      .mockResolvedValueOnce(otpChallenge({ attempts: 5 }));
    model.findOneAndUpdate.mockResolvedValue(null);

    await expectBusinessError(
      service.verify(CHALLENGE_ID, '000000', 'login'),
      ERROR_CODES.OTP_TOO_MANY_ATTEMPTS,
      429,
    );
  });

  it('puts the cooldown and resend cap inside the atomic resend update', async () => {
    const { service, model } = makeOtpService();
    model.findById.mockResolvedValueOnce(otpChallenge());
    model.findOneAndUpdate.mockResolvedValueOnce(otpChallenge({ resends: 1 }));

    await expect(service.resend(CHALLENGE_ID)).resolves.toBeDefined();

    expect(model.findOneAndUpdate.mock.calls[0]![0]).toMatchObject({
      consumedAt: { $exists: false },
      resends: { $lt: 3 },
      lastSentAt: { $lte: expect.any(Date) },
    });
  });
});

// ─── #B4 — TokenService.rotate ───────────────────────────────────────────────

function makeTokenService(userDoc: Record<string, unknown> | null) {
  const stored = {
    _id: new Types.ObjectId(),
    userId: new Types.ObjectId(USER_ID),
    familyId: 'family-1',
    sessionId: 'session-1',
    tokenHash: 'hash',
    revokedAt: null,
    expiresAt: new Date(Date.now() + 3_600_000),
    ip: '127.0.0.1',
    userAgent: 'vitest',
  };
  const userCollection = { findOne: vi.fn().mockResolvedValue(userDoc) };
  const refreshModel = {
    findOne: vi.fn().mockResolvedValue(stored),
    findOneAndUpdate: vi.fn().mockResolvedValue(stored),
    updateOne: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({}),
    create: vi.fn().mockResolvedValue({}),
    countDocuments: vi.fn(),
    find: vi.fn(),
    db: { collection: vi.fn().mockReturnValue(userCollection) },
  };
  const jwt = { signAsync: vi.fn().mockResolvedValue('signed.access.token') };
  const config = {
    get: vi.fn((key: string) => {
      if (key === 'jwt.accessExpiresIn') return '10m';
      if (key === 'jwt.refreshExpiresIn') return '7d';
      return undefined;
    }),
    getOrThrow: vi.fn().mockReturnValue('jwt-secret'),
  };
  return {
    service: new TokenService(jwt as never, config as never, refreshModel as never),
    refreshModel,
    userCollection,
    jwt,
  };
}

describe('#B4 — rotation refuses inactive accounts before writing', () => {
  it('does not issue a new refresh token for an inactive user', async () => {
    const h = makeTokenService({ role: 'CLIENT', status: 'inactive' });

    await expectBusinessError(
      h.service.rotate('raw-refresh-token', CTX.ip, CTX.userAgent),
      ERROR_CODES.TOKEN_INVALID,
      401,
    );
    expect(h.refreshModel.create).not.toHaveBeenCalled();
    expect(h.refreshModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(h.jwt.signAsync).not.toHaveBeenCalled();
    expect(h.refreshModel.updateMany).toHaveBeenCalledWith(
      { familyId: 'family-1', revokedAt: null },
      expect.objectContaining({ $set: expect.objectContaining({ revokedReason: 'user_inactive' }) }),
    );
  });

  it('also refuses a deleted account', async () => {
    const h = makeTokenService({
      role: 'PROJECT_MANAGER',
      status: 'active',
      deletedAt: new Date(),
    });

    await expectBusinessError(
      h.service.rotate('raw-refresh-token'),
      ERROR_CODES.TOKEN_INVALID,
      401,
    );
    expect(h.refreshModel.create).not.toHaveBeenCalled();
  });

  it('rotates normally for an active user using the live role', async () => {
    const h = makeTokenService({ role: 'PROJECT_MANAGER', status: 'active' });

    const result = await h.service.rotate('raw-refresh-token');

    expect(h.refreshModel.create).toHaveBeenCalledTimes(1);
    expect(result.role).toBe('PROJECT_MANAGER');
    expect(h.jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'PROJECT_MANAGER', sub: USER_ID }),
      expect.anything(),
    );
  });
});

// ─── #F7 — reset challenge reference reaches only the mailbox ────────────────

describe('#F7 — reset challenge reference delivery', () => {
  it('puts the real challenge id in the email but never in the HTTP response', async () => {
    const h = makeAuthService({
      existingUser: {
        id: USER_ID,
        _id: new Types.ObjectId(USER_ID),
        email: EMAIL,
        firstName: 'Alice',
        status: 'active',
      },
    });

    const result = await h.service.forgotPassword({ email: EMAIL } as never, CTX);

    expect(result).toEqual({
      sent: true,
      message: 'Si un compte existe avec cet email, un code de réinitialisation a été envoyé.',
    });
    expect(JSON.stringify(result)).not.toContain(CHALLENGE_ID);
    expect(h.mail.send).toHaveBeenCalledWith(
      'reset-password',
      EMAIL,
      expect.objectContaining({ code: '123456', challengeId: CHALLENGE_ID }),
    );
  });

  it('keeps the exact generic response and sends no mail for an unknown account', async () => {
    const known = makeAuthService({
      existingUser: {
        id: USER_ID,
        _id: new Types.ObjectId(USER_ID),
        email: EMAIL,
        firstName: 'Alice',
        status: 'active',
      },
    });
    const unknown = makeAuthService();

    const knownResult = await known.service.forgotPassword({ email: EMAIL } as never, CTX);
    const unknownResult = await unknown.service.forgotPassword({ email: EMAIL } as never, CTX);

    expect(unknownResult).toEqual(knownResult);
    expect(unknown.mail.send).not.toHaveBeenCalled();
    expect(unknown.otp.create).not.toHaveBeenCalled();
  });

  it('sends the reference on a password_reset resend, but not on a login resend', async () => {
    const h = makeAuthService();

    await h.service.resendOtp({ challengeId: CHALLENGE_ID } as never, CTX);
    expect(h.mail.send).toHaveBeenLastCalledWith(
      'reset-password',
      EMAIL,
      expect.objectContaining({ code: '654321', challengeId: CHALLENGE_ID }),
    );

    h.otp.findById.mockResolvedValue({
      userId: new Types.ObjectId(USER_ID),
      purpose: 'login',
      resends: 0,
    });
    h.otp.resend.mockResolvedValue({
      challenge: { id: CHALLENGE_ID, purpose: 'login', resends: 1 },
      code: '111111',
    });
    await h.service.resendOtp({ challengeId: CHALLENGE_ID } as never, CTX);
    expect(h.mail.send).toHaveBeenLastCalledWith(
      'login-otp',
      EMAIL,
      expect.not.objectContaining({ challengeId: expect.anything() }),
    );
  });
});
