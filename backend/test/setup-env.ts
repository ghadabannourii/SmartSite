/**
 * Vitest setupFiles — runs in every test worker before each test file.
 *
 * Reads the MongoDB URI written by globalSetup and injects it into
 * process.env so that createTestApp() can connect to the shared in-memory server.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const MMS_URI_FILE = join(tmpdir(), 'smartsite-test-mms-uri.txt');

if (existsSync(MMS_URI_FILE)) {
  const uri = readFileSync(MMS_URI_FILE, 'utf8').trim();
  process.env.GLOBAL_MONGODB_URI = uri;
  process.env.MONGODB_URI = uri;
} else {
  // Fallback: allow tests to run against a local MongoDB if the temp file is missing
  process.env.GLOBAL_MONGODB_URI = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/';
}

// Shared test environment variables
process.env.NODE_ENV = 'test';
process.env.MAIL_TRANSPORT = 'memory';
process.env.RECAPTCHA_ENABLED = 'false';
process.env.MONGODB_TRANSACTIONS = 'false';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'global-test-access-secret-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'global-test-refresh-secret-32-chars!';
process.env.OTP_HASH_SECRET = process.env.OTP_HASH_SECRET ?? 'global-test-otp-hash-secret-32-chars!';
process.env.AUTH_MAX_FAILED_ATTEMPTS = '5';
process.env.AUTH_LOCK_SECONDS = '30';
