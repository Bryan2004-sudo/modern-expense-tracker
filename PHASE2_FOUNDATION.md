# Phase 2 Foundation — Implementation Handoff

The Phase 2 foundation has been migrated and verified. The following currency checkpoint now uses those fields and activates exchange-rate, account-currency, transaction-snapshot, and converted-dashboard behavior. Budgets, recurring transactions, savings goals, and analytics remain paused.

## Included in this checkpoint

- Shared Zod contracts and DTOs for budgets, currencies, analytics, recurring transactions, savings goals, and user preferences.
- Final Prisma models and relationships for all approved Phase 2 data.
- Three ordered migrations: expand, backfill, and contract.
- A backfill that preserves all Phase 1 account and transaction rows.
- Identity exchange-rate snapshots for every existing Phase 1 transaction.
- Pure currency conversion and rounding utilities with unit tests.
- Database verification command for the completed migration.
- Compatibility updates so existing Phase 1 account and transaction creation continues to work in the user's base currency.

## Activated after this foundation

The currency checkpoint documented in `PHASE2_CURRENCY.md` now provides:

- Calls to the daily/reference exchange-rate provider.
- PostgreSQL cached fallback.
- Creating non-base-currency accounts.
- Historical transaction snapshots.
- Cross-currency transfers.
- Converted dashboard balances.

Budget, recurring, savings-goal, analytics, scheduled-job, and Phase 3 features are still not implemented.

## Migration sequence

```text
20260902090000_phase_2_expand
    Adds nullable currency fields to populated Phase 1 tables.
    Creates the six new Phase 2 tables.

20260902091000_phase_2_backfill
    Assigns each old account its user's base currency.
    Stores rate 1 and provider IDENTITY for old transactions.
    Verifies row counts and Phase 1 income/expense totals.

20260902092000_phase_2_contract
    Makes backfilled columns required.
    Adds currency, amount, month, recurrence, and shape checks.
```

## Apply locally

1. Confirm the PostgreSQL backup exists outside the repository.
2. Keep your existing `apps/api/.env` and `apps/web/.env.local` files.
3. Install dependencies if needed:

```powershell
pnpm install
```

4. Review migration status:

```powershell
pnpm --filter "@expense-tracker/api" exec prisma migrate status --config prisma.config.ts
```

5. Apply the committed migrations:

```powershell
pnpm db:migrate
```

6. Verify the backfilled database:

```powershell
pnpm db:verify-phase2
```

7. Run the full source verification:

```powershell
pnpm verify:phase2-foundation
```

## Expected database verification

The validation counts must all be zero:

```text
invalidUsers: 0
invalidAccounts: 0
invalidTransactions: 0
invalidTransfers: 0
invalidNonTransfers: 0
```

The six new tables may have zero rows at this checkpoint. That is expected because their API modules are intentionally not implemented yet.

## Existing Phase 1 data after backfill

An old PHP expense such as:

```text
amount = 500.0000
```

becomes:

```text
amount                     = 500.0000
currency_code              = PHP
base_currency_code         = PHP
exchange_rate_to_base      = 1.000000000000
base_amount                = 500.0000
exchange_rate_provider     = IDENTITY
exchange_rate_effective_on = occurred_on
```

No financial amount is reinterpreted and no old row is deleted.

## Current application state

The compatibility guard has been replaced by the approved currency service. Existing Phase 1 accounts continue to use their backfilled base currency, while new accounts may select another supported currency. No additional database migration is needed for the currency checkpoint.
