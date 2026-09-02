import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // A harmless local fallback lets `prisma generate` run before .env is created.
    // Commands that connect to PostgreSQL still require a real DATABASE_URL.
    url:
      process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/expense_tracker',
  },
});
