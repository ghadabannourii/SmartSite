import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { argon2id } from 'argon2';
import { createHash, createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PasswordService } from '../security/password.service.js';
import {
  generateNumericCode,
  hashOtp,
  randomNumericId,
  randomToken,
  sha256,
  verifyOtpHash,
} from './crypto.util.js';
import { validatePasswordPolicy } from './password-policy.util.js';

// Argon2 hashing is intentionally non-deterministic; the crypto primitives are
// mocked with vi.fn() so the security service orchestration is deterministic.
const argon2Mocks = vi.hoisted(() => ({
  hash: vi.fn(),
  verify: vi.fn(),
}));

vi.mock('argon2', async () => {
  const actual = await vi.importActual<typeof import('argon2')>('argon2');
  return {
    ...actual,
    hash: argon2Mocks.hash,
    verify: argon2Mocks.verify,
  };
});

function configWith(values: Record<string, number | undefined> = {}): ConfigService {
  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('crypto.util', () => {
  it('hashes and verifies OTPs with a keyed HMAC', () => {
    const code = '123456';
    const secret = 'otp-secret';
    const expected = createHmac('sha256', secret).update(code).digest('hex');

    expect(hashOtp(code, secret)).toBe(expected);
    expect(verifyOtpHash(code, expected, secret)).toBe(true);
    expect(verifyOtpHash('000000', expected, secret)).toBe(false);
    expect(verifyOtpHash(code, expected, 'other-secret')).toBe(false);
    expect(verifyOtpHash(code, '00', secret)).toBe(false);
  });

  it('computes stable sha256 digests', () => {
    expect(sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('formats random codes and tokens without assuming their values', () => {
    expect(generateNumericCode()).toMatch(/^\d{6}$/);
    expect(generateNumericCode(4)).toMatch(/^\d{4}$/);
    expect(randomNumericId()).toMatch(/^\d{6}$/);
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken(16)).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });
});

describe('PasswordService (mocked argon2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    argon2Mocks.hash.mockResolvedValue('HASH');
    argon2Mocks.verify.mockResolvedValue(true);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses configured argon2 parameters when present', async () => {
    const service = new PasswordService(
      configWith({ 'argon2.memoryCost': 65_536, 'argon2.timeCost': 3, 'argon2.parallelism': 2 }),
    );

    await expect(service.hash('secret')).resolves.toBe('HASH');
    expect(argon2Mocks.hash).toHaveBeenCalledWith('secret', {
      type: argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 2,
    });
  });

  it('falls back to the documented default argon2 parameters', async () => {
    const service = new PasswordService(configWith());

    await service.hash('secret');
    expect(argon2Mocks.hash).toHaveBeenCalledWith('secret', {
      type: argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });
  });

  it('returns false instead of throwing when verification fails', async () => {
    argon2Mocks.verify.mockRejectedValueOnce(new Error('corrupt hash'));
    const service = new PasswordService(configWith());

    await expect(service.verify('corrupt', 'secret')).resolves.toBe(false);
    expect(argon2Mocks.verify).toHaveBeenCalledWith('corrupt', 'secret');
  });

  it('caches a single dummy hash for unknown accounts and always returns false', async () => {
    argon2Mocks.hash.mockResolvedValue('DUMMY');
    const service = new PasswordService(configWith());

    await expect(service.verifyDummy('first-guess')).resolves.toBe(false);
    await expect(service.verifyDummy('second-guess')).resolves.toBe(false);

    expect(argon2Mocks.hash).toHaveBeenCalledTimes(1);
    expect(argon2Mocks.verify).toHaveBeenCalledTimes(2);
    expect(argon2Mocks.verify).toHaveBeenNthCalledWith(1, 'DUMMY', 'first-guess');
    expect(argon2Mocks.verify).toHaveBeenNthCalledWith(2, 'DUMMY', 'second-guess');
  });
});

describe('password-policy.util (pure invariants)', () => {
  it('enforces the default minimum length and three-of-four character classes', () => {
    expect(validatePasswordPolicy('Ab1!')).toEqual([
      'Le mot de passe doit contenir au moins 10 caractères.',
    ]);
    expect(validatePasswordPolicy('abcdefghij')).toEqual([
      'Le mot de passe doit contenir au moins trois des quatre catégories : minuscule, majuscule, chiffre, caractère spécial.',
    ]);
    expect(validatePasswordPolicy('Abcdefghij')).toEqual([
      'Le mot de passe doit contenir au moins trois des quatre catégories : minuscule, majuscule, chiffre, caractère spécial.',
    ]);
  });

  it('is deterministic and treats email local parts case-insensitively', () => {
    const options = { email: 'User@Example.COM', minLength: 10 };
    const password = 'User!2026Secure';

    const first = validatePasswordPolicy(password, options);
    const second = validatePasswordPolicy(password, options);

    expect(first).toEqual(second);
    expect(first).toContain('Le mot de passe ne doit pas contenir votre adresse email.');
    expect(options).toEqual({ email: 'User@Example.COM', minLength: 10 });
  });
});
