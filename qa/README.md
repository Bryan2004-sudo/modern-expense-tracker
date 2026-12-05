# Ledgerly API Testing with pytest

This folder adds **Python pytest HTTP black-box tests** to a **TypeScript / Express** project.
It intentionally keeps the existing Jest tests, which test the business rules directly.

## Test layers

| Layer | Tool | What it actually verifies |
| --- | --- | --- |
| Static source review | pytest | Middleware registration, request validation schemas, test presence, Git hygiene |
| HTTP health + errors | pytest + requests | Real Express response contract, correlation IDs, 404s, HTTP security headers |
| Protected endpoint authorization | pytest + requests | Real API middleware rejects requests without Bearer authentication |
| Authenticated input validation | pytest + requests | Real Express routes and Zod schemas with an injected **test-only identity** |
| Finance logic + UI components | Existing Jest | Account and transaction business logic, API shell, React rendering |
| Coverage | Jest | Real instrumented TypeScript unit/component-test coverage |

**Not covered here:** genuine Firebase token signature verification, actual PostgreSQL CRUD,
user isolation through persistent data, browser end-to-end UI flows, load testing.
Those require controlled test infrastructure and must not be counted as passed.

## Local installation (Windows PowerShell)

From the repository root, after installing Node.js 22+, Python 3.12+ and pnpm 10:

```powershell
corepack enable
pnpm install --frozen-lockfile
pnpm prepare:workspace
py -m pip install -r qa/requirements.txt
```

Run every pytest test (all HTTP checks **required**):

```powershell
py -m pytest qa/tests --require-api -v -ra --junitxml=reports/pytest-results.xml
py qa/report.py reports/pytest-results.xml --html reports/pytest-report.html --summary reports/qa-summary.md
```

Open `reports/pytest-report.html` in your browser. Run the TypeScript suite and measure
coverage separately:

```powershell
pnpm test:coverage
pnpm lint
pnpm typecheck
```

If you only want source-review checks before installing Node packages:

```powershell
py -m pytest qa/tests/test_source_review.py -v
```

Running all pytest tests without `--require-api` skips HTTP checks if pnpm is unavailable.
**Skipped checks are not passes.** The GitHub Actions workflow always uses `--require-api`
so missing dependencies or server startup failures make CI fail.

## How the isolated HTTP harness works

`apps/api/tests/support/pytest-server.ts` starts *two* bound-to-loopback API servers:

1. One runs `createApp()` with the **real** Firebase authentication middleware.
   No tokens are minted; authorization checks are limited to missing/empty/wrong scheme.
2. One runs `createApp({ authenticate: testUser })` with an injected, fixed fake user;
   routes, Zod schemas and error handling are the application's actual code. All
   authenticated requests are purposely invalid and fail **before** database access.

This test entrypoint is outside the production `src/` tree and cannot be run by the
production API entrypoint. No Firebase credentials or PostgreSQL instance are needed.

## GitHub reporting

`.github/workflows/qa-pytest.yml` runs on push, PR and manual dispatch. It executes
lint, TypeScript typechecking, existing Jest tests + coverage, and pytest, preserving
results even when a test fails. Then it publishes:

- A **GitHub Actions job summary** with test counts and gate status.
- Downloadable **JUnit XML**, **self-contained HTML test report**, and console logs.
- The actual Jest/TypeScript coverage directories (including their HTML reports).

All reports and coverage are generated from executed tests, not hard-coded values.
Artifacts are retained for up to 30 days (subject to repository policy).

For an effective portfolio, include a **link to your GitHub Actions run** in the
README rather than committing a screenshot of an old success or claiming coverage
from incomplete runs.
