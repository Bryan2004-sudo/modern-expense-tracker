# Ledgerly Test Strategy and Risk Register

**Application under test:** Ledgerly Phase 1, as delivered in the uploaded archive.
**Method:** Black-box HTTP API testing and static review (pytest), existing unit/component tests (Jest).
**Build acceptance:** CI must be green across lint, typecheck, Jest, and pytest.

## Implemented test scenarios

| Area | QA intent | Test module |
| --- | --- | --- |
| Availability | Health route reports expected JSON and correlation ID | `test_api.py` |
| Authorization | No token, empty token and unsupported scheme cannot access protected routes | `test_api.py` |
| Error handling | Unknown routes return a consistent 404 envelope | `test_api.py` |
| Observability | Valid request IDs are echoed; overlong ones are replaced | `test_api.py` |
| HTTP protections | No `X-Powered-By`, `nosniff`, permitted-origin CORS preflights | `test_api.py` |
| Accounts | Required name, supported type, string money with <=4 decimals, UUID, empty PATCH, query boolean | `test_api.py` |
| Categories | Required name, supported INCOME/EXPENSE type, UUID, query values, empty PATCH | `test_api.py` |
| Transactions | Positive string amounts, valid calendar date, category requirement, transfer restrictions, notes length | `test_api.py` |
| Transaction list | Page bounds, sort allowlist, amount/date range ordering, category ID | `test_api.py` |
| Architecture review | Authentication guard; validation middleware; transfer schema; existing Jest test presence | `test_source_review.py` |

## Not verified / suggested next test phase

1. **P0: Tenant isolation**: seeded PostgreSQL fixture with two users; verify that
   accounts, categories, and transactions for User A are inaccessible to User B.
2. **P0: Persistence correctness**: create/update/delete and archive behavior against
   an ephemeral PostgreSQL service; verify derived balances and foreign keys.
3. **P0: Firebase signed tokens**: use a controlled Firebase test project/emulator;
   confirm invalid signatures, expiry and cross-project token handling.
4. **P1: E2E**: use Playwright for login, transaction creation, filters, account transfer,
   and responsive views, with a dedicated disposable test account.
5. **P1: Negative API cases**: malformed JSON, oversize request body, concurrency,
   duplicate names, object ownership, and 429/rate-limit behavior where applicable.
6. **P1: Performance and accessibility**: load checks, keyboard navigation, contrast,
   semantics, and dependency security scan.

## Reporting policy

- **Passed** means the test actually ran successfully.
- **Skipped** means the application interface was **not exercised**.
- **Source review** is not interchangeable with an integration test.
- Do not publish a resume claim like "100% test coverage" unless a tool has measured it.
