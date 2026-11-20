import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, setTestEnv } from './helpers/test-app.helper.js';

setTestEnv();

// ─── Register + Login ─────────────────────────────────────────────────────────

describe('Auth — register and login flow', () => {
  let app: INestApplication;
  const EMAIL = `auth.login.${Date.now()}@example.com`;
  const PASSWORD = 'StrongPass@2026!';

  beforeAll(async () => {
    app = await createTestApp(`smartsite_auth_login_${Date.now()}`);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('POST /auth/register — creates a CLIENT account and returns masked email', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ firstName: 'Alice', lastName: 'Test', email: EMAIL, phone: '0612345678', password: PASSWORD, captchaToken: 'test-bypass' })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.registered).toBe(true);
    expect(res.body.data.email).toContain('@example.com');
    expect(res.body.data.email).not.toBe(EMAIL);
  });

  it('POST /auth/register — duplicate email returns generic success (no account enumeration)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ firstName: 'Bob', lastName: 'Test', email: EMAIL, phone: '0612345679', password: PASSWORD, captchaToken: 'test-bypass' })
      .expect(201);
    expect(res.body.data.registered).toBe(true);
  });

  it('POST /auth/register — rejects weak password', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ firstName: 'C', lastName: 'D', email: `weak.${Date.now()}@test.com`, phone: '0612000000', password: '123', captchaToken: 'test-bypass' })
      .expect(400);
  });

  it('POST /auth/register — forbids unknown fields (role injection attempt)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ firstName: 'Evil', lastName: 'User', email: `evil.${Date.now()}@test.com`, phone: '0699999999', password: PASSWORD, captchaToken: 'test-bypass', role: 'SUPER_ADMIN' })
      .expect(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /auth/login — requires OTP (no JWT before 2FA)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD, captchaToken: 'test-bypass' })
      .expect(200);

    expect(res.body.data.otpRequired).toBe(true);
    expect(res.body.data.challengeId).toBeTruthy();
    expect(res.body.data.accessToken).toBeUndefined();
  });

  it('POST /auth/login — rejects wrong password with generic error', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: 'WrongPassword@1', captchaToken: 'test-bypass' })
      .expect(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).not.toContain(EMAIL);
  });

  it('POST /auth/login — unknown email returns same generic 401', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@nowhere.com', password: PASSWORD, captchaToken: 'test-bypass' })
      .expect(401);
    expect(res.body.success).toBe(false);
  });

  it('POST /auth/verify-login-otp — rejects wrong OTP code', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD, captchaToken: 'test-bypass' })
      .expect(200);

    const { challengeId } = loginRes.body.data as { challengeId: string };
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-login-otp')
      .send({ challengeId, code: '000000' })
      .expect(400);
    expect(res.body.code).toBe('OTP_INVALID');
  });

  it('POST /auth/login — blocks after 5 failed attempts (lockout >= 30s)', async () => {
    const bruteEmail = `brute.${Date.now()}@example.com`;
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ firstName: 'Brute', lastName: 'Force', email: bruteEmail, phone: '0612345000', password: PASSWORD, captchaToken: 'test-bypass' });

    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: bruteEmail, password: 'WrongPass@1', captchaToken: 'test-bypass' });
    }

    const blocked = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: bruteEmail, password: PASSWORD, captchaToken: 'test-bypass' });

    // lockout returns 423 (Locked) with ACCOUNT_LOCKED code
    expect(blocked.status).toBe(423);
    expect(blocked.body.code).toBe('ACCOUNT_LOCKED');
    // Structured details are returned in the `errors` envelope array.
    const details = (blocked.body.errors?.[0] ?? {}) as { retryAfterSeconds?: number };
    expect(details.retryAfterSeconds ?? 0).toBeGreaterThanOrEqual(30);
  });

  it('GET /auth/me — returns 401 without token', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('GET /users — returns 401 without token', async () => {
    await request(app.getHttpServer()).get('/api/v1/users').expect(401);
  });

  it('GET /projects — returns 401 without token', async () => {
    await request(app.getHttpServer()).get('/api/v1/projects').expect(401);
  });
});

// ─── Forgot / reset password ──────────────────────────────────────────────────

describe('Auth — forgot / reset password flow', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp(`smartsite_auth_reset_${Date.now()}`);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('POST /auth/forgot-password — always returns generic success (no account enumeration)', async () => {
    const res1 = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'doesnotexist@example.com', captchaToken: 'test-bypass' })
      .expect(200);
    expect(res1.body.data.sent).toBe(true);

    const res2 = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'alsonotreal@example.com', captchaToken: 'test-bypass' })
      .expect(200);
    expect(res2.body.data.sent).toBe(true);
    // Responses must be identical to prevent account enumeration
    expect(res1.body.data.sent).toBe(res2.body.data.sent);
  });

  it('POST /auth/reset-password — rejects invalid/expired reset ticket', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ resetTicket: 'aaabbbcccdddeeefffggghhh00000000', newPassword: 'NewStrongPass@2026!', confirmPassword: 'NewStrongPass@2026!' })
      .expect(400);
    expect(res.body.success).toBe(false);
  });
});
