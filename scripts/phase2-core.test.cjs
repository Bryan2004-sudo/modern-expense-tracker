/* Runs the real pure modules, services, and repository write paths with mocked
 * persistence. This is not a PostgreSQL/HTTP/browser integration test.
 * Zod belongs to the full Jest checks; this isolated runner uses only calendar
 * exports and a passthrough schema for service input already treated as valid. */
const assert = require('node:assert/strict');
const { after, describe, it } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const ts = require('typescript');
const project = path.resolve(__dirname, '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-phase2-'));
after(() => fs.rmSync(temporary, { recursive: true, force: true }));
const sources = [
  'packages/contracts/src/calendar.ts',
  'apps/api/src/shared/utils/fixed-money.ts',
  'apps/api/src/shared/errors/app-error.ts',
  'apps/api/src/shared/utils/normalize-name.ts',
  'apps/api/src/modules/analytics/analytics.service.ts',
  'apps/api/src/modules/analytics/analytics.repository.ts',
  'apps/api/src/modules/recurring-transactions/recurrence-calculator.ts',
  'apps/api/src/modules/recurring-transactions/recurring.types.ts',
  'apps/api/src/modules/recurring-transactions/recurring.service.ts',
  'apps/api/src/modules/recurring-transactions/recurring.processor.ts',
  'apps/api/src/modules/recurring-transactions/recurring.repository.ts',
  'apps/api/src/shared/database/financial-references.ts',
  'apps/api/src/modules/savings-goals/savings.service.ts',
  'apps/api/src/modules/savings-goals/savings.repository.ts',
  'apps/api/src/middleware/authenticate-job.ts',
  'apps/api/src/jobs/recurring.worker.ts',
];
for (const source of sources) {
  const output = ts.transpileModule(fs.readFileSync(path.join(project, source), 'utf8'), {
    fileName: source,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  assert.equal(
    output.diagnostics.filter((item) => item.category === ts.DiagnosticCategory.Error).length,
    0,
    source,
  );
  const destination = path.join(temporary, source.replace(/\.ts$/, '.js'));
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, output.outputText);
}
function write(relative, content) {
  const target = path.join(temporary, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}
write(
  'node_modules/@expense-tracker/contracts/index.js',
  "module.exports = { ...require('../../../packages/contracts/src/calendar.js'), createRecurringTransactionSchema: { parse: value => value } };",
);
write(
  'apps/api/src/infrastructure/database/prisma.js',
  'let client; exports.setClient = value => { client = value }; exports.getPrisma = () => client;',
);
const load = (relative) => require(path.join(temporary, relative.replace(/\.ts$/, '.js')));
const calendar = load(sources[0]);
const money = load(sources[1]);
const { AppError } = load(sources[2]);
const { AnalyticsService } = load('apps/api/src/modules/analytics/analytics.service.ts');
const { nextOccurrence } = load(
  'apps/api/src/modules/recurring-transactions/recurrence-calculator.ts',
);
const { RecurringProcessor } = load(
  'apps/api/src/modules/recurring-transactions/recurring.processor.ts',
);
const { RecurringService, recurrenceSchedule } = load(
  'apps/api/src/modules/recurring-transactions/recurring.service.ts',
);
const { PrismaRecurringRepository } = load(
  'apps/api/src/modules/recurring-transactions/recurring.repository.ts',
);
const { SavingsService } = load('apps/api/src/modules/savings-goals/savings.service.ts');
const { setClient } = load('apps/api/src/infrastructure/database/prisma.ts');
const { authenticateJob } = load('apps/api/src/middleware/authenticate-job.ts');
const { startRecurringWorker } = load('apps/api/src/jobs/recurring.worker.ts');
const at = (day) => new Date(`${day}T00:00:00.000Z`);
const schedule = (patch = {}) => ({
  frequency: 'MONTHLY',
  interval: 1,
  startOn: '2026-01-01',
  endOn: null,
  dayOfWeek: null,
  dayOfMonth: 31,
  monthOfYear: null,
  timeZone: 'Asia/Manila',
  ...patch,
});
const record = (patch = {}) => ({
  ...schedule(),
  id: 'recurring-a',
  userId: 'owner-a',
  accountId: 'account-a',
  destinationAccountId: null,
  categoryId: 'category-a',
  type: 'EXPENSE',
  amount: '500.0000',
  notes: 'Rent',
  status: 'ACTIVE',
  currencyCode: 'PHP',
  accountName: 'Cash',
  categoryName: 'Housing',
  destinationAccountName: null,
  lastFailure: null,
  startOn: at('2026-01-01'),
  endOn: null,
  nextRunAt: new Date('2026-01-30T16:00:00Z'),
  createdAt: at('2026-01-01'),
  updatedAt: at('2026-01-01'),
  ...patch,
});

describe('calendar, local midnight and reporting boundaries', () => {
  for (const [period, anchor, from, to, count] of [
    ['WEEKLY', '2026-09-06', '2026-08-31', '2026-09-06', 7],
    ['WEEKLY', '2026-01-01', '2025-12-29', '2026-01-04', 7],
    ['MONTHLY', '2024-02-20', '2024-02-01', '2024-02-29', 29],
    ['MONTHLY', '2025-02-20', '2025-02-01', '2025-02-28', 28],
    ['ANNUAL', '2026-09-05', '2026-01-01', '2026-12-31', 12],
  ])
    it(`${period} ${anchor}`, () => {
      const result = calendar.reportingRange(period, anchor);
      assert.equal(result.from, from);
      assert.equal(result.to, to);
      assert.equal(result.buckets.length, count);
      assert.equal(result.endExclusive, calendar.shiftCalendarDays(to, 1));
    });
  for (const [day, zone, expected] of [
    ['2026-09-05', 'Asia/Manila', '2026-09-04T16:00:00.000Z'],
    ['2026-03-08', 'America/New_York', '2026-03-08T05:00:00.000Z'],
    ['2026-03-09', 'America/New_York', '2026-03-09T04:00:00.000Z'],
    ['2026-11-01', 'America/New_York', '2026-11-01T04:00:00.000Z'],
    ['2026-11-02', 'America/New_York', '2026-11-02T05:00:00.000Z'],
  ])
    it(`local midnight ${day} ${zone}`, () =>
      assert.equal(calendar.startOfZonedDate(day, zone).toISOString(), expected));
  it('handles a civil day that did not exist', () =>
    assert.equal(calendar.startOfZonedDate('2011-12-30', 'Pacific/Apia'), null));
  it('uses profile zone for the current date', () =>
    assert.equal(
      calendar.dateInTimeZone(new Date('2026-09-30T16:01:00Z'), 'Asia/Manila'),
      '2026-10-01',
    ));
  for (const bad of ['2026-02-30', '2026-13-01', '26-01-01'])
    it(`rejects ${bad}`, () => assert.throws(() => calendar.parseCalendarDate(bad), RangeError));
  it('moves reporting periods without month-end overflow', () => {
    assert.equal(calendar.shiftReportingPeriod('MONTHLY', '2026-01-31', 1), '2026-02-01');
    assert.equal(calendar.shiftReportingPeriod('ANNUAL', '2026-09-05', -1), '2025-01-01');
  });
});
describe('recurrence calculation', () => {
  for (const [cutoff, expected] of [
    ['2026-01-01', '2026-01-31'],
    ['2026-02-01', '2026-02-28'],
    ['2026-03-01', '2026-03-31'],
    ['2026-04-01', '2026-04-30'],
  ])
    it(`31st clamping ${cutoff}`, () =>
      assert.equal(nextOccurrence(schedule(), cutoff).scheduledFor, expected));
  it('respects a leap day and returns to February 29', () => {
    const yearly = schedule({
      frequency: 'YEARLY',
      startOn: '2024-01-01',
      monthOfYear: 2,
      dayOfMonth: 29,
    });
    assert.equal(nextOccurrence(yearly, '2025-01-01').scheduledFor, '2025-02-28');
    assert.equal(nextOccurrence(yearly, '2028-01-01').scheduledFor, '2028-02-29');
  });
  it('anchors every two months instead of drifting from clamped dates', () =>
    assert.equal(
      nextOccurrence(schedule({ interval: 2 }), '2026-02-01').scheduledFor,
      '2026-03-31',
    ));
  it('anchors biweekly weekdays to the first eligible week', () =>
    assert.equal(
      nextOccurrence(
        schedule({
          frequency: 'WEEKLY',
          interval: 2,
          startOn: '2026-09-01',
          dayOfMonth: null,
          dayOfWeek: 5,
        }),
        '2026-09-05',
      ).scheduledFor,
      '2026-09-18',
    ));
  it('every-three-days arithmetic catches up without looping through the past', () =>
    assert.equal(
      nextOccurrence(schedule({ frequency: 'DAILY', interval: 3, dayOfMonth: null }), '2026-01-05')
        .scheduledFor,
      '2026-01-07',
    ));
  it('does not generate beyond the inclusive end date', () =>
    assert.equal(nextOccurrence(schedule({ endOn: '2026-02-28' }), '2026-03-01'), null));
  it('includes the exact end date', () =>
    assert.equal(
      nextOccurrence(schedule({ endOn: '2026-02-28' }), '2026-02-28').scheduledFor,
      '2026-02-28',
    ));
  it('skips Samoa missing civil date', () =>
    assert.equal(
      nextOccurrence(
        schedule({
          frequency: 'DAILY',
          startOn: '2011-12-29',
          dayOfMonth: null,
          timeZone: 'Pacific/Apia',
        }),
        '2011-12-30',
      ).scheduledFor,
      '2011-12-31',
    ));
  for (const interval of [0, -1, 1.5, 366])
    it(`rejects interval ${interval}`, () =>
      assert.throws(() => nextOccurrence(schedule({ interval }), '2026-01-01'), RangeError));
  it('never returns earlier than cutoff across 240 monthly cutoffs', () => {
    for (let i = 0; i < 240; i++) {
      const cutoff = calendar.calendarDate(2020 + Math.floor(i / 12), (i % 12) + 1, 17);
      const next = nextOccurrence(schedule({ startOn: '2020-01-01' }), cutoff);
      assert.ok(next.scheduledFor >= cutoff);
      assert.ok(
        next.scheduledFor.endsWith(
          String(
            calendar.daysInCalendarMonth(
              Number(next.scheduledFor.slice(0, 4)),
              Number(next.scheduledFor.slice(5, 7)),
            ),
          ),
        ),
      );
    }
  });
});
describe('exact savings calculations', () => {
  it('starts empty', () =>
    assert.deepEqual(money.savingsProgress('1000', []), {
      currentAmount: '0.0000',
      remainingAmount: '1000.0000',
      progressPercentage: 0,
      isCompleted: false,
    }));
  it('sums decimals without floating-point loss', () =>
    assert.equal(money.savingsProgress('1', ['0.1', '0.2']).currentAmount, '0.3000'));
  it('at the exact target', () => {
    const result = money.savingsProgress('1000', ['600', '400']);
    assert.equal(result.isCompleted, true);
    assert.equal(result.progressPercentage, 100);
  });
  it('overfunding retains true progress but clamps remaining', () => {
    const result = money.savingsProgress('1000', ['600', '500']);
    assert.equal(result.progressPercentage, 110);
    assert.equal(result.remainingAmount, '0.0000');
  });
  it('aggregate may exceed a single database cell', () =>
    assert.equal(
      money.savingsProgress('1', ['999999999999999.9999', '1']).currentAmount,
      '1000000000000000.9999',
    ));
  for (const bad of ['0', '-1', 'NaN', '1e4', '0.00001', '1000000000000000'])
    it(`rejects stored positive input ${bad}`, () =>
      assert.throws(() => money.positiveMoney(bad), RangeError));
});
describe('analytics service aggregation', () => {
  const owner = { id: 'owner-a', baseCurrency: 'PHP', timeZone: 'Asia/Manila' };
  const row = (patch = {}) => ({
    occurredOn: at('2026-09-01'),
    type: 'EXPENSE',
    categoryId: 'food',
    categoryName: 'Food',
    baseCurrencyCode: 'PHP',
    amount: '570.0000',
    count: 1,
    ...patch,
  });
  it('uses historical amounts and fills every daily bucket', async () => {
    let args;
    const service = new AnalyticsService({
      aggregate: async (...values) => {
        args = values;
        return [
          row(),
          row({ type: 'INCOME', amount: '1000', categoryId: 'salary', categoryName: 'Salary' }),
        ];
      },
    });
    const result = await service.overview(owner, { period: 'MONTHLY', date: '2026-09-12' });
    assert.equal(args[0], owner.id);
    assert.equal(args[2].toISOString(), '2026-10-01T00:00:00.000Z');
    assert.equal(result.trend.length, 30);
    assert.equal(result.totalExpense, '570.0000');
    assert.equal(result.netCashFlow, '430.0000');
    assert.equal(result.trend[1].income, '0.0000');
    assert.equal(result.categories[0].percentage, 100);
  });
  it('annual totals have twelve monthly buckets and negative net cash flow', async () => {
    const r = await new AnalyticsService({
      aggregate: async () => [
        row({ amount: '600' }),
        row({ occurredOn: at('2026-10-03'), amount: '400' }),
      ],
    }).overview(owner, { period: 'ANNUAL', date: '2026-09-05' });
    assert.equal(r.trend.length, 12);
    assert.equal(r.trend[9].expense, '400.0000');
    assert.equal(r.netCashFlow, '-1000.0000');
  });
  it('empty periods contain no invented transactions', async () => {
    const r = await new AnalyticsService({ aggregate: async () => [] }).overview(owner, {
      period: 'WEEKLY',
      date: '2026-09-05',
    });
    assert.equal(r.transactionCount, 0);
    assert.equal(r.trend.length, 7);
    assert.deepEqual(r.categories, []);
  });
  it('defaults anchor according to profile zone', async () => {
    const r = await new AnalyticsService(
      { aggregate: async () => [] },
      () => new Date('2026-09-30T16:01:00Z'),
    ).overview(owner, { period: 'MONTHLY' });
    assert.equal(r.from, '2026-10-01');
  });
  it('refuses mixed reporting currencies', async () =>
    assert.rejects(
      () =>
        new AnalyticsService({
          aggregate: async () => [row({ baseCurrencyCode: 'USD' })],
        }).overview(owner, { period: 'MONTHLY', date: '2026-09-01' }),
      { code: 'ANALYTICS_CURRENCY_MISMATCH' },
    ));
  it('does not turn a database error into an auth error', async () => {
    const error = new Error('database offline');
    await assert.rejects(
      () =>
        new AnalyticsService({
          aggregate: async () => {
            throw error;
          },
        }).overview(owner, { period: 'MONTHLY' }),
      (e) => e === error,
    );
  });
});
function memoryRecurring(initial) {
  const records = new Map(initial.map((row) => [row.id, { ...row }]));
  const occurrences = new Map();
  const transactions = [];
  const failures = [];
  const repo = {
    findDue: async (now, userId, exclude, limit) =>
      [...records.values()]
        .filter(
          (r) =>
            r.status === 'ACTIVE' &&
            r.nextRunAt <= now &&
            (!userId || r.userId === userId) &&
            !exclude.includes(r.id),
        )
        .sort((a, b) => a.nextRunAt - b.nextRunAt)
        .slice(0, limit)
        .map((r) => ({ ...r })),
    commitOccurrence: async (expected, date, prepared, next) => {
      const current = records.get(expected.id);
      const key = `${expected.id}:${date}`;
      if (
        current.status !== 'ACTIVE' ||
        current.nextRunAt.getTime() !== expected.nextRunAt.getTime() ||
        occurrences.has(key)
      )
        return 'skipped';
      occurrences.set(key, { status: 'GENERATED' });
      transactions.push(prepared);
      current.nextRunAt = next ?? current.nextRunAt;
      current.status = next ? 'ACTIVE' : 'COMPLETED';
      return 'generated';
    },
    recordFailure: async (expected, date, code, message) => {
      failures.push({ id: expected.id, date, code, message });
    },
  };
  return { repo, records, occurrences, transactions, failures };
}
describe('recurring processor with persistence port', () => {
  it('catch-up generates original dates once and completes bounded schedule', async () => {
    const state = memoryRecurring([
      record({
        frequency: 'DAILY',
        dayOfMonth: null,
        startOn: at('2026-09-01'),
        endOn: at('2026-09-03'),
        nextRunAt: new Date('2026-08-31T16:00:00Z'),
      }),
    ]);
    const p = new RecurringProcessor(
      state.repo,
      { prepare: async (userId, input) => ({ ...input, userId }) },
      () => new Date('2026-09-05T00:00:00Z'),
    );
    const result = await p.run('owner-a');
    assert.equal(result.generated, 3);
    assert.deepEqual(
      state.transactions.map((t) => t.occurredOn),
      ['2026-09-01', '2026-09-02', '2026-09-03'],
    );
    assert.equal((await p.run('owner-a')).generated, 0);
  });
  it('one owner cannot process a different owner', async () => {
    const state = memoryRecurring([record({ userId: 'owner-b' })]);
    const r = await new RecurringProcessor(state.repo, { prepare: async () => assert.fail() }, () =>
      at('2026-09-01'),
    ).run('owner-a');
    assert.equal(r.processed, 0);
  });
  it('paused schedules are not selected', async () => {
    const s = memoryRecurring([record({ status: 'PAUSED' })]);
    assert.equal(
      (
        await new RecurringProcessor(s.repo, { prepare: async () => assert.fail() }, () =>
          at('2026-09-01'),
        ).run()
      ).processed,
      0,
    );
  });
  it('a failed FX conversion does not starve another due schedule', async () => {
    const s = memoryRecurring([record(), record({ id: 'other' })]);
    const p = new RecurringProcessor(
      s.repo,
      {
        prepare: async (uid, input) => {
          if (input.notes === 'Rent')
            throw new AppError(503, 'RATE_UNAVAILABLE', 'Rate unavailable');
          return { ...input, userId: uid };
        },
      },
      () => at('2026-02-01'),
    );
    s.records.get('other').notes = 'Other';
    const r = await p.run();
    assert.equal(r.failed, 1);
    assert.equal(r.generated, 1);
    assert.equal(s.failures[0].code, 'RATE_UNAVAILABLE');
  });
  it('does not persist raw database error messages', async () => {
    const s = memoryRecurring([record()]);
    await new RecurringProcessor(
      s.repo,
      {
        prepare: async () => {
          throw new Error('postgresql://private:password@host');
        },
      },
      () => at('2026-02-01'),
    ).run();
    assert.equal(s.failures[0].message.includes('password'), false);
  });
  it('caps batch and indicates more catch-up work', async () => {
    const s = memoryRecurring([
      record({
        frequency: 'DAILY',
        dayOfMonth: null,
        nextRunAt: at('2026-01-01'),
        timeZone: 'UTC',
      }),
    ]);
    const r = await new RecurringProcessor(
      s.repo,
      { prepare: async (uid, x) => ({ ...x, userId: uid }) },
      () => at('2026-02-01'),
    ).run(undefined, 2);
    assert.equal(r.generated, 2);
    assert.equal(r.hasMore, true);
  });
});
function databaseRecurring({
  tombstone = false,
  busy = false,
  changed = false,
  archived = false,
  crash = false,
} = {}) {
  const expected = record();
  const calls = [];
  let created = 0;
  const database = {
    ...expected,
    amount: { toFixed: () => expected.amount },
    account: { name: 'Cash', currencyCode: 'PHP' },
    destinationAccount: null,
    category: { name: 'Housing' },
    occurrences: [],
    ...(changed ? { notes: 'Edited elsewhere' } : {}),
  };
  const tx = {
    $queryRaw: async (strings, ...values) => {
      const sql = strings.join('?');
      calls.push(sql);
      if (sql.includes('advisory')) return [{ acquired: !busy }];
      if (sql.includes('recurring_transactions')) return [{ id: expected.id }];
      if (sql.includes('FROM accounts'))
        return [{ id: 'account-a', currency_code: 'PHP', is_archived: archived }];
      if (sql.includes('FROM categories')) return [{ type: 'EXPENSE', is_archived: false }];
      assert.fail(sql);
    },
    recurringTransaction: {
      findFirst: async () => database,
      update: async (args) => {
        calls.push(['advance', args]);
        return database;
      },
    },
    recurringTransactionOccurrence: {
      findUnique: async () => (tombstone ? { status: 'GENERATED', transactionId: null } : null),
      upsert: async (args) => {
        if (crash) throw new Error('write failed');
        calls.push(['occurrence', args]);
        return {};
      },
    },
    transaction: {
      create: async (args) => {
        created++;
        calls.push(['transaction', args]);
        return { id: 'transaction-a' };
      },
    },
    user: { findUnique: async () => ({ baseCurrency: 'PHP' }) },
  };
  setClient({
    $transaction: async (callback) => {
      const before = created;
      try {
        return await callback(tx);
      } catch (e) {
        created = before;
        throw e;
      }
    },
  });
  return { expected, calls, created: () => created, repository: new PrismaRecurringRepository() };
}
describe('actual recurring repository atomic write path with mocked transaction', () => {
  it('writes transaction, occurrence and cursor inside one transaction', async () => {
    const d = databaseRecurring();
    assert.equal(
      await d.repository.commitOccurrence(
        d.expected,
        '2026-01-31',
        {
          userId: 'owner-a',
          accountId: 'account-a',
          destinationAccountId: null,
          categoryId: 'category-a',
          type: 'EXPENSE',
          currencyCode: 'PHP',
          baseCurrencyCode: 'PHP',
        },
        at('2026-02-28'),
      ),
      'generated',
    );
    assert.equal(d.created(), 1);
    assert.ok(d.calls.some((c) => typeof c === 'string' && c.includes('FOR SHARE')));
    assert.deepEqual(
      d.calls.filter(Array.isArray).map((c) => c[0]),
      ['transaction', 'occurrence', 'advance'],
    );
  });
  for (const mode of ['busy', 'changed', 'tombstone'])
    it(`does not recreate: ${mode}`, async () => {
      const d = databaseRecurring({ [mode]: true });
      assert.equal(
        await d.repository.commitOccurrence(d.expected, '2026-01-31', {}, at('2026-02-28')),
        'skipped',
      );
      assert.equal(d.created(), 0);
    });
  it('rechecks archived account at commit time', async () => {
    const d = databaseRecurring({ archived: true });
    await assert.rejects(
      () =>
        d.repository.commitOccurrence(
          d.expected,
          '2026-01-31',
          { userId: 'owner-a', accountId: 'account-a', categoryId: 'category-a', type: 'EXPENSE' },
          at('2026-02-28'),
        ),
      { code: 'ACCOUNT_ARCHIVED' },
    );
    assert.equal(d.created(), 0);
  });
  it('rolls back ledger insertion when occurrence recording fails', async () => {
    const d = databaseRecurring({ crash: true });
    await assert.rejects(() =>
      d.repository.commitOccurrence(
        d.expected,
        '2026-01-31',
        { userId: 'owner-a', accountId: 'account-a', categoryId: 'category-a', type: 'EXPENSE' },
        at('2026-02-28'),
      ),
    );
    assert.equal(d.created(), 0);
  });
  it('prepared transaction cannot belong to another owner', async () => {
    const d = databaseRecurring();
    await assert.rejects(
      () =>
        d.repository.commitOccurrence(
          d.expected,
          '2026-01-31',
          { userId: 'someone-else' },
          at('2026-02-28'),
        ),
      { code: 'GENERATION_OWNER_MISMATCH' },
    );
  });
});
const owner = { id: 'owner-a', baseCurrency: 'PHP' };
const goal = (patch = {}) => ({
  id: 'goal-a',
  userId: owner.id,
  name: 'Emergency fund',
  normalizedName: 'emergency fund',
  currencyCode: 'PHP',
  targetAmount: '10000',
  currentAmount: '0',
  contributionCount: 0,
  targetDate: null,
  isArchived: false,
  createdAt: at('2026-09-01'),
  updatedAt: at('2026-09-01'),
  ...patch,
});
function savingsFixture(patch = {}) {
  let saved;
  const repo = {
    find: async () => goal(),
    list: async () => [goal()],
    create: async (uid, x) => goal({ ...x, userId: uid }),
    update: async (uid, id, x) => goal(x),
    addContribution: async (uid, x, expected) => {
      saved = { uid, input: x, expected };
      return {
        ...x,
        id: 'contribution-a',
        createdAt: at('2026-09-01'),
        updatedAt: at('2026-09-01'),
      };
    },
    removeContribution: async () => true,
    ...patch,
  };
  const currency = {
    assertSupportedCurrency: async (x) => x,
    convertSigned: async () => ({
      targetAmount: '5700',
      rate: '57',
      effectiveDate: at('2026-09-01'),
      provider: 'TEST',
    }),
  };
  return {
    repo,
    currency,
    saved: () => saved,
    service: () =>
      new SavingsService(repo, currency, {
        findById: async () => ({
          id: 'account-a',
          userId: owner.id,
          currencyCode: 'USD',
          isArchived: false,
        }),
      }),
  };
}
const transfer = (patch = {}) => ({
  id: 'transfer-a',
  userId: owner.id,
  type: 'TRANSFER',
  destinationAccountId: 'account-a',
  destinationAmount: '100',
  destinationCurrencyCode: 'USD',
  destinationBaseAmount: '5700',
  destinationExchangeRateToBase: '57',
  baseCurrencyCode: 'PHP',
  occurredOn: at('2026-09-01'),
  exchangeRateEffectiveOn: at('2026-08-31'),
  exchangeRateProvider: 'TEST',
  updatedAt: at('2026-09-01'),
  linkedGoalId: null,
  ...patch,
});
describe('savings service', () => {
  it('manual progress records a historical conversion and never writes ledger data', async () => {
    const f = savingsFixture();
    const r = await f.service().contribute(owner, 'goal-a', {
      sourceAmount: '100',
      sourceCurrencyCode: 'USD',
      accountId: 'account-a',
      contributedOn: '2026-09-01',
    });
    assert.equal(r.amount, '5700.0000');
    assert.equal(r.transactionId, null);
    assert.equal(f.saved().uid, owner.id);
    assert.equal(f.saved().input.transactionId, null);
  });
  it('linked transfer reuses the original destination-to-base snapshot', async () => {
    const f = savingsFixture({ findTransfer: async () => transfer() });
    f.currency.convertSigned = async () => assert.fail('Do not fetch a newer rate');
    const r = await f.service().linkTransfer(owner, 'goal-a', 'transfer-a');
    assert.equal(r.amount, '5700.0000');
    assert.equal(r.exchangeRateEffectiveOn, '2026-08-31');
    assert.ok(f.saved().expected);
  });
  it('same-currency goal allocates destination amount with identity', async () => {
    const f = savingsFixture({
      find: async () => goal({ currencyCode: 'USD' }),
      findTransfer: async () => transfer(),
    });
    const r = await f.service().linkTransfer(owner, 'goal-a', 'transfer-a');
    assert.equal(r.amount, '100.0000');
    assert.equal(r.exchangeRateToGoal, '1.000000000000');
  });
  it('third-currency goal uses the historical effective date', async () => {
    const f = savingsFixture({
      find: async () => goal({ currencyCode: 'EUR' }),
      findTransfer: async () => transfer(),
    });
    f.currency.convertSigned = async (amount, source, target, date) => {
      assert.equal(date.toISOString().slice(0, 10), '2026-08-31');
      return { targetAmount: '90', rate: '.9', effectiveDate: date, provider: 'TEST' };
    };
    assert.equal((await f.service().linkTransfer(owner, 'goal-a', 'transfer-a')).amount, '90.0000');
  });
  for (const [changed, code] of [
    [{ linkedGoalId: 'other' }, 'TRANSFER_ALREADY_ALLOCATED'],
    [{ userId: 'someone-else' }, 'TRANSACTION_NOT_FOUND'],
    [{ type: 'EXPENSE' }, 'SAVINGS_TRANSFER_REQUIRED'],
  ])
    it(`rejects link: ${code}`, async () => {
      const f = savingsFixture({ findTransfer: async () => transfer(changed) });
      await assert.rejects(() => f.service().linkTransfer(owner, 'goal-a', 'transfer-a'), { code });
      assert.equal(f.saved(), undefined);
    });
  it('rejects another owner goal', async () => {
    const f = savingsFixture({ find: async () => goal({ userId: 'owner-b' }) });
    await assert.rejects(() => f.service().get(owner, 'goal-a'), {
      code: 'SAVINGS_GOAL_NOT_FOUND',
    });
  });
  it('rejects contributions to an archived goal', async () => {
    const f = savingsFixture({ find: async () => goal({ isArchived: true }) });
    await assert.rejects(() => f.service().contribute(owner, 'goal-a', {}), {
      code: 'GOAL_ARCHIVED',
    });
  });
  it('manual path rejects a supplied transaction link', async () => {
    const f = savingsFixture();
    await assert.rejects(
      () => f.service().contribute(owner, 'goal-a', { transactionId: 'transfer-a' }),
      { code: 'USE_TRANSFER_LINK' },
    );
  });
  it('removing progress does not delete an existing transfer', async () => {
    const f = savingsFixture();
    assert.deepEqual(await f.service().remove(owner, 'goal-a', 'contribution-a'), {
      id: 'contribution-a',
    });
  });
  it('duplicate goal name is a conflict not an internal error', async () => {
    const f = savingsFixture({
      create: async () => {
        throw { code: 'P2002' };
      },
    });
    await assert.rejects(
      () =>
        f
          .service()
          .create(owner, { name: 'Emergency fund', currencyCode: 'PHP', targetAmount: '10000' }),
      { code: 'SAVINGS_CONFLICT' },
    );
  });
});

describe('job endpoint authentication', () => {
  const secret = 's'.repeat(48);
  function call(configured, header) {
    let error = 'unset';
    const request = { get: () => header };
    authenticateJob(configured)(request, {}, (value) => {
      error = value;
    });
    return error;
  }
  it('accepts only the configured bearer secret', () =>
    assert.equal(call(secret, `Bearer ${secret}`), undefined));
  for (const header of [undefined, 'Bearer wrong', 'Basic xyz', `Bearer ${'x'.repeat(2000)}`])
    it(`rejects malformed/invalid secret ${String(header).slice(0, 30)}`, () =>
      assert.equal(call(secret, header).statusCode, 401));
  it('disabled until a long secret is configured', () =>
    assert.equal(call(undefined, `Bearer ${secret}`).statusCode, 503));
});

describe('recurring schedule lifecycle service', () => {
  function setup(patch = {}, options = {}) {
    let current = record(patch);
    const writes = [];
    const repo = {
      find: async (owner, id) =>
        owner === current.userId && id === current.id ? { ...current } : null,
      update: async (_expected, data) => {
        writes.push(data);
        current = { ...current, ...data };
        return current;
      },
      create: async (owner, data) => {
        writes.push(data);
        current = record({ ...data, userId: owner });
        return current;
      },
      lastProcessedDate: async () => options.last ?? null,
      occurrences: async () => ({
        items: [],
        meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
      }),
    };
    const account = {
      id: 'account-a',
      userId: 'owner-a',
      isArchived: Boolean(options.accountArchived),
    };
    const category = {
      id: 'category-a',
      userId: 'owner-a',
      type: options.categoryType ?? 'EXPENSE',
      isArchived: false,
    };
    const service = new RecurringService(
      repo,
      { findById: async () => account },
      { findById: async () => category },
      () => new Date('2026-09-05T12:00:00Z'),
    );
    return {
      service,
      writes,
      get current() {
        return current;
      },
    };
  }
  it('pause preserves the next-due cursor', async () => {
    const s = setup();
    const before = s.current.nextRunAt;
    assert.equal((await s.service.pause('owner-a', 'recurring-a')).status, 'PAUSED');
    assert.equal(s.current.nextRunAt, before);
  });
  it('resume keeps missed occurrences due instead of skipping them', async () => {
    const s = setup({ status: 'PAUSED' });
    const before = s.current.nextRunAt;
    assert.equal((await s.service.resume('owner-a', 'recurring-a')).status, 'ACTIVE');
    assert.equal(s.current.nextRunAt, before);
  });
  it('stop retains the schedule and marks it completed', async () => {
    const s = setup();
    assert.equal((await s.service.stop('owner-a', 'recurring-a')).disposition, 'completed');
    assert.equal(s.current.status, 'COMPLETED');
  });
  it('cannot resume a completed schedule without editing it first', async () => {
    const s = setup({ status: 'COMPLETED' });
    await assert.rejects(() => s.service.resume('owner-a', 'recurring-a'), {
      code: 'SCHEDULE_COMPLETED',
    });
    assert.equal(s.writes.length, 0);
  });
  it('resume rechecks archived account references', async () => {
    const s = setup({ status: 'PAUSED' }, { accountArchived: true });
    await assert.rejects(() => s.service.resume('owner-a', 'recurring-a'), {
      code: 'ACCOUNT_ARCHIVED',
    });
  });
  it('resume rechecks category type', async () => {
    const s = setup({ status: 'PAUSED' }, { categoryType: 'INCOME' });
    await assert.rejects(() => s.service.resume('owner-a', 'recurring-a'), {
      code: 'CATEGORY_TYPE_MISMATCH',
    });
  });
  it('another user cannot pause, resume or stop a schedule', async () => {
    const s = setup();
    for (const action of ['pause', 'resume', 'stop'])
      await assert.rejects(() => s.service[action]('owner-b', 'recurring-a'), {
        code: 'RECURRING_NOT_FOUND',
      });
    assert.equal(s.writes.length, 0);
  });
  it('a notes-only edit retains its pending cursor', async () => {
    const s = setup();
    const before = s.current.nextRunAt;
    await s.service.update('owner-a', 'recurring-a', { notes: 'Changed note' });
    assert.equal(s.current.nextRunAt, before);
    assert.equal(s.current.notes, 'Changed note');
  });
  it('unchanged form calendar fields do not restart the cursor', async () => {
    const s = setup();
    const before = s.current.nextRunAt;
    await s.service.update('owner-a', 'recurring-a', {
      frequency: 'MONTHLY',
      interval: 1,
      dayOfMonth: 31,
      timeZone: 'Asia/Manila',
    });
    assert.equal(s.current.nextRunAt, before);
  });
  it('calendar edits start after the latest processed date when it is ahead of today', async () => {
    const s = setup({}, { last: '2026-10-31' });
    await s.service.update('owner-a', 'recurring-a', { dayOfMonth: 15 });
    assert.equal(calendar.dateInTimeZone(s.current.nextRunAt, s.current.timeZone), '2026-11-15');
  });
  it('editing a completed schedule requires an explicit resume afterward', async () => {
    const s = setup({ status: 'COMPLETED' });
    await s.service.update('owner-a', 'recurring-a', { notes: 'Renew' });
    assert.equal(s.current.status, 'PAUSED');
    assert.equal(calendar.dateInTimeZone(s.current.nextRunAt, s.current.timeZone), '2026-09-30');
  });
  it('refuses edits leaving no valid future occurrence', async () => {
    const s = setup();
    await assert.rejects(
      () => s.service.update('owner-a', 'recurring-a', { endOn: '2026-01-31' }),
      { code: 'NO_SCHEDULED_DATE' },
    );
  });
});
describe('local worker lifecycle', () => {
  it('rejects invalid polling intervals', () => {
    for (const value of [0, -1, 999, Infinity, NaN])
      assert.throws(() => startRecurringWorker({ run: async () => ({}) }, value), RangeError);
  });
  it('does not overlap a running batch and awaits it on shutdown', async () => {
    let runs = 0;
    let finish;
    let completed = 0;
    const gate = new Promise((resolve) => {
      finish = resolve;
    });
    const worker = startRecurringWorker(
      {
        run: async () => {
          runs++;
          await gate;
          return { processed: 0 };
        },
      },
      1000,
      () => {
        completed++;
      },
    );
    await new Promise((resolve) => setTimeout(resolve, 2100));
    assert.equal(runs, 1);
    const stopped = worker.stop();
    finish();
    await stopped;
    assert.equal(completed, 1);
  });
});
