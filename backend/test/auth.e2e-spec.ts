import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/modules/auth/token.service.js';
import { MailService } from '../src/modules/mail/mail.service.js';
import {
  createTestApp,
  seedAndMintToken,
  setTestEnv,
} from './helpers/test-app.helper.js';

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
    expect(res1.body.data).toEqual(res2.body.data);
    // #F7: the challenge reference belongs to the email channel only.
    expect(res1.body.data).not.toHaveProperty('challengeId');
    expect(res2.body.data).not.toHaveProperty('challengeId');
  });

  it('POST /auth/verify-reset-otp — uses the real reference delivered by email (#F7)', async () => {
    const mail = app.get(MailService);
    mail.clearMemoryOutbox();
    const email = `reset.f7.${Date.now()}@example.com`;

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        firstName: 'F7',
        lastName: 'Test',
        email,
        phone: '0612345678',
        password: 'StrongPass@2026!',
        captchaToken: 'test-bypass',
      })
      .expect(201);

    const forgot = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email, captchaToken: 'test-bypass' })
      .expect(200);
    expect(forgot.body.data).not.toHaveProperty('challengeId');

    const message = mail
      .getMemoryOutbox()
      .find((item) => item.to === email && item.text.includes('Référence de réinitialisation'));
    expect(message).toBeDefined();

    const text = message?.text ?? '';
    const reference = text.match(/Référence de réinitialisation : ([a-f0-9]{24})/)?.[1];
    const code = text.match(/Code : (\d{4,8})/)?.[1];
    expect(reference).toBeTruthy();
    expect(code).toBeTruthy();

    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-reset-otp')
      .send({ challengeId: reference, code })
      .expect(200);
    expect(verified.body.data.resetTicket).toBeTruthy();

    // The same challenge cannot be replayed, and a malformed reference is rejected.
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-reset-otp')
      .send({ challengeId: reference, code })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-reset-otp')
      .send({ challengeId: 'not-an-object-id', code })
      .expect(400);
  });

  it('POST /auth/reset-password — rejects invalid/expired reset ticket', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ resetTicket: 'aaabbbcccdddeeefffggghhh00000000', newPassword: 'NewStrongPass@2026!', confirmPassword: 'NewStrongPass@2026!' })
      .expect(400);
    expect(res.body.success).toBe(false);
  });
});

// ─── Internal session introspection (FastAPI sid check) ──────────────────────

describe('Auth — internal session introspection', () => {
  let app: INestApplication;
  const internalToken = 'internal-service-test-token-32-chars!!';

  beforeAll(async () => {
    app = await createTestApp(`smartsite_auth_introspect_${Date.now()}`);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('POST /auth/internal/session — reports active then revoked sessions', async () => {
    const { userId, sessionId } = await seedAndMintToken(
      app,
      'PROJECT_MANAGER',
      'introspect',
    );
    const payload = { userId, sessionId };

    const active = await request(app.getHttpServer())
      .post('/api/v1/auth/internal/session')
      .set('x-internal-service-token', internalToken)
      .send(payload)
      .expect(200);
    expect(active.body.data).toEqual({ active: true });

    await app.get(TokenService).revokeSession(sessionId, 'test_revocation');

    const revoked = await request(app.getHttpServer())
      .post('/api/v1/auth/internal/session')
      .set('x-internal-service-token', internalToken)
      .send(payload)
      .expect(200);
    expect(revoked.body.data).toEqual({ active: false });
  });

  it('rejects a missing or wrong internal token without revealing the session state', async () => {
    const payload = {
      userId: '65f0c3a2b9d4e8f1a2b3c4d9',
      sessionId: 'unknown-session',
    };

    const missing = await request(app.getHttpServer())
      .post('/api/v1/auth/internal/session')
      .send(payload)
      .expect(401);
    const wrong = await request(app.getHttpServer())
      .post('/api/v1/auth/internal/session')
      .set('x-internal-service-token', 'not-the-token')
      .send(payload)
      .expect(401);

    expect(missing.body.code).toBe('UNAUTHORIZED');
    expect(wrong.body.code).toBe('UNAUTHORIZED');
    expect(JSON.stringify(missing.body)).not.toContain('active');
  });
});
