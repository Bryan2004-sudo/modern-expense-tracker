import { resolve } from 'node:path';
import { config as loadDotEnv } from 'dotenv';
import { disconnectPrisma, getPrisma } from '../src/infrastructure/database/prisma';

interface ValidationCounts {
  invalidUsers: bigint;
  invalidAccounts: bigint;
  invalidTransactions: bigint;
  invalidTransfers: bigint;
  invalidNonTransfers: bigint;
}

async function verify(): Promise<void> {
  // This command runs separately from server.ts, so it must load the API's
  // environment itself. Resolve relative to this script, not the terminal.
  // Keep dotenv's default precedence: an explicitly supplied process variable
  // wins over the file, just as it does when the API server starts.
  const loadedEnvironment = loadDotEnv({ path: resolve(__dirname, '../.env') });

  if (!process.env.DATABASE_URL?.trim()) {
    if (loadedEnvironment.error) {
      throw new Error(
        'Could not read apps/api/.env and DATABASE_URL is not set. Check the API environment file.',
      );
    }

    // Do not silently use environment.ts's development fallback credentials.
    throw new Error('DATABASE_URL is missing. Set it in apps/api/.env before verification.');
  }

  const prisma = getPrisma();
  const rows = await prisma.$queryRaw<ValidationCounts[]>`
    SELECT
      (
        SELECT COUNT(*)
        FROM "users"
        WHERE BTRIM("base_currency") !~ '^[A-Z]{3}$'
           OR LENGTH(BTRIM("time_zone")) = 0
      ) AS "invalidUsers",
      (
        SELECT COUNT(*)
        FROM "accounts"
        WHERE "currency_code" IS NULL
           OR BTRIM("currency_code") !~ '^[A-Z]{3}$'
      ) AS "invalidAccounts",
      (
        SELECT COUNT(*)
        FROM "transactions"
        WHERE "currency_code" IS NULL
           OR "base_currency_code" IS NULL
           OR "exchange_rate_to_base" IS NULL
           OR "exchange_rate_to_base" <= 0
           OR "base_amount" IS NULL
           OR "base_amount" <= 0
           OR "exchange_rate_effective_on" IS NULL
           OR "exchange_rate_provider" IS NULL
           OR LENGTH(BTRIM("exchange_rate_provider")) = 0
      ) AS "invalidTransactions",
      (
        SELECT COUNT(*)
        FROM "transactions"
        WHERE "type" = 'TRANSFER'::"TransactionType"
          AND (
            "destination_amount" IS NULL
            OR "destination_currency_code" IS NULL
            OR "destination_exchange_rate_to_base" IS NULL
            OR "destination_base_amount" IS NULL
          )
      ) AS "invalidTransfers",
      (
        SELECT COUNT(*)
        FROM "transactions"
        WHERE "type" <> 'TRANSFER'::"TransactionType"
          AND (
            "destination_amount" IS NOT NULL
            OR "destination_currency_code" IS NOT NULL
            OR "destination_exchange_rate_to_base" IS NOT NULL
            OR "destination_base_amount" IS NOT NULL
          )
      ) AS "invalidNonTransfers"
  `;

  const counts = rows[0];
  if (!counts) throw new Error('The Phase 2 verification query returned no result.');

  const printable = Object.fromEntries(
    Object.entries(counts).map(([key, value]) => [key, Number(value)]),
  );
  console.info('Phase 2 foundation validation counts:', printable);

  if (Object.values(counts).some((value) => value !== 0n)) {
    throw new Error('Phase 2 foundation verification failed. Review the counts above.');
  }

  const tableCounts = {
    budgets: await prisma.budget.count(),
    recurringTransactions: await prisma.recurringTransaction.count(),
    recurringOccurrences: await prisma.recurringTransactionOccurrence.count(),
    savingsGoals: await prisma.savingsGoal.count(),
    savingsGoalContributions: await prisma.savingsGoalContribution.count(),
    exchangeRates: await prisma.exchangeRate.count(),
  };

  console.info('Phase 2 table row counts:', tableCounts);
  console.info('Phase 2 foundation database verification passed.');
}

verify()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
