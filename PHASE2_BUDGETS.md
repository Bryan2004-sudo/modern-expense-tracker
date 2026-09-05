# Phase 2 checkpoint: monthly category budgets

This checkpoint activates the existing `budgets` table. It does not change Prisma models,
committed migrations, dependencies, Firebase credentials, or the exchange-rate provider.
The rest of Phase 2 (recurrence, savings goals, and analytics charts) is not implemented here.

## What is included

- A Budgets page (`/budgets`) and navigation entry, with a calendar-month selector.
- One positive limit per expense category per month, in the authenticated user's base currency.
- Create, read, edit the amount, and delete a budget. Category/month remain fixed on edit.
- Exact spending, remaining amount, percentage, and category-specific over-budget warnings.
- A current-month dashboard budget section and over-budget notices.
- Refresh after transaction creation/edit/deletion and category changes.
- Protection for categories referenced by budgets: type cannot change, removal archives instead.
- Signed-in-user-scoped budget query keys and clearing private query caches on identity changes.

## Budget semantics

`spentAmount` is the sum of the **saved historical `Transaction.baseAmount`**, for records
whose `type` is `EXPENSE`, owner matches, category matches, and `occurredOn` falls in the
selected month. It is never a sum of mixed native currencies and never uses today's FX rate.
No external rate request is needed to display budget progress.

An expense recorded as USD 10 with a saved PHP 570 base amount contributes PHP 570.
A later change in the current rate does not change this historical contribution. Editing
that transaction can change its saved snapshot, and the budget then recalculates accordingly.

- Income, transfers, and opening balances do **not** consume a budget.
- Expenses in archived accounts/categories still count: archiving must not hide spending.
- Existing transactions in the month count immediately when a new budget is created.
- Deleting a budget deletes only the plan, never accounts, categories, or transactions.
- Budgets do not roll over, reserve funds, or change account balances.
- Creating a budget for an archived category is rejected; existing plans remain editable.
- Date boundaries are `[first day, first day of next month)`, using the date-only `occurredOn`.
  The default selected month comes from the stored user's IANA time zone. Month rollover is
  refreshed in open pages; historical dates are not shifted using the browser time zone.

### Totals and alerts

Monthly summary totals cover **budgeted categories only**, unlike the dashboard's all-time totals.

```
remainingAmount = budget amount - category spending
progressPercentage = category spending / budget amount * 100
isOverBudget = category spending > budget amount
```

Exactly 100% is **Budget reached**, not **Over budget**. A small overspend remains an overspend
even when the displayed percentage rounds to 100%. The bar itself is capped at 100%, but text
and accessible value text keep the actual percentage. Negative remaining money is red.

`totalOverBudget` adds only positive category overspends. Unused limits elsewhere never offset
an individual warning. For example, Food is PHP 1,000 over and Travel has PHP 3,000 unused:
over-budget total is PHP 1,000, remaining overall is PHP 2,000, and the Food warning remains.

## Code guide

```
packages/contracts/src/budget.ts
  Shared Zod request schemas and response types. No userId/currency may be supplied in a body.
apps/api/src/modules/budgets/budget.routes.ts
  HTTP routing and validation only.
apps/api/src/modules/budgets/budget.controller.ts
  Reads validated input and authenticated owner; returns the common response envelope.
apps/api/src/modules/budgets/budget.service.ts
  Category eligibility, ownership, duplicate conflicts, progress, and summary rules.
apps/api/src/modules/budgets/budget.repository.ts
  Prisma reads/writes; owner-scoped queries and grouped historical expense sums.
apps/api/src/modules/budgets/budget-calculation.ts
  Exact fixed-point arithmetic in units of 0.0001; only strings leave the service as money.
apps/api/src/modules/budgets/budget-period.ts
  Calendar-month boundaries, including leap years and December-to-January rollover.
apps/web/src/features/budgets/
  API calls, React Query hooks, form, cards, progress, alerts, and a keyboard-accessible dialog.
apps/web/src/app/(protected)/budgets/page.tsx
  Next.js route; search-parameter consumption stays below Suspense for production prerendering.
```

### Engineering decisions

**Money:** PostgreSQL stores four-decimal money. Budget addition/subtraction/comparison uses
BigInt ten-thousandths to avoid precision loss even when many large values are summed. BigInt
never enters JSON. The only Number conversion is the display percentage, after exact comparison.
The currency conversion module and its Decimal-based rate calculations are unchanged.
Budget-specific display preserves up to four decimal places so `0.0001 over` is not hidden as zero.

**Consistency:** Reading a month's plans and grouped spending happens within one repeatable-read
transaction. Grouping avoids one aggregate query per card. Existing transaction indexes support
owner/category/date lookup. Database uniqueness is the final duplicate-create guard, including
concurrent requests. Unexpected database failures propagate as server errors, not authentication errors.

**Cache invalidation:** Budget keys include the Firebase UID and month. Transaction writes invalidate
all budget months because an edit can move a transaction between months/categories. Category updates
refresh labels/archival state. Budget writes also invalidate categories to refresh protection counts.
Changing the authenticated identity clears the existing query cache before publishing the new user.

**Category compatibility:** `usageCount` remains the transaction count. The additive `budgetCount`
field tracks plans separately. No existing category DTO field changes meaning.

**No new migration:** The schema and every SQL migration in the uploaded baseline are unchanged.
Do not use `db push`, `migrate reset`, or a newly invented migration for this checkpoint.

## REST routes

All endpoints remain below the existing Firebase authentication middleware and use the common
`{ success, data, requestId }` envelope; errors retain `{ success: false, error, requestId }`.

| Method | Path relative to `/api/v1`       | Purpose                                         |
| ------ | -------------------------------- | ----------------------------------------------- |
| GET    | `/budgets?month=2026-09`         | List category plans with progress               |
| GET    | `/budgets/summary?month=2026-09` | Totals plus the progress items                  |
| GET    | `/budgets/:id`                   | Read one owned plan                             |
| POST   | `/budgets`                       | Create, returns 201                             |
| PATCH  | `/budgets/:id`                   | Update only amount, returns 200                 |
| DELETE | `/budgets/:id`                   | Delete only the plan, returns 200 with `{ id }` |

Create body:

```json
{
  "categoryId": "33333333-3333-4333-8333-333333333333",
  "month": "2026-09",
  "amount": "8000.00"
}
```

Update body:

```json
{ "amount": "9000.00" }
```

Use a real category ID from your own account, not the fixture above. Money is a string, positive,
with at most 15 integer digits and four fractional digits. Month is an explicit `YYYY-MM` in
0001–9999. Unknown body/query keys, empty updates, invalid IDs/months/amounts return validation errors.

Important errors: `DUPLICATE_BUDGET` (409), `BUDGET_NOT_FOUND` (404), `CATEGORY_NOT_FOUND` (404),
`BUDGET_EXPENSE_CATEGORY_REQUIRED` (422), `CATEGORY_ARCHIVED` (409), `BUDGET_CURRENCY_MISMATCH` (409).
A missing/foreign budget returns the same 404; ownership is never taken from browser input.

## Verification

Run from the workspace root after applying the patch:

```powershell
pnpm format
pnpm verify:budget-core
pnpm verify:phase2-budget
```

The complete command runs formatting, ESLint, strict type checking, API Jest/Supertest tests,
frontend Jest/React Testing Library tests, the dependency-light core checks, and production builds.
It must return exit code `0` on your machine before this checkpoint is marked verified.

### What ran in the packaging environment

58 native Node tests passed against transpiled **actual source** with mocked persistence, including
500 deterministic exact-arithmetic input pairs. The dependency-free math, date, and display modules
passed a strict TypeScript check. Source syntax and import targets were checked. Prisma schema,
migrations, dependency declarations, and lockfile were compared with the upload.

The full dependency-backed pnpm/Jest/RTL/build suite and a live PostgreSQL integration run **did not
run**: pnpm/dependencies and PostgreSQL were unavailable, and the npm registry could not be resolved.
Do not interpret the core harness as a real database or browser test, or as a complete project typecheck.
The external verification report records the exact handoff results.

### Test locations

- `apps/api/tests/budget-calculation.test.ts`: exact values, invalid money, month edges.
- `apps/api/tests/budget.service.test.ts`: ownership, duplicates, snapshots, summaries, update/delete.
- `apps/api/tests/budget.repository.test.ts`: query scope and aggregate shape with mocked Prisma.
- `apps/api/tests/budget.routes.test.ts`: HTTP validation, envelopes, status codes, user isolation.
- `apps/api/tests/category-budget-protection.test.ts`: budget-aware archive/type protection.
- `apps/web/src/features/budgets/`: form, progress, dialog, warnings, display, and cache-hook tests.
- `scripts/budget-core.test.cjs`: optional native Node core checks; no database/Firebase required.

## Manual acceptance test

Use a fresh custom **expense** category such as `Budget Test` so old data does not affect expectations.

1. Open Budgets and choose the month you will use for all test transactions.
2. Create a budget of PHP 1,000 in that category. Creating the plan must not change balances.
3. Record a PHP 600 expense in the same category/month. Expect 60%, PHP 400 remaining.
4. Record another PHP 500 expense. Expect 110%, PHP 100 over, and a red warning. The dashboard
   shows that warning when the selected month is the user's current month.
5. Edit the PHP 500 expense to PHP 300. Expect 90%, PHP 100 remaining, no over-budget warning.
6. Edit the budget to PHP 900. Expect exactly 100%, `Budget reached`, no over-budget warning.
7. Change the month selector. The previous month's plan/spending must not appear in another month.
8. Verify a foreign-currency expense contributes its stored base amount, not a fresh exchange rate.
9. Verify income and transfers do not consume the plan; archiving an account preserves spending.
10. Delete the plan. Transactions/balances must be unchanged. Refresh/log out/in and verify persistence.
11. Use a second account to confirm no first-user plans are visible. An API request for another user's
    known budget ID must return 404. Confirm category rename/archive changes update budget labels.

If any step fails, keep the first terminal/API error and stop before tagging the checkpoint.
Do not upload real `.env` files, tokens, service-account JSON, or personal database backups.

## Git checkpoint after local verification

Review staged changes and check secrets as in earlier checkpoints. Stay on `feat/phase-2`.

```powershell
git add -A
git status
git commit -m "feat(budgets): add monthly category plans and alerts"
git push origin feat/phase-2
```

Only create a new `phase-2-budgets` tag if it does not already exist; never force-move a published tag.
The next approved feature is recurring transactions, after budgets are verified and the current source
is supplied. Phase 2 as a whole is not complete until recurrence, goals, and charts also pass verification.

## Technical references

- Prisma transactions: https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions
- Prisma grouping: https://www.prisma.io/docs/orm/v7/prisma-client/queries/aggregation-grouping-summarizing
- TanStack Query invalidation: https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations
- WAI range values: https://www.w3.org/WAI/ARIA/apg/practices/range-related-properties/
