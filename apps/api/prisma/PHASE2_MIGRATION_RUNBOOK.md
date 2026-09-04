# Phase 2 PostgreSQL Migration Runbook

## Safety gate

Before applying the migration, create a custom-format pgAdmin backup of `expense_tracker` and store it outside the Git repository.

Do not use `prisma db push` for this upgrade. The committed migration history is the source of truth.

## Preflight

```powershell
Get-Service *postgres*
Test-NetConnection localhost -Port 5432
pnpm --filter "@expense-tracker/api" exec prisma validate --config prisma.config.ts
pnpm --filter "@expense-tracker/api" exec prisma migrate status --config prisma.config.ts
```

## Apply

```powershell
pnpm db:migrate
```

The migrations are intentionally split so populated columns are not made required before old rows receive valid values.

## Verify

```powershell
pnpm db:verify-phase2
```

In pgAdmin, the following tables should exist:

```text
budgets
exchange_rates
recurring_transaction_occurrences
recurring_transactions
savings_goal_contributions
savings_goals
```

Existing tables should also include:

```text
users.time_zone
accounts.currency_code
transactions.currency_code
transactions.base_currency_code
transactions.exchange_rate_to_base
transactions.base_amount
transactions.exchange_rate_effective_on
transactions.exchange_rate_provider
transactions.destination_amount
transactions.destination_currency_code
transactions.destination_exchange_rate_to_base
transactions.destination_base_amount
```

## Useful manual checks

```sql
SELECT COUNT(*) AS accounts_without_currency
FROM accounts
WHERE currency_code IS NULL;

SELECT COUNT(*) AS transactions_without_snapshot
FROM transactions
WHERE currency_code IS NULL
   OR base_currency_code IS NULL
   OR exchange_rate_to_base IS NULL
   OR base_amount IS NULL
   OR exchange_rate_effective_on IS NULL
   OR exchange_rate_provider IS NULL;

SELECT type, SUM(amount) AS original_amount, SUM(base_amount) AS base_amount
FROM transactions
WHERE exchange_rate_provider = 'IDENTITY'
GROUP BY type
ORDER BY type;
```

For backfilled Phase 1 rows, `original_amount` and `base_amount` should match.

## Recovery

When a migration fails, keep the terminal output and do not run random ALTER statements. Restore the pre-Phase-2 backup into a separate database first, then diagnose the exact migration statement.
