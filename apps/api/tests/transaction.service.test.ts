import type { CreateTransactionInput } from '@expense-tracker/contracts';
import type { AccountRepository } from '../src/modules/accounts/account.repository';
import type { AccountRecord } from '../src/modules/accounts/account.types';
import type { CategoryRepository } from '../src/modules/categories/category.repository';
import type { CategoryRecord } from '../src/modules/categories/category.types';
import type { TransactionRepository } from '../src/modules/transactions/transaction.repository';
import { TransactionService } from '../src/modules/transactions/transaction.service';
import type { TransactionRecord } from '../src/modules/transactions/transaction.types';
import { createCurrencyServiceMock } from './helpers/currency-service.mock';

const userId = 'f4c86f26-7d15-46df-bc1d-1c207fac311b';
const sourceId = '5c563303-3331-4df7-a55b-cd58dd199e5c';
const destinationId = 'fa1cb8ac-e103-47ce-b92a-f22faec4df6e';
const categoryId = '8187d953-16b6-40ea-8bfc-b701105c2b0f';

function account(
  id: string,
  options: { archived?: boolean; currencyCode?: string } = {},
): AccountRecord {
  return {
    id,
    userId,
    name: id === sourceId ? 'Main Bank' : 'E-wallet',
    normalizedName: id === sourceId ? 'main bank' : 'e-wallet',
    type: id === sourceId ? 'BANK' : 'E_WALLET',
    currencyCode: options.currencyCode ?? 'PHP',
    openingBalance: '1000.0000',
    isArchived: options.archived ?? false,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-01T00:00:00.000Z'),
  };
}

function category(type: 'INCOME' | 'EXPENSE' = 'EXPENSE'): CategoryRecord {
  return {
    id: categoryId,
    userId,
    name: type === 'EXPENSE' ? 'Food' : 'Salary',
    normalizedName: type === 'EXPENSE' ? 'food' : 'salary',
    type,
    source: 'CUSTOM',
    isArchived: false,
    usageCount: 0,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-01T00:00:00.000Z'),
  };
}

function savedTransaction(overrides: Partial<TransactionRecord> = {}): TransactionRecord {
  return {
    id: '2d4e8a7c-8cb6-43b4-8a67-6727c937b02e',
    userId,
    accountId: sourceId,
    destinationAccountId: destinationId,
    categoryId: null,
    type: 'TRANSFER',
    amount: '250.0000',
    currencyCode: 'PHP',
    baseCurrencyCode: 'PHP',
    exchangeRateToBase: '1.000000000000',
    baseAmount: '250.0000',
    exchangeRateEffectiveOn: new Date('2026-08-31T00:00:00.000Z'),
    exchangeRateProvider: 'IDENTITY',
    destinationAmount: '250.0000',
    destinationCurrencyCode: 'PHP',
    destinationExchangeRateToBase: '1.000000000000',
    destinationBaseAmount: '250.0000',
    occurredOn: new Date('2026-08-31T00:00:00.000Z'),
    notes: null,
    createdAt: new Date('2026-08-31T01:00:00.000Z'),
    updatedAt: new Date('2026-08-31T01:00:00.000Z'),
    account: { id: sourceId, name: 'Main Bank', type: 'BANK', currencyCode: 'PHP' },
    destinationAccount: {
      id: destinationId,
      name: 'E-wallet',
      type: 'E_WALLET',
      currencyCode: 'PHP',
    },
    category: null,
    ...overrides,
  };
}

function repositories() {
  const transactions: jest.Mocked<TransactionRepository> = {
    findPage: jest.fn(),
    findRecent: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    getTotals: jest.fn(),
  };
  const accounts: jest.Mocked<AccountRepository> = {
    findAllWithBalances: jest.fn(),
    findById: jest.fn(),
    findByNormalizedName: jest.fn(),
    findUserBaseCurrency: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    countTransactions: jest.fn(),
    delete: jest.fn(),
  };
  accounts.findUserBaseCurrency.mockResolvedValue('PHP');
  const categories: jest.Mocked<CategoryRepository> = {
    findAll: jest.fn(),
    findById: jest.fn(),
    findByNormalizedName: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  return { transactions, accounts, categories };
}

describe('TransactionService', () => {
  it('stores a same-currency transfer without treating it as income or expense', async () => {
    const mocks = repositories();
    const currency = createCurrencyServiceMock();
    mocks.accounts.findById.mockImplementation(async (_owner, id) => account(id));
    mocks.transactions.create.mockResolvedValue(savedTransaction());
    const service = new TransactionService(
      mocks.transactions,
      mocks.accounts,
      mocks.categories,
      currency,
    );

    const input: CreateTransactionInput = {
      type: 'TRANSFER',
      amount: '250',
      accountId: sourceId,
      destinationAccountId: destinationId,
      categoryId: null,
      occurredOn: '2026-08-31',
      notes: null,
    };
    const result = await service.create(userId, input);

    expect(currency.createTransactionSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceCurrencyCode: 'PHP',
        destinationCurrencyCode: 'PHP',
        baseCurrencyCode: 'PHP',
      }),
    );
    expect(mocks.transactions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'TRANSFER',
        categoryId: null,
        accountId: sourceId,
        destinationAccountId: destinationId,
        amount: '250.0000',
        baseAmount: '250.0000',
        exchangeRateProvider: 'IDENTITY',
        destinationAmount: '250.0000',
      }),
    );
    expect(mocks.categories.findById).not.toHaveBeenCalled();
    expect(result.type).toBe('TRANSFER');
  });

  it('stores a historical base-currency snapshot for a foreign expense', async () => {
    const mocks = repositories();
    const currency = createCurrencyServiceMock();
    mocks.accounts.findById.mockResolvedValue(account(sourceId, { currencyCode: 'USD' }));
    mocks.categories.findById.mockResolvedValue(category('EXPENSE'));
    currency.createTransactionSnapshot.mockResolvedValue({
      amount: '10.0000',
      currencyCode: 'USD',
      baseCurrencyCode: 'PHP',
      exchangeRateToBase: '57.000000000000',
      baseAmount: '570.0000',
      exchangeRateEffectiveOn: new Date('2026-09-02T00:00:00.000Z'),
      exchangeRateProvider: 'FRANKFURTER',
      exchangeRateStatus: 'LATEST',
      destinationAmount: null,
      destinationCurrencyCode: null,
      destinationExchangeRateToBase: null,
      destinationBaseAmount: null,
      destinationExchangeRateStatus: null,
      conversionProvider: 'FRANKFURTER',
      conversionStatus: 'LATEST',
    });
    mocks.transactions.create.mockResolvedValue(
      savedTransaction({
        destinationAccountId: null,
        categoryId,
        type: 'EXPENSE',
        amount: '10.0000',
        currencyCode: 'USD',
        exchangeRateToBase: '57.000000000000',
        baseAmount: '570.0000',
        exchangeRateEffectiveOn: new Date('2026-09-02T00:00:00.000Z'),
        exchangeRateProvider: 'FRANKFURTER',
        destinationAmount: null,
        destinationCurrencyCode: null,
        destinationExchangeRateToBase: null,
        destinationBaseAmount: null,
        occurredOn: new Date('2026-09-02T00:00:00.000Z'),
        account: { id: sourceId, name: 'Main Bank', type: 'BANK', currencyCode: 'USD' },
        destinationAccount: null,
        category: { id: categoryId, name: 'Food', type: 'EXPENSE' },
      }),
    );
    const service = new TransactionService(
      mocks.transactions,
      mocks.accounts,
      mocks.categories,
      currency,
    );

    await service.create(userId, {
      type: 'EXPENSE',
      amount: '10',
      accountId: sourceId,
      categoryId,
      destinationAccountId: null,
      occurredOn: '2026-09-02',
      notes: 'Lunch abroad',
    });

    expect(mocks.transactions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: '10.0000',
        currencyCode: 'USD',
        baseCurrencyCode: 'PHP',
        exchangeRateToBase: '57.000000000000',
        baseAmount: '570.0000',
        exchangeRateProvider: 'FRANKFURTER',
      }),
    );
  });

  it('stores both sides of a cross-currency transfer', async () => {
    const mocks = repositories();
    const currency = createCurrencyServiceMock();
    mocks.accounts.findById.mockImplementation(async (_owner, id) =>
      id === sourceId
        ? account(sourceId, { currencyCode: 'PHP' })
        : account(destinationId, { currencyCode: 'USD' }),
    );
    currency.createTransactionSnapshot.mockResolvedValue({
      amount: '5700.0000',
      currencyCode: 'PHP',
      baseCurrencyCode: 'PHP',
      exchangeRateToBase: '1.000000000000',
      baseAmount: '5700.0000',
      exchangeRateEffectiveOn: new Date('2026-09-04T00:00:00.000Z'),
      exchangeRateProvider: 'FRANKFURTER',
      exchangeRateStatus: 'LATEST',
      destinationAmount: '100.0000',
      destinationCurrencyCode: 'USD',
      destinationExchangeRateToBase: '57.000000000000',
      destinationBaseAmount: '5700.0000',
      destinationExchangeRateStatus: 'LATEST',
      conversionProvider: 'FRANKFURTER',
      conversionStatus: 'LATEST',
    });
    mocks.transactions.create.mockResolvedValue(
      savedTransaction({
        amount: '5700.0000',
        baseAmount: '5700.0000',
        exchangeRateProvider: 'FRANKFURTER',
        destinationAmount: '100.0000',
        destinationCurrencyCode: 'USD',
        destinationExchangeRateToBase: '57.000000000000',
        destinationBaseAmount: '5700.0000',
        destinationAccount: {
          id: destinationId,
          name: 'E-wallet',
          type: 'E_WALLET',
          currencyCode: 'USD',
        },
      }),
    );
    const service = new TransactionService(
      mocks.transactions,
      mocks.accounts,
      mocks.categories,
      currency,
    );

    await service.create(userId, {
      type: 'TRANSFER',
      amount: '5700',
      accountId: sourceId,
      destinationAccountId: destinationId,
      categoryId: null,
      occurredOn: '2026-09-04',
      notes: null,
    });

    expect(mocks.transactions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: '5700.0000',
        currencyCode: 'PHP',
        destinationAmount: '100.0000',
        destinationCurrencyCode: 'USD',
        destinationBaseAmount: '5700.0000',
      }),
    );
  });

  it('rejects an expense that uses an income category', async () => {
    const mocks = repositories();
    const currency = createCurrencyServiceMock();
    mocks.accounts.findById.mockResolvedValue(account(sourceId));
    mocks.categories.findById.mockResolvedValue(category('INCOME'));
    const service = new TransactionService(
      mocks.transactions,
      mocks.accounts,
      mocks.categories,
      currency,
    );

    await expect(
      service.create(userId, {
        type: 'EXPENSE',
        amount: '100',
        accountId: sourceId,
        categoryId,
        destinationAccountId: null,
        occurredOn: '2026-08-31',
        notes: 'Lunch',
      }),
    ).rejects.toMatchObject({ code: 'CATEGORY_TYPE_MISMATCH', statusCode: 422 });
    expect(mocks.transactions.create).not.toHaveBeenCalled();
    expect(currency.createTransactionSnapshot).not.toHaveBeenCalled();
  });

  it('rejects assigning an archived account to a new transaction', async () => {
    const mocks = repositories();
    const currency = createCurrencyServiceMock();
    mocks.accounts.findById.mockResolvedValue(account(sourceId, { archived: true }));
    const service = new TransactionService(
      mocks.transactions,
      mocks.accounts,
      mocks.categories,
      currency,
    );

    await expect(
      service.create(userId, {
        type: 'EXPENSE',
        amount: '50',
        accountId: sourceId,
        categoryId,
        destinationAccountId: null,
        occurredOn: '2026-08-31',
        notes: null,
      }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_ARCHIVED', statusCode: 409 });
  });
});
