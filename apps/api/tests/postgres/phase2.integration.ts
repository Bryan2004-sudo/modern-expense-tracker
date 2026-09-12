/**
 * OPT-IN Phase 2 PostgreSQL tests, with credential-safe diagnostics.
 * Reads ONLY PHASE2_TEST_DATABASE_URL, never the normal app .env as fallback.
 * Writes/migrations still require LEDGERLY_ALLOW_TEST_DATABASE_WRITES=true
 * and a database named exactly ledgerly_phase2_test.
 * Existing test assertions are preserved; no test is skipped or weakened.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SaveTransactionRecord } from '../../src/modules/transactions/transaction.types';
const TEST_DATABASE_NAME = 'ledgerly_phase2_test';
let activeStage = 'validate test configuration';
// Print only fixed messages selected by known codes. Do NOT print error.message,
// stack, stdout, stderr, environment variables or a database connection URL.
const ERROR_HINTS: Readonly<Record<string, string>> = {
  TEST_URL_MISSING:
    'Set PHASE2_TEST_DATABASE_URL in this PowerShell window. Do not change the app DATABASE_URL.',
  TEST_WRITES_NOT_ENABLED:
    'Set LEDGERLY_ALLOW_TEST_DATABASE_WRITES=true only for the separate test database.',
  TEST_URL_INVALID:
    'The test connection URL is invalid. Percent-encode the password when constructing it.',
  WRONG_TEST_DATABASE:
    'Safety check refused this database. The name must be exactly ledgerly_phase2_test.',
  PRISMA_CLI_MISSING: 'The API-local Prisma CLI was not found. Check the dependency installation.',
  PRISMA_CONFIG_MISSING:
    'apps/api/prisma.config.ts was not found. Keep this runner in apps/api/tests/postgres/.',
  MIGRATION_FAILED:
    'Existing migrations could not be applied to the test database. Review the additional code below; do not reset the application database.',
  P1000:
    'PostgreSQL rejected the test credentials. Re-enter the postgres server password, not the pgAdmin master password.',
  P1001: 'The configured PostgreSQL server could not be reached. Check its service, host and port.',
  P1002: 'The PostgreSQL connection timed out.',
  P1003:
    'The requested test database does not exist. Create ledgerly_phase2_test in pgAdmin on the same server and port.',
  P1010: 'The test role does not have permission to access the database.',
  P1011: 'The PostgreSQL TLS connection failed. Check the test server SSL configuration.',
  P1012:
    'Prisma configuration or schema validation failed. Review the project configuration before retrying.',
  P2002: 'An unexpected unique constraint conflict occurred in this test stage.',
  P2003: 'A foreign-key constraint rejected a test operation.',
  P2004: 'A database constraint rejected a test operation.',
  P2010: 'A raw database query failed. Check for a more specific PostgreSQL code below.',
  P2021: 'A required table is missing from the test database.',
  P2022: 'A required column is missing from the test database.',
  P2028: 'The test transaction failed or timed out.',
  P2034: 'A write conflict or deadlock occurred during the concurrent test.',
  P3005:
    'The test database contains objects without the expected migration history. Stop and inspect; do not reset the app database.',
  P3009:
    'The test database has a previously failed migration. Inspect that failure before any recovery command.',
  P3018:
    'A migration failed. Review the PostgreSQL code and migration stage; do not mark it applied blindly.',
  '28P01':
    'PostgreSQL rejected the test credentials. Re-enter the postgres server password, not the pgAdmin master password.',
  '28000': 'PostgreSQL authentication or connection authorization was refused.',
  '3D000':
    'The requested test database does not exist. Create ledgerly_phase2_test in pgAdmin on the same server and port.',
  '42501': 'The database role has insufficient privileges for this operation.',
  '42P07':
    'A table or index name already exists. Inspect the pending test migration; do not drop application tables.',
  '42710': 'A database object already exists. Inspect the test migration history.',
  '42P01': 'A required table is missing from the test database.',
  '42703': 'A required column is missing from the test database.',
  '23502': 'A test record is missing a required column value.',
  '23503': 'A foreign-key constraint rejected a test operation.',
  '23505': 'An unexpected unique constraint conflict occurred in this test stage.',
  '23514': 'A database CHECK constraint rejected a test operation.',
  '40001': 'A transaction serialization conflict occurred during the concurrent test.',
  '40P01': 'PostgreSQL detected a deadlock during the concurrent test.',
  '55P03': 'A database lock was not available before the operation timed out.',
  '53300': 'The PostgreSQL server has too many connections.',
  '57P01': 'The database connection was terminated by a server shutdown.',
  ECONNREFUSED: 'No PostgreSQL connection could be made to the configured host and port.',
  ECONNRESET: 'The PostgreSQL connection was interrupted.',
  ENOTFOUND: 'The test database hostname could not be resolved.',
  EAI_AGAIN: 'The test database hostname lookup failed temporarily.',
  ETIMEDOUT: 'A database connection or child process timed out.',
  ENOENT: 'A required local file or executable could not be found.',
  EACCES: 'Windows or the operating system denied access to a required local file.',
  EPERM: 'The operating system refused the requested process or file operation.',
  ENOBUFS: 'The migration process exceeded its captured-output limit.',
  MODULE_NOT_FOUND: 'A required application or generated module could not be loaded.',
  ERR_MODULE_NOT_FOUND: 'A required application or generated module could not be loaded.',
  ERR_REQUIRE_ESM: 'A module-format mismatch occurred while loading the test dependencies.',
  ERR_UNKNOWN_FILE_EXTENSION: 'A TypeScript/module loader could not load a required file.',
  ERR_ASSERTION:
    'A real integration assertion failed. Preserve the STEP label above; do not remove or relax the assertion.',
};
class IntegrationSetupError extends Error {
  constructor(
    readonly code: string,
    cause?: unknown,
  ) {
    super('Phase 2 integration setup failed.', { cause });
    this.name = 'IntegrationSetupError';
  }
}
function stage(label: string): void {
  activeStage = label;
  console.info(`STEP ${label}`);
}
function diagnosticCodes(error: unknown): string[] {
  const codes = new Set<string>();
  const visited = new Set<object>();
  const known = (value: string): boolean =>
    Object.prototype.hasOwnProperty.call(ERROR_HINTS, value);
  function inspect(value: unknown, depth: number): void {
    if (depth > 7 || value === null || value === undefined) return;
    if (Buffer.isBuffer(value)) {
      inspect(value.toString('utf8'), depth + 1);
      return;
    }
    if (typeof value === 'string') {
      if (known(value)) codes.add(value);
      // Child-process errors retain Prisma's output; extract known codes only.
      // Even a message containing a connection URL is never printed verbatim.
      const matches =
        value.slice(0, 65536).match(/\b(?:P\d{4}|[0-9]{2}[0-9A-Z]{3}|[A-Z][A-Z_]+)\b/g) ?? [];
      for (const match of matches) if (known(match)) codes.add(match);
      return;
    }
    if (typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 20)) inspect(item, depth + 1);
      return;
    }
    const record = value as Record<string, unknown>;
    for (const key of [
      'code',
      'errorCode',
      'originalCode',
      'sqlState',
      'sqlstate',
      'cause',
      'meta',
      'driverAdapterError',
      'errors',
      'message',
      'stdout',
      'stderr',
    ]) {
      inspect(record[key], depth + 1);
    }
  }
  inspect(error, 0);
  return [...codes];
}
function reportFailure(label: string, error: unknown, prefix = 'FAIL'): void {
  console.error(`${prefix} stage: ${label}`);
  const codes = diagnosticCodes(error);
  if (codes.length === 0) {
    console.error(
      'Code: UNCLASSIFIED_ERROR. Keep the STEP label for diagnosis; no credentials or raw error text are printed.',
    );
  }
  for (const code of codes) console.error(`Code: ${code}. ${ERROR_HINTS[code]}`);
}
async function verifyTestConnection(url: string): Promise<void> {
  // pg is already an API dependency. SELECT only: no migrations or writes yet.
  const { Client } = await import('pg');
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: 8000,
    query_timeout: 8000,
  });
  try {
    await client.connect();
    const result = await client.query<{
      database_name: string;
    }>('SELECT current_database() AS database_name');
    if (result.rows[0]?.database_name !== TEST_DATABASE_NAME) {
      throw new IntegrationSetupError('WRONG_TEST_DATABASE');
    }
  } finally {
    // Preserve a connection/query failure instead of replacing it with end().
    await client.end().catch(() => undefined);
  }
}
async function main(): Promise<void> {
  stage('validate test configuration');
  const url = process.env.PHASE2_TEST_DATABASE_URL;
  if (!url) throw new IntegrationSetupError('TEST_URL_MISSING');
  if (process.env.LEDGERLY_ALLOW_TEST_DATABASE_WRITES !== 'true') {
    throw new IntegrationSetupError('TEST_WRITES_NOT_ENABLED');
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
      throw new Error('Unsupported protocol.');
    }
    if (decodeURIComponent(parsed.pathname) !== `/${TEST_DATABASE_NAME}`) {
      throw new IntegrationSetupError('WRONG_TEST_DATABASE');
    }
  } catch (error: unknown) {
    if (error instanceof IntegrationSetupError) throw error;
    throw new IntegrationSetupError('TEST_URL_INVALID');
  }
  // Environment changes below are inside this test process, not your .env file.
  process.env.DATABASE_URL = url;
  process.env.NODE_ENV = 'test';
  process.env.RECURRING_WORKER_ENABLED = 'false';
  // Resolve relative to THIS file, not the terminal's current directory.
  const apiRoot = resolve(__dirname, '../..');
  const cli = resolve(apiRoot, 'node_modules/prisma/build/index.js');
  const config = resolve(apiRoot, 'prisma.config.ts');
  stage('locate the API Prisma CLI and configuration');
  if (!existsSync(cli)) throw new IntegrationSetupError('PRISMA_CLI_MISSING');
  if (!existsSync(config)) throw new IntegrationSetupError('PRISMA_CONFIG_MISSING');
  stage('connect to ledgerly_phase2_test (read-only preflight)');
  await verifyTestConnection(url);
  console.info('PASS connection to the separate ledgerly_phase2_test database');
  stage('apply existing migrations to ledgerly_phase2_test');
  try {
    execFileSync(process.execPath, [cli, 'migrate', 'deploy', '--config', config], {
      cwd: apiRoot,
      stdio: 'pipe',
      encoding: 'utf8',
      timeout: 180000,
      env: { ...process.env, DATABASE_URL: url },
    });
  } catch (error: unknown) {
    // Keep the error available for code extraction, never log raw stderr/URL.
    throw new IntegrationSetupError('MIGRATION_FAILED', error);
  }
  console.info('PASS committed migrations applied to the test database');
  stage('load generated Prisma client and real repositories');
  const { getPrisma, disconnectPrisma } = await import('../../src/infrastructure/database/prisma');
  const { PrismaRecurringRepository } = await import(
    '../../src/modules/recurring-transactions/recurring.repository'
  );
  const { PrismaSavingsRepository } = await import(
    '../../src/modules/savings-goals/savings.repository'
  );
  const { PrismaTransactionRepository } = await import(
    '../../src/modules/transactions/transaction.repository'
  );
  const { PrismaAnalyticsRepository } = await import(
    '../../src/modules/analytics/analytics.repository'
  );
  const { AnalyticsService } = await import('../../src/modules/analytics/analytics.service');
  const { PrismaBudgetRepository } = await import('../../src/modules/budgets/budget.repository');
  const { BudgetService } = await import('../../src/modules/budgets/budget.service');
  const { PrismaPreferencesRepository } = await import(
    '../../src/modules/user-preferences/preferences.repository'
  );
  const db = getPrisma();
  const ownerId = randomUUID();
  const otherId = randomUUID();
  const stamp = randomUUID();
  const recurring = new PrismaRecurringRepository();
  const savings = new PrismaSavingsRepository();
  const transactionRepo = new PrismaTransactionRepository();
  let passed = 0;
  function check(label: string): void {
    passed += 1;
    console.info(`PASS ${label}`);
  }
  let failed = false;
  let originalError: unknown;
  try {
    stage('create isolated test users and fixtures');
    await db.user.createMany({
      data: [ownerId, otherId].map((id) => ({
        id,
        firebaseUid: `test-${id}`,
        email: `${id}@example.invalid`,
        baseCurrency: 'PHP',
        timeZone: 'Asia/Manila',
      })),
    });
    const source = await db.account.create({
      data: {
        userId: ownerId,
        name: `Cash ${stamp}`,
        normalizedName: `cash ${stamp}`,
        type: 'CASH',
        currencyCode: 'PHP',
        openingBalance: '1000',
      },
    });
    const destination = await db.account.create({
      data: {
        userId: ownerId,
        name: `Savings ${stamp}`,
        normalizedName: `savings ${stamp}`,
        type: 'BANK',
        currencyCode: 'PHP',
        openingBalance: '0',
      },
    });
    const category = await db.category.create({
      data: {
        userId: ownerId,
        name: 'Integration Housing',
        normalizedName: 'integration housing',
        type: 'EXPENSE',
        source: 'CUSTOM',
      },
    });
    const day = new Date('2026-09-01T00:00:00Z');
    const next = new Date('2026-09-30T16:00:00Z');
    const schedule = await recurring.create(ownerId, {
      type: 'EXPENSE',
      amount: '100.0000',
      accountId: source.id,
      destinationAccountId: null,
      categoryId: category.id,
      notes: 'Integration rent',
      frequency: 'MONTHLY',
      interval: 1,
      dayOfWeek: null,
      dayOfMonth: 1,
      monthOfYear: null,
      startOn: day,
      endOn: null,
      nextRunAt: new Date('2026-08-31T16:00:00Z'),
      timeZone: 'Asia/Manila',
      status: 'ACTIVE',
    });
    const prepared: SaveTransactionRecord = {
      userId: ownerId,
      accountId: source.id,
      destinationAccountId: null,
      categoryId: category.id,
      type: 'EXPENSE',
      amount: '100.0000',
      currencyCode: 'PHP',
      baseCurrencyCode: 'PHP',
      exchangeRateToBase: '1.000000000000',
      baseAmount: '100.0000',
      exchangeRateEffectiveOn: day,
      exchangeRateProvider: 'IDENTITY',
      destinationAmount: null,
      destinationCurrencyCode: null,
      destinationExchangeRateToBase: null,
      destinationBaseAmount: null,
      occurredOn: day,
      notes: 'Integration rent',
    };
    stage('recurring duplicate prevention with competing workers');
    const outcomes = await Promise.all(
      Array.from({ length: 4 }, () =>
        recurring.commitOccurrence(schedule, '2026-09-01', prepared, next),
      ),
    );
    assert.equal(outcomes.filter((value) => value === 'generated').length, 1);
    assert.equal(await db.transaction.count({ where: { userId: ownerId } }), 1);
    assert.equal(
      await db.recurringTransactionOccurrence.count({
        where: { recurringTransactionId: schedule.id },
      }),
      1,
    );
    check('concurrent PostgreSQL workers generate exactly one transaction and occurrence');
    stage('deleted generated transactions keep occurrence tombstones');
    const occurrence = await db.recurringTransactionOccurrence.findFirstOrThrow({
      where: { recurringTransactionId: schedule.id },
    });
    assert.ok(occurrence.transactionId);
    await db.transaction.delete({ where: { id: occurrence.transactionId } });
    await db.recurringTransaction.update({
      where: { id: schedule.id },
      data: { nextRunAt: schedule.nextRunAt },
    });
    const rewound = await recurring.find(ownerId, schedule.id);
    assert.ok(rewound);
    assert.equal(
      await recurring.commitOccurrence(rewound, '2026-09-01', prepared, next),
      'skipped',
    );
    assert.equal(await db.transaction.count({ where: { userId: ownerId } }), 0);
    check('deleted generated transactions remain tombstones and are not recreated');
    stage('schedule owner isolation');
    assert.equal(await recurring.find(otherId, schedule.id), null);
    check('schedule repository excludes another owner');
    stage('rollback of failed recurring writes');
    const current = await recurring.find(ownerId, schedule.id);
    assert.ok(current);
    // DB positive-money CHECK fails; the occurrence and cursor must not commit.
    await assert.rejects(() =>
      recurring.commitOccurrence(
        current,
        '2026-10-01',
        { ...prepared, amount: '-1', occurredOn: new Date('2026-10-01T00:00:00Z') },
        new Date('2026-10-31T16:00:00Z'),
      ),
    );
    assert.equal(
      await db.recurringTransactionOccurrence.count({
        where: { recurringTransactionId: schedule.id },
      }),
      1,
    );
    assert.equal(
      (await recurring.find(ownerId, schedule.id))?.nextRunAt.toISOString(),
      current.nextRunAt.toISOString(),
    );
    check('failed database write rolls back the occurrence and scheduling cursor');
    stage('budget totals from real ledger transactions');
    const expense = await transactionRepo.create(prepared);
    const budget = await new BudgetService(new PrismaBudgetRepository()).create(
      { id: ownerId, baseCurrency: 'PHP' },
      { categoryId: category.id, month: '2026-09', amount: '80' },
    );
    assert.ok(budget.id);
    assert.equal(
      (
        await new BudgetService(new PrismaBudgetRepository()).summary(
          { id: ownerId, baseCurrency: 'PHP' },
          '2026-09',
        )
      ).totalSpent,
      '100.0000',
    );
    check('generated-style expenses participate in category budgets through the real ledger');
    stage('concurrent savings contribution links');
    const transfer = await transactionRepo.create({
      ...prepared,
      type: 'TRANSFER',
      categoryId: null,
      amount: '200',
      baseAmount: '200',
      destinationAccountId: destination.id,
      destinationAmount: '200',
      destinationCurrencyCode: 'PHP',
      destinationExchangeRateToBase: '1',
      destinationBaseAmount: '200',
      notes: 'Existing transfer',
    });
    const goal = await savings.create(ownerId, {
      name: 'Integration goal',
      normalizedName: 'integration goal',
      targetAmount: '1000',
      currencyCode: 'PHP',
      targetDate: null,
    });
    const expected = await savings.findTransfer(ownerId, transfer.id);
    assert.ok(expected);
    const contribution = {
      savingsGoalId: goal.id,
      accountId: destination.id,
      transactionId: transfer.id,
      sourceAmount: '200',
      sourceCurrencyCode: 'PHP',
      amount: '200',
      exchangeRateToGoal: '1',
      exchangeRateEffectiveOn: day,
      exchangeRateProvider: 'IDENTITY',
      contributedOn: day,
      notes: 'Linked',
    };
    const links = await Promise.allSettled([
      savings.addContribution(ownerId, contribution, expected),
      savings.addContribution(ownerId, contribution, expected),
    ]);
    assert.equal(links.filter((item) => item.status === 'fulfilled').length, 1);
    assert.equal((await savings.find(ownerId, goal.id))?.currentAmount, '200.0000');
    check('concurrent goal links allocate an existing transfer only once');
    stage('linked transfer financial-edit protection');
    const update = {
      ...prepared,
      type: 'TRANSFER' as const,
      categoryId: null,
      amount: '300',
      baseAmount: '300',
      destinationAccountId: destination.id,
      destinationAmount: '300',
      destinationCurrencyCode: 'PHP',
      destinationExchangeRateToBase: '1',
      destinationBaseAmount: '300',
    };
    await assert.rejects(
      () => transactionRepo.update(ownerId, transfer.id, update, { requireUnlinked: true }),
      { code: 'SAVINGS_LINK_LOCKED' },
    );
    check('financial transfer edits are blocked while savings progress references the snapshot');
    stage('analytics exclude transfers and opening balances');
    const report = await new AnalyticsService(new PrismaAnalyticsRepository()).overview(
      { id: ownerId, baseCurrency: 'PHP', timeZone: 'Asia/Manila' },
      { period: 'ANNUAL', date: '2026-01-01' },
    );
    assert.equal(report.totalExpense, '100.0000');
    assert.equal(report.totalIncome, '0.0000');
    assert.equal(report.trend.length, 12);
    check('real analytics aggregate excludes transfers and opening balances');
    stage('archived account reporting history');
    await db.account.update({ where: { id: source.id }, data: { isArchived: true } });
    assert.equal(
      (
        await new AnalyticsService(new PrismaAnalyticsRepository()).overview(
          { id: ownerId, baseCurrency: 'PHP', timeZone: 'Asia/Manila' },
          { period: 'ANNUAL', date: '2026-01-01' },
        )
      ).totalExpense,
      '100.0000',
    );
    check('archiving an account does not erase historical chart spending');
    stage('linked contribution deletion cascade');
    await transactionRepo.delete(ownerId, transfer.id);
    assert.equal((await savings.find(ownerId, goal.id))?.currentAmount, '0.0000');
    assert.equal(await db.savingsGoalContribution.count({ where: { savingsGoalId: goal.id } }), 0);
    check('deleting a linked transfer cascades only its contribution');
    stage('base currency locking');
    await assert.rejects(
      () => new PrismaPreferencesRepository().update(ownerId, { baseCurrency: 'USD' }),
      { code: 'BASE_CURRENCY_LOCKED' },
    );
    check('base currency is locked when financial records exist');
    assert.ok(expense.id);
    if (process.env.LEDGERLY_PHASE3_DB_CHECKS === 'true') {
      // Phase 3 reuses the SAME opt-in guard and isolated test-user cleanup.
      // This never selects the application's normal database as a fallback.
      stage('Phase 3 complete-period export repository and owner isolation');
      const { PrismaReportRepository } = await import(
        '../../src/modules/reports/report.repository'
      );
      const { ReportService } = await import('../../src/modules/reports/report.service');
      const { FileReportRenderer } = await import('../../src/modules/reports/report.renderer');
      const { InsightsService } = await import('../../src/modules/insights/insights.service');
      const { PrismaInsightsRepository } = await import(
        '../../src/modules/insights/insights.repository'
      );
      // ExcelJS is CommonJS: native import() exposes its API on default.
      // tsx preserves import(), unlike tsc's CommonJS output. Use the same
      // reliable import in both runtimes; named Workbook may be undefined.
      const { default: ExcelJS } = await import('exceljs');
      await db.transaction.createMany({
        data: Array.from({ length: 126 }, () => ({
          ...prepared,
          amount: '0.0001',
          baseAmount: '0.0001',
          notes: '=UNTRUSTED NOTE',
        })),
      });
      const reportRepository = new PrismaReportRepository();
      const from = new Date('2026-09-01T00:00:00Z'),
        to = new Date('2026-10-01T00:00:00Z');
      const rows = await reportRepository.list(ownerId, from, to, false, 10001);
      assert.equal(rows.length, 127);
      assert.ok(rows.every((row) => row.notes === null));
      assert.equal((await reportRepository.list(otherId, from, to, true, 10001)).length, 0);
      check(
        'exports include more than one table page, keep archived history, exclude another owner, and omit notes by default',
      );
      stage('Phase 3 insight totals from owned historical database snapshots');
      const reportingOwner = { id: ownerId, baseCurrency: 'PHP', timeZone: 'Asia/Manila' };
      const insights = await new InsightsService(new PrismaInsightsRepository()).overview(
        reportingOwner,
        { period: 'MONTHLY', date: '2026-09-08' },
      );
      assert.equal(insights.current.totalExpense, '100.0126');
      assert.equal(insights.current.transactionCount, 127);
      assert.equal(insights.previous?.totalExpense, '0.0000');
      assert.equal(insights.expenseChangePercentage, null);
      assert.equal(insights.method, 'RULE_BASED');
      check(
        'rule-based insights reuse exact historical amounts and never invent a percentage against zero',
      );
      stage('Phase 3 Excel export encodes all selected rows');
      const reports = new ReportService(reportRepository, new FileReportRenderer());
      const xlsx = await reports.export(reportingOwner, {
        period: 'MONTHLY',
        date: '2026-09-08',
        format: 'XLSX',
        includeNotes: true,
      });
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(Uint8Array.from(xlsx.bytes).buffer);
      assert.equal(workbook.getWorksheet('Transactions')?.rowCount, 128);
      assert.equal(workbook.getWorksheet('Summary')?.getCell('B8').value, 100.0126);
      const notes = workbook.getWorksheet('Transactions')?.getColumn(18).values ?? [];
      assert.ok(notes.includes("'=UNTRUSTED NOTE"));
      check('real XLSX contains all 127 ledger records, correct totals, and literal opt-in notes');
      stage('Phase 3 PDF export from the same historical ledger');
      const pdf = await reports.export(reportingOwner, {
        period: 'MONTHLY',
        date: '2026-09-08',
        format: 'PDF',
        includeNotes: false,
      });
      assert.equal(pdf.bytes.subarray(0, 5).toString(), '%PDF-');
      assert.ok(pdf.bytes.byteLength > 1000);
      assert.equal(pdf.mime, 'application/pdf');
      check('real PDF encoder produces a complete-period binary document');
    }
  } catch (error: unknown) {
    // Do not let cleanup replace the original test failure.
    failed = true;
    originalError = error;
  }
  try {
    await db.savingsGoalContribution.deleteMany({
      where: { savingsGoal: { userId: { in: [ownerId, otherId] } } },
    });
    await db.recurringTransactionOccurrence.deleteMany({
      where: { recurringTransaction: { userId: { in: [ownerId, otherId] } } },
    });
    await db.recurringTransaction.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await db.transaction.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await db.budget.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await db.savingsGoal.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await db.category.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await db.account.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await db.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  } catch (error: unknown) {
    if (failed) {
      reportFailure("cleanup of this run's temporary users", error, 'WARN');
    } else {
      activeStage = "cleanup of this run's temporary users";
      failed = true;
      originalError = error;
    }
  }
  try {
    await disconnectPrisma();
  } catch (error: unknown) {
    if (failed) {
      reportFailure('disconnect test Prisma client', error, 'WARN');
    } else {
      activeStage = 'disconnect test Prisma client';
      failed = true;
      originalError = error;
    }
  }
  if (failed) throw originalError;
  console.info(
    `PostgreSQL ${process.env.LEDGERLY_PHASE3_DB_CHECKS === 'true' ? 'Phase 2 + Phase 3' : 'Phase 2'} integration: ${passed} checks passed.`,
  );
}
void main().catch((error: unknown) => {
  reportFailure(activeStage, error);
  console.error(
    'Integration did not pass. Keep the STEP/FAIL and Code lines; do not share passwords, connection URLs or .env files.',
  );
  process.exitCode = 1;
});
