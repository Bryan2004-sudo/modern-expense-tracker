import type { CreateTransactionInput } from '@expense-tracker/contracts';
import type { AccountRepository } from '../src/modules/accounts/account.repository';
import type { AccountRecord } from '../src/modules/accounts/account.types';
import type { CategoryRepository } from '../src/modules/categories/category.repository';
import type { CategoryRecord } from '../src/modules/categories/category.types';
import type { TransactionRepository } from '../src/modules/transactions/transaction.repository';
import { TransactionService } from '../src/modules/transactions/transaction.service';
import type { TransactionRecord } from '../src/modules/transactions/transaction.types';

const userId = 'f4c86f26-7d15-46df-bc1d-1c207fac311b';
const sourceId = '5c563303-3331-4df7-a55b-cd58dd199e5c';
const destinationId = 'fa1cb8ac-e103-47ce-b92a-f22faec4df6e';
const categoryId = '8187d953-16b6-40ea-8bfc-b701105c2b0f';

function account(id: string, isArchived = false): AccountRecord {
  return {
    id,
    userId,
    name: id === sourceId ? 'Main Bank' : 'E-wallet',
    normalizedName: id === sourceId ? 'main bank' : 'e-wallet',
    type: id === sourceId ? 'BANK' : 'E_WALLET',
    currencyCode: 'PHP',
    openingBalance: '1000.0000',
    isArchived,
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

function savedTransfer(): TransactionRecord {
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
  it('stores a transfer without treating it as income or expense', async () => {
    const mocks = repositories();
    mocks.accounts.findById.mockImplementation(async (_owner, id) => account(id));
    mocks.transactions.create.mockResolvedValue(savedTransfer());
    const service = new TransactionService(mocks.transactions, mocks.accounts, mocks.categories);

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

  it('rejects an expense that uses an income category', async () => {
    const mocks = repositories();
    mocks.accounts.findById.mockResolvedValue(account(sourceId));
    mocks.categories.findById.mockResolvedValue(category('INCOME'));
    const service = new TransactionService(mocks.transactions, mocks.accounts, mocks.categories);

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
  });

  it('rejects foreign-currency transaction entry until the official-rate service is enabled', async () => {
    const mocks = repositories();
    mocks.accounts.findById.mockResolvedValue(account(sourceId, false));
    mocks.accounts.findById.mockResolvedValueOnce({
      ...account(sourceId),
      currencyCode: 'USD',
    });
    mocks.categories.findById.mockResolvedValue(category('EXPENSE'));
    const service = new TransactionService(mocks.transactions, mocks.accounts, mocks.categories);

    await expect(
      service.create(userId, {
        type: 'EXPENSE',
        amount: '10',
        accountId: sourceId,
        categoryId,
        destinationAccountId: null,
        occurredOn: '2026-09-02',
        notes: null,
      }),
    ).rejects.toMatchObject({
      code: 'EXCHANGE_RATE_SERVICE_NOT_READY',
      statusCode: 503,
    });
  });

  it('rejects assigning an archived account to a new transaction', async () => {
    const mocks = repositories();
    mocks.accounts.findById.mockResolvedValue(account(sourceId, true));
    const service = new TransactionService(mocks.transactions, mocks.accounts, mocks.categories);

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
