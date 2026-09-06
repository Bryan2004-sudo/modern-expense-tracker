/* Dependency-light checks for the actual budget implementation.
 * Uses TypeScript only to transpile selected source files into an OS temporary
 * directory. Persistence is mocked: this is NOT a PostgreSQL integration test,
 * a replacement for Jest/RTL, or a full-project type check.
 */
const assert = require('node:assert/strict');
const { after, describe, it } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const ts = require('typescript');

const project = path.resolve(__dirname, '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-budget-core-'));
after(() => fs.rmSync(temporary, { recursive: true, force: true }));

const modules = [
  'apps/api/src/shared/errors/app-error.ts',
  'apps/api/src/shared/utils/normalize-name.ts',
  'apps/api/src/modules/categories/category.service.ts',
  'apps/api/src/modules/budgets/budget-calculation.ts',
  'apps/api/src/modules/budgets/budget-period.ts',
  'apps/api/src/modules/budgets/budget.service.ts',
  'apps/api/src/modules/budgets/budget.repository.ts',
  'apps/web/src/features/budgets/utils/budget-display.ts',
];
for (const module of modules) {
  const source = fs.readFileSync(path.join(project, module), 'utf8');
  const result = ts.transpileModule(source, {
    fileName: module,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const errors = result.diagnostics.filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  assert.equal(errors.length, 0, `Transpile errors in ${module}`);
  const destination = path.join(temporary, module.replace(/\.ts$/, '.js'));
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, result.outputText);
}
const databaseStub = path.join(temporary, 'apps/api/src/infrastructure/database/prisma.js');
fs.mkdirSync(path.dirname(databaseStub), { recursive: true });
fs.writeFileSync(
  databaseStub,
  'let client; exports.setClient = value => { client = value; }; exports.getPrisma = () => client;',
);
const { setClient } = require(databaseStub);
const { BudgetService } = require(
  path.join(temporary, 'apps/api/src/modules/budgets/budget.service.js'),
);
const { PrismaBudgetRepository } = require(
  path.join(temporary, 'apps/api/src/modules/budgets/budget.repository.js'),
);
const { CategoryService } = require(
  path.join(temporary, 'apps/api/src/modules/categories/category.service.js'),
);
const { budgetMoneyUnits, formatBudgetUnits, calculateBudgetProgress } = require(
  path.join(temporary, 'apps/api/src/modules/budgets/budget-calculation.js'),
);
const { budgetMonthRange } = require(
  path.join(temporary, 'apps/api/src/modules/budgets/budget-period.js'),
);
const { currentBudgetMonth, budgetMonthLabel, formatBudgetMoney } = require(
  path.join(temporary, 'apps/web/src/features/budgets/utils/budget-display.js'),
);
const owner = { id: 'owner-a', baseCurrency: 'PHP' };
const category = {
  id: 'food',
  userId: owner.id,
  name: 'Food and Dining',
  type: 'EXPENSE',
  isArchived: false,
};
const budget = {
  id: 'budget-a',
  userId: owner.id,
  categoryId: category.id,
  category: { id: category.id, name: category.name, type: 'EXPENSE', isArchived: false },
  monthStart: new Date('2026-09-01T00:00:00Z'),
  amount: '8000',
  currencyCode: 'PHP',
  createdAt: new Date('2026-09-01T00:00:00Z'),
  updatedAt: new Date('2026-09-01T00:00:00Z'),
};
function repository(overrides = {}) {
  return {
    findMonth: async () => ({ budgets: [], spending: [] }),
    findCategory: async () => ({ ...category }),
    findById: async () => ({ ...budget }),
    create: async (input) => ({ ...budget, ...input }),
    updateAmount: async (_userId, _id, amount) => ({ ...budget, amount }),
    delete: async () => true,
    ...overrides,
  };
}
const input = { categoryId: 'food', month: '2026-09', amount: '8000' };

describe('exact fixed-point budget math', () => {
  for (const [limit, spent, remaining, over, pct, exceeded] of [
    ['8000', '0', '8000.0000', '0.0000', 0, false],
    ['8000', '6000', '2000.0000', '0.0000', 75, false],
    ['8000', '8000', '0.0000', '0.0000', 100, false],
    ['8000', '9000', '-1000.0000', '1000.0000', 112.5, true],
    ['8000', '8000.0001', '-0.0001', '0.0001', 100, true],
    ['0.0001', '0.0001', '0.0000', '0.0000', 100, false],
  ])
    it(`${spent} / ${limit}`, () => {
      assert.deepEqual(calculateBudgetProgress(limit, spent), {
        spentAmount: formatBudgetUnits(budgetMoneyUnits(spent)),
        remainingAmount: remaining,
        overBudgetAmount: over,
        progressPercentage: pct,
        isOverBudget: exceeded,
      });
    });
  for (const invalid of ['NaN', 'Infinity', '1e3', '1,000', '0.00001', '', '--1']) {
    it(`rejects malformed money ${JSON.stringify(invalid)}`, () =>
      assert.throws(() => budgetMoneyUnits(invalid), RangeError));
  }
  for (const invalid of ['0', '-0', '-1']) {
    it(`rejects non-positive budget ${invalid}`, () =>
      assert.throws(() => calculateBudgetProgress(invalid, '1'), RangeError));
  }
  it('rejects negative spending', () =>
    assert.throws(() => calculateBudgetProgress('1', '-0.0001'), RangeError));
  it('preserves large integer sums and exact fractions', () => {
    assert.equal(
      formatBudgetUnits(budgetMoneyUnits('999999999999999.9999') + 1n),
      '1000000000000000.0000',
    );
    assert.equal(formatBudgetUnits(budgetMoneyUnits('0.1') + budgetMoneyUnits('0.2')), '0.3000');
    assert.equal(formatBudgetUnits(budgetMoneyUnits('-0.0001')), '-0.0001');
  });
  it('satisfies exact accounting identities for 500 deterministic input pairs', () => {
    let state = 42n;
    function next() {
      state = (state * 1_664_525n + 1_013_904_223n) % 4_294_967_296n;
      return state;
    }
    for (let i = 0; i < 500; i += 1) {
      const limit = next() * 10_000_000n + 1n;
      const spent = next() * 10_000_000n;
      const actual = calculateBudgetProgress(formatBudgetUnits(limit), formatBudgetUnits(spent));
      assert.equal(budgetMoneyUnits(actual.remainingAmount) + spent, limit);
      assert.equal(actual.isOverBudget, spent > limit);
      assert.equal(budgetMoneyUnits(actual.overBudgetAmount), spent > limit ? spent - limit : 0n);
    }
  });
});

describe('month boundaries and exact presentation', () => {
  for (const [month, end] of [
    ['2024-02', '2024-03-01'],
    ['2025-02', '2025-03-01'],
    ['2026-12', '2027-01-01'],
    ['0001-01', '0001-02-01'],
  ]) {
    it(`half-open month ${month}`, () => {
      const actual = budgetMonthRange(month);
      assert.equal(actual.start.toISOString(), `${month}-01T00:00:00.000Z`);
      assert.equal(actual.end.toISOString(), `${end}T00:00:00.000Z`);
    });
  }
  for (const invalid of ['0000-01', '2026-13', '2026-9', '2026-00', '2026-09-01'])
    it(`rejects invalid month ${invalid}`, () =>
      assert.throws(() => budgetMonthRange(invalid), RangeError));
  it('uses the user zone at month rollover', () => {
    const now = new Date('2026-09-30T16:01:00Z');
    assert.equal(currentBudgetMonth('Asia/Manila', now), '2026-10');
    assert.equal(currentBudgetMonth('UTC', now), '2026-09');
    assert.equal(budgetMonthLabel('2026-09'), 'September 2026');
  });
  for (const [amount, expected] of [
    ['0', '$0.00'],
    ['-0.0000', '$0.00'],
    ['0.0001', '$0.0001'],
    ['-0.0001', '-$0.0001'],
    ['8000.1000', '$8,000.10'],
    ['999999999999999.9999', '$999,999,999,999,999.9999'],
  ])
    it(`displays ${amount} exactly`, () =>
      assert.equal(formatBudgetMoney(amount, 'USD', 'en-US'), expected));
});

describe('actual BudgetService with mocked persistence', () => {
  it('creates the owner/base currency plan without exposing owner ID', async () => {
    let received;
    const repo = repository({
      create: async (value) => {
        received = value;
        return { ...budget, ...value };
      },
    });
    const result = await new BudgetService(repo).create(owner, input);
    assert.equal(received.userId, owner.id);
    assert.equal(received.currencyCode, 'PHP');
    assert.equal(received.amount, '8000.0000');
    assert.equal(result.userId, undefined);
  });
  for (const [unavailable, code] of [
    [null, 'CATEGORY_NOT_FOUND'],
    [{ ...category, userId: 'foreign' }, 'CATEGORY_NOT_FOUND'],
    [{ ...category, type: 'INCOME' }, 'BUDGET_EXPENSE_CATEGORY_REQUIRED'],
    [{ ...category, isArchived: true }, 'CATEGORY_ARCHIVED'],
  ]) {
    it(`rejects category: ${code}`, async () => {
      const repo = repository({
        findCategory: async () => unavailable,
        create: async () => assert.fail('Must not write'),
      });
      await assert.rejects(() => new BudgetService(repo).create(owner, input), { code });
    });
  }
  it('handles concurrent duplicate database rejection', async () => {
    const repo = repository({
      create: async () => {
        throw { code: 'P2002' };
      },
    });
    await assert.rejects(() => new BudgetService(repo).create(owner, input), {
      statusCode: 409,
      code: 'DUPLICATE_BUDGET',
    });
  });
  it('rejects a no-longer-eligible category at write time', async () => {
    const repo = repository({
      create: async () => {
        throw { code: 'P2025' };
      },
    });
    await assert.rejects(() => new BudgetService(repo).create(owner, input), {
      statusCode: 409,
      code: 'BUDGET_CATEGORY_CHANGED',
    });
  });
  it('returns zero totals for an empty month', async () => {
    const result = await new BudgetService(repository()).summary(owner, '2026-09');
    assert.deepEqual(result, {
      month: '2026-09',
      currencyCode: 'PHP',
      totalBudget: '0.0000',
      totalSpent: '0.0000',
      totalRemaining: '0.0000',
      totalOverBudget: '0.0000',
      overBudgetCount: 0,
      items: [],
    });
  });
  it('does not offset category overspends with unused limits elsewhere', async () => {
    const repo = repository({
      findMonth: async (userId, start, end) => {
        assert.equal(userId, owner.id);
        assert.equal(start.toISOString().slice(0, 10), '2026-09-01');
        assert.equal(end.toISOString().slice(0, 10), '2026-10-01');
        return {
          budgets: [budget, { ...budget, id: 'other', categoryId: 'other', amount: '3000' }],
          spending: [{ categoryId: category.id, baseCurrencyCode: 'PHP', amount: '9000' }],
        };
      },
    });
    const summary = await new BudgetService(repo).summary(owner, '2026-09');
    assert.equal(summary.totalRemaining, '2000.0000');
    assert.equal(summary.totalOverBudget, '1000.0000');
    assert.equal(summary.overBudgetCount, 1);
    assert.equal(summary.items[0].progressPercentage, 112.5);
  });
  it('uses persisted historical base amounts and retains archived history', async () => {
    const repo = repository({
      findMonth: async () => ({
        budgets: [{ ...budget, category: { ...budget.category, isArchived: true } }],
        spending: [{ categoryId: category.id, baseCurrencyCode: 'PHP', amount: '570' }],
      }),
    });
    const summary = await new BudgetService(repo).summary(owner, '2026-09');
    assert.equal(summary.totalSpent, '570.0000');
    assert.equal(summary.items[0].category.isArchived, true);
  });
  it('rejects a mismatched historical base instead of assuming 1:1', async () => {
    const repo = repository({
      findMonth: async () => ({
        budgets: [budget],
        spending: [{ categoryId: category.id, baseCurrencyCode: 'USD', amount: '10' }],
      }),
    });
    await assert.rejects(() => new BudgetService(repo).summary(owner, '2026-09'), {
      code: 'BUDGET_CURRENCY_MISMATCH',
    });
  });
  it('rejects a mismatched budget currency', async () => {
    const repo = repository({ findById: async () => ({ ...budget, currencyCode: 'USD' }) });
    await assert.rejects(() => new BudgetService(repo).get(owner, budget.id), {
      code: 'BUDGET_CURRENCY_MISMATCH',
    });
  });
  it('prevents reading/updating a foreign budget even if a repository returned it', async () => {
    const repo = repository({
      findById: async () => ({ ...budget, userId: 'foreign' }),
      updateAmount: async () => assert.fail('Must not write'),
    });
    const service = new BudgetService(repo);
    await assert.rejects(() => service.get(owner, budget.id), { code: 'BUDGET_NOT_FOUND' });
    await assert.rejects(() => service.update(owner, budget.id, { amount: '1' }), {
      code: 'BUDGET_NOT_FOUND',
    });
  });
  it('updates only the limit of an archived category plan', async () => {
    const repo = repository({
      findById: async () => ({ ...budget, category: { ...budget.category, isArchived: true } }),
      updateAmount: async (userId, id, amount) => {
        assert.equal(userId, owner.id);
        assert.equal(id, budget.id);
        assert.equal(amount, '9000.0000');
        return { ...budget, amount };
      },
    });
    assert.equal(
      (await new BudgetService(repo).update(owner, budget.id, { amount: '9000' })).amount,
      '9000.0000',
    );
  });
  it('maps a delete/update race to 404', async () => {
    const repo = repository({
      updateAmount: async () => {
        throw { code: 'P2025' };
      },
    });
    await assert.rejects(() => new BudgetService(repo).update(owner, budget.id, { amount: '1' }), {
      statusCode: 404,
    });
  });
  it('deletes only the owned plan', async () => {
    const repo = repository({
      delete: async (userId, id) => {
        assert.equal(userId, owner.id);
        assert.equal(id, budget.id);
        return true;
      },
    });
    assert.deepEqual(await new BudgetService(repo).delete(owner, budget.id), { id: budget.id });
    await assert.rejects(
      () => new BudgetService(repository({ delete: async () => false })).delete(owner, budget.id),
      { statusCode: 404 },
    );
  });
  it('does not mislabel unexpected database errors as token errors', async () => {
    const failure = new Error('offline');
    const repo = repository({
      findMonth: async () => {
        throw failure;
      },
    });
    await assert.rejects(
      () => new BudgetService(repo).summary(owner, '2026-09'),
      (error) => error === failure,
    );
  });
});

describe('actual PrismaBudgetRepository query shape with mocked client', () => {
  it('aggregates expense baseAmount by owner/date/category without archive filtering', async () => {
    const start = new Date('2026-09-01T00:00:00Z');
    const end = new Date('2026-10-01T00:00:00Z');
    const transaction = {
      budget: {
        findMany: async (args) => {
          assert.deepEqual(args.where, { userId: owner.id, monthStart: start });
          return [budget];
        },
      },
      transaction: {
        groupBy: async (args) => {
          assert.deepEqual(args, {
            by: ['categoryId', 'baseCurrencyCode'],
            where: {
              userId: owner.id,
              type: 'EXPENSE',
              categoryId: { in: [category.id] },
              occurredOn: { gte: start, lt: end },
            },
            _sum: { baseAmount: true },
          });
          return [
            {
              categoryId: category.id,
              baseCurrencyCode: 'PHP',
              _sum: { baseAmount: { toFixed: () => '570.0000' } },
            },
          ];
        },
      },
    };
    setClient({
      $transaction: async (callback, options) => {
        assert.equal(options.isolationLevel, 'RepeatableRead');
        return callback(transaction);
      },
    });
    const result = await new PrismaBudgetRepository().findMonth(owner.id, start, end);
    assert.deepEqual(result.spending, [
      { categoryId: category.id, baseCurrencyCode: 'PHP', amount: '570.0000' },
    ]);
  });
  it('does not run an unbounded aggregate when there are no plans', async () => {
    setClient({
      $transaction: async (callback) =>
        callback({
          budget: { findMany: async () => [] },
          transaction: { groupBy: async () => assert.fail('Must not aggregate') },
        }),
    });
    assert.deepEqual(
      await new PrismaBudgetRepository().findMonth(owner.id, new Date(), new Date()),
      { budgets: [], spending: [] },
    );
  });
  it('checks owner and category eligibility in the write query', async () => {
    setClient({
      $transaction: async (callback) =>
        callback({
          $queryRaw: async () => [{ base_currency: 'PHP' }],
          budget: {
            create: async (args) => {
              assert.deepEqual(args.data.category, {
                connect: { id: category.id, userId: owner.id, type: 'EXPENSE', isArchived: false },
              });
              assert.deepEqual(args.data.user, { connect: { id: owner.id } });
              return budget;
            },
          },
        }),
    });
    await new PrismaBudgetRepository().create({
      userId: owner.id,
      categoryId: category.id,
      monthStart: budget.monthStart,
      amount: '8000',
      currencyCode: 'PHP',
    });
  });
  it('scopes delete to owner and plan and never touches transactions', async () => {
    setClient({
      budget: {
        deleteMany: async (args) => {
          assert.deepEqual(args.where, { id: budget.id, userId: owner.id });
          return { count: 1 };
        },
      },
    });
    assert.equal(await new PrismaBudgetRepository().delete(owner.id, budget.id), true);
  });
});

describe('actual CategoryService budget protections', () => {
  const used = {
    ...category,
    normalizedName: 'food',
    source: 'CUSTOM',
    usageCount: 0,
    budgetCount: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  it('archives a budgeted category with no transactions', async () => {
    const repo = {
      findById: async () => used,
      update: async (_uid, _id, change) => {
        assert.deepEqual(change, { isArchived: true });
        return { ...used, ...change };
      },
      delete: async () => assert.fail('Must not delete'),
    };
    assert.deepEqual(await new CategoryService(repo).delete(owner.id, category.id), {
      id: category.id,
      disposition: 'archived',
    });
  });
  it('locks its type while a budget exists', async () => {
    const repo = {
      findById: async () => used,
      findByNormalizedName: async () => null,
      update: async () => assert.fail('Must not change type'),
    };
    await assert.rejects(
      () => new CategoryService(repo).update(owner.id, category.id, { type: 'INCOME' }),
      { code: 'CATEGORY_TYPE_LOCKED' },
    );
  });
});
