import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const logDir = resolve(root, 'build-logs');
const checks = [
  ['Formatting', 'format'],
  ['ESLint', 'lint'],
  ['Strict TypeScript', 'typecheck'],
  ['Automated tests', 'test'],
  ['Production builds', 'build'],
];

const rows = checks.map(([label, key]) => {
  const exitPath = resolve(logDir, `${key}.exit`);
  const exitCode = existsSync(exitPath) ? readFileSync(exitPath, 'utf8').trim() : 'not run';
  return { label, key, exitCode, passed: exitCode === '0' };
});

const overall = rows.every((row) => row.passed) ? 'PASSED' : 'NEEDS ATTENTION';
const table = rows
  .map(
    (row) =>
      `| ${row.label} | \`${row.exitCode}\` | ${row.passed ? 'Passed' : 'Needs attention'} |`,
  )
  .join('\n');

const report = `# Phase 1 Verification Report

**Overall automated status: ${overall}**

Generated from the exit codes of the repository's own commands.

| Check | Exit code | Result |
|---|---:|---|
${table}

## Scope covered

- Firebase email/password and Google sign-in UI
- Protected Next.js routes and Firebase ID-token API authentication
- User provisioning with per-user default categories
- Account CRUD with archive-on-history behavior
- Category CRUD with archive-on-history behavior
- Transaction CRUD for income, expense, and account transfers
- Dashboard balance and income-versus-expense summaries
- Filtering by date, category, account, type, amount, and search text
- Layered Express architecture and shared Zod contracts
- PostgreSQL/Prisma schema and initial migration

## External integration boundary

The automated suite does not use real Firebase or hosted PostgreSQL credentials. Those values are deliberately absent from the repository. The tests replace external boundaries with controlled test doubles. After copying the relevant \`.env.example\` files, a developer must provide their own Firebase project configuration and PostgreSQL connection string for live local testing.

## Phase boundary

No Phase 2, Phase 3, or Phase 4-only product features were silently added. Budgets, recurring transactions, charts, savings goals, multi-currency, OCR, AI insights, exports, dark mode, Swagger, and CI workflows remain outside this handoff.
`;

writeFileSync(resolve(root, 'PHASE1_VERIFICATION.md'), report, 'utf8');
