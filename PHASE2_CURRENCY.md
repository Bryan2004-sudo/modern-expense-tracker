# Phase 2 Currency Checkpoint

This checkpoint activates the approved **multi-currency layer** on top of the already-applied Phase 2 database foundation. It does not create a new Prisma migration.

## What is included

- Account currencies such as PHP, USD, EUR, JPY, and other currencies available from the configured provider.
- Latest available daily/reference exchange rates through the Express API.
- PostgreSQL exchange-rate caching and a short in-process cache.
- Historical rate snapshots stored with every transaction.
- Cached and stale fallback behavior when the external provider is unavailable.
- Cross-currency income, expenses, and account transfers.
- Native account balances plus converted base-currency equivalents.
- Dashboard totals converted into the authenticated user's base currency.
- Amount filtering and sorting using the stored base-currency value.
- Frontend currency selectors, conversion previews, rate dates, and rate-status labels.
- Tests for provider validation, caching, historical snapshots, account currency locking, transfers, routes, and dashboard calculations.

The checkpoint deliberately does **not** add budgets, recurring schedules, savings goals, analytics charts, OCR, AI insights, exports, or dark mode.

## How the code is separated

```text
Next.js form or dashboard
        │
        ▼
Ledgerly Express endpoint
        │
        ▼
CurrencyService
  ├── validates the currency and amount
  ├── selects latest, cached, or historical behavior
  ├── creates immutable transaction snapshots
  └── aligns both sides of cross-currency transfers
        │
        ├── PostgreSQL ExchangeRate cache
        │
        └── Frankfurter provider adapter
```

The frontend never calls Frankfurter directly. Provider URLs, timeout handling, database fallback, and conversion rules stay on the server.

## Rate source and meaning

Ledgerly uses Frankfurter v2 by default. It provides daily exchange-rate data aggregated from central-bank and official/reference sources. It is appropriate for personal finance and reporting, but it is not a tick-by-tick foreign-exchange trading feed.

```text
LATEST
A rate was obtained from the provider during the current cache cycle.

CACHED
A saved official rate was reused.

STALE
The provider was unavailable and an older saved rate was used.
```

Every rate response includes its `effectiveDate`. The date is more important than assuming that a rate changes continuously throughout the day.

## Current balances versus historical reports

Ledgerly intentionally uses two conversion rules:

```text
Current account/dashboard balance
→ use the latest available official rate

Historical income, expense, and transaction display
→ use the exchange-rate snapshot stored when the transaction was created
```

Example:

```text
Transaction date: September 2, 2026
Original amount:  USD 100.00
Stored rate:      1 USD = 57 PHP
Stored base value: PHP 5,700.00
```

If a later rate becomes 58 PHP, the old transaction remains 5,700 PHP in historical totals.

## Cross-currency transfer rule

For a transfer from PHP to USD:

```text
Source amount:      PHP 5,700.00
Destination amount: USD 100.00
Historical base value on both sides: PHP 5,700.00
```

The transfer is excluded from income and expense totals. Both transfer sides use the same stored base value so rounding cannot create or destroy net worth.

A transfer between two accounts that use the same foreign currency preserves the exact native amount rather than converting through the base currency and back again.

## API endpoints

All endpoints below require a valid Firebase Bearer token.

```text
GET /api/v1/currencies
GET /api/v1/exchange-rates?base=PHP&quotes=USD,EUR
GET /api/v1/exchange-rates/convert?amount=100&source=USD&target=PHP
GET /api/v1/exchange-rates/convert?amount=100&source=USD&target=PHP&effectiveOn=2026-09-02
```

The account, transaction, and dashboard endpoints now return currency fields and converted amounts.

## Environment settings

Add these to `apps/api/.env` when they are not already present:

```env
EXCHANGE_RATE_API_URL="https://api.frankfurter.dev/v2"
EXCHANGE_RATE_TIMEOUT_MS=8000
EXCHANGE_RATE_CACHE_TTL_MINUTES=720
EXCHANGE_RATE_STALE_AFTER_DAYS=7
CURRENCY_LIST_CACHE_TTL_MINUTES=1440
```

No API key or paid subscription is required for the default provider.

### Configuration meaning

```text
EXCHANGE_RATE_TIMEOUT_MS
How long the API waits before treating the provider as unavailable.

EXCHANGE_RATE_CACHE_TTL_MINUTES
How long a successful current-rate result may be reused in the running API process.
A same-day PostgreSQL row may also be reused directly.

EXCHANGE_RATE_STALE_AFTER_DAYS
How old a fallback rate may be before the UI labels it STALE.
The rate is never silently changed to 1:1.

CURRENCY_LIST_CACHE_TTL_MINUTES
How long the supported-currency catalogue is cached in memory.
```

## Database behavior

This checkpoint uses the Phase 2 foundation fields that already exist:

```text
accounts.currency_code
exchange_rates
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

Do not create a migration name and do not run `prisma db push` for this checkpoint. `schema.prisma` and every committed migration SQL file are unchanged.

## Code map

```text
apps/api/src/infrastructure/currency/exchange-rate-provider.ts
Provider interface and typed provider failures.

apps/api/src/infrastructure/currency/frankfurter.provider.ts
Frankfurter HTTP adapter, timeout, response validation, and error mapping.

apps/api/src/modules/currencies/currency.service.ts
Caching, historical lookup, conversion, date alignment, and snapshots.

apps/api/src/modules/currencies/exchange-rate.repository.ts
Prisma access to the PostgreSQL exchange_rates table.

apps/api/src/modules/accounts/
Currency validation, immutable account currency, native and converted balances.

apps/api/src/modules/transactions/
Historical snapshots, base-value filters, and cross-currency transfer persistence.

apps/api/src/modules/dashboard/
Current converted account total plus historical income and expense totals.

apps/web/src/features/currencies/
Currency catalogue, conversion preview, rate date, and status UI.
```

## Verification

From the repository root:

```powershell
pnpm install
pnpm format
pnpm verify:phase2-currency
```

The final command runs formatting, ESLint, strict TypeScript, Jest, and the production builds.

No database migration should run at this checkpoint. Start the existing database and then run:

```powershell
pnpm dev
```

## Manual test plan

### 1. Phase 1 regression

- Sign in and load the existing dashboard.
- Confirm old PHP accounts and transactions are unchanged.
- Create, edit, filter, and delete a same-currency transaction.
- Confirm negative balances still appear red.

### 2. Foreign-currency account

Create an account such as:

```text
Name: USD Savings
Type: Bank
Currency: USD
Opening balance: 100
```

Confirm that Ledgerly shows both USD 100 and a PHP dashboard equivalent with a rate status and effective date.

### 3. Historical foreign expense

Create a USD expense on an earlier date. Confirm the transaction stores and displays its historical PHP base value. Reloading later must not rewrite that historical value.

### 4. Cross-currency transfer

Transfer from a PHP account to a USD account. Confirm:

- both native amounts are displayed;
- the overall base-currency balance does not increase artificially;
- income and expense totals do not change.

### 5. Currency locking

Edit an existing account. Its currency selector must be locked, and a direct API request attempting to change the currency must return `ACCOUNT_CURRENCY_LOCKED`.

### 6. Cached fallback

1. Load a foreign account while online so PostgreSQL receives a rate.
2. Stop the API.
3. Temporarily set `EXCHANGE_RATE_API_URL` to an unreachable local URL.
4. Restart the API and reload the account.
5. Confirm Ledgerly uses a `CACHED` or `STALE` rate rather than inventing a 1:1 conversion.
6. Restore the correct URL and restart the API.

## Security and privacy

- Only currency codes and requested dates are sent to the rate provider.
- User names, emails, account names, balances, notes, and Firebase tokens are not sent.
- The provider URL is configured only on the server.
- API inputs continue to be validated with Zod.
- Account and transaction ownership still comes from the verified Firebase identity.
