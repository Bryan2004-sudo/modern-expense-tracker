import type { AccountRepository } from '../src/modules/accounts/account.repository';
import { AccountService } from '../src/modules/accounts/account.service';
import type { AccountBalanceRecord, AccountRecord } from '../src/modules/accounts/account.types';
import { createCurrencyServiceMock } from './helpers/currency-service.mock';

const userId = 'f4c86f26-7d15-46df-bc1d-1c207fac311b';
const accountId = '5c563303-3331-4df7-a55b-cd58dd199e5c';

function record(overrides: Partial<AccountRecord> = {}): AccountRecord {
  return {
    id: accountId,
    userId,
    name: 'Credit Card',
    normalizedName: 'credit card',
    type: 'CREDIT_CARD',
    currencyCode: 'PHP',
    openingBalance: '-5000.0000',
    isArchived: false,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-01T00:00:00.000Z'),
    ...overrides,
  };
}

function balanceRecord(overrides: Partial<AccountBalanceRecord> = {}): AccountBalanceRecord {
  return { ...record(), balance: '-5000.0000', ...overrides };
}

function repository(): jest.Mocked<AccountRepository> {
  return {
    findAllWithBalances: jest.fn(),
    findById: jest.fn(),
    findByNormalizedName: jest.fn(),
    findUserBaseCurrency: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    countTransactions: jest.fn(),
    delete: jest.fn(),
  };
}

describe('AccountService', () => {
  it('stores credit-card opening debt as a negative balance', async () => {
    const mock = repository();
    const currency = createCurrencyServiceMock();
    mock.findByNormalizedName.mockResolvedValue(null);
    mock.findUserBaseCurrency.mockResolvedValue('PHP');
    mock.create.mockResolvedValue(record());
    const service = new AccountService(mock, currency);

    await service.create(userId, {
      name: 'Credit Card',
      type: 'CREDIT_CARD',
      currencyCode: 'PHP',
      openingBalance: '5000',
    });

    expect(currency.assertSupportedCurrency).toHaveBeenCalledWith('PHP');
    expect(mock.create).toHaveBeenCalledWith(
      expect.objectContaining({ currencyCode: 'PHP', openingBalance: '-5000.0000' }),
    );
  });

  it('converts a foreign account balance into the user base currency', async () => {
    const mock = repository();
    const currency = createCurrencyServiceMock();
    mock.findUserBaseCurrency.mockResolvedValue('PHP');
    mock.findAllWithBalances.mockResolvedValue([
      balanceRecord({
        type: 'BANK',
        name: 'USD Savings',
        currencyCode: 'USD',
        openingBalance: '100.0000',
        balance: '125.0000',
      }),
    ]);
    currency.getRate.mockResolvedValue({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'PHP',
      rate: '57.000000000000',
      effectiveDate: new Date('2026-09-04T00:00:00.000Z'),
      provider: 'FRANKFURTER',
      fetchedAt: new Date('2026-09-04T08:00:00.000Z'),
      status: 'LATEST',
    });
    const service = new AccountService(mock, currency);

    const [result] = await service.list(userId, false);

    expect(result).toMatchObject({
      currencyCode: 'USD',
      balance: '125.0000',
      baseCurrencyCode: 'PHP',
      baseBalance: '7125.0000',
      exchangeRateToBase: '57.000000000000',
      exchangeRateStatus: 'LATEST',
    });
  });

  it('prevents changing the currency after account creation', async () => {
    const mock = repository();
    const currency = createCurrencyServiceMock();
    mock.findById.mockResolvedValue(record({ currencyCode: 'USD' }));
    const service = new AccountService(mock, currency);

    await expect(service.update(userId, accountId, { currencyCode: 'EUR' })).rejects.toMatchObject({
      code: 'ACCOUNT_CURRENCY_LOCKED',
      statusCode: 409,
    });

    expect(mock.update).not.toHaveBeenCalled();
  });

  it('archives an account with transaction history instead of deleting it', async () => {
    const mock = repository();
    const currency = createCurrencyServiceMock();
    mock.findById.mockResolvedValue(record());
    mock.countTransactions.mockResolvedValue(3);
    mock.update.mockResolvedValue(record({ isArchived: true }));
    const service = new AccountService(mock, currency);

    const result = await service.delete(userId, accountId);

    expect(result.disposition).toBe('archived');
    expect(mock.update).toHaveBeenCalledWith(userId, accountId, { isArchived: true });
    expect(mock.delete).not.toHaveBeenCalled();
  });
});
