import { disconnectPrisma } from '../src/infrastructure/database/prisma';

async function main(): Promise<void> {
  // Default categories are intentionally created per user during first sign-in.
  // Keeping the seed idempotent means a fresh database needs no shared records.
  console.info('Database seed complete. User-owned defaults are provisioned at sign-in.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
