/**
 * Shared test app factory.
 *
 * All e2e test files share ONE MongoMemoryServer started by globalSetup.
 * Each describe block uses a unique database name to remain isolated.
 * No MongoMemoryServer is created per test file.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { AppModule } from '../../src/app.module.js';
import { configureApplication } from '../../src/configure-app.js';
import { USER_MODEL } from '../../src/modules/users/schemas/user.schema.js';
import { ROLE_PERMISSIONS, type UserRole } from '../../src/common/constants/permissions.js';
import { PasswordService } from '../../src/common/security/password.service.js';
import { TokenService } from '../../src/modules/auth/token.service.js';

export function setTestEnv(): void {
  process.env.NODE_ENV = 'test';
  process.env.MAIL_TRANSPORT = 'memory';
  process.env.RECAPTCHA_ENABLED = 'false';
  process.env.MONGODB_TRANSACTIONS = 'false';
  if (!process.env.JWT_ACCESS_SECRET) {
    process.env.JWT_ACCESS_SECRET = 'global-test-access-secret-32-chars!!';
  }
  if (!process.env.JWT_REFRESH_SECRET) {
    process.env.JWT_REFRESH_SECRET = 'global-test-refresh-secret-32-chars!';
  }
  if (!process.env.OTP_HASH_SECRET) {
    process.env.OTP_HASH_SECRET = 'global-test-otp-hash-secret-32-chars!';
  }
  process.env.AUTH_MAX_FAILED_ATTEMPTS = '5';
  process.env.AUTH_LOCK_SECONDS = '30';
  process.env.INTERNAL_SERVICE_TOKEN ??= 'internal-service-test-token-32-chars!!';
}

/**
 * Creates a fresh NestJS application connected to a unique database on the
 * shared global in-memory MongoDB server.
 */
export async function createTestApp(dbName: string): Promise<INestApplication> {
  const baseUri = process.env.GLOBAL_MONGODB_URI ?? process.env.MONGODB_URI ?? 'mongodb://localhost:27017/';
  // Append the database name to the URI
  const uri = baseUri.endsWith('/') ? `${baseUri}${dbName}` : `${baseUri}/${dbName}`;
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB_NAME = dbName;

  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication({ logger: false, bodyParser: false });
  configureApplication(app, { swagger: false });
  await app.init();
  return app;
}

/**
 * Seeds a user directly into MongoDB and mints a real access token using
 * TokenService.createSession(). Exercises the full JWT + session guard
 * without going through the OTP email flow.
 */
export async function seedAndMintToken(
  app: INestApplication,
  role: UserRole,
  suffix?: string,
): Promise<{ token: string; userId: string; sessionId: string }> {
  const passwords = app.get(PasswordService);
  const tokens = app.get(TokenService);
  const userModel = app.get(getModelToken(USER_MODEL));

  const hash = await passwords.hash('StrongPass@2026!');
  const email = `${role.toLowerCase()}.${suffix ?? Date.now()}@smartsite.test`;

  const user = await userModel.create({
    email,
    firstName: role,
    lastName: 'Test',
    phone: '0600000000',
    passwordHash: hash,
    role,
    status: 'active',
    emailVerified: true,
    mustChangePassword: false,
    tokenVersion: 0,
    failedLoginAttempts: 0,
    assignedProjects: [],
    permissions: ROLE_PERMISSIONS[role],
  });

  const issued = await tokens.createSession(
    user._id.toString(),
    role,
    '127.0.0.1',
    'vitest/e2e',
  );

  return {
    token: `Bearer ${issued.accessToken}`,
    userId: user._id.toString(),
    sessionId: issued.sessionId,
  };
}
