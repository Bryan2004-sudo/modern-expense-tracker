# Phase 1 Regression Baseline

Phase 1 was completed and checkpointed before the Phase 2 branch was created. The currency checkpoint is required to preserve all of the following behavior:

- Firebase email/password and Google sign-in
- Protected routes and API authentication
- Per-user accounts, categories, and transactions
- Account and category archive behavior
- Income, expense, and transfer CRUD
- Dashboard totals
- Search, date, category, account, type, and amount filters
- Negative monetary values displayed in red
- Data persistence after restarting the application

Run the current combined gate instead of relying on an old report:

```powershell
pnpm verify:phase2-currency
```

Then manually confirm the Phase 1 workflows using the existing PostgreSQL database before tagging the currency checkpoint.
