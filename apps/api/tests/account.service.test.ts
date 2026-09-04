import type { AccountRepository } from '../src/modules/accounts/account.repository';
import { AccountService } from '../src/modules/accounts/account.service';
import type { AccountRecord } from '../src/modules/accounts/account.types';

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
    mock.findByNormalizedName.mockResolvedValue(null);
    mock.findUserBaseCurrency.mockResolvedValue('PHP');
    mock.create.mockResolvedValue(record());
    const service = new AccountService(mock);

    await service.create(userId, {
      name: 'Credit Card',
      type: 'CREDIT_CARD',
      openingBalance: '5000',
    });

    expect(mock.create).toHaveBeenCalledWith(
      expect.objectContaining({ currencyCode: 'PHP', openingBalance: '-5000.0000' }),
    );
  });

  it('archives an account with transaction history instead of deleting it', async () => {
    const mock = repository();
    mock.findById.mockResolvedValue(record());
    mock.countTransactions.mockResolvedValue(3);
    mock.update.mockResolvedValue(record({ isArchived: true }));
    const service = new AccountService(mock);

    const result = await service.delete(userId, accountId);

    expect(result.disposition).toBe('archived');
    expect(mock.update).toHaveBeenCalledWith(userId, accountId, { isArchived: true });
    expect(mock.delete).not.toHaveBeenCalled();
  });
});
