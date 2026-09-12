# Phase 3 — review-first assistance and product polish

## Scope and status

Implemented from the uploaded `phase-2-complete` snapshot at commit
`184d637fa1b04e2eb6f9ccf8d60711dc2e4b4c15`. This is Phase 3 only; no Phase 4 CI
expansion or deployment configuration has been added. No Prisma schema or existing
migration was changed. Phase 2 manual acceptance entries are not silently marked passed.

The explicitly approved replacement for LLM insights is **local, rule-based
explanations of verified reporting results**. The assistant is a guided command
interface, not generative AI. There is no LLM key, external AI request, model server,
vector database, model training, or server-side conversation history.

Implementation delivery is not a claim that every installed-environment check passed.
Use `PHASE3_TESTING.md` for the outstanding real-library, PostgreSQL and browser gates.

## Install and run

Use Node compatible with the existing Prisma stack (the user's Node 24 installation
can remain) and the pinned pnpm 10.15.0. Preserve the real API and frontend environment
files. No new environment variable is required.

```powershell
pnpm install --no-frozen-lockfile
pnpm format
pnpm verify:phase3
```

The baseline lockfile is preserved. It must be updated by the real package resolver:
this delivery does not fabricate package integrity hashes without registry access.
Review and commit the updated `pnpm-lock.yaml` after a successful installation.
Do not use a frozen install until that first lockfile update is saved.

Run `pnpm dev` normally afterward. Web dev/build automatically runs
`node scripts/prepare-ocr.cjs`. The script copies the worker, WASM and English data
from installed npm packages into the ignored `apps/web/public/ocr/` folder.
It does not download additional resources or process any personal image. Keep that
folder in the deployed web application's public output; do not commit it to Git.

New exact runtime dependencies:

| Application | Package                | Version | Purpose                                                    |
| ----------- | ---------------------- | ------- | ---------------------------------------------------------- |
| API         | exceljs                | 4.4.0   | Structured Excel exports                                   |
| API         | pdfmake                | 0.3.11  | Searchable, paginated PDFs with npm-provided Unicode fonts |
| Web         | tesseract.js           | 7.0.0   | Browser OCR orchestration                                  |
| Web         | tesseract.js-core      | 7.0.0   | Self-hosted recognition WASM assets                        |
| Web         | @tesseract.js-data/eng | 1.0.0   | Self-hosted English recognition data                       |

The PDF renderer uses the public pdfmake **0.3** API. Its small local declaration
file is deliberate: old `@types/pdfmake` 0.2 declarations describe another API.
The PDF library resolves its own installed fonts; no system font files are shipped
in the source or patch archive. Do not add private or container font files.

These open-source libraries introduce no per-scan/per-message/export-service API fee.
Existing application hosting, storage, bandwidth and normal maintenance still have
limits. No software is promised to be maintenance-free or unlimited at zero cost.

## Receipt scanner

Route: `/receipts`, available from the sidebar and Transactions page.

1. Select PNG/JPEG/WebP (not PDF, SVG, HEIC or handwriting).
2. The browser validates the file type, 8 MB size limit and image-header dimensions.
3. Reject images over 24 megapixels or a 12,000-pixel side before raster decoding.
4. Scale locally to a maximum 2,200-pixel side and recognize English printed text.
5. Inspect the extracted text and proposed labelled total/date/currency.
6. Open the **existing** transaction form; choose account and category yourself,
   correct the date and amount, acknowledge the review, then click Add transaction.

OCR runs in a worker with a 90-second timeout, a cancel action, cleanup on unmount,
and same-origin worker/core/language paths. No raw image or OCR text is sent to the
API. No local IndexedDB OCR cache is enabled. The browser may cache static WASM/data
assets, which contain no receipt. File previews and recognition results are temporary
and are removed when cleared, saved, or unmounted. The image is not a stored attachment.

The parser is conservative: `TOTAL`, `GRAND TOTAL` and amount-due labels can supply
an amount; tendered cash, change, VAT and subtotals cannot. Conflicting totals or dates
remain blank. A bare `$` does not imply USD. Any guessed merchant is just a note
suggestion. OCR does not prove authenticity, initiate a payment, or guarantee accuracy.

Key files: `features/receipts/receipt-parser.ts`, `image-validation.ts`,
`receipt-worker.ts`, `components/receipt-screen.tsx`, and the shared
`features/transactions/components/draft-review.tsx`.

## Rule-based spending insights

API: `GET /api/v1/insights?period=MONTHLY&date=2026-09-08` (Firebase auth required).
The date anchors the same calendar periods used by Reports & charts.
The response contains `method: RULE_BASED`, generated time, current and previous
report snapshots, exact expense difference, nullable percent change, and explanations.

Repository reads for the two periods use one repeatable-read transaction. The same
analytics aggregation and saved base amounts are reused; current FX never rewrites
history. Percentage arithmetic uses BigInt and is unavailable when the previous
expense baseline is zero. Missing records are not evidence that no spending occurred.
An incomplete current period explicitly warns that the comparison is against a full
previous calendar period, not an equal elapsed-day comparison. No forecasts,
investment recommendations, invented comparisons, or value judgments are produced.

The frontend query key includes user, period and date, and mutations invalidate it.
Polling and focus/refetch behavior refresh ordinary reports; the assistant labels its
snapshot time and requires another request to update an already displayed answer.

## Ledgerly Assistant

The optional Ask Ledgerly control opens a desktop side panel / mobile-width dialog.
The normal sidebar remains available. Supported examples:

- `open budgets` (and each feature's quick-access button)
- `show my spending this month`, `show my spending last week`
- `which budgets am I over`
- `show my goal progress`
- `add PHP 150 for lunch today`
- `record USD 20 for freelance income yesterday`
- `set PHP 3000 transportation budget this month`
- `help me set up monthly rent` opens Recurring for normal manual review

Messages are interpreted locally, capped at 300 characters, and not persisted.
Only fixed authenticated GET operations fetch financial data. No raw message is
sent to a chatbot endpoint. Navigation targets are allowlisted. Unsupported input
shows help instead of pretending to understand it. Missing currencies or account/
category choices require review. Budget drafts must use the user's base currency.

A draft is NOT a valid save request: it contains no owner, account, category or
transaction IDs. Shared draft validation runs again before displaying it. Only the
existing transaction/budget form can call an existing save mutation; server Zod and
ownership checks remain in force. Editing a draft does not execute it. Destructive
commands, bulk changes and automatic transfers are not available through chat.
Opening other features exposes their standard, authorized controls, not new backdoors.

Review dialogs block dismissal while a save is pending; account changes/sign-out
unmount the keyed protected content and clear transient assistant/receipt state.
Downloads also discard responses associated with a different signed-in user.
No chat command sends real money through a bank or e-wallet.

## PDF / Excel reports

API: `GET /api/v1/reports/export?format=PDF&period=MONTHLY&date=2026-09-08&includeNotes=false`.
`format` is PDF or XLSX; period is WEEKLY/MONTHLY/ANNUAL. Unknown query fields and
invalid dates are rejected. Requests are authenticated and server-scoped to the owner.

A repeatable-read snapshot fetches **all matching ledger rows**, including archived
accounts and transfers, ordered by date and ID. Summary totals are derived from that
same snapshot, never from a second paginated request. Transfers appear in the register
for traceability but do not contribute to income/expenses. Opening balances are not
income/expense transactions. All native and saved historical base amounts/rates are
retained. A maximum of 10,000 rows is exported; larger requests receive 413 rather
than a partial file. The UI recommends a shorter period. The renderer rejects files
above 30 MB. A per-process cap allows one active report per user and three globally;
this is not a distributed, multi-instance rate limiter.

Notes are opt-in and excluded from the SQL selection by default. Responses use
`private, no-store`. Filenames are generated from validated dates/periods. Raw user
strings never become Excel formula objects, links, PDF HTML, image URLs, or local
paths. Excel formula-like text is escaped; ordinary text remains literal. Numeric
money is used only where Excel can represent a safe four-decimal round trip; very
large DECIMAL values remain exact text instead of silently losing precision.

PDF: summary, categories, period trend, and a complete transaction register with
page numbers and repeated table headers. Text is selectable. The installed library's
Roboto family covers the primary Latin-script portfolio use; uncommon scripts and
emoji may not have a glyph. Review those cases manually rather than claiming universal
font support. Remote PDF resources are denied, and local reads are restricted to the
four installed PDF font files.

Excel: Summary, Spending by category, Trend, Transactions; numeric formats, negative
red, frozen headers, filters, explicit historical-rate columns, and wrapped text.
Downloaded files contain financial information and are outside Ledgerly's access
control afterward: users must store/share them responsibly.

## Appearance and mobile refinements

Appearance: Light / Dark / System in Preferences and the sidebar. Only
`ledgerly-appearance` is stored in browser localStorage; there is no profile migration.
A constant bootstrap script applies the theme before body paint; storage failures
fall back to system/in-memory settings. Never interpolate user input into that script.
Colors map existing surfaces, forms, tooltips, borders and warnings explicitly rather
than inverting the entire site. Negative money remains red with a minus sign.
Charts retain exact-value text/tables in addition to colored geometry.

Mobile: minimum 44-pixel touch controls, 16-pixel form inputs, stacked cards,
scrollable bounded dialogs, focus traps/Escape/restore focus, inert closed navigation,
reduced-motion support, wrapping labels and bottom space for the assistant button.
Actual phone/browser acceptance and contrast/layout inspection remain required.

## No migration / no Phase 4 additions

Prisma schema, existing migration SQL and the phase-2 database verifier are unchanged.
No stored receipts, transcripts, external AI provider or new financial table exists.
Phase 4 expanded API documentation, CI and production deployment remain separate.

## Primary references

- Tesseract.js API and local assets: https://github.com/naptha/tesseract.js
- English language data: https://github.com/naptha/tessdata
- pdfmake v0.3 server API: https://pdfmake.github.io/docs/0.3/getting-started/server-side/
- pdfmake access policies: https://github.com/bpampuch/pdfmake/tree/0.3.11
- ExcelJS: https://github.com/exceljs/exceljs/tree/v4.4.0
- TanStack query invalidation: https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation
