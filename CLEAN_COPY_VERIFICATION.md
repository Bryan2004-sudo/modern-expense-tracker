# Clean-Copy Verification Notes

This repository is packaged as source only. It intentionally excludes dependencies, generated Prisma client files, Next.js output, coverage, real environment files, Firebase private credentials, and PostgreSQL backups.

## Checks performed on this currency handoff

- TypeScript/TSX syntax transpilation across the source tree
- Targeted strict type checking of the currency service and its interfaces
- Relative and frontend-alias import target checks
- JSON parsing checks
- Prisma schema and migration hash comparison against the uploaded Phase 2 foundation
- Secret and absolute-path pattern scans
- Patch application simulation against a clean copy

The complete `pnpm` verification and PostgreSQL integration test must run on the developer machine because this packaging environment does not contain the project's installed npm dependencies or a PostgreSQL server.

Run locally:

```powershell
pnpm install
pnpm format
pnpm verify:phase2-currency
pnpm dev
```

The currency checkpoint does not require a new database migration.
