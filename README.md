# Ledgerly — Modern Expense Tracker

Ledgerly is a portfolio-grade expense tracker built to demonstrate a different stack from the HRSK Flutter/PHP project. Phase 1 is complete. This branch contains the **Phase 2 foundation checkpoint**: approved shared contracts, Prisma models, safe data migrations, and currency snapshot utilities. The Phase 2 feature APIs and pages are intentionally not enabled yet.

> **Cost:** The source code, local tools, libraries, PostgreSQL, Prisma, Firebase development setup, and all Phase 1 functionality can be created and run without purchasing an API. Free cloud tiers can host a portfolio demo, subject to each provider's current limits.

## Completed Phase 1 scope

- Firebase email/password and Google authentication
- Firebase ID token verification in Express
- Protected application routes and user-owned data
- Cash, bank, e-wallet, and credit-card accounts
- Default and custom categories
- Income, expense, and account-transfer CRUD
- Date, category, account, type, note, and amount filters
- Total balance, total income, total expenses, and net cash flow
- Strict Zod validation and one consistent API error shape
- Backend service tests, Supertest API tests, and React component tests

The Phase 2 database foundation is now present, but budget, recurring, savings-goal, analytics, and live-rate application modules are not exposed yet. OCR, AI, exports, and dark mode remain Phase 3 work.

## Architecture in plain language

```text
Browser / Next.js
      │
      │ Firebase ID token
      ▼
Express route
      ▼
Validation middleware (Zod)
      ▼
Controller — translates HTTP requests/responses
      ▼
Service — owns the business rules
      ▼
Repository — performs Prisma database queries
      ▼
PostgreSQL
```

The important separation is that a **route does not calculate balances or query Prisma directly**. The service checks ownership, archived records, transaction shape, and category compatibility. The repository only handles data access.

## Project structure

```text
apps/web                 Next.js frontend
apps/api                 Express REST API and Prisma schema
packages/contracts       Shared Zod schemas and TypeScript DTOs
```

Shared contracts prevent the frontend and backend from quietly disagreeing about fields such as `amount`, `occurredOn`, or `destinationAccountId`. The API still validates every request independently; browser validation is never treated as security.

## Money and transfer rules

Money is sent through JSON as a string, for example `"1250.50"`, and stored as PostgreSQL `DECIMAL(19,4)`. This avoids JavaScript floating-point mistakes.

Balances are derived instead of stored:

```text
opening balance
+ income
- expense
- outgoing transfers
+ incoming transfers
= current balance
```

A transfer is neither income nor expense. For example, moving PHP 2,000 from a bank to an e-wallet changes both account balances but does not inflate dashboard income or expenses.

Credit-card debt is negative internally. The form accepts a positive outstanding amount and the service converts it to a negative opening balance.

## Prerequisites

- Node.js 20 or newer
- pnpm 10
- PostgreSQL 15 or newer for local development
- A free Firebase project with Email/Password and Google sign-in enabled

## Local setup

### 1. Install dependencies

From the repository root:

```bash
corepack enable
pnpm install
```

The post-install command builds the shared contracts and generates the Prisma client.

### 2. Create a local PostgreSQL database

Using `psql`:

```sql
CREATE DATABASE expense_tracker;
```

### 3. Configure the API

```bash
cp apps/api/.env.example apps/api/.env
```

Set `DATABASE_URL` to your PostgreSQL connection. In Firebase Console, create a service-account key and copy its project ID, client email, and private key into `apps/api/.env`.

Never commit the real `.env` file or service-account JSON.

### 4. Configure the frontend

```bash
cp apps/web/.env.example apps/web/.env.local
```

In Firebase Console, add a Web App and copy its public Firebase config values into `apps/web/.env.local`. Enable these sign-in providers:

```text
Authentication → Sign-in method → Email/Password
Authentication → Sign-in method → Google
```

### 5. Apply the database migration

```bash
pnpm db:migrate
```

The migration creates the tables, indexes, foreign keys, and PostgreSQL checks that prevent invalid transaction shapes.

### 6. Start both applications

```bash
pnpm dev
```

Open:

```text
Frontend: http://localhost:3000
API health check: http://localhost:4000/health
```

## Verification commands

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Database and live Firebase sign-in require your own free credentials. The automated test suite uses mocks for those boundaries so core business rules can be tested without committing secrets.

## Main API endpoints

All `/api/v1` routes require `Authorization: Bearer <firebase-id-token>`.

```text
GET    /health
GET    /api/v1/auth/me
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
    "code": "CATEGORY_TYPE_MISMATCH",
    "message": "An expense transaction requires an expense category."
  },
  "requestId": "f472ea0d-bb4a-487a-a6ef-b6765a41b4ed"
}
```

The request ID is also returned in the `X-Request-Id` header, which makes production errors easier to trace.

## Free portfolio deployment plan

```text
Frontend       Vercel free-tier project
Express API    Render free-tier web service
PostgreSQL     Neon free-tier database
Authentication Firebase free-tier project
```

No Phase 1 feature calls a paid third-party API. Provider quotas and plan terms can change, so check them again when deploying. A custom domain is optional; the platform URLs can be used at no cost.

## Security notes

- Passwords never enter PostgreSQL or Express; Firebase owns them.
- Express verifies the Firebase ID token on every protected request.
- User IDs are taken from the verified identity, never from request bodies.
- Accounts, categories, and transactions are scoped by the authenticated database user.
- Referenced accounts/categories are archived rather than deleted.
- Secrets and local paths are excluded through `.gitignore` and documented in `.env.example`.

## Phase 2 foundation checkpoint

The current branch stops after the database and contract foundation. See `PHASE2_FOUNDATION.md` and `apps/api/prisma/PHASE2_MIGRATION_RUNBOOK.md` before applying the migration.

After migration, verify the database with:

```bash
pnpm db:verify-phase2
```

Then run:

```bash
pnpm verify:phase2-foundation
```

The next implementation increment is the official exchange-rate provider and cache. Budget, recurring, goal, analytics, and frontend modules remain paused until that foundation increment is reviewed.
