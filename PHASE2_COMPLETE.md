# Ledgerly — complete Phase 2 implementation

## Delivery status and scope

This delivery integrates the remaining approved Phase 2 features into the existing budget/currency source. It preserves the Budget page without its normal Refresh button and the red negative-money component. The implementation is supplied; release acceptance still requires the local verification in `PHASE2_TESTING.md`. Do not mark the phase fully verified just because this document or a ZIP exists.

Existing Phase 1 and Phase 2 features remain: Firebase sign-in, owned accounts/categories/transactions, credit-card debt, transfers, latest official daily FX with historical snapshots/cache, monthly category budgets, and dashboard alerts.

New features:

- Recurring income, expenses, and transfers: daily/weekly/monthly/yearly, every-N intervals, start/end dates, IANA time zones, pause/resume/stop, history, and automatic catch-up.
- Savings goals with immutable goal currency, target/date, contributions, archive/restore, and computed progress.
- Shared Weekly / Monthly / Annual reporting for spending-by-category and income/expense charts, both on the dashboard and on `/analytics`.
- User time-zone preferences at `/settings`.
- A local API worker, manual process-due control, and an optional authenticated deployed scheduler workflow.

No OCR, AI service, exports, dark mode, or additional paid provider is added. No Prisma model or migration file was changed. Charts are derived from transactions; there is no chart-data table.

## Installation into the working budget checkpoint

1. Stop both development servers. Stay on `feat/phase-2`, with a clean working tree containing your verified budget changes.
2. Apply the accompanying patch using its `APPLY_PHASE2_COMPLETE.ps1`. It checks the baseline, backs up replaced files outside the repository, and preserves real environment files.
3. Run `pnpm install --no-frozen-lockfile`, then `pnpm format`.
4. Run `pnpm verify:phase2`. Immediately inspect the command's exit code. Do not continue on failure.
5. Start PostgreSQL, then `pnpm dev`. No migration is needed for an already migrated Phase 2 foundation.
6. Perform the acceptance checks in `PHASE2_TESTING.md`, including the separate PostgreSQL integration suite.

### Dependency changes

The charts use `recharts@3.1.2` and `react-is@19.1.1`, aligned to the existing React 19.1.1 application. This delivery also moves Next.js and its ESLint plugin from 15.5.2 to **15.5.24**, staying on the same maintenance line. This is a security patch, not a major-framework migration. See the official [August 2026 Next.js security release](https://nextjs.org/blog/august-2026-security-release).

The previous lockfile is retained, not fabricated. The delivery environment could not contact the package registry to regenerate it. `pnpm install --no-frozen-lockfile` must resolve the pinned additions and update the lockfile locally; commit that updated lockfile with the verified source. Do not switch pnpm versions or use `--frozen-lockfile` for this first update. No new backend dependency is introduced.

Existing real `.env` files are never overwritten. New API defaults work without adding variables:

```env
RECURRING_WORKER_ENABLED=true
RECURRING_POLL_INTERVAL_MS=60000
CRON_JOB_SECRET=
```

An empty job secret disables the public internal-job endpoint. It does not disable the local worker or the authenticated user's Process Due Now button. No job secret belongs in `NEXT_PUBLIC_` variables.

## Recurring transactions

### Calendar rules

A schedule represents a **local date**, not an exact execution-minute guarantee. `nextRunAt` stores the UTC instant at the beginning of that date in the schedule's saved time zone. An API worker normally checks every minute while running. The stored cursor, not a timer, is the source of truth; missed dates are processed when the API next runs.

Every-N intervals are anchored to the start date's calendar period. The 31st clamps to the last day of short months without drifting: January 31 -> February 28/29 -> March 31. Yearly February 29 clamps in non-leap years. Weekdays use Monday=1 through Sunday=7. The pure calendar helper handles DST and skips a local calendar date that never existed after a time-zone change.

Creating a schedule with a past start date catches up its due dates. The form warns about this. **Use a small past range when testing** so you do not unexpectedly create years of expenses.

Pause keeps the cursor. Resume catches up the dates missed while paused. Stop sets the schedule to COMPLETED and preserves every generated transaction and occurrence. Editing a completed schedule first returns it to PAUSED; resume explicitly to activate it again.

Editing notes, amount, accounts, or category changes future ungenerated occurrences only. Calendar edits begin from today (or after the last generated occurrence, whichever is later), so they do not retroactively rebuild earlier occurrences. Existing generated transactions are not rewritten.

### Exactly-once effects, not exact-time execution

The processor obtains official FX outside the transaction, then the repository serializes the schedule using a transaction-scoped advisory lock and a row lock. It rechecks the schedule revision, owned active references and currency, then commits all of the following together:

1. The ledger transaction.
2. The unique occurrence for `(recurringTransactionId, scheduledFor)`.
3. The next schedule cursor/status.

Failure rolls the database transaction back. A retry can attempt again; successful occurrences are terminal. Deleting a generated transaction sets its occurrence's transaction link to null but leaves the generated tombstone, so the next job does not recreate a transaction the user intentionally removed.

No long-lived PROCESSING claim or lease is necessary: the database lock is held only for the atomic write, with a timeout. Batches are capped and timed; failed schedules are excluded from the remainder of that batch so another user's due schedule is not starved.

Concurrency/race protections are implemented and covered by mocked-persistence tests. The real PostgreSQL concurrency harness is supplied separately and must be run locally before claiming live-database verification.

### Effects on existing features

Generated records are normal transactions. Account balances, historical income/expenses, budget spending and charts therefore see them without duplicate ledger logic. React Query invalidations update local mutations; visible finance queries poll periodically to reflect background-generated entries.

For cross-currency recurring transfers, the source amount stays fixed. The saved occurrence date is used for historical official rates; the destination amount and both base-currency snapshots are saved with the generated transfer. A missing usable historical rate produces a failed occurrence, not a made-up 1:1 rate. The user can fix configuration and retry.

## Savings goals

A goal is a target, not another money account. Its currency cannot change after creation. Its current value is the sum of its contribution records; progress and completed status are calculated, not separately persisted.

### Manual contribution: progress only

A manual contribution records money the user says they have earmarked. It can reference an existing account as context or use an explicitly selected source currency. Historical conversion saves the source amount and goal-currency value. **It does not debit or credit accounts, create an expense, or create a transfer.** The form explains this before saving.

Manual earmarks do not reserve funds, prevent overspending, or enforce that total goals fit an account's balance. They are user-managed tracking. This is the approved progress-only mode, not a bank movement.

### Link an existing transfer

The second mode links an existing transfer already in the ledger. It uses the full destination amount. One transfer can be allocated to one goal once. Creating the link does not create or duplicate the transfer.

The destination's saved snapshot is reused for the goal's base-currency conversion where possible. A third goal currency uses the historical official rate anchored to the transfer's saved effective date. Edits to a linked transfer's amount, type, date, accounts, or category are blocked until its contribution is removed; notes remain editable. The edit form explains this rule and sends a notes-only update. This avoids silently invalidating the contribution's snapshot.

Removing a contribution does not delete its transfer. Deleting a linked transfer removes its contribution through the existing foreign key; the transaction confirmation warns about the progress change. Archiving a goal keeps its history and disables new contributions until restored. Targets may be exceeded; the bar caps visually at 100% and its label retains the real percentage.

The transfer -> goal -> account lock ordering protects concurrent contribution links and ledger edits. Ownership is checked in both services and data-access predicates.

## Weekly, Monthly, Annual charts

The same two Recharts components receive period-specific data. The default view is the current calendar month in the user's profile time zone.

| Selector | Range                    | Trend bars                      | Spending donut            |
| -------- | ------------------------ | ------------------------------- | ------------------------- |
| Weekly   | Monday through Sunday    | One income/expense pair per day | Categories for that week  |
| Monthly  | Selected calendar month  | One pair per calendar date      | Categories for that month |
| Annual   | January through December | One pair per month              | Categories for that year  |

Previous/next and current-period controls update both charts. The section labels the selected dates and time zone and keeps its totals separate from the all-time summary cards. No weekly or annual budgets were added; budgets remain monthly.

The backend groups saved `baseAmount` values with exact decimal arithmetic. Transfers and opening balances are excluded. Archived accounts/categories still contribute historical transactions. Empty buckets have zero values; a completely empty period has an explanatory empty state. An income-only period has income bars and an empty expense-donut state.

The responsive frontend shows the charts side by side on larger displays and stacks them on narrow displays. Tooltips, legends, minus signs and an expandable exact-figures table supplement color. Negative net cash flow stays red. Numbers are converted to JavaScript Number only for chart drawing geometry; displayed and stored money remains decimal strings.

## Preferences and base currency

`/settings` lets users save an IANA zone such as `Asia/Manila` and use their browser's detected zone. Existing recurring schedules retain their own saved time zone. New schedules default to the profile zone. Ledger entries have date-only `occurredOn` values, so preference changes do not rewrite historical transaction dates.

The API can change a user's base currency only when there are no financial accounts, transactions, budgets, goals, or recurring schedules. The current preference screen intentionally shows it as read-only, since this is an upgrade for a populated portfolio app. Currency cannot be reinterpreted on an existing account.

## API and folder map

Every user endpoint is inside the existing Firebase-authenticated API router. Validation rejects unknown owner fields; the owner always comes from the verified token. Internal jobs use a different server-only secret.

```text
GET    /api/v1/analytics/overview?period=MONTHLY&date=2026-09-01

GET    /api/v1/recurring-transactions
POST   /api/v1/recurring-transactions
POST   /api/v1/recurring-transactions/run-due
GET    /api/v1/recurring-transactions/:id
PATCH  /api/v1/recurring-transactions/:id
DELETE /api/v1/recurring-transactions/:id                 (stop; preserve history)
POST   /api/v1/recurring-transactions/:id/pause
POST   /api/v1/recurring-transactions/:id/resume
GET    /api/v1/recurring-transactions/:id/occurrences

GET    /api/v1/savings-goals
POST   /api/v1/savings-goals
GET    /api/v1/savings-goals/eligible-transfers
GET    /api/v1/savings-goals/:id
PATCH  /api/v1/savings-goals/:id
DELETE /api/v1/savings-goals/:id                          (archive)
GET    /api/v1/savings-goals/:id/contributions
POST   /api/v1/savings-goals/:id/contributions
POST   /api/v1/savings-goals/:id/link-transfer
DELETE /api/v1/savings-goals/:id/contributions/:contributionId

GET    /api/v1/users/me/preferences
PATCH  /api/v1/users/me/preferences
POST   /api/v1/internal/jobs/recurring-transactions       (server-only Bearer secret)
```

Confirm exact route parameters and response DTOs in `packages/contracts/src/{analytics,recurring-transaction,savings-goal,user-preference}.ts` and the module routers. Standard errors keep `{ success: false, error: { code, message, details? }, requestId }`.

```text
packages/contracts/src/calendar.ts
  Pure calendar/time-zone/range helpers shared by UI and API
apps/api/src/modules/recurring-transactions/
  Routes -> controller -> service/processor -> repository; pure recurrence calculator
apps/api/src/modules/savings-goals/
  Routes -> controller -> service -> repository; exact contribution snapshots
apps/api/src/modules/analytics/
  Routes -> controller -> service -> aggregate repository
apps/api/src/modules/user-preferences/
  Owned profile preference validation and persistence
apps/api/src/shared/database/financial-references.ts
  Transaction-time account/category ownership and currency guards
apps/api/src/jobs/
  Worker, command-line runner and authenticated HTTP job entry point
apps/web/src/features/recurring-transactions/
apps/web/src/features/savings-goals/
apps/web/src/features/analytics/
apps/web/src/features/user-preferences/
  React Query hooks, typed API clients and UI components
```

## Running jobs locally and after deployment

Local: `pnpm dev` starts the API worker automatically. It runs only while the Node.js API process is alive and PostgreSQL is reachable. Closing the browser does not stop that process; closing its terminal or shutting down the computer does. Missed dates remain due and are caught up on restart. `pnpm jobs:recurring` runs one bounded all-user batch; Process Due Now in the UI processes only the signed-in user's schedules.

Hosted: `.github/workflows/recurring-transactions.yml` is an optional hourly trigger at minute 17, intentionally disabled until configured. After deploying the API over HTTPS:

1. Generate a strong random secret (32+ characters) and set `CRON_JOB_SECRET` on the API host.
2. Add GitHub Actions secret `LEDGERLY_CRON_JOB_SECRET` with that same value.
3. Add GitHub Actions secret `LEDGERLY_API_URL` with the API origin only (no `/api/v1` suffix).
4. Set repository Actions variable `ENABLE_RECURRING_JOB` to `true`.
5. The workflow must be on the repository's default branch for its scheduled trigger. Do not merge unverified source solely to activate it.

GitHub-hosted runners cannot contact the localhost development server on your laptop. Schedules are not punctual guarantees and can be delayed or dropped; public repositories can have inactive schedules disabled. Read the official [GitHub scheduled-event documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). The catch-up cursor and unique occurrence constraint make delayed/retried triggers safe.

The job returns aggregate counts, not transaction details. A secret header is required; neither a frontend API key nor a Firebase user token is accepted as the job secret. Do not put credentials in query strings, logs, screenshots or committed YAML. Free hosted plans still have provider limits; this code does not guarantee free always-on hosting.

## Checkpoint and stop condition

After local automated, PostgreSQL and manual checks pass, commit the changed source **and regenerated pnpm lockfile**, push `feat/phase-2`, and create a new `phase-2-complete` tag only if it does not already exist. Do not force-rewrite an existing published tag. Phase 3 is not started by this delivery and still requires approval.
