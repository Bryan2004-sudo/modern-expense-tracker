# Ledgerly | QA integration workflow

## Scope and actual evidence

Source baseline: uploaded modern-expense-tracker snapshot (Phase 1 routes and migrations), plus the previously prepared pytest QA suite. The remote GitHub branch was not accessible, so compare the files with your actual branch before committing. No application business logic was changed. The integration suite contains 26 pytest cases; the baseline contains 68. Local execution on December 5, 2026: baseline 8 source checks passed and 60 HTTP tests skipped; integration 0 passed, 26 skipped. Node packages, PostgreSQL, and Firebase emulator were unavailable. Test collection, Python syntax, shell syntax and YAML parsing were checked; the full CI workflow and API behavior remain unverified. No GitHub push occurred. The security regression is intentionally expected to fail if the suspected account-linking defect is present.

## Why this test design?

- Real Express routes and original authentication middleware (no fake user in integration tests). Firebase Auth emulator issues test tokens, avoiding production keys. This is not verification of real Google OAuth or production cryptographic signatures.
- Disposable PostgreSQL 16 container with actual Prisma migrations. Database assertions check persistent records, not merely HTTP status codes. The database and emulator are local only, with unique synthetic users for each test. Do not point this at a live database.
- Positive tests check sign-up, repeat login, default categories, account CRUD, financial totals, editing/deletion, and history preservation.
- Negative tests check malformed/missing credentials, wrong Firebase project, duplicate names, cross-user access to records and references, and database check constraints. User isolation follows OWASP API1:2023 Broken Object Level Authorization.
- The final security regression requires a new unverified email identity to be unable to relink a pre-existing synthetic financial profile. Source review indicates a potential unsafe fallback in user.repository.ts; no exploit is confirmed until reproduced. A fix should require a trusted identity-linking flow and not automatically transfer ownership on an unverified email. Revocation handling is a separate future test because the current implementation deliberately omits revocation lookup.

## Publish from Windows PowerShell

1. Download and extract the QA patch into a separate directory, not over your repository yet.
2. In your existing local repository run `git status` and ensure your changes are committed or safely stashed. If you need a fresh checkout:

   ```powershell
   git clone https://github.com/Bryan2004-sudo/modern-expense-tracker.git
   cd modern-expense-tracker
   ```

3. Create a separate QA branch with `git switch -c qa/pytest-integration`. Copy the extracted folders `.github`, `qa`, and `apps/api/tests/support` into their matching repo-relative locations. Merge overlapping QA files if you already modified them; do not replace application source. Add the entries from `qa/gitignore-additions.txt` to your existing `.gitignore` if missing.
4. Review with `git status --short`, `git diff`, and after staging `git diff --cached --stat`. Check that `.env`, local credentials, private keys, and database dumps are not staged. The patch does not contain these.
5. Stage and publish:

   ```powershell
   git add .github/workflows qa apps/api/tests/support .gitignore
   git diff --cached --stat
   git commit -m "test: add PostgreSQL and Firebase integration QA"
   git push -u origin qa/pytest-integration
   ```

6. Open GitHub > Actions > Ledgerly - PostgreSQL and Firebase integration. The workflow provisions the database, installs dependencies, applies migrations, runs the emulator and real API, executes pytest, publishes an HTML report and JUnit XML, and fails on errors or skips. The baseline workflow also runs Jest, lint, typecheck and the earlier 68 pytest cases. Both workflow results should be reviewed. Select a run and download its Artifacts; the Summary displays counts. Artifacts are retained 30 days. A pull request into the default branch should be opened after inspecting failures; do not merge until critical failures are resolved.

## Read a test as a QA engineer

`test_income_expense_transfer_and_recalculation`: Arrange: create user, wallet PHP 100, bank PHP 50, income 20.10 and expense 10.05. Act: transfer PHP 25 from wallet to bank. Assert: wallet 85.05; bank 75; total 160.05; income 20.10, expense 10.05; database amount exactly 10.0500. Edit expense to 5.05 and delete transfer. Assert final total 165.05 and verify database deletion. Decimal string assertions avoid floating-point inaccuracies.

`test_cross_user_resource_access_denied`: create separate users and resources. Attempt GET/PATCH/DELETE with a different user's token. Expect 404, then read as owner again and assert the resource is unchanged. Parameterization covers nine resource/method combinations. A valid token from the wrong user must not authorize access.

## Investigate failures

- Dependency/setup failure: read the first failed Actions step, check package manager/lockfile and Node versions. An absent XML is not a pass.
- Migration failure: download `migrations.log`, inspect the failed SQL migration and DB health; never reset a production database.
- API boot failure: download `api.log`, inspect configuration and Prisma initialization. Never paste actual secret keys.
- Failed assertion: use the pytest test name, expected vs actual, request ID, and a local disposable database to reproduce. Record defect title, severity, steps, expected/actual, evidence, and fix commit. Rerun the single test (using the same QA services and environment) and then the entire suite.
- Skipped/error tests: missing environment or fixture problem. Do not report them as passed. `--require-integration` forces missing service prerequisites to fail; CI additionally rejects skipped or empty results.

## Reproduce locally (optional)

Use Linux/WSL or Git Bash with Node 22, pnpm 10.15.0, Python 3.12, OpenSSL, curl, Docker, and the Firebase CLI. Ensure port 5432, 9099, and 4041 are free and use a fresh disposable DB. From repo root:

```bash
docker run --rm -d --name ledgerly-qa-db -p 127.0.0.1:5432:5432 -e POSTGRES_USER=ledgerly_qa -e POSTGRES_PASSWORD=ledgerly_qa -e POSTGRES_DB=ledgerly_qa postgres:16
docker exec ledgerly-qa-db pg_isready -U ledgerly_qa -d ledgerly_qa
pnpm install --frozen-lockfile
pnpm prepare:workspace
python -m pip install -r qa/integration/requirements.txt
npm install -g firebase-tools@14.12.0
bash qa/integration/run.sh
python qa/report.py reports/integration/results.xml --html reports/integration/report.html --summary reports/integration/summary.md --scope integration
docker stop ledgerly-qa-db
```

Run the report and cleanup commands even if the test command returns nonzero. Prefer the GitHub runner for the first complete execution. Only use the Docker command against a dedicated QA environment; do not use an existing database on port 5432.

## References
- https://firebase.google.com/docs/emulator-suite/connect_auth
- https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers
- https://docs.github.com/en/actions/tutorials/store-and-share-data
- https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/
