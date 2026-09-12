# Phase 3 verification and acceptance

Do not tag Phase 3 verified just because the patch copied successfully.
The delivery's core tests use mocked I/O. Run the installed-library and browser
checks below on the actual project and record real results, not assumed passes.

## Source checks

```powershell
pnpm install --no-frozen-lockfile
pnpm format
pnpm verify:phase3
$LASTEXITCODE
```

Required final code: `0`. The combined command includes formatting, ESLint, strict
workspace TS, Jest/RTL (including actual PDF/Excel encoders), 152 existing Phase 2
core checks, Phase 3 core checks and production builds. Do not weaken a failing
assertion. OCR static assets must be prepared by the build, without adding them to Git.
No application migration is needed.

## Dedicated PostgreSQL tests

The existing dedicated `ledgerly_phase2_test` database is reused. It must already
exist and must NOT be replaced with `expense_tracker`. The original guard, preflight,
migrations and isolated fixture cleanup remain intact. Eleven previous checks still
run, followed by four additional report/insight/real-file checks. No production/app
data is copied into it. The deliberately failed rollback write still logs a Prisma
CHECK-constraint error before a PASS; that is an expected negative test.

Use a normal new PowerShell window and the project root. Commands are complete lines:

```powershell
$dbPassword = Read-Host "PostgreSQL password for postgres" -AsSecureString
$encodedPassword = [Uri]::EscapeDataString(([System.Net.NetworkCredential]::new("postgres", $dbPassword)).Password)
$env:PHASE2_TEST_DATABASE_URL = "postgresql://postgres:${encodedPassword}@localhost:5432/ledgerly_phase2_test"
$env:LEDGERLY_ALLOW_TEST_DATABASE_WRITES = "true"
pnpm test:phase3-db
$LASTEXITCODE
```

Keep those commands in the same window. Encoding is not encryption: do not print or
share the password, encoded password or URL. Do not put the test URL in the normal
API `.env`. Expected final summary is `PostgreSQL Phase 2 + Phase 3 integration: 15 checks passed.`
Record failures using only the STEP/FAIL/Code lines. Do not reset the application
database. Close this terminal after testing to remove its session variables.

## Manual acceptance

Run `pnpm dev`, keep PostgreSQL running, and use test records. Preserve your current
application backup outside Git. Mark only the rows actually completed:

| Area                | Check                                                                                               | Result/date |
| ------------------- | --------------------------------------------------------------------------------------------------- | ----------- |
| Receipt OCR         | PNG/JPEG/WebP clear English printed receipt; labelled total rather than cash/change                 | Pending     |
| Receipt OCR         | Ambiguous date, multiple totals, bare $, blurred text remain reviewable/blank                       | Pending     |
| Receipt safety      | Invalid/oversized image rejected, cancel/90s timeout, new file after clear                          | Pending     |
| Receipt privacy     | Network panel shows same-origin OCR assets only; no image/raw text API upload                       | Pending     |
| Receipt review      | Account/category initially blank; acknowledgement required; no record until Add transaction         | Pending     |
| Receipt FX          | Suggested currency cannot silently be reinterpreted by selecting another currency account           | Pending     |
| Assistant           | Each quick link opens correct feature; arbitrary links/SQL/delete commands rejected                 | Pending     |
| Assistant reads     | Exact current/previous period and time zone; budgets/goals match their source pages                 | Pending     |
| Assistant drafts    | Transaction/budget form opens; nothing saved automatically; cancel makes no record                  | Pending     |
| Assistant privacy   | Raw message not sent to API; no transcript persistence; sign-out clears local content               | Pending     |
| Insights            | Increased/decreased expenses, zero baseline, negative net, empty and incomplete period explanations | Pending     |
| Export              | Weekly/monthly/annual PDF and XLSX open in real readers with every selected row                     | Pending     |
| Export accuracy     | Native FX, historical base values, archived account history, transfers excluded from cash flow      | Pending     |
| Export notes        | Default no notes; explicit inclusion; literal formula-like category/note remains text               | Pending     |
| Export pagination   | More than one transaction-table page exported; multipage PDF repeats headers, no clipping           | Pending     |
| Export limits       | Over 10,000 rows returns error without partial download; large decimals remain exact                | Pending     |
| Theme               | Light/Dark/System, refresh, system change and storage denial work on auth/protected pages           | Pending     |
| Theme accessibility | Contrast, chart labels/tooltips, negative money, errors, focus rings readable                       | Pending     |
| Mobile              | 360px/390px phone widths and 200% zoom; no unwanted horizontal page overflow                        | Pending     |
| Dialog access       | Keyboard focus trapped/restored; Escape; pending saves cannot be dismissed                          | Pending     |
| Session isolation   | Another account cannot read/export first user's data or old in-flight results                       | Pending     |
| Phase 2 regression  | Auth, accounts/categories, currencies, budgets, recurring, savings, all chart periods               | Pending     |

For a receipt test, select a photo of a printed receipt containing `TOTAL PHP 650.00`,
`CASH 1000.00`, and `CHANGE 350.00`: the parser should suggest 650, not 1000. Always
correct OCR suggestions before saving; the software does not guarantee recognition.
Use browser DevTools Network to confirm there is no raw-image POST.

For insights, create controlled previous/current month expenses (e.g. 1000 and 1200).
The change must be exactly 200 (20%). A zero previous month must not produce Infinity.
A current month must display the incomplete-calendar-period caveat.

For reports, compare the exact-figures table and original transactions with the file.
Open a multipage PDF at 100% and verify page breaks, long notes, headers and symbols.
In Excel inspect cell types for a category starting with `=`: it must be literal text,
not an evaluated formula. Also inspect a 16+-significant-digit money value.

## Save only after the gates pass

Review source and lockfile changes and ensure credentials, backups, generated OCR
assets, node_modules, .next and generated Prisma files are not staged. Commit on
`feat/phase-3`. A final annotated `phase-3-complete` tag is appropriate only after
actual checks pass. Do not force-move an already published tag. Phase 4 is not started.
