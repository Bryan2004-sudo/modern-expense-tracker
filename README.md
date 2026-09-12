# Ledgerly — Modern Expense Tracker

## Current implementation: full Phase 2

Ledgerly is a portfolio expense tracker built with Next.js, Express, PostgreSQL, Prisma, Firebase Authentication, React Query, and Zustand. This branch now integrates monthly budgets, daily-reference multi-currency accounting, recurring transactions, savings goals, and Weekly/Monthly/Annual Recharts analytics.

**Implementation is packaged; complete local release verification is still required.** Read [PHASE2_COMPLETE.md](PHASE2_COMPLETE.md) for behavior and setup and [PHASE2_TESTING.md](PHASE2_TESTING.md) for the exact gates, environment limitations, and separate PostgreSQL integration checks.

Existing budget-checkpoint users do **not** need a new database migration. Install the pinned frontend additions and security maintenance patch with `pnpm install --no-frozen-lockfile`, run `pnpm format`, then `pnpm verify:phase2`.

> **Cost:** The project can be created and run locally without purchasing an API or database. The default exchange-rate provider requires no API key. Free cloud tiers can host a portfolio demonstration, subject to each provider's current limits.

## Current capabilities

### Phase 1

- Firebase email/password and Google authentication
- Protected routes and user-owned financial data
- Cash, bank, e-wallet, and credit-card accounts
- Default and custom categories
- Income, expense, and account-transfer CRUD
- Date, category, account, type, note, and amount filters
- Dashboard totals and negative-money styling
- Zod validation, consistent API errors, tests, and strict TypeScript

### Phase 2 currency checkpoint

- One immutable ISO currency per account
- Daily/reference exchange rates through a server-side provider adapter
- PostgreSQL exchange-rate cache and outage fallback
- `LATEST`, `CACHED`, and `STALE` rate states
- Historical exchange-rate snapshots on transactions
- Cross-currency income, expenses, and transfers
- Native account balances plus base-currency equivalents
- Dashboard total balance converted using current rates
- Historical income and expense totals using stored snapshots
- Currency selectors, conversion previews, rate dates, and status labels

### Remaining Phase 2 features, now implemented

- Monthly expense-category budgets, progress bars, and in-app over-budget alerts
- Recurring schedules, occurrence history, atomic generation, retries, and local worker
- Savings goals, manual progress-only contributions, and links to existing transfers
- Weekly/Monthly/Annual spending-by-category and income/expense charts
- User time-zone preferences and schedule-specific zones

Reports are calculated from transactions, not a chart-data table. No normal Refresh button is added back to Budgets. OCR, AI insights, report exports and dark mode remain Phase 3 work.

See `PHASE2_CURRENCY.md` for the complete currency design and manual test plan.

## Architecture in plain language

```text
Browser / Next.js
      │
      │ Firebase ID token
      ▼
Express route
      ▼
Zod validation middleware
      ▼
Controller — translates HTTP input/output
      ▼
Service — owns business and conversion rules
      ▼
Repository — performs Prisma queries
      ▼
PostgreSQL
```

For exchange rates:

```text
Next.js
  ▼
Express currency API
  ▼
CurrencyService
  ├── PostgreSQL ExchangeRate cache
  └── Frankfurter provider adapter
```

The frontend never calls the external provider directly. Routes do not calculate balances or query Prisma directly.

## Project structure

```text
apps/web                 Next.js frontend
apps/api                 Express REST API and Prisma schema
packages/contracts       Shared Zod schemas and TypeScript DTOs
```

Important currency areas:

```text
apps/api/src/infrastructure/currency
apps/api/src/modules/currencies
apps/api/src/modules/accounts
apps/api/src/modules/transactions
apps/api/src/modules/dashboard
apps/web/src/features/currencies
```

## Money and currency rules

Money is sent through JSON as a string such as `"1250.50"` and stored as PostgreSQL `DECIMAL`, avoiding JavaScript floating-point errors.

Balances remain derived:

```text
opening balance
+ income
- expense
- outgoing transfers
+ incoming transfers
= current native balance
```

A transfer is neither income nor expense. Cross-currency transfers store the source amount, destination amount, both currency codes, both exchange rates to the user base currency, and one equal base value on both sides.

Current dashboard balances use the latest available official rate. Historical transactions and reports use the saved rate snapshot from the transaction date, so old reports do not change when today's rate changes.

Credit-card debt is negative internally. The form accepts a positive outstanding balance and stores it as debt.

## Prerequisites

- A supported Node.js LTS release compatible with Prisma 7 (for example Node.js 22.12+ or 24.x; retain the working Node.js 24 installation)
- pnpm 10.15.0
- PostgreSQL 15 or newer
- A Firebase project with Email/Password and Google sign-in enabled

## Local setup

### 1. Install dependencies

From the repository root:

```bash
corepack enable
pnpm install
```

### 2. Create PostgreSQL

```sql
CREATE DATABASE expense_tracker;
```

### 3. Configure the API

```bash
cp apps/api/.env.example apps/api/.env
```

Set your PostgreSQL and Firebase Admin values. Keep the exchange-rate defaults unless you are deliberately changing providers or cache timing:

```env
EXCHANGE_RATE_API_URL="https://api.frankfurter.dev/v2"
EXCHANGE_RATE_TIMEOUT_MS=8000
EXCHANGE_RATE_CACHE_TTL_MINUTES=720
EXCHANGE_RATE_STALE_AFTER_DAYS=7
CURRENCY_LIST_CACHE_TTL_MINUTES=1440
```

Never commit `apps/api/.env` or a Firebase service-account JSON file.

### 4. Configure the frontend

```bash
cp apps/web/.env.example apps/web/.env.local
```

Add the public Firebase Web App values. Enable Email/Password and Google under Firebase Authentication.

### 5. Apply migrations for a new database

```bash
pnpm db:migrate
pnpm db:verify-phase2
```

For a database that already completed the Phase 2 foundation migration, the currency checkpoint requires **no new migration**. Do not create a migration name and do not use `prisma db push`.

### 6. Start Ledgerly

```bash
pnpm dev
```

Open:

```text
Frontend:        http://localhost:3000
API health:      http://localhost:4000/health
```

## Verification

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Or run the complete currency checkpoint gate:

```bash
pnpm verify:phase2-currency
```

The automated suite mocks provider and Firebase boundaries. Manual testing with your local PostgreSQL and Firebase configuration is still required before tagging the checkpoint.

## Main API endpoints

All `/api/v1` routes require `Authorization: Bearer <firebase-id-token>`.

```text
GET    /health
GET    /api/v1/auth/me
GET    /api/v1/currencies
GET    /api/v1/exchange-rates?base=PHP&quotes=USD,EUR
GET    /api/v1/exchange-rates/convert?amount=100&source=USD&target=PHP
GET    /api/v1/dashboard
GET    /api/v1/accounts
POST   /api/v1/accounts
GET    /api/v1/accounts/:id
PATCH  /api/v1/accounts/:id
DELETE /api/v1/accounts/:id
GET    /api/v1/categories
POST   /api/v1/categories
GET    /api/v1/categories/:id
PATCH  /api/v1/categories/:id
DELETE /api/v1/categories/:id
GET    /api/v1/transactions
POST   /api/v1/transactions
GET    /api/v1/transactions/:id
PATCH  /api/v1/transactions/:id
DELETE /api/v1/transactions/:id
```

## Error response

```json
{
  "success": false,
  "error": {
    "code": "EXCHANGE_RATE_UNAVAILABLE",
    "message": "No official or cached USD/PHP exchange rate is currently available."
  },
  "requestId": "f472ea0d-bb4a-487a-a6ef-b6765a41b4ed"
}
```

The request ID is also returned in `X-Request-Id` for production diagnostics.

## Security and privacy

- Passwords never enter PostgreSQL or Express; Firebase owns them.
- Express verifies the Firebase ID token on every protected request.
- User IDs come from the verified identity, never from request bodies.
- Accounts, categories, and transactions are scoped to the authenticated user.
- Only currency codes and requested dates are sent to the exchange-rate provider.
- Account names, balances, notes, emails, and Firebase tokens are never sent to the rate provider.
- No fallback path silently assumes two different currencies have a 1:1 rate.
- Real environment files, generated clients, dependencies, build output, and local backups are ignored by Git.

## Free portfolio deployment plan

```text
Frontend        Vercel free-tier project
Express API     Render free-tier service
PostgreSQL      Neon free-tier database
Authentication  Firebase free-tier project
Exchange rates  Frankfurter daily/reference API
```

Provider quotas and hosting terms can change, so confirm them again at deployment time.

## Phase boundary

This checkpoint stops after multi-currency accounts, official rates, caching, historical snapshots, converted balances, and cross-currency transaction support are verified. The next approved Phase 2 increment is monthly category budgets. Recurring transactions, savings goals, and charts follow in separate reviewed checkpoints.

## Phase 3 — current delivery

Phase 3 adds optional on-device printed-receipt OCR, complete-period PDF/Excel reports,
Light/Dark/System appearance, mobile refinements, deterministic spending insights and
a rule-based Ledgerly Assistant. The assistant prepares reviewable drafts and retrieves
verified summaries; it is **not a generative AI chatbot** and uses no external LLM API.
No new application database migration is required.

After updating dependencies and the lockfile, use `pnpm verify:phase3` and the dedicated
`pnpm test:phase3-db` suite, then record actual browser acceptance results.
See [Phase 3 design and setup](PHASE3_COMPLETE.md) and
[Phase 3 verification checklist](PHASE3_TESTING.md) for privacy boundaries, limits,
new dependencies, supported commands and remaining verification requirements.
