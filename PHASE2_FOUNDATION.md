# Phase 2 Foundation — Implementation Handoff

This checkpoint implements the approved **Phase 2 foundation only**. It does not yet expose budget, recurring, savings-goal, analytics, or exchange-rate endpoints and it does not add their frontend pages.

## Included in this checkpoint

- Shared Zod contracts and DTOs for budgets, currencies, analytics, recurring transactions, savings goals, and user preferences.
- Final Prisma models and relationships for all approved Phase 2 data.
- Three ordered migrations: expand, backfill, and contract.
- A backfill that preserves all Phase 1 account and transaction rows.
- Identity exchange-rate snapshots for every existing Phase 1 transaction.
- Pure currency conversion and rounding utilities with unit tests.
- Database verification command for the completed migration.
- Compatibility updates so existing Phase 1 account and transaction creation continues to work in the user's base currency.

## Deliberately not included yet

- Calls to the official exchange-rate provider.
- Creating non-base-currency accounts from the current UI.
- Converted multi-currency dashboard balances.
- Budget, recurring, savings-goal, analytics, or preference API routes.
- Recharts pages or Phase 2 navigation.
- Scheduled recurring-generation jobs.
- Any Phase 3 feature.

This boundary keeps the database upgrade reviewable before application modules begin using it.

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

## Current compatibility guard

Until the official-rate repository is implemented, the current account endpoint creates accounts in the authenticated user's base currency. Existing Phase 1 workflows continue to operate normally.

The service rejects manually inserted foreign-currency account activity with:

```text
EXCHANGE_RATE_SERVICE_NOT_READY
```

This is intentional. It prevents Ledgerly from silently using an incorrect 1:1 conversion before the approved rate provider and cache are connected.
