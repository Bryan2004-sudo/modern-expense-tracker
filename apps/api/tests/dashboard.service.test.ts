import type { AccountDto, TransactionDto } from '@expense-tracker/contracts';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';

const userId = 'f4c86f26-7d15-46df-bc1d-1c207fac311b';

function account(overrides: Partial<AccountDto> = {}): AccountDto {
  return {
    id: '5c563303-3331-4df7-a55b-cd58dd199e5c',
    name: 'USD Savings',
    type: 'BANK',
    currencyCode: 'USD',
    openingBalance: '100.0000',
    balance: '125.0000',
    baseCurrencyCode: 'PHP',
    baseOpeningBalance: '5700.0000',
    baseBalance: '7125.0000',
    exchangeRateToBase: '57.000000000000',
    exchangeRateEffectiveOn: '2026-09-04',
    exchangeRateProvider: 'FRANKFURTER',
    exchangeRateStatus: 'LATEST',
    isArchived: false,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('DashboardService', () => {
  it('combines latest converted account balances with historical transaction totals', async () => {
    const accounts = {
      list: jest.fn().mockResolvedValue([
        account(),
        account({
          id: 'fa1cb8ac-e103-47ce-b92a-f22faec4df6e',
          name: 'Cash Wallet',
          type: 'CASH',
          currencyCode: 'PHP',
          openingBalance: '1000.0000',
          balance: '1000.0000',
          baseOpeningBalance: '1000.0000',
          baseBalance: '1000.0000',
          exchangeRateToBase: '1.000000000000',
          exchangeRateProvider: 'IDENTITY',
        }),
      ]),
    };
    const transactions = {
      getTotals: jest.fn().mockResolvedValue({ income: '500.0000', expense: '100.0000' }),
    };
    const recent: TransactionDto[] = [];
    const transactionService = {
      recent: jest.fn().mockResolvedValue(recent),
    };

    const service = new DashboardService(accounts, transactions, transactionService);
    const result = await service.summary(userId, 'php');

    expect(result).toMatchObject({
      currency: 'PHP',
      totalBalance: '8125.0000',
      totalIncome: '500.0000',
      totalExpense: '100.0000',
      netCashFlow: '400.0000',
    });
    expect(result.accountBalances[0]).toMatchObject({
      currencyCode: 'USD',
      balance: '125.0000',
      baseCurrencyCode: 'PHP',
      baseBalance: '7125.0000',
      exchangeRateStatus: 'LATEST',
    });
    expect(accounts.list).toHaveBeenCalledWith(userId, false);
    expect(transactionService.recent).toHaveBeenCalledWith(userId, 5);
  });
});
