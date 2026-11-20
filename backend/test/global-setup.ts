/**
 * Vitest globalSetup — starts ONE MongoMemoryServer for the entire E2E run.
 *
 * Since globalSetup runs in a separate process from test workers, we can't
 * use process.env directly to share the URI. Instead we write it to a known
 * temp file, which setupFiles reads before each test file.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod: MongoMemoryServer | undefined;

/** Path where the MongoDB URI is shared between globalSetup and workers. */
export const MMS_URI_FILE = join(tmpdir(), 'smartsite-test-mms-uri.txt');

export async function setup() {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  // Write URI to temp file so test workers can read it
  mkdirSync(tmpdir(), { recursive: true });
  writeFileSync(MMS_URI_FILE, uri, 'utf8');
}

export async function teardown() {
  await mongod?.stop();
  try {
    const { unlinkSync } = await import('node:fs');
    unlinkSync(MMS_URI_FILE);
  } catch {
    // ignore
  }
}
