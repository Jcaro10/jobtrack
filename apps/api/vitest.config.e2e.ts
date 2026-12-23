import 'dotenv/config';
import { defineConfig } from 'vitest/config';

// End-to-end tests run against a real PostgreSQL database that is wiped
// between tests, so they never use DATABASE_URL (your development data).
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env and start the database with `docker compose up -d`.',
  );
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      DATABASE_URL: testDatabaseUrl,
      // Tests sign and verify their own tokens; this value is never used outside tests.
      JWT_ACCESS_SECRET: 'e2e-only-access-token-secret-not-for-production',
    },
    globalSetup: ['./test/global-setup.ts'],
    // All files share one database, so they must not run at the same time.
    fileParallelism: false,
  },
});
