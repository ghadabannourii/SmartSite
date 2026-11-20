import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // One global MongoDB process, shared by all test files.
    // globalSetup writes the URI to a temp file; setupFiles reads it.
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/setup-env.ts'],
    // Run test files sequentially so each NestJS app has exclusive use of
    // the shared MongoDB server and there are no port conflicts.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 180_000,
  },
});
