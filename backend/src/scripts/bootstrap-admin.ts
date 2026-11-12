import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { UsersService } from '../modules/users/users.service.js';

/**
 * Creates the first SUPER_ADMIN account. Never stores a default password and
 * refuses to run in production unless an explicit strong password is supplied.
 *
 * Usage:
 *   npm run bootstrap:admin -- --email=admin@example.com --password='...' \
 *     --firstName=Ada --lastName=Lovelace --phone='+33123456789'
 */
async function run(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const email = args.email ?? process.env.ADMIN_EMAIL;
  const password = args.password ?? process.env.ADMIN_PASSWORD;
  const firstName = args.firstName ?? process.env.ADMIN_FIRST_NAME ?? 'Super';
  const lastName = args.lastName ?? process.env.ADMIN_LAST_NAME ?? 'Admin';
  const phone = args.phone ?? process.env.ADMIN_PHONE ?? '+33000000000';

  if (!email || !password) {
    console.error(
      'Missing credentials. Provide --email and --password (or ADMIN_EMAIL / ADMIN_PASSWORD).',
    );
    process.exitCode = 1;
    return;
  }
  if (password.length < 12) {
    console.error('The SUPER_ADMIN password must be at least 12 characters long.');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  try {
    const users = app.get(UsersService);
    const user = await users.bootstrapSuperAdmin({ email, password, firstName, lastName, phone });
    console.log(`SUPER_ADMIN ready: ${user.email} (${user.id})`);
  } finally {
    await app.close();
  }
}

function parseArgs(argv: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const argument of argv) {
    const match = /^--([^=]+)=(.*)$/.exec(argument);
    if (match) result[match[1]!] = match[2]!;
  }
  return result;
}

await run();
