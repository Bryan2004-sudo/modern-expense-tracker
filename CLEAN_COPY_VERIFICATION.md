# Clean-Copy Reproducibility Report

**Overall status: NEEDS ATTENTION**

| Check                                            | Exit code | Result          |
| ------------------------------------------------ | --------: | --------------- |
| Fresh `pnpm install --frozen-lockfile`           |       `1` | Needs attention |
| Formatting, lint, type checks, tests, and builds |       `1` | Needs attention |
| Source safety scan                               |     `123` | Needs attention |

This check was run from a separate source-only copy with `node_modules`, Next.js output, coverage, TypeScript build artifacts, and the generated Prisma client removed before installation. The install step regenerated the Prisma client through the repository `postinstall` script.

Real Firebase and PostgreSQL credentials are intentionally excluded. Live integration requires values copied from the included `.env.example` templates.
