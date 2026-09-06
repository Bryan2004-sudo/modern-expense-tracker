# Phase 2 verification and acceptance

## What ran in the delivery environment

The delivery environment has Node.js 22.16.0 and a global TypeScript 5.8.3 compiler, but cannot reach the npm registry and has neither the repository's installed dependencies nor PostgreSQL. Results are **not** a claim that the complete application has passed CI.

Executed checks:

- `scripts/budget-core.test.cjs` and `scripts/phase2-core.test.cjs`: actual implementation transpiled and executed with Node's test runner. Persistence and external boundaries are mocked. See the included verification report for the final count.
- Strict standalone compilation of the real calendar, fixed-money and recurrence-calculator modules, using only their actual dependency-free calendar exports and frequency type.
- Parse scan of all TypeScript/TSX files, JSON validation, relative-import resolution, source secret-pattern checks, and unchanged Prisma schema/migration hashes.
- Patch application simulation against the saved budget baseline, including normal Windows line-ending variation. A simulation is not a native Windows PowerShell execution.

Not executed here: full package installation/lockfile resolution, ESLint/Prettier, complete workspace TypeScript, Jest/Supertest/React Testing Library, Next.js production build, browser rendering, live Firebase, official FX calls, real PostgreSQL concurrency, deployment, or native PowerShell.

The native processor/service tests isolate Zod at the import boundary. They **do not replace the supplied real Zod contract tests** in Jest. Repository tests use mocked Prisma transactions and check the orchestration; they **do not prove database rollback/locking behavior**. The opt-in PostgreSQL harness below exists for that purpose. No test is skipped or relaxed merely to hide a failure in the local verification commands.

## Required source verification on the user's computer

After applying the patch, from the project root:

```powershell
pnpm install --no-frozen-lockfile
```

Check `$LASTEXITCODE`; stop if it is nonzero. New frontend dependencies and the same-major Next.js security update require this installation and an updated lockfile. Then run:

```powershell
pnpm format
```

```powershell
pnpm verify:phase2
```

```powershell
$LASTEXITCODE
```

Required final code: `0`. The command runs format checking, lint, workspace type checks, backend/frontend tests, the combined native checks, and both production builds. Run commands one at a time and preserve the first failure. Never fix test failures with a database reset, disabled lint rules, `any`, or deleted assertions.

Targeted actual core checks:

```powershell
pnpm verify:phase2-core
```

Existing foundation data validation, without a migration:

```powershell
pnpm db:verify-phase2
```

## Required real PostgreSQL integration gate

This harness intentionally refuses to use the normal application's `DATABASE_URL`. In pgAdmin, create an **additional, empty database named exactly `ledgerly_phase2_test`**. Do not rename your existing `expense_tracker` database. No backup or production data is needed in the test database.

In a new normal PowerShell terminal at the project root, set the process-only variables below. Replace the password locally (URL-encode special characters); do not share the command with real credentials in a screenshot:

```powershell
$env:PHASE2_TEST_DATABASE_URL = "postgresql://postgres:YOUR_LOCAL_PASSWORD@localhost:5432/ledgerly_phase2_test"
```

```powershell
$env:LEDGERLY_ALLOW_TEST_DATABASE_WRITES = "true"
```

```powershell
pnpm test:phase2-db
```

```powershell
$LASTEXITCODE
```

The expected code is `0`, and the command should print individual PASS lines followed by its total. It applies the **existing committed migrations only to the separate test database**. It creates two random test users, exercises the real repositories, then deletes only those users' test rows. It never truncates a table, resets a database, or selects the normal `.env` database as fallback.

Coverage includes competing recurring workers, atomic rollback after a failed write, generated-transaction deletion tombstones, owner filtering, budgets reading real ledger entries, concurrent savings links, linked-transfer edit protection, archived account history in reports, cascaded contribution removal, and base-currency locking.

Close that terminal when finished. This removes the process-only variables from that terminal's environment. Keep your normal API `.env` unchanged. The harness was supplied but could not be executed by the delivery environment; do not label real PostgreSQL integration as passed until you run it.

## Manual end-to-end acceptance

First back up your working database outside the repository. The patch does not migrate it, but manual tests will create and delete financial records.

Start `pnpm dev`, sign in, open Preferences and save `Asia/Manila` (or your actual zone). Test with a fresh account and category to avoid confusing existing totals.

### A. Previous features

Check Firebase sign-in/sign-out, second-user isolation, existing totals, currency labels and historical rates, transfers, transaction filters, archived history, negative amounts in red, monthly budgets and automatic budget refresh. Confirm the normal Budget Refresh button is still absent.

### B. Automatic recurrence and retries

1. Create a PHP account with opening balance 1,000 and a fresh expense category named `Recurring Test`.
2. Create a current-month budget of 150 for that category.
3. Create a DAILY expense of 100 from **yesterday** through **today** in the profile zone. A past-start warning is expected.
4. Wait for the worker (normally within a minute), or select Process Due Now. Exactly two due occurrences should be GENERATED. The ledger contains two 100 expenses, not four. When yesterday is outside the current month, only today's expense consumes this month's budget.
5. Select Process Due Now again. No duplicate is created. The completed date range does not keep generating.
6. Delete one generated transaction. Rerunning must not recreate it. Its history retains a generated entry with no live transaction link.
7. Test a different active schedule's pause/resume, then stop. Resume explicitly catches up paused dates. Stop retains history; editing a completed schedule puts it into PAUSED before it can be resumed.
8. Stop the API, wait across a test due date, and restart. Missed occurrences are generated from the stored cursor. For a quick demonstration, create a backdated two-day schedule rather than changing your computer clock.
9. Test an archived source/category: generation fails clearly without a ledger write. Restore the reference and retry.
10. Check monthly day 31, yearly February 29, every-two-weeks schedules, and a foreign-currency expense/transfer using the saved scheduled date.

Starting in the distant past intentionally catches up many occurrences in bounded batches. Do not backdate recurring real rent for years unless you actually intend to create that history.

### C. Savings goals and ledger separation

1. Create a PHP goal with target 1,000. Add a manual contribution of 200. Progress becomes 20%; account balances and transaction count do not change.
2. Create a real transfer of 300 between two accounts using Transactions. Link it to the goal. Progress becomes 50%; linking creates no second transfer.
3. Try linking that same transfer again (or to another goal). It must be rejected.
4. Edit the linked transfer: its financial fields are locked; notes can change. Remove its contribution to allow financial edits again.
5. Remove a contribution: the ledger transfer remains. Link it again, then delete the actual transfer: its linked contribution disappears and goal progress decreases.
6. Test a foreign-currency contribution and verify the original amount, stored conversion and goal-currency amount.
7. Exceed the goal target. Percentage may exceed 100 while the progress bar caps at 100. Archive/restore the goal without losing history.
8. A second login must not list, edit, link to, or remove the first user's goals or contributions.

### D. Both charts in all three views

1. Open Reports & charts; default is Monthly. The same section is on the dashboard.
2. Weekly covers Monday–Sunday with seven day buckets. Monthly has each date in that calendar month. Annual has twelve monthly buckets.
3. Both the spending donut and income/expense bars change with the same selector and date range.
4. Compare exact figures with the underlying transactions, including negative net flow and a foreign-currency expense's saved historical base amount.
5. Income and expenses exclude transfers and opening balances, retain archived-account history and display zero buckets where necessary.
6. A completely empty period has a clear empty state; an income-only period has no artificial expense slice. Expand the exact-figures table and test keyboard navigation, chart tooltips and a narrow/mobile viewport.
7. Updating a transaction refreshes chart data and matching budget figures without requiring the browser's Reload button.

### E. Worker and secret boundary

The default local worker runs while the API process runs. It needs no GitHub setup. The internal HTTP job endpoint should return 503 with no configured secret and 401 for an incorrect secret. The user-facing Process Due Now endpoint is Firebase-authenticated and limited to that user's schedules. Do not expose the all-user job using a frontend key.

Only after deployment, configure the optional hourly GitHub workflow as documented in `PHASE2_COMPLETE.md`. A scheduled workflow cannot reach your laptop's localhost API. Never interpret a Git push as proof that scheduling is active.

## Acceptance record

Fill this in locally rather than copying an assumed PASS:

| Gate                                             | Result / date             |
| ------------------------------------------------ | ------------------------- |
| Dependency installation and new lockfile         | Pending                   |
| `pnpm verify:phase2`                             | Pending                   |
| `pnpm db:verify-phase2`                          | Pending                   |
| `pnpm test:phase2-db`                            | Pending                   |
| Prior-feature regression                         | Pending                   |
| Recurring generation, catch-up, duplicate safety | Pending                   |
| Savings and ledger separation                    | Pending                   |
| Weekly/Monthly/Annual chart correctness          | Pending                   |
| Second-user isolation                            | Pending                   |
| Desktop/mobile browser check                     | Pending                   |
| Hosted scheduler (only if deployed)              | Not configured by default |

After the applicable gates pass, review staged files for secrets, commit and push `feat/phase-2`, and create the `phase-2-complete` tag. Do not start Phase 3 as part of this verification.
