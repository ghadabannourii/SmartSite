import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Cryptographically secure numeric OTP, zero-padded to `length`. */
export function generateNumericCode(length = 6): string {
  const max = 10 ** length;
  return randomInt(0, max).toString().padStart(length, '0');
}

/** Keyed hash so a database dump alone cannot brute-force OTP codes offline. */
export function hashOtp(code: string, secret: string): string {
  return createHmac('sha256', secret).update(code).digest('hex');
}

export function verifyOtpHash(code: string, expectedHash: string, secret: string): boolean {
  const actual = Buffer.from(hashOtp(code, secret), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function randomNumericId(length = 6): string {
  return generateNumericCode(length);
}
