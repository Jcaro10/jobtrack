import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma CLI configuration (migrate, generate, studio).
// `dotenv/config` loads apps/api/.env; real environment variables win.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Read lazily so commands that need no database (e.g. `prisma generate`
    // in CI) still work when DATABASE_URL is not set.
    url: process.env.DATABASE_URL ?? '',
  },
});
